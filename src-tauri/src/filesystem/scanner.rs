//! Walks a file or folder and gathers facts about each file. It never opens a
//! file for writing, never follows links, and stays inside fixed limits. Judging
//! the facts is the security module's job.

use std::fs::{self, File};
use std::io::{ErrorKind, Read};
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use sha2::{Digest, Sha256};

use crate::error::AppError;
use crate::security::rules::FileFacts;
use crate::system::signature;

const READ_BUFFER_BYTES: usize = 64 * 1024;
const MAX_ERRORS_KEPT: usize = 20;
#[cfg(windows)]
const FILE_ATTRIBUTE_HIDDEN: u32 = 0x2;
#[cfg(windows)]
const FILE_ATTRIBUTE_REPARSE_POINT: u32 = 0x400;

#[derive(Clone, Debug)]
pub struct ScanLimits {
    pub max_files: usize,
    pub max_depth: usize,
    /// Files larger than this are not hashed.
    pub max_hash_file_bytes: u64,
    /// Once this many bytes have been hashed, remaining files are not hashed.
    pub max_total_hash_bytes: u64,
}

impl Default for ScanLimits {
    fn default() -> Self {
        Self {
            max_files: 5_000,
            max_depth: 10,
            max_hash_file_bytes: 256 * 1024 * 1024,
            max_total_hash_bytes: 1024 * 1024 * 1024,
        }
    }
}

#[derive(Clone, Debug, Default)]
pub struct ScanStats {
    pub files_scanned: usize,
    /// Links and junctions that were deliberately not followed.
    pub files_skipped: usize,
    pub bytes_hashed: u64,
    pub hash_budget_reached: bool,
    /// The file or depth limit stopped the scan early.
    pub truncated: bool,
    pub errors: Vec<String>,
}

impl ScanStats {
    fn note_error(&mut self, message: String) {
        if self.errors.len() < MAX_ERRORS_KEPT {
            self.errors.push(message);
        }
    }
}

/// Removes the `\\?\` prefix Windows adds to canonical paths so users see the
/// path they typed. `\\?\UNC\...` (a network path) is left untouched.
pub fn strip_verbatim(path: &str) -> String {
    match path.strip_prefix("\\\\?\\") {
        Some(rest) if !rest.starts_with("UNC\\") => rest.to_string(),
        _ => path.to_string(),
    }
}

/// Checks a path typed by the user before anything touches the disk.
///
/// Network (UNC) and device paths are refused: opening `\\server\share`
/// makes Windows send credentials to that server, which is the last thing a
/// security tool should do because of a pasted string.
pub fn validate_target(input: &str) -> Result<PathBuf, AppError> {
    let trimmed = input.trim().trim_matches('"').trim();
    if trimmed.is_empty() {
        return Err(AppError::new("path_empty", "Enter the path of a file or folder to scan."));
    }
    if trimmed.contains('\0') {
        return Err(AppError::new("path_invalid", "That path contains an invalid character."));
    }
    if trimmed.starts_with("\\\\") || trimmed.starts_with("//") {
        return Err(AppError::new(
            "path_network_not_allowed",
            "Network and device paths are not scanned. Copy the item to a local drive first.",
        ));
    }

    let path = PathBuf::from(trimmed);
    if !path.is_absolute() {
        return Err(AppError::new(
            "path_not_absolute",
            "Use a full path that starts with a drive letter, such as C:\\Users\\you\\Downloads.",
        ));
    }

    let canonical = fs::canonicalize(&path).map_err(|e| match e.kind() {
        ErrorKind::NotFound => AppError::new("path_not_found", "No file or folder exists at that path."),
        ErrorKind::PermissionDenied => {
            AppError::new("path_denied", "Windows does not allow SentinelOS to open that path.")
        }
        _ => AppError::new("path_unreadable", "That path could not be read."),
    })?;

    let text = canonical.to_string_lossy();
    if text.starts_with("\\\\?\\UNC\\") {
        return Err(AppError::new(
            "path_network_not_allowed",
            "That path points to a network location, which is not scanned.",
        ));
    }
    Ok(PathBuf::from(strip_verbatim(&text)))
}

fn to_ms(time: std::io::Result<std::time::SystemTime>) -> Option<u64> {
    time.ok()?.duration_since(UNIX_EPOCH).ok().map(|d| d.as_millis() as u64)
}

fn to_hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

