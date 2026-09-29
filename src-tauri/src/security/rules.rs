//! Deterministic detection rules. Every rule is a pure function of its input
//! and produces `Indicator`s with a stable id, a weight and a plain-language
//! reason. Nothing here touches the disk, the network or the OS, so every rule
//! can be unit tested with made-up data.
//!
//! A rule firing means "worth a look", never "this is malware".

use std::collections::HashMap;
use std::net::IpAddr;

use crate::network::models::{AddressScope, ConnectionInfo};
use crate::system::models::ProcessInfo;
use crate::system::signature::{is_windows_system_path, SignatureStatus};

use super::models::{EventType, Fact, Finding, Indicator};

const PUBLIC_CONNECTION_LIMIT: usize = 100;
const HIGH_CPU_PERCENT: f32 = 90.0;
const MAX_COMMAND_LINE_WEIGHT: u32 = 50;

pub fn indicator(id: &'static str, weight: u32, description: impl Into<String>) -> Indicator {
    Indicator {
        id,
        weight,
        description: description.into(),
    }
}

// ---------------------------------------------------------------------------
// Paths
// ---------------------------------------------------------------------------

#[derive(Clone, Copy, Debug, PartialEq, Eq)]
pub enum PathZone {
    /// Temporary and throw-away locations. Legitimate installers use them too,
    /// but long-running programs rarely should.
    Temp,
    /// Places files land from downloads and shares.
    UserFolder,
    Normal,
}

/// Lower-cases and uses backslashes so comparisons ignore case and separator.
pub fn normalize(path: &str) -> String {
    path.replace('/', "\\").to_lowercase()
}

/// AppData\Local\Programs is deliberately not a risky zone: many legitimate
/// apps (browsers, editors, chat clients) install there without admin rights.
pub fn path_zone(path: &str) -> PathZone {
    const TEMP: [&str; 3] = ["\\appdata\\local\\temp\\", "\\windows\\temp\\", "\\$recycle.bin\\"];
    const USER: [&str; 3] = ["\\downloads\\", "\\desktop\\", "\\users\\public\\"];
    let p = normalize(path);
    if TEMP.iter().any(|z| p.contains(z)) {
        PathZone::Temp
    } else if USER.iter().any(|z| p.contains(z)) {
        PathZone::UserFolder
    } else {
        PathZone::Normal
    }
}

fn parent_dir(path: &str) -> String {
    let p = path.replace('/', "\\");
    p.rsplit_once('\\').map_or(p.clone(), |(dir, _)| dir.to_string())
}

// ---------------------------------------------------------------------------
// File names
// ---------------------------------------------------------------------------

/// Extensions that Windows will run or that can run code when opened.
pub const LAUNCHABLE_EXTENSIONS: &[&str] = &[
    "exe", "scr", "com", "pif", "bat", "cmd", "ps1", "vbs", "vbe", "js", "jse", "wsf", "wsh", "hta",
    "msi", "jar", "lnk", "cpl",
];

/// Extensions that are expected to contain a Windows program.
const PROGRAM_EXTENSIONS: &[&str] = &[
    "exe", "dll", "scr", "sys", "ocx", "cpl", "com", "efi", "mui", "drv", "ax", "node", "mun",
];

const DOCUMENT_EXTENSIONS: &[&str] = &[
    "pdf", "doc", "docx", "xls", "xlsx", "ppt", "pptx", "txt", "rtf", "csv", "jpg", "jpeg", "png",
    "gif", "mp3", "mp4",
];

const SUSPICIOUS_NAME_WORDS: &[&str] = &["keygen", "crack", "warez", "payload", "backdoor"];

const RIGHT_TO_LEFT_OVERRIDE: char = '\u{202e}';

pub fn extension_of(name: &str) -> Option<String> {
    let (stem, ext) = name.rsplit_once('.')?;
    if stem.is_empty() || ext.is_empty() {
        return None;
    }
    Some(ext.to_lowercase())
}

pub fn is_launchable(extension: Option<&str>) -> bool {
    extension.is_some_and(|e| LAUNCHABLE_EXTENSIONS.contains(&e))
}

/// `report.pdf.exe`: a document-style name hiding a program extension.
pub fn has_double_extension(name: &str) -> bool {
    let lower = name.to_lowercase();
    let parts: Vec<&str> = lower.split('.').collect();
    if parts.len() < 3 {
        return false;
    }
    let last = parts[parts.len() - 1];
    let before = parts[parts.len() - 2];
    LAUNCHABLE_EXTENSIONS.contains(&last) && DOCUMENT_EXTENSIONS.contains(&before)
}

// ---------------------------------------------------------------------------
// Processes
// ---------------------------------------------------------------------------

const OFFICE_PARENTS: &[&str] = &[
    "winword.exe",
    "excel.exe",
    "powerpnt.exe",
    "outlook.exe",
    "onenote.exe",
    "msaccess.exe",
    "mspub.exe",
];

const SCRIPT_CHILDREN: &[&str] = &[
    "cmd.exe",
    "powershell.exe",
    "pwsh.exe",
    "wscript.exe",
    "cscript.exe",
    "mshta.exe",
    "regsvr32.exe",
    "rundll32.exe",
    "certutil.exe",
    "bitsadmin.exe",
];

