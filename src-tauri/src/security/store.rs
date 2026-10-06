use std::collections::{BTreeSet, VecDeque};

use crate::error::AppError;

use super::models::{EventStatus, EventType, Finding, SecurityEvent};
use super::scoring;

pub const EVENT_CAPACITY: usize = 1000;

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum Recorded {
    Created,
    Updated,
    /// Score too low to report.
    Ignored,
}

/// Holds events in memory and tracks what changed so `SecurityState::flush`
/// can write it to SQLite. Callers should not depend on it being a `VecDeque`.
pub struct EventStore {
    events: VecDeque<SecurityEvent>,
    capacity: usize,
    next_id: u64,
    /// Ids changed since the last `drain_changes`, for the database.
    dirty: BTreeSet<String>,
    /// Ids dropped since the last `drain_changes`.
    removed: Vec<String>,
}

impl EventStore {
    pub fn new(capacity: usize) -> Self {
        Self {
            events: VecDeque::new(),
            capacity: capacity.max(1),
            next_id: 1,
            dirty: BTreeSet::new(),
            removed: Vec::new(),
        }
    }

    /// Fills the store from saved events at startup. Newest events win if
    /// there are more than the capacity, and ids continue after the highest
    /// saved one so they are never reused.
    pub fn restore(&mut self, mut saved: Vec<SecurityEvent>) {
        saved.sort_by(|a, b| a.last_seen_ms.cmp(&b.last_seen_ms).then(a.id.cmp(&b.id)));
        let skip = saved.len().saturating_sub(self.capacity);
        for gone in saved.iter().take(skip) {
            self.removed.push(gone.id.clone());
            self.bump_next_id(&gone.id);
        }
        for event in saved.into_iter().skip(skip) {
            self.bump_next_id(&event.id);
            self.events.push_back(event);
        }
    }

    /// Process and connection events describe something that was running at the
    /// time. After a restart they are closed as `Resolved`, and the first
    /// detection pass reopens any whose subject is still there. Events the user
    /// already reviewed or dismissed, and file events, are left alone.
    pub fn resolve_stale_live_events(&mut self) {
        for event in self.events.iter_mut() {
            let live = matches!(event.event_type, EventType::Process | EventType::Network);
            if live && event.status == EventStatus::Open {
                event.status = EventStatus::Resolved;
                self.dirty.insert(event.id.clone());
            }
        }
    }

    fn bump_next_id(&mut self, id: &str) {
        if let Some(n) = id.strip_prefix("evt-").and_then(|n| n.parse::<u64>().ok()) {
            self.next_id = self.next_id.max(n + 1);
        }
    }

    /// Events changed and ids removed since the last call.
    pub fn drain_changes(&mut self) -> (Vec<SecurityEvent>, Vec<String>) {
        let dirty = std::mem::take(&mut self.dirty);
        let changed = self
            .events
            .iter()
            .filter(|e| dirty.contains(&e.id))
            .cloned()
            .collect();
        (changed, std::mem::take(&mut self.removed))
    }