pub fn sha256_file(path: &Path) -> std::io::Result<String> {
    let mut file = File::open(path)?;
    let mut hasher = Sha256::new();
    let mut buffer = vec![0u8; READ_BUFFER_BYTES];
    loop {
        let read = file.read(&mut buffer)?;
        if read == 0 {
            break;
        }
        hasher.update(&buffer[..read]);
    }
    Ok(to_hex(&hasher.finalize()))
}

fn starts_with_mz(path: &Path) -> std::io::Result<bool> {
    let mut header = [0u8; 2];
    let mut file = File::open(path)?;
    match file.read_exact(&mut header) {
        Ok(()) => Ok(&header == b"MZ"),
        Err(e) if e.kind() == ErrorKind::UnexpectedEof => Ok(false),
        Err(e) => Err(e),
    }
}

#[cfg(windows)]
fn attributes(meta: &fs::Metadata) -> (bool, bool) {
    use std::os::windows::fs::MetadataExt;
    let a = meta.file_attributes();
    (a & FILE_ATTRIBUTE_HIDDEN != 0, a & FILE_ATTRIBUTE_REPARSE_POINT != 0)
}

#[cfg(not(windows))]
fn attributes(_meta: &fs::Metadata) -> (bool, bool) {
    (false, false)
}

/// Calls `on_file` once per readable file. `target` should come from
/// `validate_target`.
pub fn scan(target: &Path, limits: &ScanLimits, mut on_file: impl FnMut(FileFacts)) -> ScanStats {
    let mut stats = ScanStats::default();
    let mut stack: Vec<(PathBuf, usize)> = vec![(target.to_path_buf(), 0)];

    while let Some((path, depth)) = stack.pop() {
        if stats.files_scanned >= limits.max_files {
            stats.truncated = true;
            break;
        }

        let meta = match fs::symlink_metadata(&path) {
            Ok(m) => m,
            Err(e) => {
                stats.note_error(format!("{}: {}", display(&path), reason(&e)));
                continue;
            }
        };
        let (hidden, reparse) = attributes(&meta);
        if meta.file_type().is_symlink() || reparse {
            stats.files_skipped += 1;
            continue;
        }

        if meta.is_dir() {
            // The target is depth 0, so this allows `max_depth` levels of subfolders.
            if depth > limits.max_depth {
                stats.truncated = true;
                continue;
            }
            match fs::read_dir(&path) {
                Ok(entries) => {
                    for entry in entries.flatten() {
                        stack.push((entry.path(), depth + 1));
                    }
                }
                Err(e) => stats.note_error(format!("{}: {}", display(&path), reason(&e))),
            }
            continue;
        }

        if !meta.is_file() {
            stats.files_skipped += 1;
            continue;
        }

        let size = meta.len();
        let is_program = match starts_with_mz(&path) {
            Ok(v) => v,
            Err(e) => {
                stats.note_error(format!("{}: {}", display(&path), reason(&e)));
                false
            }
        };

        let within_file_limit = size <= limits.max_hash_file_bytes;
        let within_total = stats.bytes_hashed.saturating_add(size) <= limits.max_total_hash_bytes;
        let sha256 = if within_file_limit && within_total {
            match sha256_file(&path) {
                Ok(hash) => {
                    stats.bytes_hashed += size;
                    Some(hash)
                }
                Err(e) => {
                    stats.note_error(format!("{}: {}", display(&path), reason(&e)));
                    None
                }
            }
        } else {
            if within_file_limit {
                stats.hash_budget_reached = true;
            }
            None
        };

        let signature = is_program.then(|| signature::verify(&display(&path)));

        stats.files_scanned += 1;
        on_file(FileFacts {
            path: display(&path),
            name: path
                .file_name()
                .map(|n| n.to_string_lossy().into_owned())
                .unwrap_or_default(),
            size,
            is_program,
            hidden,
            sha256,
            modified_ms: to_ms(meta.modified()),
            created_ms: to_ms(meta.created()),
            signature,
        });
    }

    stats
}

fn display(path: &Path) -> String {
    strip_verbatim(&path.to_string_lossy())
}