/// Core Windows programs that malware likes to imitate.
const SYSTEM_PROGRAMS: &[&str] = &[
    "svchost.exe",
    "lsass.exe",
    "csrss.exe",
    "winlogon.exe",
    "services.exe",
    "smss.exe",
    "wininit.exe",
    "spoolsv.exe",
    "explorer.exe",
];

fn is_expected_location(name: &str, path: &str) -> bool {
    let p = normalize(path);
    if name == "explorer.exe" {
        return p.ends_with("\\windows\\explorer.exe");
    }
    p.ends_with(&format!("\\windows\\system32\\{name}"))
        || p.ends_with(&format!("\\windows\\syswow64\\{name}"))
}

struct CommandPattern {
    id: &'static str,
    /// Every fragment must appear in the lower-cased command line.
    all: &'static [&'static str],
    weight: u32,
    description: &'static str,
}

const COMMAND_PATTERNS: &[CommandPattern] = &[
    CommandPattern {
        id: "process.cmdline.encoded_command",
        all: &["-encodedcommand"],
        weight: 25,
        description: "Runs an encoded command, which hides what the script does.",
    },
    CommandPattern {
        id: "process.cmdline.encoded_command_short",
        all: &["powershell", " -enc "],
        weight: 25,
        description: "Runs an encoded PowerShell command, which hides what the script does.",
    },
    CommandPattern {
        id: "process.cmdline.hidden_window",
        all: &["powershell", "-w", "hidden"],
        weight: 15,
        description: "Runs PowerShell with a hidden window.",
    },
    CommandPattern {
        id: "process.cmdline.download_string",
        all: &["downloadstring"],
        weight: 25,
        description: "Downloads and reads text from the internet inside a script.",
    },
    CommandPattern {
        id: "process.cmdline.invoke_expression",
        all: &["invoke-expression"],
        weight: 10,
        description: "Runs text as code with Invoke-Expression.",
    },
    CommandPattern {
        id: "process.cmdline.from_base64",
        all: &["frombase64string"],
        weight: 10,
        description: "Decodes Base64 data inside a script.",
    },
    CommandPattern {
        id: "process.cmdline.certutil_download",
        all: &["certutil", "-urlcache"],
        weight: 30,
        description: "Uses certutil to download a file.",
    },
    CommandPattern {
        id: "process.cmdline.bitsadmin_transfer",
        all: &["bitsadmin", "/transfer"],
        weight: 25,
        description: "Uses bitsadmin to transfer a file.",
    },
    CommandPattern {
        id: "process.cmdline.mshta_remote",
        all: &["mshta", "http"],
        weight: 30,
        description: "Runs a remote script through mshta.",
    },
    CommandPattern {
        id: "process.cmdline.regsvr32_remote",
        all: &["regsvr32", "scrobj.dll"],
        weight: 30,
        description: "Loads a script through regsvr32.",
    },
    CommandPattern {
        id: "process.cmdline.rundll32_script",
        all: &["rundll32", "javascript:"],
        weight: 30,
        description: "Runs JavaScript through rundll32.",
    },
];

fn short(text: &str, max: usize) -> String {
    if text.chars().count() <= max {
        text.to_string()
    } else {
        let mut out: String = text.chars().take(max).collect();
        out.push('…');
        out
    }
}

/// `parent` must already be checked to be the real parent (see `analyze_processes`).
pub fn signature_text(status: Option<SignatureStatus>) -> &'static str {
    match status {
        Some(SignatureStatus::Signed) => "Signed, trusted by Windows",
        Some(SignatureStatus::Unsigned) => "No embedded signature",
        Some(SignatureStatus::Untrusted) => "Signature present but not trusted",
        Some(SignatureStatus::Unknown) => "Could not be checked",
        None => "Not checked yet",
    }
}

