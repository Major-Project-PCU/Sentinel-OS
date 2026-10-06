pub mod models;
pub mod posture;
pub mod rules;
pub mod scan;
pub mod scoring;
pub mod store;

use std::collections::VecDeque;
use std::sync::Arc;

use serde::Serialize;

use crate::db::Db;
use crate::network::models::ConnectionInfo;
use crate::system::models::ProcessInfo;
use crate::system::{lock, now_ms};
use crate::AppState;

use scan::ScanReport;
use store::{EventStore, Recorded, EVENT_CAPACITY};

/// Everything the security engine remembers. Lives in memory and is written
/// through to SQLite when a database is attached.
pub struct SecurityState {
    pub events: EventStore,
    /// Newest first.
    pub scans: VecDeque<ScanReport>,
    pub next_scan_id: u32,
    db: Option<Arc<Db>>,
}

impl SecurityState {
    /// Memory only, used by tests.
    pub fn new() -> Self {
        Self {
            events: EventStore::new(EVENT_CAPACITY),
            scans: VecDeque::new(),
            next_scan_id: 0,
            db: None,
        }
    }

    /// Loads saved events and scans, then keeps the database up to date.
    pub fn with_db(db: Arc<Db>) -> Self {
        let mut state = Self::new();
        match db.load_events() {
            Ok(saved) => state.events.restore(saved),
            Err(e) => eprintln!("security: could not load saved events: {}", e.message),
        }
        match db.load_scans() {
            Ok(saved) => {
                state.next_scan_id = saved
                    .iter()
                    .filter_map(|s| s.id.strip_prefix("scan-").and_then(|n| n.parse::<u32>().ok()))
                    .max()
                    .unwrap_or(0);
                state.scans = saved.into_iter().take(scan::SCAN_HISTORY_CAPACITY).collect();
            }
            Err(e) => eprintln!("security: could not load saved scans: {}", e.message),
        }
        state.db = Some(db);
        state.events.resolve_stale_live_events();
        // Events dropped by the capacity limit during restore are deleted too.
        state.flush();
        state
    }

    /// Writes events changed since the last flush. A failure is logged and
    /// not fatal: detection keeps working and the next change tries again.
    pub fn flush(&mut self) {
        let (changed, removed) = self.events.drain_changes();
        let Some(db) = &self.db else { return };
        if let Err(e) = db.save_events(&changed).and_then(|_| db.delete_events(&removed)) {
            eprintln!("security: could not save events: {}", e.message);
        }
    }

    /// Saves a scan report. Called by the scanner after it joins the history.
    pub fn persist_scan(&self, report: &ScanReport) {
        if let Some(db) = &self.db {
            if let Err(e) = db.save_scan(report, scan::SCAN_HISTORY_CAPACITY) {
                eprintln!("security: could not save scan: {}", e.message);
            }
        }
    }
}

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct DetectionRun {
    pub created: u32,
    pub updated: u32,
    pub open_events: u32,
}

/// Judges the given snapshot of processes and connections.
pub fn detect(
    processes: &[ProcessInfo],
    connections: &[ConnectionInfo],
    events: &mut EventStore,
    now_ms: u64,
) -> DetectionRun {
    let mut run = DetectionRun {
        created: 0,
        updated: 0,
        open_events: 0,
    };

    let findings = rules::analyze_processes(processes)
        .into_iter()
        .chain(rules::analyze_connections(connections, processes));

    for finding in findings {
        match events.record(&finding, now_ms) {
            Recorded::Created => run.created += 1,
            Recorded::Updated => run.updated += 1,
            Recorded::Ignored => {}
        }
    }
    run.open_events = events.open_events().count() as u32;
    run
}

/// Reads the live machine and runs detection. Used by the background thread
/// and by the "Scan now" button.
/// Checks signatures for executables not seen before, outside any lock, and
/// fills them into `processes`. At most `MAX_NEW_SIGNATURE_CHECKS` new files
/// per pass, so the first pass after startup cannot run for long.
pub fn attach_signatures(processes: &mut [ProcessInfo], state: &AppState) {
    let stale = {
        let cache = lock(&state.signatures);
        cache.stale(processes.iter().filter_map(|p| p.exe_path.as_deref()))
    };
    let checked: Vec<(String, crate::system::signature::SignatureStatus)> = stale
        .into_iter()
        .take(MAX_NEW_SIGNATURE_CHECKS)
        .map(|path| {
            let status = crate::system::signature::verify(&path);
            (path, status)
        })
        .collect();

    let mut cache = lock(&state.signatures);
    for (path, status) in &checked {
        cache.insert(path, *status);
    }
    for p in processes.iter_mut() {
        p.signature = p.exe_path.as_deref().and_then(|path| cache.get(path));
    }
}

