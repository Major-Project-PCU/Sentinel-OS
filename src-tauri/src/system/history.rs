use std::collections::VecDeque;

use super::models::{SystemSample, SystemStats};

/// One hour of history at one sample per second.
pub const HISTORY_CAPACITY: usize = 3600;

/// Latest reading and a bounded history, kept together so readers see a consistent pair.
pub struct TelemetryStore {
    latest: SystemStats,
    samples: VecDeque<SystemSample>,
    capacity: usize,
}

impl TelemetryStore {
    pub fn new(first: SystemStats, capacity: usize) -> Self {
        let mut samples = VecDeque::with_capacity(capacity.min(HISTORY_CAPACITY));
        samples.push_back(SystemSample::from(&first));
        Self {
            latest: first,
            samples,
            capacity: capacity.max(1),
        }
    }

    pub fn push(&mut self, stats: SystemStats) {
        if self.samples.len() >= self.capacity {
            self.samples.pop_front();
        }
        self.samples.push_back(SystemSample::from(&stats));
        self.latest = stats;
    }

    pub fn latest(&self) -> SystemStats {
        self.latest.clone()
    }

    /// Oldest first. `limit` keeps only the most recent samples.
    pub fn history(&self, limit: Option<usize>) -> Vec<SystemSample> {
        let skip = limit.map_or(0, |n| self.samples.len().saturating_sub(n));
        self.samples.iter().skip(skip).cloned().collect()
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    fn stats(ts: u64) -> SystemStats {
        SystemStats {
            timestamp_ms: ts,
            cpu_usage_percent: 10.0,
            memory_used_bytes: 1,
            memory_total_bytes: 2,
            disk_used_bytes: 3,
            disk_total_bytes: 4,
            uptime_seconds: 5,
            hostname: "host".into(),
            os_name: "Windows".into(),
            os_version: "11".into(),
        }
    }

    #[test]
    fn starts_with_the_first_sample() {
        let store = TelemetryStore::new(stats(1), 3);
        assert_eq!(store.history(None).len(), 1);
        assert_eq!(store.latest().timestamp_ms, 1);
    }

    #[test]
    fn drops_the_oldest_sample_at_capacity() {
        let mut store = TelemetryStore::new(stats(1), 3);
        for ts in 2..=5 {
            store.push(stats(ts));
        }
        let stamps: Vec<u64> = store.history(None).iter().map(|s| s.timestamp_ms).collect();
        assert_eq!(stamps, vec![3, 4, 5]);
        assert_eq!(store.latest().timestamp_ms, 5);
    }

    #[test]
    fn limit_returns_the_most_recent_samples_oldest_first() {
        let mut store = TelemetryStore::new(stats(1), 10);
        for ts in 2..=6 {
            store.push(stats(ts));
        }
        let stamps: Vec<u64> = store.history(Some(2)).iter().map(|s| s.timestamp_ms).collect();
        assert_eq!(stamps, vec![5, 6]);
        assert_eq!(store.history(Some(100)).len(), 6);
        assert!(store.history(Some(0)).is_empty());
    }
}
