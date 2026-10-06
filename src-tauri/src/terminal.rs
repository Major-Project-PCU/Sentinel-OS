//! Controlled terminal (Phase 14).
//!
//! This is not a shell. The frontend can only send the id of a command from the
//! fixed list below. The program path and arguments are written here, never
//! taken from the user, and nothing is run through `cmd.exe` or PowerShell, so
//! there is nothing to inject into. Sensitive commands need an explicit
//! confirmation, and every run is written to the audit log.

use std::io::Read;
use std::path::PathBuf;
use std::process::{Command, Stdio};
use std::time::{Duration, Instant};

use serde::Serialize;

use crate::error::AppError;

const TIMEOUT: Duration = Duration::from_secs(25);
const MAX_OUTPUT_BYTES: usize = 256 * 1024;

pub struct Spec {
    pub id: &'static str,
    pub title: &'static str,
    pub description: &'static str,
    /// File name inside the Windows System32 folder.
    exe: &'static str,
    args: &'static [&'static str],
    /// Shows hardware addresses, network layout or other details about this
    /// computer that are worth a second thought before sharing.
    pub sensitive: bool,
}

pub const COMMANDS: &[Spec] = &[
    Spec { id: "whoami", title: "Current user", description: "Shows the account SentinelOS is running as.", exe: "whoami.exe", args: &[], sensitive: false },
    Spec { id: "whoami-groups", title: "User groups", description: "Shows the security groups of the current account.", exe: "whoami.exe", args: &["/groups"], sensitive: true },
    Spec { id: "hostname", title: "Computer name", description: "Shows this computer's name.", exe: "hostname.exe", args: &[], sensitive: false },
    Spec { id: "tasklist", title: "Running programs", description: "Lists running processes.", exe: "tasklist.exe", args: &[], sensitive: false },
    Spec { id: "netstat", title: "Network connections", description: "Lists connections and listening ports with their process ids.", exe: "netstat.exe", args: &["-ano"], sensitive: true },
    Spec { id: "ipconfig", title: "Network adapters", description: "Shows adapters, IP addresses and DNS servers.", exe: "ipconfig.exe", args: &["/all"], sensitive: true },
    Spec { id: "arp", title: "Nearby devices", description: "Shows the devices this computer has recently talked to on the local network.", exe: "arp.exe", args: &["-a"], sensitive: true },
    Spec { id: "route", title: "Routing table", description: "Shows how network traffic is routed.", exe: "route.exe", args: &["print"], sensitive: true },
    Spec { id: "systeminfo", title: "System information", description: "Shows the OS build, hardware and installed updates. Takes several seconds.", exe: "systeminfo.exe", args: &[], sensitive: true },
];

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct CommandInfo {
    pub id: &'static str,
    pub title: &'static str,
    pub description: &'static str,
    /// The exact command line, shown before it runs.
    pub command_line: String,
    pub sensitive: bool,
}

#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CommandResult {
    pub id: &'static str,
    pub command_line: String,
    pub output: String,
    pub exit_code: Option<i32>,
    pub duration_ms: u64,
    pub truncated: bool,
    pub timed_out: bool,
}

fn find(id: &str) -> Option<&'static Spec> {
    COMMANDS.iter().find(|c| c.id == id)
}

fn command_line(spec: &Spec) -> String {
    std::iter::once(spec.exe.trim_end_matches(".exe"))
        .chain(spec.args.iter().copied())
        .collect::<Vec<_>>()
        .join(" ")
}

pub fn list() -> Vec<CommandInfo> {
    COMMANDS
        .iter()
        .map(|c| CommandInfo {
            id: c.id,
            title: c.title,
            description: c.description,
            command_line: command_line(c),
            sensitive: c.sensitive,
        })
        .collect()
}

/// The command's display line and sensitivity, for the audit log and for the
/// confirmation check, before anything runs.
pub fn describe(id: &str) -> Result<(&'static Spec, String), AppError> {
    find(id)
        .map(|s| (s, command_line(s)))
        .ok_or_else(|| AppError::new("command_not_allowed", "That command is not on the list of allowed commands."))
}

/// System32 under the real Windows folder, never found through PATH.
fn system32() -> PathBuf {
    let root = std::env::var_os("SystemRoot")
        .filter(|v| !v.is_empty())
        .unwrap_or_else(|| "C:\\Windows".into());
    PathBuf::from(root).join("System32")
}

pub fn run(id: &str, confirmed: bool) -> Result<CommandResult, AppError> {
    let (spec, line) = describe(id)?;
    if spec.sensitive && !confirmed {
        return Err(AppError::new(
            "confirmation_required",
            "This command shows details about your network or system. Confirm to run it.",
        ));
    }
    execute(&system32().join(spec.exe), spec.args, spec.id, line)
}