fn reason(e: &std::io::Error) -> &'static str {
    match e.kind() {
        ErrorKind::PermissionDenied => "access denied",
        ErrorKind::NotFound => "disappeared during the scan",
        _ => "could not be read",
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::sync::atomic::{AtomicU32, Ordering};

    static COUNTER: AtomicU32 = AtomicU32::new(0);

    struct TempDir(PathBuf);

    impl TempDir {
        fn new() -> Self {
            let n = COUNTER.fetch_add(1, Ordering::SeqCst);
            let dir = std::env::temp_dir().join(format!("sentinelos-scan-test-{}-{n}", std::process::id()));
            fs::create_dir_all(&dir).unwrap();
            Self(dir)
        }
        fn write(&self, rel: &str, bytes: &[u8]) -> PathBuf {
            let p = self.0.join(rel);
            fs::create_dir_all(p.parent().unwrap()).unwrap();
            fs::write(&p, bytes).unwrap();
            p
        }
    }

    impl Drop for TempDir {
        fn drop(&mut self) {
            let _ = fs::remove_dir_all(&self.0);
        }
    }

    fn collect(target: &Path, limits: &ScanLimits) -> (Vec<FileFacts>, ScanStats) {
        let mut files = Vec::new();
        let stats = scan(target, limits, |f| files.push(f));
        (files, stats)
    }

    #[test]
    fn sha256_matches_the_published_test_vector() {
        let dir = TempDir::new();
        let file = dir.write("abc.txt", b"abc");
        assert_eq!(
            sha256_file(&file).unwrap(),
            "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
        );
    }

    #[test]
    fn empty_file_hashes_to_the_known_empty_digest() {
        let dir = TempDir::new();
        let file = dir.write("empty.txt", b"");
        assert_eq!(
            sha256_file(&file).unwrap(),
            "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855"
        );
    }

    #[test]
    fn files_larger_than_the_read_buffer_hash_correctly() {
        let dir = TempDir::new();
        let file = dir.write("big.bin", &vec![b'a'; READ_BUFFER_BYTES * 2 + 17]);
        let mut hasher = Sha256::new();
        hasher.update(vec![b'a'; READ_BUFFER_BYTES * 2 + 17]);
        assert_eq!(sha256_file(&file).unwrap(), to_hex(&hasher.finalize()));
    }

    #[test]
    fn scans_a_folder_recursively_and_reports_facts() {
        let dir = TempDir::new();
        dir.write("a.txt", b"hello");
        dir.write("sub/b.exe", b"MZ\x90\x00rest");
        dir.write("sub/deeper/c.jpg", b"MZ\x90\x00disguised");
        let (files, stats) = collect(&dir.0, &ScanLimits::default());
        assert_eq!(stats.files_scanned, 3);
        assert_eq!(files.len(), 3);

        let by_name = |n: &str| files.iter().find(|f| f.name == n).unwrap();
        assert!(!by_name("a.txt").is_program);
        assert!(by_name("b.exe").is_program);
        assert!(by_name("c.jpg").is_program);
        assert_eq!(by_name("a.txt").size, 5);
        assert!(by_name("a.txt").sha256.is_some());
        assert!(by_name("a.txt").modified_ms.is_some());
        assert!(!by_name("a.txt").path.starts_with("\\\\?\\"));
    }

    #[test]
    fn a_single_file_target_is_scanned() {
        let dir = TempDir::new();
        let file = dir.write("only.txt", b"x");
        let (files, stats) = collect(&file, &ScanLimits::default());
        assert_eq!(files.len(), 1);
        assert_eq!(stats.files_scanned, 1);
    }

    #[test]
    fn tiny_and_empty_files_are_not_programs() {
        let dir = TempDir::new();
        dir.write("empty", b"");
        dir.write("one", b"M");
        let (files, _) = collect(&dir.0, &ScanLimits::default());
        assert!(files.iter().all(|f| !f.is_program));
    }

    #[test]
    fn the_file_limit_stops_the_scan_and_says_so() {
        let dir = TempDir::new();
        for i in 0..10 {
            dir.write(&format!("f{i}.txt"), b"x");
        }
        let limits = ScanLimits { max_files: 4, ..ScanLimits::default() };
        let (files, stats) = collect(&dir.0, &limits);
        assert_eq!(files.len(), 4);
        assert!(stats.truncated);
    }

    #[test]
    fn the_depth_limit_is_enforced() {
        let dir = TempDir::new();
        dir.write("l0.txt", b"x");
        dir.write("a/l1.txt", b"x");
        dir.write("a/b/l2.txt", b"x");
        let limits = ScanLimits { max_depth: 1, ..ScanLimits::default() };
        let (files, stats) = collect(&dir.0, &limits);
        let names: Vec<&str> = files.iter().map(|f| f.name.as_str()).collect();
        assert!(names.contains(&"l0.txt") && names.contains(&"l1.txt"));
        assert!(!names.contains(&"l2.txt"));
        assert!(stats.truncated);
    }

    #[test]
    fn large_files_are_scanned_but_not_hashed() {
        let dir = TempDir::new();
        dir.write("big.bin", &[0u8; 100]);
        dir.write("small.bin", &[0u8; 10]);
        let limits = ScanLimits { max_hash_file_bytes: 50, ..ScanLimits::default() };
        let (files, stats) = collect(&dir.0, &limits);
        assert_eq!(stats.files_scanned, 2);
        assert!(files.iter().find(|f| f.name == "big.bin").unwrap().sha256.is_none());
        assert!(files.iter().find(|f| f.name == "small.bin").unwrap().sha256.is_some());
    }

    #[test]
    fn the_total_hash_budget_is_respected() {
        let dir = TempDir::new();
        for i in 0..5 {
            dir.write(&format!("f{i}.bin"), &[1u8; 100]);
        }
        let limits = ScanLimits { max_total_hash_bytes: 250, ..ScanLimits::default() };
        let (files, stats) = collect(&dir.0, &limits);
        assert_eq!(files.iter().filter(|f| f.sha256.is_some()).count(), 2);
        assert!(stats.hash_budget_reached);
        assert!(stats.bytes_hashed <= 250);
    }

    #[test]
    fn a_missing_target_produces_a_readable_error_and_no_files() {
        let missing = std::env::temp_dir().join("sentinelos-definitely-missing-xyz");
        let (files, stats) = collect(&missing, &ScanLimits::default());
        assert!(files.is_empty());
        assert_eq!(stats.errors.len(), 1);
    }

    // --- path validation -------------------------------------------------

    #[test]
    fn validate_rejects_empty_and_whitespace() {
        assert_eq!(validate_target("").unwrap_err().code, "path_empty");
        assert_eq!(validate_target("   ").unwrap_err().code, "path_empty");
        assert_eq!(validate_target("\"\"").unwrap_err().code, "path_empty");
    }

    #[test]
    fn validate_rejects_network_and_device_paths() {
        for p in ["\\\\server\\share\\a.exe", "\\\\?\\C:\\Windows", "\\\\.\\PhysicalDrive0", "//server/share"] {
            assert_eq!(validate_target(p).unwrap_err().code, "path_network_not_allowed", "{p}");
        }
    }

    #[test]
    fn validate_rejects_relative_paths() {
        for p in ["notes.txt", ".\\notes.txt", "..\\..\\Windows", "\\Windows", "C:notes.txt"] {
            assert_eq!(validate_target(p).unwrap_err().code, "path_not_absolute", "{p}");
        }
    }

    #[test]
    fn validate_rejects_nul_bytes() {
        assert_eq!(validate_target("C:\\a\0b").unwrap_err().code, "path_invalid");
    }

    #[test]
    fn validate_reports_missing_paths() {
        let missing = std::env::temp_dir().join("sentinelos-definitely-missing-xyz");
        assert_eq!(
            validate_target(&missing.to_string_lossy()).unwrap_err().code,
            "path_not_found"
        );
    }

    #[test]
    fn validate_accepts_an_existing_folder_and_quotes() {
        let dir = TempDir::new();
        let ok = validate_target(&dir.0.to_string_lossy()).unwrap();
        assert!(ok.is_dir());
        assert!(!ok.to_string_lossy().starts_with("\\\\?\\"));

        let quoted = format!("  \"{}\"  ", dir.0.to_string_lossy());
        assert!(validate_target(&quoted).is_ok());
    }

    #[test]
    fn dot_dot_segments_are_resolved_not_trusted() {
        let dir = TempDir::new();
        dir.write("inner/file.txt", b"x");
        let sneaky = format!("{}\\inner\\..\\inner", dir.0.to_string_lossy());
        let resolved = validate_target(&sneaky).unwrap();
        assert!(resolved.ends_with("inner"));
        assert!(!resolved.to_string_lossy().contains(".."));
    }

    #[test]
    fn verbatim_prefix_is_stripped_only_for_local_paths() {
        assert_eq!(strip_verbatim("\\\\?\\C:\\Users"), "C:\\Users");
        assert_eq!(strip_verbatim("C:\\Users"), "C:\\Users");
        assert_eq!(strip_verbatim("\\\\?\\UNC\\srv\\share"), "\\\\?\\UNC\\srv\\share");
    }
}
