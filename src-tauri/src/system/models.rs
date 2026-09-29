use serde::Serialize;

use super::signature::SignatureStatus;

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct AppInfo {
    pub name: String,
    pub version: String,
    pub os: String,
    pub arch: String,
}

/// Latest reading plus slow-changing host details.
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct SystemStats {
    pub timestamp_ms: u64,
    pub cpu_usage_percent: f32,
    pub memory_used_bytes: u64,
    pub memory_total_bytes: u64,
    pub disk_used_bytes: u64,
    pub disk_total_bytes: u64,
    pub uptime_seconds: u64,
    pub hostname: String,
    pub os_name: String,
    pub os_version: String,
}

/// One point in the telemetry history. Numbers only, so a long history stays small.
#[derive(Serialize, Clone, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct SystemSample {
    pub timestamp_ms: u64,
    pub cpu_usage_percent: f32,
    pub memory_used_bytes: u64,
    pub memory_total_bytes: u64,
    pub disk_used_bytes: u64,
    pub disk_total_bytes: u64,
}

impl From<&SystemStats> for SystemSample {
    fn from(s: &SystemStats) -> Self {
        Self {
            timestamp_ms: s.timestamp_ms,
            cpu_usage_percent: s.cpu_usage_percent,
            memory_used_bytes: s.memory_used_bytes,
            memory_total_bytes: s.memory_total_bytes,
            disk_used_bytes: s.disk_used_bytes,
            disk_total_bytes: s.disk_total_bytes,
        }
    }
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct ProcessInfo {
    pub pid: u32,
    pub name: String,
    pub parent_pid: Option<u32>,
    /// Share of total CPU capacity (0 to 100), not per-core.
    pub cpu_percent: f32,
    pub memory_bytes: u64,
    /// `None` when Windows denies access to the process.
    pub exe_path: Option<String>,
    pub user: Option<String>,
    /// Unix seconds.
    pub start_time: u64,
    pub command_line: Option<String>,
    /// `None` until the background check has looked at this file.
    pub signature: Option<SignatureStatus>,
}
