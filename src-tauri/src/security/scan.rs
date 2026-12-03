use std::path::Path;
use std::sync::Mutex;
use std::time::Instant;

use serde::{Deserialize, Serialize};

use crate::filesystem::scanner::{self, ScanLimits};
use crate::system::{lock, now_ms};

use super::models::{Assessment, Confidence, Indicator, Severity};
use super::rules::{analyze_file, FileFacts};
use super::scoring;
use super::store::Recorded;
use super::SecurityState;

const MAX_FINDINGS_PER_REPORT: usize = 200;
pub const SCAN_HISTORY_CAPACITY: usize = 20;

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct FileFinding {
    pub path: String,
    pub name: String,
    pub size: u64,
    pub sha256: Option<String>,
    pub modified_ms: Option<u64>,
    pub created_ms: Option<u64>,
    pub score: u32,
    pub severity: Severity,
    pub confidence: Confidence,
    pub assessment: Assessment,
    pub indicators: Vec<Indicator>,
    pub description: String,
    /// The security event this finding created or refreshed.
    pub event_id: Option<String>,
}

#[derive(Serialize, Deserialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ScanReport {
    pub id: String,
    pub target: String,
    pub started_ms: u64,
    pub duration_ms: u64,
    pub files_scanned: usize,
    pub files_skipped: usize,
    pub bytes_hashed: u64,
    pub hash_budget_reached: bool,
    pub truncated: bool,
    /// Findings before the per-report cap is applied.
    pub findings_total: usize,
    /// Highest score first.
    pub findings: Vec<FileFinding>,
    pub errors: Vec<String>,
    pub events_created: u32,
}

