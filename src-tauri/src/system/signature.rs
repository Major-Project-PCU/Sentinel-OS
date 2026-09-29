//! Authenticode signature checks through `WinVerifyTrust`.
//!
//! Revocation checks are off and URL retrieval is cache-only, so a check never
//! contacts the network. Only signatures embedded in the file are read.
//! Windows system files are often signed through a separate catalog instead,
//! so "no embedded signature" means nothing for files under the Windows folder.

use std::collections::HashMap;
use std::fs;

use serde::Serialize;

#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub enum SignatureStatus {
    /// An embedded signature that Windows trusts.
    Signed,
    /// No embedded signature.
    Unsigned,
    /// A signature is present but Windows does not trust it.
    Untrusted,
    /// The file could not be checked.
    Unknown,
}

const TRUST_E_NOSIGNATURE: u32 = 0x800B_0100;
const TRUST_E_SUBJECT_FORM_UNKNOWN: u32 = 0x800B_0003;
const TRUST_E_PROVIDER_UNKNOWN: u32 = 0x800B_0001;
const TRUST_E_ACTION_UNKNOWN: u32 = 0x800B_0002;
/// The file could not be read, for example because it does not exist.
const CRYPT_E_FILE_ERROR: u32 = 0x8009_2003;
/// HRESULTs wrapping a Win32 error (file missing, access denied, and so on).
const FACILITY_WIN32_PREFIX: u32 = 0x8007_0000;

pub fn classify(result: i32) -> SignatureStatus {
    let code = result as u32;
    match code {
        0 => SignatureStatus::Signed,
        TRUST_E_NOSIGNATURE => SignatureStatus::Unsigned,
        TRUST_E_SUBJECT_FORM_UNKNOWN
        | TRUST_E_PROVIDER_UNKNOWN
        | TRUST_E_ACTION_UNKNOWN
        | CRYPT_E_FILE_ERROR => {
            SignatureStatus::Unknown
        }
        c if c & 0xFFFF_0000 == FACILITY_WIN32_PREFIX => SignatureStatus::Unknown,
        _ => SignatureStatus::Untrusted,
    }
}

#[cfg(windows)]
pub fn verify(path: &str) -> SignatureStatus {
    use std::ffi::OsStr;
    use std::os::windows::ffi::OsStrExt;

    use windows::core::PCWSTR;
    use windows::Win32::Foundation::{HANDLE, HWND};
    use windows::Win32::Security::WinTrust::{
        WinVerifyTrust, WINTRUST_ACTION_GENERIC_VERIFY_V2, WINTRUST_DATA, WINTRUST_DATA_0,
        WINTRUST_FILE_INFO, WTD_CACHE_ONLY_URL_RETRIEVAL, WTD_CHOICE_FILE,
        WTD_REVOCATION_CHECK_NONE, WTD_REVOKE_NONE, WTD_STATEACTION_CLOSE,
        WTD_STATEACTION_VERIFY, WTD_UI_NONE,
    };

    let wide: Vec<u16> = OsStr::new(path).encode_wide().chain(std::iter::once(0)).collect();
    let mut file = WINTRUST_FILE_INFO {
        cbStruct: std::mem::size_of::<WINTRUST_FILE_INFO>() as u32,
        pcwszFilePath: PCWSTR(wide.as_ptr()),
        hFile: HANDLE::default(),
        pgKnownSubject: std::ptr::null_mut(),
    };
    let mut data = WINTRUST_DATA {
        cbStruct: std::mem::size_of::<WINTRUST_DATA>() as u32,
        dwUIChoice: WTD_UI_NONE,
        fdwRevocationChecks: WTD_REVOKE_NONE,
        dwUnionChoice: WTD_CHOICE_FILE,
        Anonymous: WINTRUST_DATA_0 { pFile: &mut file },
        dwStateAction: WTD_STATEACTION_VERIFY,
        dwProvFlags: WTD_CACHE_ONLY_URL_RETRIEVAL | WTD_REVOCATION_CHECK_NONE,
        ..Default::default()
    };
    let mut action = WINTRUST_ACTION_GENERIC_VERIFY_V2;

    // SAFETY: `file`, `wide`, `data` and `action` outlive both calls, and the
    // state opened by VERIFY is always released by CLOSE.
    unsafe {
        let result = WinVerifyTrust(HWND::default(), &mut action, &mut data as *mut _ as _);
        data.dwStateAction = WTD_STATEACTION_CLOSE;
        WinVerifyTrust(HWND::default(), &mut action, &mut data as *mut _ as _);
        classify(result)
    }
}

#[cfg(not(windows))]
pub fn verify(_path: &str) -> SignatureStatus {
    SignatureStatus::Unknown
}

/// Files under the Windows folder are often catalog-signed, so a missing
/// embedded signature there is expected.
pub fn is_windows_system_path(path: &str) -> bool {
    let windir = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".into());
    let p = path.replace('/', "\\").to_lowercase();
    let root = format!("{}\\", windir.trim_end_matches('\\').to_lowercase());
    p.starts_with(&root)
}

const CACHE_CAPACITY: usize = 4096;

#[derive(Clone, Copy, PartialEq, Eq)]
struct Stamp {
    size: u64,
    modified_ms: u64,
}

fn stamp(path: &str) -> Option<Stamp> {
    let meta = fs::metadata(path).ok()?;
    let modified_ms = meta
        .modified()
        .ok()?
        .duration_since(std::time::UNIX_EPOCH)
        .ok()?
        .as_millis() as u64;
    Some(Stamp {
        size: meta.len(),
        modified_ms,
    })
}

