pub mod history;
pub mod models;
pub mod processes;
pub mod signature;

use std::sync::{Arc, Mutex, MutexGuard};
use std::thread;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use history::{TelemetryStore, HISTORY_CAPACITY};
use models::SystemStats;
use sysinfo::{Disks, System, MINIMUM_CPU_UPDATE_INTERVAL};

const SAMPLE_INTERVAL: Duration = Duration::from_secs(1);

pub type SharedStore = Arc<Mutex<TelemetryStore>>;

/// A poisoned lock only means another thread panicked mid-update. Telemetry is
/// safe to keep reading, so recover the data instead of crashing every command.
pub fn lock<T>(mutex: &Mutex<T>) -> MutexGuard<'_, T> {
    mutex.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

pub(crate) fn now_ms() -> u64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as u64)
        .unwrap_or(0)
}

/// Sums fixed disks as `(used, total)`. Removable media is left out so an
/// inserted USB stick does not change the machine's disk usage.
fn aggregate_disks(disks: &[(u64, u64, bool)]) -> (u64, u64) {
    disks
        .iter()
        .filter(|(_, _, removable)| !removable)
        .fold((0, 0), |(used, total), (free, size, _)| {
            (used + size.saturating_sub(*free), total + size)
        })
}

/// CPU usage is a delta between two refreshes, so the `System` handed in must
/// have been refreshed at least once before.
pub fn collect_stats(sys: &mut System, disks: &mut Disks) -> SystemStats {
    sys.refresh_cpu_usage();
    sys.refresh_memory();
    disks.refresh(true);

    let disk_rows: Vec<(u64, u64, bool)> = disks
        .iter()
        .map(|d| (d.available_space(), d.total_space(), d.is_removable()))
        .collect();
    let (disk_used, disk_total) = aggregate_disks(&disk_rows);

    SystemStats {
        timestamp_ms: now_ms(),
        cpu_usage_percent: sys.global_cpu_usage(),
        memory_used_bytes: sys.used_memory(),
        memory_total_bytes: sys.total_memory(),
        disk_used_bytes: disk_used,
        disk_total_bytes: disk_total,
        uptime_seconds: System::uptime(),
        hostname: System::host_name().unwrap_or_else(|| "unknown".to_string()),
        os_name: System::name().unwrap_or_else(|| "Windows".to_string()),
        os_version: System::os_version().unwrap_or_else(|| "unknown".to_string()),
    }
}

/// Takes the first reading (so commands never see an empty store), then keeps
/// sampling on a background thread.
pub fn start_sampler() -> SharedStore {
    let mut sys = System::new();
    let mut disks = Disks::new_with_refreshed_list();

    sys.refresh_cpu_usage();
    thread::sleep(MINIMUM_CPU_UPDATE_INTERVAL);
    let store = Arc::new(Mutex::new(TelemetryStore::new(
        collect_stats(&mut sys, &mut disks),
        HISTORY_CAPACITY,
    )));

    let shared = Arc::clone(&store);
    thread::spawn(move || loop {
        thread::sleep(SAMPLE_INTERVAL);
        let stats = collect_stats(&mut sys, &mut disks);
        lock(&shared).push(stats);
    });

    store
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn disks_sum_used_and_total() {
        // (free, size, removable)
        let (used, total) = aggregate_disks(&[(40, 100, false), (10, 50, false)]);
        assert_eq!((used, total), (100, 150));
    }

    #[test]
    fn removable_disks_are_ignored() {
        let (used, total) = aggregate_disks(&[(40, 100, false), (0, 999, true)]);
        assert_eq!((used, total), (60, 100));
    }

    #[test]
    fn free_space_larger_than_size_does_not_underflow() {
        let (used, total) = aggregate_disks(&[(200, 100, false)]);
        assert_eq!((used, total), (0, 100));
    }

    #[test]
    fn live_reading_is_plausible() {
        let mut sys = System::new();
        let mut disks = Disks::new_with_refreshed_list();
        sys.refresh_cpu_usage();
        thread::sleep(MINIMUM_CPU_UPDATE_INTERVAL);
        let stats = collect_stats(&mut sys, &mut disks);

        assert!(stats.memory_total_bytes > 0);
        assert!(stats.memory_used_bytes <= stats.memory_total_bytes);
        assert!((0.0..=100.0).contains(&stats.cpu_usage_percent));
        assert!(stats.timestamp_ms > 0);
    }
}