pub fn analyze_process(p: &ProcessInfo, parent: Option<&ProcessInfo>) -> Option<Finding> {
    let name = p.name.to_lowercase();
    let mut indicators = Vec::new();

    if let Some(path) = &p.exe_path {
        if SYSTEM_PROGRAMS.contains(&name.as_str()) && !is_expected_location(&name, path) {
            indicators.push(indicator(
                "process.system_name_wrong_location",
                40,
                format!(
                    "Uses the name of a Windows system program but runs from {}.",
                    parent_dir(path)
                ),
            ));
        }
        match path_zone(path) {
            PathZone::Temp => indicators.push(indicator(
                "process.temp_location",
                25,
                "Runs from a temporary folder.",
            )),
            PathZone::UserFolder => indicators.push(indicator(
                "process.user_folder_location",
                15,
                "Runs from a Downloads, Desktop or Public folder.",
            )),
            PathZone::Normal => {}
        }
    }

    if let (Some(path), Some(signature)) = (&p.exe_path, p.signature) {
        match signature {
            SignatureStatus::Untrusted => indicators.push(indicator(
                "process.untrusted_signature",
                35,
                "Has a digital signature that Windows does not trust, which can mean the file was altered.",
            )),
            SignatureStatus::Unsigned if !is_windows_system_path(path) => indicators.push(indicator(
                "process.unsigned",
                10,
                "Has no embedded digital signature, so its publisher cannot be confirmed.",
            )),
            _ => {}
        }
    }

    if has_double_extension(&p.name) {
        indicators.push(indicator(
            "process.double_extension",
            30,
            "Has a document-style name with a program extension, which can disguise what it is.",
        ));
    }

    if let Some(cmd) = &p.command_line {
        let lower = cmd.to_lowercase();
        let mut total = 0;
        for pattern in COMMAND_PATTERNS {
            if total >= MAX_COMMAND_LINE_WEIGHT {
                break;
            }
            if pattern.all.iter().all(|fragment| lower.contains(fragment)) {
                total += pattern.weight;
                indicators.push(indicator(pattern.id, pattern.weight, pattern.description));
            }
        }
    }

    if let Some(parent) = parent {
        let parent_name = parent.name.to_lowercase();
        if OFFICE_PARENTS.contains(&parent_name.as_str()) && SCRIPT_CHILDREN.contains(&name.as_str()) {
            indicators.push(indicator(
                "process.office_spawns_shell",
                35,
                format!(
                    "Was launched by {}, a document application that does not normally start {}.",
                    parent.name, p.name
                ),
            ));
        }
    }

    if p.cpu_percent >= HIGH_CPU_PERCENT {
        indicators.push(indicator(
            "process.high_cpu",
            10,
            format!("Is using {:.0}% of the machine's CPU right now.", p.cpu_percent),
        ));
    }

    if indicators.is_empty() {
        return None;
    }

    let mut facts = vec![
        Fact::new("Process", p.name.clone()),
        Fact::new("PID", p.pid.to_string()),
        Fact::new("Path", p.exe_path.clone().unwrap_or_else(|| "Not available".into())),
        Fact::new("User", p.user.clone().unwrap_or_else(|| "Not available".into())),
        Fact::new("CPU", format!("{:.1}%", p.cpu_percent)),
        Fact::new("Signature", signature_text(p.signature)),
    ];
    if let Some(parent) = parent {
        facts.push(Fact::new("Parent", format!("{} (PID {})", parent.name, parent.pid)));
    }
    if let Some(cmd) = &p.command_line {
        facts.push(Fact::new("Command line", short(cmd, 300)));
    }

    Some(Finding {
        fingerprint: format!("proc:{}:{}:{}", p.pid, p.start_time, name),
        event_type: EventType::Process,
        subject: format!("{} (PID {})", p.name, p.pid),
        pid: Some(p.pid),
        indicators,
        facts,
    })
}

pub fn analyze_processes(processes: &[ProcessInfo]) -> Vec<Finding> {
    let by_pid: HashMap<u32, &ProcessInfo> = processes.iter().map(|p| (p.pid, p)).collect();

    processes
        .iter()
        .filter_map(|p| {
            // Windows reuses PIDs. A real parent started before its child; if
            // not, the recorded parent is gone and the PID belongs to someone else.
            let parent = p
                .parent_pid
                .and_then(|pp| by_pid.get(&pp).copied())
                .filter(|pp| pp.start_time > 0 && p.start_time > 0 && pp.start_time <= p.start_time);
            analyze_process(p, parent)
        })
        .collect()
}

// ---------------------------------------------------------------------------
// Network
// ---------------------------------------------------------------------------

/// Ports often used by remote-access tools and command channels. Plenty of
/// legitimate software uses some of them, which is why this alone is only LOW.
const SUSPICIOUS_PORTS: &[u16] = &[1337, 4444, 6666, 6667, 9001, 9050, 12345, 31337, 54321];

fn is_outbound(c: &ConnectionInfo) -> bool {
    matches!(c.state.as_deref(), Some("ESTABLISHED") | Some("SYN_SENT"))
        && c.remote_scope == Some(AddressScope::Public)
}

fn is_listening_beyond_loopback(c: &ConnectionInfo) -> bool {
    c.state.as_deref() == Some("LISTEN")
        && c.local_address.parse::<IpAddr>().is_ok_and(|ip| !ip.is_loopback())
}

