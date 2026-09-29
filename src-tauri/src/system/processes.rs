use std::thread;

use sysinfo::{Pid, ProcessRefreshKind, ProcessesToUpdate, System, UpdateKind, Users};

use super::models::ProcessInfo;

const MAX_COMMAND_LINE_CHARS: usize = 512;

/// Owns the `System` that process commands refresh. It is kept between calls
/// because per-process CPU usage is the change since the previous refresh.
pub struct ProcessMonitor {
    sys: System,
    users: Users,
    cores: usize,
}

impl ProcessMonitor {
    pub fn new() -> Self {
        Self {
            sys: System::new(),
            users: Users::new_with_refreshed_list(),
            cores: thread::available_parallelism().map_or(1, |n| n.get()),
        }
    }

    pub fn collect(&mut self) -> Vec<ProcessInfo> {
        self.sys.refresh_processes_specifics(
            ProcessesToUpdate::All,
            true,
            ProcessRefreshKind::nothing()
                .with_cpu()
                .with_memory()
                .with_user(UpdateKind::OnlyIfNotSet)
                .with_exe(UpdateKind::OnlyIfNotSet)
                .with_cmd(UpdateKind::OnlyIfNotSet),
        );

        self.sys
            .processes()
            .iter()
            // PID 0 is the Windows "System Idle Process". Its CPU figure is
            // idle time, which reads as a busy process and misleads.
            .filter(|(pid, _)| **pid != Pid::from_u32(0))
            .map(|(pid, p)| ProcessInfo {
                pid: pid.as_u32(),
                name: p.name().to_string_lossy().into_owned(),
                parent_pid: p.parent().map(|pp| pp.as_u32()),
                cpu_percent: normalize_cpu(p.cpu_usage(), self.cores),
                memory_bytes: p.memory(),
                exe_path: p.exe().map(|e| e.to_string_lossy().into_owned()),
                user: p
                    .user_id()
                    .and_then(|uid| self.users.get_user_by_id(uid))
                    .map(|u| u.name().to_string()),
                start_time: p.start_time(),
                command_line: join_command_line(p.cmd()),
                signature: None,
            })
            .collect()
    }
}

/// sysinfo reports usage per core (a process on 4 busy cores reads 400).
/// Divide by core count so the figure is a share of the whole machine.
fn normalize_cpu(raw: f32, cores: usize) -> f32 {
    (raw / cores.max(1) as f32).clamp(0.0, 100.0)
}

fn join_command_line(args: &[std::ffi::OsString]) -> Option<String> {
    if args.is_empty() {
        return None;
    }
    let joined = args
        .iter()
        .map(|a| a.to_string_lossy())
        .collect::<Vec<_>>()
        .join(" ");
    Some(truncate_chars(&joined, MAX_COMMAND_LINE_CHARS))
}

fn truncate_chars(s: &str, max: usize) -> String {
    if s.chars().count() <= max {
        return s.to_string();
    }
    let mut out: String = s.chars().take(max).collect();
    out.push('…');
    out
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::ffi::OsString;

    #[test]
    fn cpu_is_scaled_to_share_of_machine() {
        assert_eq!(normalize_cpu(200.0, 4), 50.0);
        assert_eq!(normalize_cpu(0.0, 8), 0.0);
    }

    #[test]
    fn cpu_is_clamped_and_survives_zero_cores() {
        assert_eq!(normalize_cpu(900.0, 4), 100.0);
        assert_eq!(normalize_cpu(50.0, 0), 50.0);
    }

    #[test]
    fn empty_command_line_is_none() {
        assert_eq!(join_command_line(&[]), None);
    }

    #[test]
    fn command_line_is_joined_and_truncated_on_char_boundaries() {
        let args = vec![OsString::from("app.exe"), OsString::from("--flag")];
        assert_eq!(join_command_line(&args).as_deref(), Some("app.exe --flag"));

        let long = vec![OsString::from("é".repeat(600))];
        let out = join_command_line(&long).unwrap();
        assert_eq!(out.chars().count(), MAX_COMMAND_LINE_CHARS + 1);
        assert!(out.ends_with('…'));
    }

    #[test]
    fn live_process_list_contains_this_process() {
        let mut monitor = ProcessMonitor::new();
        let me = std::process::id();
        let list = monitor.collect();
        assert!(list.iter().any(|p| p.pid == me));
        assert!(list.iter().all(|p| p.pid != 0));
    }
}