const MAX_NEW_SIGNATURE_CHECKS: usize = 400;

pub fn detect_now(state: &AppState) -> DetectionRun {
    let mut processes = lock(&state.processes).collect();
    attach_signatures(&mut processes, state);
    let connections = match lock(&state.network).collect() {
        Ok(list) => list,
        Err(e) => {
            eprintln!("detection: connections unavailable ({}): {}", e.code, e.message);
            Vec::new()
        }
    };
    let mut security = lock(&state.security);
    let run = detect(&processes, &connections, &mut security.events, now_ms());
    security.flush();
    run
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::network::models::AddressScope;

    fn process(pid: u32, name: &str, path: &str) -> ProcessInfo {
        ProcessInfo {
            pid,
            name: name.into(),
            parent_pid: None,
            cpu_percent: 0.0,
            memory_bytes: 0,
            exe_path: Some(path.into()),
            user: None,
            start_time: 100,
            command_line: None,
            signature: None,
        }
    }

    #[test]
    fn detect_creates_events_then_updates_them_on_the_next_run() {
        let procs = [process(5, "x.exe", "C:\\Users\\Me\\AppData\\Local\\Temp\\x.exe")];
        let conns = [ConnectionInfo {
            id: "c".into(),
            protocol: "TCP",
            local_address: "10.0.0.2".into(),
            local_port: 50000,
            remote_address: Some("8.8.8.8".into()),
            remote_port: Some(4444),
            remote_scope: Some(AddressScope::Public),
            state: Some("ESTABLISHED".into()),
            pid: Some(5),
            process_name: Some("x.exe".into()),
        }];
        let mut events = EventStore::new(50);

        // The temp-folder process alone scores 25 (LOW). The connection to a
        // bad port from a temp-folder process scores 55 (MEDIUM).
        let first = detect(&procs, &conns, &mut events, 1000);
        assert_eq!(first.created, 2);
        assert_eq!(first.open_events, 2);

        let second = detect(&procs, &conns, &mut events, 2000);
        assert_eq!(second.created, 0);
        assert_eq!(second.updated, 2);
        assert_eq!(events.list().len(), 2);
    }

    /// Run by hand to see how the rules judge the machine they are on:
    /// `cargo test live_detection_report -- --ignored --nocapture`
    #[test]
    #[ignore]
    fn live_detection_report() {
        let mut processes = crate::system::processes::ProcessMonitor::new();
        processes.collect();
        std::thread::sleep(std::time::Duration::from_millis(500));
        let mut procs = processes.collect();
        let started = std::time::Instant::now();
        let mut cache = crate::system::signature::SignatureCache::default();
        for path in cache.stale(procs.iter().filter_map(|p| p.exe_path.as_deref())) {
            let status = crate::system::signature::verify(&path);
            cache.insert(&path, status);
        }
        for p in &mut procs {
            p.signature = p.exe_path.as_deref().and_then(|path| cache.get(path));
        }
        let mut tally = std::collections::BTreeMap::new();
        for p in &procs {
            *tally.entry(format!("{:?}", p.signature)).or_insert(0) += 1;
        }
        println!("signature checks took {:?}: {tally:?}", started.elapsed());
        let conns = crate::network::NetworkMonitor::new().collect().unwrap();
        let mut events = EventStore::new(1000);
        let run = detect(&procs, &conns, &mut events, 1);
        println!(
            "processes: {}, connections: {}, events created: {}",
            procs.len(),
            conns.len(),
            run.created
        );
        for e in events.list() {
            let ids: Vec<&str> = e.indicators.iter().map(|i| i.id).collect();
            println!("{:?} score {} {} {:?}", e.severity, e.score, e.subject, ids);
        }
    }

    #[test]
    fn detect_on_a_quiet_machine_creates_nothing() {
        let procs = [process(5, "chrome.exe", "C:\\Program Files\\Google\\Chrome\\chrome.exe")];
        let mut events = EventStore::new(50);
        let run = detect(&procs, &[], &mut events, 1000);
        assert_eq!(run, DetectionRun { created: 0, updated: 0, open_events: 0 });
    }
}