pub fn analyze_connections(connections: &[ConnectionInfo], processes: &[ProcessInfo]) -> Vec<Finding> {
    let by_pid: HashMap<u32, &ProcessInfo> = processes.iter().map(|p| (p.pid, p)).collect();
    let mut findings = Vec::new();
    let mut public_counts: HashMap<u32, usize> = HashMap::new();

    for c in connections {
        let process = c.pid.and_then(|pid| by_pid.get(&pid).copied());
        let zone = process
            .and_then(|p| p.exe_path.as_deref())
            .map_or(PathZone::Normal, path_zone);
        let process_name = c.process_name.clone().unwrap_or_else(|| "Unknown process".into());
        let mut indicators = Vec::new();

        if is_outbound(c) {
            if let Some(pid) = c.pid {
                *public_counts.entry(pid).or_default() += 1;
            }
            if let Some(port) = c.remote_port.filter(|p| SUSPICIOUS_PORTS.contains(p)) {
                indicators.push(indicator(
                    "network.suspicious_port",
                    25,
                    format!(
                        "Connects to port {port}, which remote-access tools commonly use but legitimate software sometimes does too."
                    ),
                ));
            }
            match zone {
                PathZone::Temp => indicators.push(indicator(
                    "network.temp_process_outbound",
                    30,
                    "Runs from a temporary folder and has a connection to the internet.",
                )),
                PathZone::UserFolder => indicators.push(indicator(
                    "network.user_folder_process_outbound",
                    15,
                    "Runs from a Downloads, Desktop or Public folder and has a connection to the internet.",
                )),
                PathZone::Normal => {}
            }
        } else if is_listening_beyond_loopback(c) {
            match zone {
                PathZone::Temp => indicators.push(indicator(
                    "network.temp_process_listening",
                    25,
                    "Runs from a temporary folder and is listening for incoming connections.",
                )),
                PathZone::UserFolder => indicators.push(indicator(
                    "network.user_folder_process_listening",
                    15,
                    "Runs from a Downloads, Desktop or Public folder and is listening for incoming connections.",
                )),
                PathZone::Normal => {}
            }
        }

        if indicators.is_empty() {
            continue;
        }

        let remote = c
            .remote_address
            .as_deref()
            .map(|a| format!("{a}:{}", c.remote_port.unwrap_or(0)));
        let (fingerprint, subject) = match &remote {
            Some(r) => (
                format!("net:{}:{r}", c.pid.unwrap_or(0)),
                format!("{process_name} to {r}"),
            ),
            None => (
                format!("net-listen:{}:{}", c.pid.unwrap_or(0), c.local_port),
                format!("{process_name} listening on port {}", c.local_port),
            ),
        };

        let mut facts = vec![
            Fact::new("Process", process_name.clone()),
            Fact::new("PID", c.pid.map_or("Unknown".into(), |p| p.to_string())),
            Fact::new("Protocol", c.protocol),
            Fact::new("Local address", format!("{}:{}", c.local_address, c.local_port)),
            Fact::new("State", c.state.clone().unwrap_or_else(|| "n/a".into())),
        ];
        if let Some(r) = &remote {
            facts.push(Fact::new("Remote address", r.clone()));
        }
        if let Some(path) = process.and_then(|p| p.exe_path.clone()) {
            facts.push(Fact::new("Process path", path));
        }

        findings.push(Finding {
            fingerprint,
            event_type: EventType::Network,
            subject,
            pid: c.pid,
            indicators,
            facts,
        });
    }

    for (pid, count) in public_counts {
        if count > PUBLIC_CONNECTION_LIMIT {
            let name = by_pid.get(&pid).map_or("Unknown process".to_string(), |p| p.name.clone());
            findings.push(Finding {
                fingerprint: format!("net-many:{pid}"),
                event_type: EventType::Network,
                subject: format!("{name} (PID {pid})"),
                pid: Some(pid),
                indicators: vec![indicator(
                    "network.many_connections",
                    15,
                    format!("Has {count} open connections to the internet."),
                )],
                facts: vec![
                    Fact::new("Process", name),
                    Fact::new("PID", pid.to_string()),
                    Fact::new("Internet connections", count.to_string()),
                ],
            });
        }
    }

    findings
}

// ---------------------------------------------------------------------------
// Files
// ---------------------------------------------------------------------------

/// Everything the file rules need. The scanner gathers these; the rules never
/// open the file themselves.
#[derive(Clone, Debug)]
pub struct FileFacts {
    pub path: String,
    pub name: String,
    pub size: u64,
    /// Starts with the "MZ" marker of a Windows program.
    pub is_program: bool,
    pub hidden: bool,
    pub sha256: Option<String>,
    pub modified_ms: Option<u64>,
    pub created_ms: Option<u64>,
    /// Checked only for Windows programs.
    pub signature: Option<SignatureStatus>,
}