    /// Turns a finding into an event, or refreshes the existing event for the
    /// same subject. A subject the user reviewed or dismissed stays that way
    /// unless its severity gets worse.
    pub fn record(&mut self, finding: &Finding, now_ms: u64) -> Recorded {
        let score = scoring::score(&finding.indicators);
        let Some(severity) = scoring::severity_for(score) else {
            return Recorded::Ignored;
        };
        let description = scoring::explain(&finding.subject, severity, &finding.indicators);

        if let Some(existing) = self
            .events
            .iter_mut()
            .find(|e| e.fingerprint == finding.fingerprint)
        {
            if severity > existing.severity || existing.status == EventStatus::Resolved {
                existing.status = EventStatus::Open;
            }
            existing.severity = severity;
            existing.score = score;
            existing.confidence = scoring::confidence_for(finding.indicators.len());
            existing.assessment = scoring::assessment_for(severity);
            existing.description = description;
            existing.indicators = finding.indicators.clone();
            existing.facts = finding.facts.clone();
            existing.pid = finding.pid;
            existing.last_seen_ms = now_ms;
            existing.occurrences += 1;
            self.dirty.insert(existing.id.clone());
            return Recorded::Updated;
        }

        if self.events.len() >= self.capacity {
            // Drop the oldest event that is no longer open; if everything is
            // open, drop the oldest overall.
            let index = self
                .events
                .iter()
                .position(|e| e.status != EventStatus::Open)
                .unwrap_or(0);
            if let Some(gone) = self.events.remove(index) {
                self.dirty.remove(&gone.id);
                self.removed.push(gone.id);
            }
        }

        let id = format!("evt-{:06}", self.next_id);
        self.next_id += 1;
        self.dirty.insert(id.clone());
        self.events.push_back(SecurityEvent {
            id,
            event_type: finding.event_type,
            severity,
            score,
            confidence: scoring::confidence_for(finding.indicators.len()),
            assessment: scoring::assessment_for(severity),
            source: "security_engine",
            title: title_for(finding, severity),
            description,
            subject: finding.subject.clone(),
            pid: finding.pid,
            indicators: finding.indicators.clone(),
            facts: finding.facts.clone(),
            status: EventStatus::Open,
            first_seen_ms: now_ms,
            last_seen_ms: now_ms,
            occurrences: 1,
            fingerprint: finding.fingerprint.clone(),
        });
        Recorded::Created
    }

    /// The id of the event for a fingerprint, if one exists.
    pub fn id_for(&self, fingerprint: &str) -> Option<String> {
        self.events
            .iter()
            .find(|e| e.fingerprint == fingerprint)
            .map(|e| e.id.clone())
    }

    /// Most recently seen first.
    pub fn list(&self) -> Vec<SecurityEvent> {
        let mut all: Vec<SecurityEvent> = self.events.iter().cloned().collect();
        all.sort_by(|a, b| b.last_seen_ms.cmp(&a.last_seen_ms).then(b.id.cmp(&a.id)));
        all
    }

    pub fn open_events(&self) -> impl Iterator<Item = &SecurityEvent> {
        self.events.iter().filter(|e| e.status == EventStatus::Open)
    }

    pub fn set_status(&mut self, id: &str, status: EventStatus) -> Result<(), AppError> {
        match self.events.iter_mut().find(|e| e.id == id) {
            Some(event) => {
                event.status = status;
                self.dirty.insert(event.id.clone());
                Ok(())
            }
            None => Err(AppError::new(
                "event_not_found",
                "That security event no longer exists. Refresh the list and try again.",
            )),
        }
    }
}