/// Remembers results per file, and re-checks a file only when its size or
/// modification time changes.
#[derive(Default)]
pub struct SignatureCache {
    entries: HashMap<String, (Option<Stamp>, SignatureStatus)>,
}

fn key(path: &str) -> String {
    path.to_lowercase()
}

impl SignatureCache {
    /// The cached result, without touching the disk.
    pub fn get(&self, path: &str) -> Option<SignatureStatus> {
        self.entries.get(&key(path)).map(|(_, s)| *s)
    }

    /// Paths from `paths` that have no result yet or whose file has changed.
    pub fn stale<'a>(&self, paths: impl Iterator<Item = &'a str>) -> Vec<String> {
        let mut out: Vec<String> = paths
            .filter(|p| match self.entries.get(&key(p)) {
                None => true,
                Some((old, _)) => *old != stamp(p),
            })
            .map(str::to_string)
            .collect();
        out.sort_by_key(|p| key(p));
        out.dedup_by(|a, b| a.eq_ignore_ascii_case(b));
        out
    }

    pub fn insert(&mut self, path: &str, status: SignatureStatus) {
        if self.entries.len() >= CACHE_CAPACITY {
            self.entries.clear();
        }
        self.entries.insert(key(path), (stamp(path), status));
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn classifies_known_results() {
        assert_eq!(classify(0), SignatureStatus::Signed);
        assert_eq!(classify(0x800B_0100u32 as i32), SignatureStatus::Unsigned);
        assert_eq!(classify(0x800B_0003u32 as i32), SignatureStatus::Unknown);
        // CERT_E_UNTRUSTEDROOT, TRUST_E_BAD_DIGEST, CERT_E_EXPIRED
        assert_eq!(classify(0x800B_0109u32 as i32), SignatureStatus::Untrusted);
        assert_eq!(classify(0x8009_6010u32 as i32), SignatureStatus::Untrusted);
        assert_eq!(classify(0x800B_0101u32 as i32), SignatureStatus::Untrusted);
        // Access denied and file not found are "could not check", not "untrusted".
        assert_eq!(classify(0x8007_0005u32 as i32), SignatureStatus::Unknown);
        assert_eq!(classify(0x8007_0002u32 as i32), SignatureStatus::Unknown);
        assert_eq!(classify(0x8009_2003u32 as i32), SignatureStatus::Unknown);
    }

    #[test]
    fn windows_folder_detection_ignores_case_and_slashes() {
        let windir = std::env::var("WINDIR").unwrap_or_else(|_| "C:\\Windows".into());
        assert!(is_windows_system_path(&format!("{windir}\\System32\\svchost.exe")));
        assert!(is_windows_system_path(&format!("{}/explorer.exe", windir.to_uppercase())));
        assert!(!is_windows_system_path("C:\\Program Files\\App\\app.exe"));
        assert!(!is_windows_system_path(&format!("{windir}Old\\x.exe")));
    }

    #[cfg(windows)]
    #[test]
    fn a_freshly_built_test_binary_is_unsigned() {
        let me = std::env::current_exe().unwrap();
        assert_eq!(verify(&me.to_string_lossy()), SignatureStatus::Unsigned);
    }

    #[cfg(windows)]
    #[test]
    fn missing_and_non_program_files_cannot_be_checked() {
        assert_eq!(verify("C:\\definitely\\missing\\file.exe"), SignatureStatus::Unknown);
        let text = std::env::temp_dir().join(format!("sentinelos-sig-{}.txt", std::process::id()));
        fs::write(&text, b"plain text").unwrap();
        let status = verify(&text.to_string_lossy());
        let _ = fs::remove_file(&text);
        assert_ne!(status, SignatureStatus::Signed);
    }

    #[cfg(windows)]
    #[test]
    fn a_microsoft_signed_binary_is_signed_when_present() {
        let candidates = [
            "C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe",
            "C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe",
            "C:\\Windows\\explorer.exe",
            "C:\\Windows\\System32\\ntoskrnl.exe",
        ];
        let checked: Vec<SignatureStatus> = candidates
            .iter()
            .filter(|p| std::path::Path::new(p).exists())
            .map(|p| verify(p))
            .collect();
        if !checked.is_empty() {
            assert!(checked.contains(&SignatureStatus::Signed), "{checked:?}");
        }
    }

    #[test]
    fn cache_returns_results_and_detects_changes() {
        let path = std::env::temp_dir().join(format!("sentinelos-cache-{}.bin", std::process::id()));
        fs::write(&path, b"one").unwrap();
        let p = path.to_string_lossy().into_owned();

        let mut cache = SignatureCache::default();
        assert_eq!(cache.stale([p.as_str()].into_iter()), vec![p.clone()]);
        cache.insert(&p, SignatureStatus::Unsigned);
        assert_eq!(cache.get(&p.to_uppercase()), Some(SignatureStatus::Unsigned));
        assert!(cache.stale([p.as_str()].into_iter()).is_empty());

        fs::write(&path, b"changed contents").unwrap();
        assert_eq!(cache.stale([p.as_str()].into_iter()).len(), 1);
        let _ = fs::remove_file(&path);
    }

    #[test]
    fn stale_list_has_no_duplicates() {
        let cache = SignatureCache::default();
        let list = cache.stale(["C:\\A\\x.exe", "c:\\a\\X.EXE", "C:\\B\\y.exe"].into_iter());
        assert_eq!(list.len(), 2);
    }
}