pub fn analyze_file(f: &FileFacts) -> Option<Finding> {
    let extension = extension_of(&f.name);
    let ext = extension.as_deref();
    let launchable = is_launchable(ext);
    let lower_name = f.name.to_lowercase();
    let mut indicators = Vec::new();

    if has_double_extension(&f.name) {
        indicators.push(indicator(
            "file.double_extension",
            40,
            "Has a document-style name with a program extension, which can disguise what it is.",
        ));
    }

    if f.name.contains(RIGHT_TO_LEFT_OVERRIDE) {
        indicators.push(indicator(
            "file.right_to_left_override",
            40,
            "Contains a right-to-left override character that can disguise its real extension.",
        ));
    }

    if f.is_program && !ext.is_some_and(|e| PROGRAM_EXTENSIONS.contains(&e)) {
        indicators.push(indicator(
            "file.program_disguised",
            35,
            match ext {
                Some(e) => format!("Contains a Windows program but has a .{e} extension."),
                None => "Contains a Windows program but has no extension.".to_string(),
            },
        ));
    }

    if launchable {
        match path_zone(&f.path) {
            PathZone::Temp => indicators.push(indicator(
                "file.executable_in_temp",
                20,
                "Is a program or script stored in a temporary folder.",
            )),
            PathZone::UserFolder => indicators.push(indicator(
                "file.executable_in_user_folder",
                10,
                "Is a program or script stored in a Downloads, Desktop or Public folder.",
            )),
            PathZone::Normal => {}
        }
        if f.hidden {
            indicators.push(indicator(
                "file.hidden_executable",
                15,
                "Is a program or script with the hidden attribute set.",
            ));
        }
    }

    if f.is_program {
        match f.signature {
            Some(SignatureStatus::Untrusted) => indicators.push(indicator(
                "file.untrusted_signature",
                35,
                "Has a digital signature that Windows does not trust, which can mean the file was altered.",
            )),
            Some(SignatureStatus::Unsigned) if !is_windows_system_path(&f.path) => indicators.push(indicator(
                "file.unsigned_program",
                10,
                "Is a Windows program with no embedded digital signature, so its publisher cannot be confirmed.",
            )),
            _ => {}
        }
    }

    if let Some(word) = SUSPICIOUS_NAME_WORDS.iter().find(|w| lower_name.contains(**w)) {
        indicators.push(indicator(
            "file.suspicious_name",
            10,
            format!("Has \"{word}\" in its name, a word often used by pirated-software bundles."),
        ));
    }

    if indicators.is_empty() {
        return None;
    }

    let mut facts = vec![
        Fact::new("File", f.name.clone()),
        Fact::new("Path", f.path.clone()),
        Fact::new("Size", format!("{} bytes", f.size)),
        Fact::new(
            "Looks like",
            if f.is_program { "Windows program" } else { "Not a Windows program" },
        ),
    ];
    if f.is_program {
        facts.push(Fact::new("Signature", signature_text(f.signature)));
    }
    if let Some(hash) = &f.sha256 {
        facts.push(Fact::new("SHA-256", hash.clone()));
    }

    let identity = f.sha256.clone().unwrap_or_else(|| f.size.to_string());
    Some(Finding {
        fingerprint: format!("file:{}:{identity}", normalize(&f.path)),
        event_type: EventType::File,
        subject: f.name.clone(),
        pid: None,
        indicators,
        facts,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    fn proc(pid: u32, name: &str) -> ProcessInfo {
        ProcessInfo {
            pid,
            name: name.to_string(),
            parent_pid: None,
            cpu_percent: 0.0,
            memory_bytes: 0,
            exe_path: None,
            user: None,
            start_time: 1000,
            command_line: None,
            signature: None,
        }
    }

    fn ids(f: &Finding) -> Vec<&'static str> {
        f.indicators.iter().map(|i| i.id).collect()
    }

    fn conn(pid: u32, state: &str, remote: &str, port: u16) -> ConnectionInfo {
        ConnectionInfo {
            id: format!("{pid}{remote}{port}"),
            protocol: "TCP",
            local_address: "192.168.1.5".into(),
            local_port: 50000,
            remote_address: Some(remote.into()),
            remote_port: Some(port),
            remote_scope: Some(AddressScope::Public),
            state: Some(state.into()),
            pid: Some(pid),
            process_name: Some("app.exe".into()),
        }
    }

    // --- paths -----------------------------------------------------------

    #[test]
    fn path_zones_ignore_case_and_separators() {
        assert_eq!(path_zone("C:\\Users\\Me\\AppData\\Local\\Temp\\x.exe"), PathZone::Temp);
        assert_eq!(path_zone("c:/users/me/appdata/local/temp/x.exe"), PathZone::Temp);
        assert_eq!(path_zone("C:\\Windows\\Temp\\x.exe"), PathZone::Temp);
        assert_eq!(path_zone("C:\\Users\\Me\\Downloads\\setup.exe"), PathZone::UserFolder);
        assert_eq!(path_zone("C:\\Users\\Me\\OneDrive\\Desktop\\a.exe"), PathZone::UserFolder);
        assert_eq!(path_zone("C:\\Program Files\\App\\app.exe"), PathZone::Normal);
    }

    #[test]
    fn per_user_program_installs_are_not_a_risky_zone() {
        assert_eq!(
            path_zone("C:\\Users\\Me\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe"),
            PathZone::Normal
        );
    }

    #[test]
    fn extensions_and_double_extensions() {
        assert_eq!(extension_of("a.TXT").as_deref(), Some("txt"));
        assert_eq!(extension_of("noext"), None);
        assert_eq!(extension_of(".gitignore"), None);
        assert!(has_double_extension("Invoice.PDF.exe"));
        assert!(has_double_extension("photo.jpg.scr"));
        assert!(!has_double_extension("setup.exe"));
        assert!(!has_double_extension("archive.tar.gz"));
        assert!(!has_double_extension("notes.txt"));
    }

    // --- processes -------------------------------------------------------

    #[test]
    fn ordinary_process_raises_nothing() {
        let mut p = proc(10, "chrome.exe");
        p.exe_path = Some("C:\\Program Files\\Google\\Chrome\\chrome.exe".into());
        assert!(analyze_process(&p, None).is_none());
    }

    #[test]
    fn temp_location_is_flagged() {
        let mut p = proc(10, "x.exe");
        p.exe_path = Some("C:\\Users\\Me\\AppData\\Local\\Temp\\x.exe".into());
        assert_eq!(ids(&analyze_process(&p, None).unwrap()), vec!["process.temp_location"]);
    }

    #[test]
    fn system_name_outside_system32_is_flagged() {
        let mut p = proc(10, "svchost.exe");
        p.exe_path = Some("C:\\Users\\Me\\svchost.exe".into());
        let f = analyze_process(&p, None).unwrap();
        assert!(ids(&f).contains(&"process.system_name_wrong_location"));
        assert!(f.indicators[0].description.contains("C:\\Users\\Me"));
    }

    #[test]
    fn genuine_system_programs_are_not_flagged() {
        let mut p = proc(10, "svchost.exe");
        p.exe_path = Some("C:\\Windows\\System32\\svchost.exe".into());
        assert!(analyze_process(&p, None).is_none());
        let mut e = proc(11, "explorer.exe");
        e.exe_path = Some("C:\\Windows\\explorer.exe".into());
        assert!(analyze_process(&e, None).is_none());
        let mut w = proc(12, "svchost.exe");
        w.exe_path = Some("C:\\Windows\\SysWOW64\\svchost.exe".into());
        assert!(analyze_process(&w, None).is_none());
    }

    #[test]
    fn unknown_path_is_not_treated_as_wrong_location() {
        let p = proc(10, "svchost.exe");
        assert!(analyze_process(&p, None).is_none());
    }

    #[test]
    fn encoded_powershell_is_flagged_and_capped() {
        let mut p = proc(10, "powershell.exe");
        p.command_line = Some(
            "powershell.exe -nop -w hidden -encodedcommand ZQBjAGgAbw downloadstring frombase64string"
                .into(),
        );
        let f = analyze_process(&p, None).unwrap();
        assert!(ids(&f).contains(&"process.cmdline.encoded_command"));
        let cmd_weight: u32 = f
            .indicators
            .iter()
            .filter(|i| i.id.starts_with("process.cmdline."))
            .map(|i| i.weight)
            .sum();
        assert!(cmd_weight >= MAX_COMMAND_LINE_WEIGHT);
        assert!(cmd_weight < MAX_COMMAND_LINE_WEIGHT + 30);
    }

    #[test]
    fn weak_script_signals_stay_quiet_alone_but_count_together() {
        use super::super::scoring::{score, severity_for};
        // Many legitimate admin tools and wrappers use Invoke-Expression.
        let mut p = proc(10, "powershell.exe");
        p.command_line = Some("powershell.exe -Command Invoke-Expression $x".into());
        let alone = analyze_process(&p, None).unwrap();
        assert!(severity_for(score(&alone.indicators)).is_none());

        p.command_line = Some("powershell.exe -w hidden -Command Invoke-Expression $x".into());
        let together = analyze_process(&p, None).unwrap();
        assert!(severity_for(score(&together.indicators)).is_some());
    }

    #[test]
    fn plain_powershell_is_not_flagged() {
        let mut p = proc(10, "powershell.exe");
        p.command_line = Some("powershell.exe -File C:\\scripts\\backup.ps1".into());
        assert!(analyze_process(&p, None).is_none());
    }

    #[test]
    fn office_spawning_a_shell_is_flagged() {
        let parent = proc(1, "WINWORD.EXE");
        let child = proc(2, "cmd.exe");
        let f = analyze_process(&child, Some(&parent)).unwrap();
        assert_eq!(ids(&f), vec!["process.office_spawns_shell"]);
        assert!(f.facts.iter().any(|x| x.label == "Parent"));
    }

    #[test]
    fn office_spawning_something_ordinary_is_not_flagged() {
        let parent = proc(1, "WINWORD.EXE");
        let child = proc(2, "splwow64.exe");
        assert!(analyze_process(&child, Some(&parent)).is_none());
    }

    #[test]
    fn a_reused_parent_pid_is_not_trusted() {
        let mut word = proc(1, "WINWORD.EXE");
        word.start_time = 5000;
        let mut child = proc(2, "cmd.exe");
        child.parent_pid = Some(1);
        child.start_time = 1000; // started before the "parent": PID was reused
        assert!(analyze_processes(&[word.clone(), child.clone()]).is_empty());

        child.start_time = 6000;
        assert_eq!(analyze_processes(&[word, child]).len(), 1);
    }

    #[test]
    fn high_cpu_alone_is_a_weak_signal() {
        let mut p = proc(10, "busy.exe");
        p.cpu_percent = 95.0;
        let f = analyze_process(&p, None).unwrap();
        assert_eq!(super::super::scoring::score(&f.indicators), 10);
        assert!(super::super::scoring::severity_for(10).is_none());
    }

    #[test]
    fn fingerprint_includes_start_time() {
        let mut a = proc(10, "x.exe");
        a.exe_path = Some("C:\\Windows\\Temp\\x.exe".into());
        let mut b = a.clone();
        b.start_time = 2000;
        assert_ne!(
            analyze_process(&a, None).unwrap().fingerprint,
            analyze_process(&b, None).unwrap().fingerprint
        );
    }

    #[test]
    fn untrusted_signature_is_serious_on_its_own() {
        let mut p = proc(10, "tool.exe");
        p.exe_path = Some("C:\\Program Files\\Tool\\tool.exe".into());
        p.signature = Some(SignatureStatus::Untrusted);
        let f = analyze_process(&p, None).unwrap();
        assert_eq!(ids(&f), vec!["process.untrusted_signature"]);
        assert!(super::super::scoring::severity_for(35).is_some());
    }

    #[test]
    fn unsigned_alone_is_below_the_report_threshold() {
        let mut p = proc(10, "tool.exe");
        p.exe_path = Some("C:\\Program Files\\Tool\\tool.exe".into());
        p.signature = Some(SignatureStatus::Unsigned);
        let f = analyze_process(&p, None).unwrap();
        assert_eq!(super::super::scoring::score(&f.indicators), 10);
        assert!(super::super::scoring::severity_for(10).is_none());
    }

    #[test]
    fn unsigned_in_temp_adds_up() {
        let mut p = proc(10, "x.exe");
        p.exe_path = Some("C:\\Users\\Me\\AppData\\Local\\Temp\\x.exe".into());
        p.signature = Some(SignatureStatus::Unsigned);
        let f = analyze_process(&p, None).unwrap();
        assert_eq!(ids(&f), vec!["process.temp_location", "process.unsigned"]);
        assert_eq!(super::super::scoring::score(&f.indicators), 35);
    }

    #[test]
    fn catalog_signed_windows_files_are_not_called_unsigned() {
        let windir = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".into());
        let mut p = proc(10, "notepad.exe");
        p.exe_path = Some(format!("{windir}\\System32\\notepad.exe"));
        p.signature = Some(SignatureStatus::Unsigned);
        assert!(analyze_process(&p, None).is_none());
    }

    #[test]
    fn process_findings_carry_the_pid() {
        let mut p = proc(42, "x.exe");
        p.exe_path = Some("C:\\Windows\\Temp\\x.exe".into());
        assert_eq!(analyze_process(&p, None).unwrap().pid, Some(42));
    }

    // --- network ---------------------------------------------------------

    #[test]
    fn normal_browser_connection_is_quiet() {
        let mut p = proc(10, "chrome.exe");
        p.exe_path = Some("C:\\Program Files\\Chrome\\chrome.exe".into());
        let c = conn(10, "ESTABLISHED", "142.250.1.1", 443);
        assert!(analyze_connections(&[c], &[p]).is_empty());
    }

    #[test]
    fn suspicious_port_alone_is_low() {
        let c = conn(10, "ESTABLISHED", "8.8.8.8", 4444);
        let f = analyze_connections(&[c], &[proc(10, "app.exe")]);
        assert_eq!(f.len(), 1);
        assert_eq!(ids(&f[0]), vec!["network.suspicious_port"]);
    }

    #[test]
    fn temp_program_reaching_the_internet_on_a_bad_port_stacks_up() {
        let mut p = proc(10, "x.exe");
        p.exe_path = Some("C:\\Users\\Me\\AppData\\Local\\Temp\\x.exe".into());
        let c = conn(10, "ESTABLISHED", "8.8.8.8", 4444);
        let f = analyze_connections(&[c], &[p]);
        assert_eq!(
            ids(&f[0]),
            vec!["network.suspicious_port", "network.temp_process_outbound"]
        );
        assert_eq!(super::super::scoring::score(&f[0].indicators), 55);
    }

    #[test]
    fn private_and_loopback_peers_do_not_count_as_outbound() {
        let mut p = proc(10, "x.exe");
        p.exe_path = Some("C:\\Windows\\Temp\\x.exe".into());
        let mut c = conn(10, "ESTABLISHED", "192.168.1.9", 4444);
        c.remote_scope = Some(AddressScope::Private);
        assert!(analyze_connections(&[c], &[p]).is_empty());
    }

    #[test]
    fn temp_program_listening_beyond_loopback_is_flagged() {
        let mut p = proc(10, "x.exe");
        p.exe_path = Some("C:\\Windows\\Temp\\x.exe".into());
        let mut c = conn(10, "LISTEN", "", 0);
        c.remote_address = None;
        c.remote_port = None;
        c.remote_scope = None;
        c.local_address = "0.0.0.0".into();
        let f = analyze_connections(&[c.clone()], &[p.clone()]);
        assert_eq!(ids(&f[0]), vec!["network.temp_process_listening"]);

        c.local_address = "127.0.0.1".into();
        assert!(analyze_connections(&[c], &[p]).is_empty());
    }

    #[test]
    fn unknown_process_still_gets_port_check_but_no_zone_check() {
        let c = conn(999, "ESTABLISHED", "8.8.8.8", 31337);
        let f = analyze_connections(&[c], &[]);
        assert_eq!(ids(&f[0]), vec!["network.suspicious_port"]);
    }

    #[test]
    fn fingerprint_ignores_the_changing_local_port() {
        let mut a = conn(10, "ESTABLISHED", "8.8.8.8", 4444);
        let mut b = a.clone();
        a.local_port = 50001;
        b.local_port = 50002;
        let fa = analyze_connections(&[a], &[]);
        let fb = analyze_connections(&[b], &[]);
        assert_eq!(fa[0].fingerprint, fb[0].fingerprint);
    }

    #[test]
    fn many_internet_connections_are_counted_per_process() {
        let conns: Vec<ConnectionInfo> = (0..=PUBLIC_CONNECTION_LIMIT)
            .map(|i| {
                let mut c = conn(10, "ESTABLISHED", &format!("8.8.{}.{}", i / 250, i % 250), 443);
                c.local_port = 40000 + i as u16;
                c
            })
            .collect();
        let f = analyze_connections(&conns, &[]);
        assert_eq!(f.len(), 1);
        assert_eq!(ids(&f[0]), vec!["network.many_connections"]);
    }

    // --- files -----------------------------------------------------------

    fn file(path: &str) -> FileFacts {
        let name = path.rsplit('\\').next().unwrap().to_string();
        FileFacts {
            path: path.to_string(),
            name,
            size: 10,
            is_program: false,
            hidden: false,
            sha256: Some("abc".into()),
            modified_ms: None,
            created_ms: None,
            signature: None,
        }
    }

    #[test]
    fn ordinary_file_is_quiet() {
        assert!(analyze_file(&file("C:\\Users\\Me\\Documents\\notes.txt")).is_none());
    }

    #[test]
    fn double_extension_is_flagged() {
        let f = analyze_file(&file("C:\\Users\\Me\\Documents\\invoice.pdf.exe")).unwrap();
        assert!(ids(&f).contains(&"file.double_extension"));
    }

    #[test]
    fn program_hiding_behind_a_picture_extension_is_flagged() {
        let mut facts = file("C:\\Users\\Me\\Pictures\\photo.jpg");
        facts.is_program = true;
        let f = analyze_file(&facts).unwrap();
        assert_eq!(ids(&f), vec!["file.program_disguised"]);
        assert!(f.indicators[0].description.contains(".jpg"));
    }

    #[test]
    fn a_real_program_with_a_program_extension_is_not_disguised() {
        let mut facts = file("C:\\Program Files\\App\\app.dll");
        facts.is_program = true;
        assert!(analyze_file(&facts).is_none());
    }

    #[test]
    fn program_without_extension_is_flagged() {
        let mut facts = file("C:\\Users\\Me\\Documents\\readme");
        facts.is_program = true;
        assert!(analyze_file(&facts).unwrap().indicators[0]
            .description
            .contains("no extension"));
    }

    #[test]
    fn executable_in_downloads_alone_is_below_the_report_threshold() {
        let f = analyze_file(&file("C:\\Users\\Me\\Downloads\\setup.exe")).unwrap();
        assert_eq!(super::super::scoring::score(&f.indicators), 10);
        assert!(super::super::scoring::severity_for(10).is_none());
    }

    #[test]
    fn hidden_script_in_temp_is_flagged() {
        let mut facts = file("C:\\Users\\Me\\AppData\\Local\\Temp\\run.vbs");
        facts.hidden = true;
        let f = analyze_file(&facts).unwrap();
        assert_eq!(ids(&f), vec!["file.executable_in_temp", "file.hidden_executable"]);
    }

    #[test]
    fn right_to_left_override_is_flagged() {
        let f = analyze_file(&file("C:\\Users\\Me\\Documents\\invoice\u{202e}fdp.exe")).unwrap();
        assert!(ids(&f).contains(&"file.right_to_left_override"));
    }

    #[test]
    fn unsigned_program_in_downloads_is_low() {
        let mut facts = file("C:\\Users\\Me\\Downloads\\setup.exe");
        facts.is_program = true;
        facts.signature = Some(SignatureStatus::Unsigned);
        let f = analyze_file(&facts).unwrap();
        assert_eq!(ids(&f), vec!["file.executable_in_user_folder", "file.unsigned_program"]);
        assert_eq!(super::super::scoring::score(&f.indicators), 20);
    }

    #[test]
    fn signed_program_in_downloads_stays_quiet() {
        let mut facts = file("C:\\Users\\Me\\Downloads\\setup.exe");
        facts.is_program = true;
        facts.signature = Some(SignatureStatus::Signed);
        let f = analyze_file(&facts).unwrap();
        assert!(super::super::scoring::severity_for(super::super::scoring::score(&f.indicators)).is_none());
        assert!(f.facts.iter().any(|x| x.value == "Signed, trusted by Windows"));
    }

    #[test]
    fn suspicious_name_words_are_weak_on_their_own() {
        let f = analyze_file(&file("C:\\Users\\Me\\Documents\\game_keygen.txt")).unwrap();
        assert_eq!(ids(&f), vec!["file.suspicious_name"]);
        assert_eq!(f.indicators[0].weight, 10);
    }

    #[test]
    fn file_fingerprint_changes_when_content_changes() {
        let mut a = file("C:\\Users\\Me\\Documents\\invoice.pdf.exe");
        let mut b = a.clone();
        a.sha256 = Some("aaa".into());
        b.sha256 = Some("bbb".into());
        assert_ne!(
            analyze_file(&a).unwrap().fingerprint,
            analyze_file(&b).unwrap().fingerprint
        );
    }
}