fn title_for(finding: &Finding, severity: super::models::Severity) -> String {
    use super::models::EventType::*;
    let kind = match finding.event_type {
        Process => "Suspicious process",
        Network => "Unusual network activity",
        File => "Suspicious file",
    };
    format!("{kind}: {} ({})", finding.subject, scoring::severity_label(severity))
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::security::models::{EventType, Fact, Indicator, Severity};

    fn finding(fp: &str, weights: &[u32]) -> Finding {
        Finding {
            fingerprint: fp.to_string(),
            event_type: EventType::Process,
            subject: "x.exe (PID 1)".to_string(),
            pid: Some(1),
            indicators: weights
                .iter()
                .map(|w| Indicator {
                    id: "t",
                    description: format!("Reason {w}."),
                    weight: *w,
                })
                .collect(),
            facts: vec![Fact::new("PID", "1")],
        }
    }

    #[test]
    fn low_scores_are_ignored() {
        let mut store = EventStore::new(10);
        assert_eq!(store.record(&finding("a", &[10]), 1), Recorded::Ignored);
        assert!(store.list().is_empty());
    }

    #[test]
    fn a_finding_becomes_an_open_event_with_an_explanation() {
        let mut store = EventStore::new(10);
        assert_eq!(store.record(&finding("a", &[25, 30]), 100), Recorded::Created);
        let e = &store.list()[0];
        assert_eq!(e.id, "evt-000001");
        assert_eq!(e.severity, Severity::Medium);
        assert_eq!(e.score, 55);
        assert_eq!(e.status, EventStatus::Open);
        assert_eq!(e.source, "security_engine");
        assert!(e.title.starts_with("Suspicious process: x.exe (PID 1)"));
        assert!(e.description.contains("MEDIUM risk"));
        assert!(e.description.ends_with(scoring::CAVEAT));
    }

    #[test]
    fn the_same_subject_updates_instead_of_duplicating() {
        let mut store = EventStore::new(10);
        store.record(&finding("a", &[25]), 100);
        assert_eq!(store.record(&finding("a", &[25]), 200), Recorded::Updated);
        let all = store.list();
        assert_eq!(all.len(), 1);
        assert_eq!(all[0].occurrences, 2);
        assert_eq!(all[0].first_seen_ms, 100);
        assert_eq!(all[0].last_seen_ms, 200);
    }

    #[test]
    fn a_dismissed_event_stays_dismissed_when_seen_again() {
        let mut store = EventStore::new(10);
        store.record(&finding("a", &[25]), 100);
        store.set_status("evt-000001", EventStatus::Dismissed).unwrap();
        store.record(&finding("a", &[25]), 200);
        assert_eq!(store.list()[0].status, EventStatus::Dismissed);
        assert_eq!(store.open_events().count(), 0);
    }

    #[test]
    fn a_dismissed_event_reopens_if_it_gets_worse() {
        let mut store = EventStore::new(10);
        store.record(&finding("a", &[25]), 100);
        store.set_status("evt-000001", EventStatus::Dismissed).unwrap();
        store.record(&finding("a", &[25, 40]), 200);
        let e = &store.list()[0];
        assert_eq!(e.severity, Severity::High);
        assert_eq!(e.status, EventStatus::Open);
    }

    #[test]
    fn severity_dropping_does_not_reopen() {
        let mut store = EventStore::new(10);
        store.record(&finding("a", &[25, 40]), 100);
        store.set_status("evt-000001", EventStatus::Reviewed).unwrap();
        store.record(&finding("a", &[25]), 200);
        assert_eq!(store.list()[0].status, EventStatus::Reviewed);
        assert_eq!(store.list()[0].severity, Severity::Low);
    }

    #[test]
    fn unknown_ids_are_reported_clearly() {
        let mut store = EventStore::new(10);
        let err = store.set_status("evt-999999", EventStatus::Reviewed).unwrap_err();
        assert_eq!(err.code, "event_not_found");
    }

    #[test]
    fn list_is_newest_first() {
        let mut store = EventStore::new(10);
        store.record(&finding("a", &[25]), 100);
        store.record(&finding("b", &[25]), 300);
        store.record(&finding("c", &[25]), 200);
        let times: Vec<u64> = store.list().iter().map(|e| e.last_seen_ms).collect();
        assert_eq!(times, vec![300, 200, 100]);
    }

    #[test]
    fn full_store_drops_a_closed_event_before_an_open_one() {
        let mut store = EventStore::new(2);
        store.record(&finding("a", &[25]), 1);
        store.record(&finding("b", &[25]), 2);
        store.set_status("evt-000002", EventStatus::Dismissed).unwrap();
        store.record(&finding("c", &[25]), 3);
        let fingerprints: Vec<String> = store.list().iter().map(|e| e.subject.clone()).collect();
        assert_eq!(fingerprints.len(), 2);
        assert!(store.id_for("a").is_some(), "the open event must survive");
        assert!(store.id_for("b").is_none(), "the dismissed event is dropped");
        assert!(store.id_for("c").is_some());
    }

    #[test]
    fn json_shape_matches_the_typescript_contract() {
        let mut store = EventStore::new(10);
        store.record(&finding("secret-fingerprint", &[25, 30]), 100);
        let json = serde_json::to_value(&store.list()[0]).unwrap();

        assert_eq!(json["eventType"], "process_anomaly");
        assert_eq!(json["severity"], "medium");
        assert_eq!(json["assessment"], "likelySuspicious");
        assert_eq!(json["confidence"], "medium");
        assert_eq!(json["status"], "open");
        assert_eq!(json["source"], "security_engine");
        assert_eq!(json["firstSeenMs"], 100);
        assert_eq!(json["pid"], 1);
        assert_eq!(json["indicators"][0]["weight"], 25);
        assert_eq!(json["facts"][0]["label"], "PID");
        assert!(json.get("fingerprint").is_none(), "internal keys must not leak to the UI");

        let status: EventStatus = serde_json::from_str("\"dismissed\"").unwrap();
        assert_eq!(status, EventStatus::Dismissed);
    }

    #[test]
    fn changes_are_tracked_until_drained() {
        let mut store = EventStore::new(10);
        store.record(&finding("a", &[25]), 1);
        store.record(&finding("b", &[25]), 2);
        let (changed, removed) = store.drain_changes();
        assert_eq!(changed.len(), 2);
        assert!(removed.is_empty());
        assert!(store.drain_changes().0.is_empty());

        store.set_status("evt-000001", EventStatus::Reviewed).unwrap();
        let (changed, _) = store.drain_changes();
        assert_eq!(changed.len(), 1);
        assert_eq!(changed[0].status, EventStatus::Reviewed);
    }

    #[test]
    fn an_evicted_event_is_reported_as_removed_and_not_changed() {
        let mut store = EventStore::new(1);
        store.record(&finding("a", &[25]), 1);
        store.record(&finding("b", &[25]), 2);
        let (changed, removed) = store.drain_changes();
        assert_eq!(removed, vec!["evt-000001".to_string()]);
        assert_eq!(changed.len(), 1);
        assert_eq!(changed[0].id, "evt-000002");
    }

    #[test]
    fn restore_continues_ids_and_keeps_the_same_subject_deduplicated() {
        let mut first = EventStore::new(10);
        first.record(&finding("a", &[25]), 1);
        first.record(&finding("b", &[25]), 2);
        let saved = first.list();

        let mut second = EventStore::new(10);
        second.restore(saved);
        assert_eq!(second.list().len(), 2);
        assert_eq!(second.record(&finding("a", &[25]), 3), Recorded::Updated);
        assert_eq!(second.record(&finding("c", &[25]), 4), Recorded::Created);
        assert_eq!(second.id_for("c").as_deref(), Some("evt-000003"));
    }

    #[test]
    fn restore_over_capacity_keeps_the_newest_and_never_reuses_dropped_ids() {
        let mut first = EventStore::new(10);
        for (i, fp) in ["a", "b", "c"].iter().enumerate() {
            first.record(&finding(fp, &[25]), i as u64 + 1);
        }
        let mut second = EventStore::new(2);
        second.restore(first.list());
        assert!(second.id_for("a").is_none());
        assert!(second.id_for("b").is_some() && second.id_for("c").is_some());
        assert_eq!(second.drain_changes().1, vec!["evt-000001".to_string()]);
        second.record(&finding("d", &[25]), 9);
        assert_eq!(second.id_for("d").as_deref(), Some("evt-000004"));
    }

    #[test]
    fn stale_live_events_are_resolved_after_a_restart_and_reopen_when_seen_again() {
        let mut first = EventStore::new(10);
        first.record(&finding("proc:1", &[25]), 1);
        let mut file = finding("file:x", &[25]);
        file.event_type = EventType::File;
        first.record(&file, 2);

        let mut second = EventStore::new(10);
        second.restore(first.list());
        second.resolve_stale_live_events();
        assert_eq!(second.open_events().count(), 1, "only the file event stays open");
        let process = second.list().into_iter().find(|e| e.fingerprint == "proc:1").unwrap();
        assert_eq!(process.status, EventStatus::Resolved);

        // The process is still running, so detection sees it again.
        second.record(&finding("proc:1", &[25]), 3);
        assert_eq!(second.open_events().count(), 2);
    }

    #[test]
    fn reviewed_events_are_not_touched_by_the_restart_sweep() {
        let mut first = EventStore::new(10);
        first.record(&finding("proc:1", &[25]), 1);
        first.set_status("evt-000001", EventStatus::Reviewed).unwrap();
        let mut second = EventStore::new(10);
        second.restore(first.list());
        second.resolve_stale_live_events();
        assert_eq!(second.list()[0].status, EventStatus::Reviewed);
    }

    #[test]
    fn ids_are_never_reused() {
        let mut store = EventStore::new(1);
        store.record(&finding("a", &[25]), 1);
        store.record(&finding("b", &[25]), 2);
        assert_eq!(store.id_for("b").as_deref(), Some("evt-000002"));
    }
}