fn execute(
    program: &std::path::Path,
    args: &[&str],
    id: &'static str,
    line: String,
) -> Result<CommandResult, AppError> {
    let mut cmd = Command::new(program);
    cmd.args(args)
        .stdin(Stdio::null())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped());
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        // No console window flashing on screen.
        cmd.creation_flags(0x0800_0000);
    }
    let started = Instant::now();
    let mut child = cmd.spawn().map_err(|e| {
        eprintln!("terminal: could not start {}: {e}", program.display());
        AppError::new("command_failed", "That command could not be started on this computer.")
    })?;

    // Each pipe is drained on its own thread, so a chatty command can never
    // fill a pipe and hang. Reading stops at the cap; the rest is discarded.
    let drain = |mut pipe: Box<dyn Read + Send>| {
        std::thread::spawn(move || {
            let mut kept = Vec::new();
            let mut buf = [0u8; 8192];
            let mut truncated = false;
            loop {
                match pipe.read(&mut buf) {
                    Ok(0) | Err(_) => break,
                    Ok(n) => {
                        let room = MAX_OUTPUT_BYTES.saturating_sub(kept.len());
                        if n > room {
                            truncated = true;
                        }
                        kept.extend_from_slice(&buf[..n.min(room)]);
                    }
                }
            }
            (kept, truncated)
        })
    };
    let out_reader = child.stdout.take().map(|p| drain(Box::new(p)));
    let err_reader = child.stderr.take().map(|p| drain(Box::new(p)));

    let mut timed_out = false;
    let status = loop {
        match child.try_wait() {
            Ok(Some(status)) => break Some(status),
            Ok(None) if started.elapsed() >= TIMEOUT => {
                timed_out = true;
                let _ = child.kill();
                break child.wait().ok();
            }
            Ok(None) => std::thread::sleep(Duration::from_millis(25)),
            Err(_) => break None,
        }
    };

    let (mut output, mut truncated) = out_reader
        .and_then(|h| h.join().ok())
        .map(|(b, t)| (String::from_utf8_lossy(&b).into_owned(), t))
        .unwrap_or_default();
    if let Some((bytes, t)) = err_reader.and_then(|h| h.join().ok()) {
        let text = String::from_utf8_lossy(&bytes);
        if !text.trim().is_empty() {
            if !output.is_empty() && !output.ends_with('\n') {
                output.push('\n');
            }
            output.push_str(&text);
        }
        truncated |= t;
    }

    Ok(CommandResult {
        id,
        command_line: line,
        output,
        exit_code: status.and_then(|s| s.code()),
        duration_ms: started.elapsed().as_millis() as u64,
        truncated,
        timed_out,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn ids_are_unique_and_every_program_is_a_bare_file_name() {
        let mut ids: Vec<&str> = COMMANDS.iter().map(|c| c.id).collect();
        ids.sort_unstable();
        ids.dedup();
        assert_eq!(ids.len(), COMMANDS.len());
        for c in COMMANDS {
            assert!(!c.exe.contains(['\\', '/', ':']), "{} must be a bare file name", c.exe);
            assert!(c.exe.ends_with(".exe"));
        }
    }

    #[test]
    fn unknown_ids_are_refused_before_anything_runs() {
        for bad in ["", "cmd", "whoami & calc", "../whoami", "powershell"] {
            assert_eq!(run(bad, true).unwrap_err().code, "command_not_allowed");
        }
    }

    #[test]
    fn sensitive_commands_need_confirmation() {
        assert_eq!(run("ipconfig", false).unwrap_err().code, "confirmation_required");
        assert_eq!(run("systeminfo", false).unwrap_err().code, "confirmation_required");
    }

    #[test]
    fn the_command_line_shown_matches_what_runs() {
        let info = list();
        assert_eq!(info.iter().find(|c| c.id == "ipconfig").unwrap().command_line, "ipconfig /all");
        assert_eq!(info.iter().find(|c| c.id == "hostname").unwrap().command_line, "hostname");
    }

    #[cfg(windows)]
    #[test]
    fn a_safe_command_runs_and_returns_output() {
        let result = run("hostname", false).unwrap();
        assert_eq!(result.exit_code, Some(0));
        assert!(!result.output.trim().is_empty());
        assert!(!result.timed_out);
    }

    #[cfg(windows)]
    #[test]
    fn output_is_capped_when_a_command_prints_a_lot() {
        // Not on the allowed list: this exercises `execute` directly with a
        // command that prints a lot, to prove the cap holds and nothing hangs.
        let cmd = system32().join("cmd.exe");
        let r = execute(&cmd, &["/c", "for /L %i in (1,1,60000) do @echo line number %i padding padding padding"], "t", "t".into()).unwrap();
        assert!(r.truncated);
        assert!(r.output.len() <= MAX_OUTPUT_BYTES + 1024);
    }
}