/// Scans `target`, records an event for every finding, and keeps the report in
/// the scan history. The state lock is only held at the end.
pub fn run_scan(target: &Path, limits: &ScanLimits, state: &Mutex<SecurityState>) -> ScanReport {
    let started_ms = now_ms();
    let timer = Instant::now();

    let mut flagged: Vec<(FileFacts, super::models::Finding, u32, Severity)> = Vec::new();
    let stats = scanner::scan(target, limits, |facts| {
        if let Some(finding) = analyze_file(&facts) {
            let score = scoring::score(&finding.indicators);
            if let Some(severity) = scoring::severity_for(score) {
                flagged.push((facts, finding, score, severity));
            }
        }
    });

    flagged.sort_by(|a, b| b.2.cmp(&a.2).then_with(|| a.0.path.cmp(&b.0.path)));
    let findings_total = flagged.len();

    let mut guard = lock(state);
    let mut events_created = 0;
    let mut findings = Vec::new();
    for (facts, finding, score, severity) in flagged.into_iter().take(MAX_FINDINGS_PER_REPORT) {
        if guard.events.record(&finding, now_ms()) == Recorded::Created {
            events_created += 1;
        }
        findings.push(FileFinding {
            event_id: guard.events.id_for(&finding.fingerprint),
            description: scoring::explain(&finding.subject, severity, &finding.indicators),
            confidence: scoring::confidence_for(finding.indicators.len()),
            assessment: scoring::assessment_for(severity),
            indicators: finding.indicators,
            path: facts.path,
            name: facts.name,
            size: facts.size,
            sha256: facts.sha256,
            modified_ms: facts.modified_ms,
            created_ms: facts.created_ms,
            score,
            severity,
        });
    }

    guard.next_scan_id += 1;
    let report = ScanReport {
        id: format!("scan-{:04}", guard.next_scan_id),
        target: target.to_string_lossy().into_owned(),
        started_ms,
        duration_ms: timer.elapsed().as_millis() as u64,
        files_scanned: stats.files_scanned,
        files_skipped: stats.files_skipped,
        bytes_hashed: stats.bytes_hashed,
        hash_budget_reached: stats.hash_budget_reached,
        truncated: stats.truncated,
        findings_total,
        findings,
        errors: stats.errors,
        events_created,
    };

    if guard.scans.len() >= SCAN_HISTORY_CAPACITY {
        guard.scans.pop_back();
    }
    guard.scans.push_front(report.clone());
    guard.persist_scan(&report);
    guard.flush();
    report
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::fs;
    use std::path::PathBuf;

    struct TempDir(PathBuf);

    impl TempDir {
        fn new(tag: &str) -> Self {
            let dir = std::env::temp_dir().join(format!("sentinelos-run-scan-{tag}-{}", std::process::id()));
            let _ = fs::remove_dir_all(&dir);
            fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
        fn write(&self, name: &str, bytes: &[u8]) {
            fs::write(self.0.join(name), bytes).unwrap();
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    #[test]
    fn scan_flags_suspicious_files_and_leaves_clean_ones_alone() {
        let dir = TempDir::new("mixed");
        dir.write("notes.txt", b"just notes");
        dir.write("holiday.jpg", b"MZ\x90\x00this is a program");
        dir.write("invoice.pdf.exe", b"MZ\x90\x00program");

        let state = Mutex::new(SecurityState::new());
        let report = run_scan(&dir.0, &ScanLimits::default(), &state);

        assert_eq!(report.files_scanned, 3);
        assert_eq!(report.findings_total, 2);
        let names: Vec<&str> = report.findings.iter().map(|f| f.name.as_str()).collect();
        assert!(names.contains(&"holiday.jpg"));
        assert!(names.contains(&"invoice.pdf.exe"));
        assert!(!names.contains(&"notes.txt"));
        assert_eq!(report.events_created, 2);
    }

    #[test]
    fn findings_are_sorted_by_score_and_carry_evidence() {
        let dir = TempDir::new("sorted");
        dir.write("holiday.jpg", b"MZ\x90\x00x"); // 35
        dir.write("invoice.pdf.exe", b"MZ\x90\x00x"); // 40 + maybe temp location
        let state = Mutex::new(SecurityState::new());
        let report = run_scan(&dir.0, &ScanLimits::default(), &state);

        let scores: Vec<u32> = report.findings.iter().map(|f| f.score).collect();
        let mut sorted = scores.clone();
        sorted.sort_by(|a, b| b.cmp(a));
        assert_eq!(scores, sorted);
        assert_eq!(report.findings[0].name, "invoice.pdf.exe");
        assert!(report.findings[0].sha256.as_deref().is_some_and(|h| h.len() == 64));
        assert!(report.findings[0].description.ends_with(scoring::CAVEAT));
        assert!(report.findings[0].event_id.is_some());
    }

    #[test]
    fn scanning_twice_updates_events_instead_of_duplicating_them() {
        let dir = TempDir::new("twice");
        dir.write("holiday.jpg", b"MZ\x90\x00x");
        let state = Mutex::new(SecurityState::new());

        let first = run_scan(&dir.0, &ScanLimits::default(), &state);
        let second = run_scan(&dir.0, &ScanLimits::default(), &state);

        assert_eq!(first.events_created, 1);
        assert_eq!(second.events_created, 0);
        assert_eq!(lock(&state).events.list().len(), 1);
        assert_eq!(lock(&state).events.list()[0].occurrences, 2);
    }

    #[test]
    fn a_dismissed_file_stays_dismissed_after_a_rescan() {
        let dir = TempDir::new("dismiss");
        dir.write("holiday.jpg", b"MZ\x90\x00x");
        let state = Mutex::new(SecurityState::new());

        let first = run_scan(&dir.0, &ScanLimits::default(), &state);
        let id = first.findings[0].event_id.clone().unwrap();
        lock(&state)
            .events
            .set_status(&id, super::super::models::EventStatus::Dismissed)
            .unwrap();
        run_scan(&dir.0, &ScanLimits::default(), &state);

        assert_eq!(lock(&state).events.open_events().count(), 0);
    }

    #[test]
    fn a_changed_file_is_a_new_event() {
        let dir = TempDir::new("changed");
        dir.write("holiday.jpg", b"MZ\x90\x00one");
        let state = Mutex::new(SecurityState::new());
        run_scan(&dir.0, &ScanLimits::default(), &state);
        dir.write("holiday.jpg", b"MZ\x90\x00two-different");
        let second = run_scan(&dir.0, &ScanLimits::default(), &state);

        assert_eq!(second.events_created, 1);
        assert_eq!(lock(&state).events.list().len(), 2);
    }

    #[test]
    fn reports_are_kept_newest_first_and_bounded() {
        let dir = TempDir::new("history");
        dir.write("a.txt", b"x");
        let state = Mutex::new(SecurityState::new());
        for _ in 0..(SCAN_HISTORY_CAPACITY + 3) {
            run_scan(&dir.0, &ScanLimits::default(), &state);
        }
        let guard = lock(&state);
        assert_eq!(guard.scans.len(), SCAN_HISTORY_CAPACITY);
        assert_eq!(guard.scans[0].id, format!("scan-{:04}", SCAN_HISTORY_CAPACITY + 3));
    }

    #[test]
    fn a_clean_folder_produces_a_clean_report() {
        let dir = TempDir::new("clean");
        dir.write("a.txt", b"hello");
        dir.write("b.md", b"# hi");
        let state = Mutex::new(SecurityState::new());
        let report = run_scan(&dir.0, &ScanLimits::default(), &state);
        assert_eq!(report.files_scanned, 2);
        assert!(report.findings.is_empty());
        assert_eq!(report.events_created, 0);
        assert!(report.errors.is_empty());
    }
}
