//! Secure file vault (Phase 13).
//!
//! * Key: Argon2id over the passphrase and a random 16-byte salt.
//! * Cipher: XChaCha20-Poly1305 (authenticated), random 24-byte nonce per item.
//! * Each item's file name, size and SHA-256 are encrypted too; the database
//!   only holds ciphertext. The item id is bound into every ciphertext as
//!   associated data, so swapping two stored files is detected.
//! * The key lives in memory only while the vault is unlocked and is wiped on lock.
//!
//! This protects files at rest on this computer. It cannot protect against
//! malware that is already running as you while the vault is unlocked.

use std::fs;
use std::io::Write;
use std::path::{Path, PathBuf};

use argon2::Argon2;
use chacha20poly1305::aead::{Aead, KeyInit, Payload};
use chacha20poly1305::{XChaCha20Poly1305, XNonce};
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use zeroize::Zeroizing;

use crate::db::{Db, VaultRow};
use crate::error::AppError;
use crate::filesystem::scanner::validate_target;
use crate::system::now_ms;

pub const MAX_FILE_BYTES: u64 = 256 * 1024 * 1024;
pub const MIN_PASSPHRASE_CHARS: usize = 8;

const NONCE_LEN: usize = 24;
const SALT_LEN: usize = 16;
const SETTING_SALT: &str = "vault.salt";
const SETTING_CHECK: &str = "vault.check";
const CHECK_PLAINTEXT: &[u8] = b"sentinelos-vault-v1";
const CHECK_AAD: &[u8] = b"check";

pub type Key = Zeroizing<[u8; 32]>;

/// What the frontend sees about the vault itself.
#[derive(Serialize, Clone, Copy, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VaultStatus {
    pub initialized: bool,
    pub unlocked: bool,
    pub item_count: usize,
}

#[derive(Serialize, Clone, Debug, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct VaultItem {
    pub id: String,
    pub name: String,
    pub size: u64,
    pub sha256: String,
    pub added_ms: u64,
}

/// Encrypted alongside each item.
#[derive(Serialize, Deserialize)]
struct ItemMeta {
    name: String,
    size: u64,
    sha256: String,
}

/// Holds the key while unlocked.
#[derive(Default)]
pub struct VaultSession {
    key: Option<Key>,
}

impl VaultSession {
    pub fn is_unlocked(&self) -> bool {
        self.key.is_some()
    }

    pub fn lock(&mut self) {
        // Dropping a `Zeroizing` wipes the bytes.
        self.key = None;
    }

    fn key(&self) -> Result<&Key, AppError> {
        self.key
            .as_ref()
            .ok_or_else(|| AppError::new("vault_locked", "The vault is locked. Unlock it with your passphrase first."))
    }
}

fn crypto_err() -> AppError {
    AppError::new("vault_crypto_error", "The vault could not process that data.")
}

fn random<const N: usize>() -> Result<[u8; N], AppError> {
    let mut bytes = [0u8; N];
    getrandom::fill(&mut bytes).map_err(|_| {
        AppError::new("vault_random_failed", "Windows could not provide secure random numbers.")
    })?;
    Ok(bytes)
}

fn derive_key(passphrase: &str, salt: &[u8]) -> Result<Key, AppError> {
    let mut key = Zeroizing::new([0u8; 32]);
    Argon2::default()
        .hash_password_into(passphrase.as_bytes(), salt, key.as_mut_slice())
        .map_err(|_| crypto_err())?;
    Ok(key)
}

/// Output layout: 24-byte nonce, then ciphertext with its 16-byte tag.
fn encrypt(key: &Key, plaintext: &[u8], aad: &[u8]) -> Result<Vec<u8>, AppError> {
    let nonce_bytes = random::<NONCE_LEN>()?;
    let cipher = XChaCha20Poly1305::new_from_slice(key.as_slice()).map_err(|_| crypto_err())?;
    let nonce = XNonce::try_from(&nonce_bytes[..]).map_err(|_| crypto_err())?;
    let ct = cipher
        .encrypt(&nonce, Payload { msg: plaintext, aad })
        .map_err(|_| crypto_err())?;
    let mut out = Vec::with_capacity(NONCE_LEN + ct.len());
    out.extend_from_slice(&nonce_bytes);
    out.extend_from_slice(&ct);
    Ok(out)
}

/// `None` means the data was changed or the key is wrong.
fn decrypt(key: &Key, blob: &[u8], aad: &[u8]) -> Option<Zeroizing<Vec<u8>>> {
    if blob.len() < NONCE_LEN + 16 {
        return None;
    }
    let (nonce, ct) = blob.split_at(NONCE_LEN);
    let cipher = XChaCha20Poly1305::new_from_slice(key.as_slice()).ok()?;
    let nonce = XNonce::try_from(nonce).ok()?;
    cipher
        .decrypt(&nonce, Payload { msg: ct, aad })
        .ok()
        .map(Zeroizing::new)
}

fn hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{b:02x}")).collect()
}

fn unhex(text: &str) -> Option<Vec<u8>> {
    if !text.len().is_multiple_of(2) || !text.is_ascii() {
        return None;
    }
    (0..text.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&text[i..i + 2], 16).ok())
        .collect()
}

fn meta_aad(id: &str) -> Vec<u8> {
    format!("meta:{id}").into_bytes()
}

fn file_aad(id: &str) -> Vec<u8> {
    format!("file:{id}").into_bytes()
}

fn new_item_id() -> Result<String, AppError> {
    Ok(hex(&random::<12>()?))
}

fn item_path(dir: &Path, id: &str) -> PathBuf {
    dir.join(format!("{id}.bin"))
}

/// Ids come from our own database, but a damaged row must never be able to
/// point the vault at another folder.
fn safe_id(id: &str) -> Result<(), AppError> {
    if id.len() == 24 && id.bytes().all(|b| b.is_ascii_hexdigit()) {
        Ok(())
    } else {
        Err(AppError::new("vault_item_not_found", "That vault item does not exist."))
    }
}

pub fn status(db: &Db, session: &VaultSession) -> Result<VaultStatus, AppError> {
    Ok(VaultStatus {
        initialized: db.get_setting(SETTING_SALT)?.is_some() && db.get_setting(SETTING_CHECK)?.is_some(),
        unlocked: session.is_unlocked(),
        item_count: db.vault_rows()?.len(),
    })
}

/// Sets the passphrase for a new vault. There is no recovery if it is forgotten.
pub fn create(db: &Db, session: &mut VaultSession, passphrase: &str) -> Result<(), AppError> {
    if db.get_setting(SETTING_SALT)?.is_some() {
        return Err(AppError::new("vault_exists", "A vault already exists on this computer."));
    }
    if passphrase.chars().count() < MIN_PASSPHRASE_CHARS {
        return Err(AppError::new(
            "passphrase_too_short",
            format!("Use a passphrase of at least {MIN_PASSPHRASE_CHARS} characters."),
        ));
    }
    let salt = random::<SALT_LEN>()?;
    let key = derive_key(passphrase, &salt)?;
    let check = encrypt(&key, CHECK_PLAINTEXT, CHECK_AAD)?;
    // The check goes in first: a vault only counts as created once both exist.
    db.set_setting(SETTING_CHECK, &hex(&check))?;
    db.set_setting(SETTING_SALT, &hex(&salt))?;
    session.key = Some(key);
    Ok(())
}

pub fn unlock(db: &Db, session: &mut VaultSession, passphrase: &str) -> Result<(), AppError> {
    let (Some(salt), Some(check)) = (db.get_setting(SETTING_SALT)?, db.get_setting(SETTING_CHECK)?) else {
        return Err(AppError::new("vault_missing", "There is no vault yet. Create one first."));
    };
    let (Some(salt), Some(check)) = (unhex(&salt), unhex(&check)) else {
        return Err(AppError::new("vault_damaged", "The vault settings are damaged."));
    };
    let key = derive_key(passphrase, &salt)?;
    match decrypt(&key, &check, CHECK_AAD) {
        Some(plain) if plain.as_slice() == CHECK_PLAINTEXT => {
            session.key = Some(key);
            Ok(())
        }
        _ => Err(AppError::new("wrong_passphrase", "That passphrase is not correct.")),
    }
}

fn sha_hex(bytes: &[u8]) -> String {
    hex(&Sha256::digest(bytes))
}

/// Writes through a temporary file so a crash never leaves a half-written item.
fn write_atomic(path: &Path, bytes: &[u8]) -> Result<(), AppError> {
    let tmp = path.with_extension("tmp");
    let result = (|| {
        let mut f = fs::File::create(&tmp)?;
        f.write_all(bytes)?;
        f.sync_all()?;
        fs::rename(&tmp, path)
    })();
    result.map_err(|e| {
        let _ = fs::remove_file(&tmp);
        eprintln!("vault: write failed: {e}");
        AppError::new("vault_write_failed", "The vault could not write its file. Check free disk space.")
    })
}

/// Encrypts a file into the vault. With `remove_original`, the source is
/// deleted only after the stored copy decrypts to the same bytes.
pub fn add_file(
    db: &Db,
    session: &VaultSession,
    dir: &Path,
    source: &str,
    remove_original: bool,
) -> Result<VaultItem, AppError> {
    let key = session.key()?;
    let path = validate_target(source)?;
    let meta = fs::metadata(&path)
        .map_err(|_| AppError::new("path_unreadable", "That file could not be read."))?;
    if !meta.is_file() {
        return Err(AppError::new("not_a_file", "Choose a single file. Folders cannot be added."));
    }
    if meta.len() > MAX_FILE_BYTES {
        return Err(AppError::new(
            "file_too_large",
            format!("Files larger than {} MB cannot be added.", MAX_FILE_BYTES / 1024 / 1024),
        ));
    }
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().into_owned())
        .ok_or_else(|| AppError::new("path_invalid", "That path has no file name."))?;
    let data = Zeroizing::new(fs::read(&path).map_err(|e| match e.kind() {
        std::io::ErrorKind::PermissionDenied => {
            AppError::new("path_denied", "Windows does not allow SentinelOS to read that file.")
        }
        _ => AppError::new("path_unreadable", "That file could not be read."),
    })?);

    let id = new_item_id()?;
    let item_meta = ItemMeta { name: name.clone(), size: data.len() as u64, sha256: sha_hex(&data) };
    let meta_json = serde_json::to_vec(&item_meta).map_err(|_| crypto_err())?;
    let meta_blob = encrypt(key, &meta_json, &meta_aad(&id))?;
    let file_blob = encrypt(key, &data, &file_aad(&id))?;

    fs::create_dir_all(dir)
        .map_err(|_| AppError::new("vault_write_failed", "The vault folder could not be created."))?;
    let stored = item_path(dir, &id);
    write_atomic(&stored, &file_blob)?;

    let row = VaultRow { id: id.clone(), added_ms: now_ms(), meta: meta_blob };
    if let Err(e) = db.add_vault_row(&row) {
        let _ = fs::remove_file(&stored);
        return Err(e);
    }

    if remove_original {
        // Read the stored copy back and compare before deleting anything.
        let verified = fs::read(&stored)
            .ok()
            .and_then(|blob| decrypt(key, &blob, &file_aad(&id)))
            .map(|plain| sha_hex(&plain) == item_meta.sha256)
            .unwrap_or(false);
        if !verified {
            return Err(AppError::new(
                "vault_verify_failed",
                "The stored copy could not be verified, so the original file was left in place.",
            ));
        }
        fs::remove_file(&path).map_err(|_| {
            AppError::new(
                "original_not_removed",
                "The file was stored safely, but the original could not be deleted. Delete it yourself.",
            )
        })?;
    }

    Ok(VaultItem { id, name, size: item_meta.size, sha256: item_meta.sha256, added_ms: row.added_ms })
}

/// Rows whose metadata does not decrypt are left out of the list rather than
/// failing the whole vault; the count of those is returned separately.
pub fn list(db: &Db, session: &VaultSession) -> Result<(Vec<VaultItem>, usize), AppError> {
    let key = session.key()?;
    let mut items = Vec::new();
    let mut damaged = 0;
    for row in db.vault_rows()? {
        let meta = decrypt(key, &row.meta, &meta_aad(&row.id))
            .and_then(|plain| serde_json::from_slice::<ItemMeta>(&plain).ok());
        match meta {
            Some(m) => items.push(VaultItem {
                id: row.id,
                name: m.name,
                size: m.size,
                sha256: m.sha256,
                added_ms: row.added_ms,
            }),
            None => damaged += 1,
        }
    }
    Ok((items, damaged))
}

fn load_item(
    db: &Db,
    key: &Key,
    dir: &Path,
    id: &str,
) -> Result<(ItemMeta, Zeroizing<Vec<u8>>), AppError> {
    safe_id(id)?;
    let row = db
        .vault_row(id)?
        .ok_or_else(|| AppError::new("vault_item_not_found", "That vault item does not exist."))?;
    let meta = decrypt(key, &row.meta, &meta_aad(id))
        .and_then(|plain| serde_json::from_slice::<ItemMeta>(&plain).ok())
        .ok_or_else(|| AppError::new("vault_item_damaged", "This item's details are damaged or were changed."))?;
    let blob = fs::read(item_path(dir, id))
        .map_err(|_| AppError::new("vault_file_missing", "The stored file is missing from the vault folder."))?;
    let plain = decrypt(key, &blob, &file_aad(id)).ok_or_else(|| {
        AppError::new("vault_integrity_failed", "This item failed its integrity check. It was changed or damaged.")
    })?;
    if sha_hex(&plain) != meta.sha256 {
        return Err(AppError::new(
            "vault_integrity_failed",
            "This item failed its integrity check. It was changed or damaged.",
        ));
    }
    Ok((meta, plain))
}

/// Decrypts the item and checks its hash. Returns its name when it is intact.
pub fn verify(db: &Db, session: &VaultSession, dir: &Path, id: &str) -> Result<String, AppError> {
    load_item(db, session.key()?, dir, id).map(|(meta, _)| meta.name)
}

/// Writes the decrypted file to `destination`. Never overwrites an existing file.
pub fn export(
    db: &Db,
    session: &VaultSession,
    dir: &Path,
    id: &str,
    destination: &str,
) -> Result<String, AppError> {
    let key = session.key()?;
    let target = validate_destination(destination)?;
    let (meta, plain) = load_item(db, key, dir, id)?;
    let mut file = fs::OpenOptions::new()
        .write(true)
        .create_new(true)
        .open(&target)
        .map_err(|e| match e.kind() {
            std::io::ErrorKind::AlreadyExists => {
                AppError::new("destination_exists", "A file already exists there. Choose another name.")
            }
            std::io::ErrorKind::PermissionDenied => {
                AppError::new("path_denied", "Windows does not allow SentinelOS to write there.")
            }
            _ => AppError::new("path_unwritable", "The file could not be written to that location."),
        })?;
    if file.write_all(&plain).and_then(|_| file.sync_all()).is_err() {
        drop(file);
        let _ = fs::remove_file(&target);
        return Err(AppError::new("vault_write_failed", "The file could not be written. Check free disk space."));
    }
    Ok(meta.name)
}

/// A new file's path: absolute, local, and in a folder that exists.
pub fn validate_destination(input: &str) -> Result<PathBuf, AppError> {
    let trimmed = input.trim().trim_matches('"').trim();
    if trimmed.is_empty() || trimmed.contains('\0') {
        return Err(AppError::new("path_invalid", "Choose where to save the file."));
    }
    if trimmed.starts_with("\\\\") || trimmed.starts_with("//") {
        return Err(AppError::new("path_network_not_allowed", "Network and device paths are not allowed."));
    }
    let path = PathBuf::from(trimmed);
    if !path.is_absolute() {
        return Err(AppError::new("path_not_absolute", "Use a full path that starts with a drive letter."));
    }
    let parent_ok = path.parent().map(|p| p.is_dir()).unwrap_or(false);
    if !parent_ok || path.file_name().is_none() {
        return Err(AppError::new("path_not_found", "The folder for that file does not exist."));
    }
    Ok(path)
}

pub fn delete(db: &Db, session: &VaultSession, dir: &Path, id: &str) -> Result<(), AppError> {
    session.key()?;
    safe_id(id)?;
    if db.vault_row(id)?.is_none() {
        return Err(AppError::new("vault_item_not_found", "That vault item does not exist."));
    }
    db.delete_vault_row(id)?;
    match fs::remove_file(item_path(dir, id)) {
        Ok(()) => Ok(()),
        Err(e) if e.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(_) => Err(AppError::new(
            "vault_write_failed",
            "The item was removed from the list, but its encrypted file could not be deleted.",
        )),
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    struct Fixture {
        _tmp: tempfile::TempDir,
        db: Db,
        dir: PathBuf,
        work: PathBuf,
        session: VaultSession,
    }

    fn fixture() -> Fixture {
        let tmp = tempfile::tempdir().unwrap();
        let dir = tmp.path().join("vault");
        let work = tmp.path().join("work");
        fs::create_dir_all(&work).unwrap();
        let mut session = VaultSession::default();
        let db = Db::open_in_memory().unwrap();
        create(&db, &mut session, "correct horse battery").unwrap();
        Fixture { _tmp: tmp, db, dir, work, session }
    }

    fn write(f: &Fixture, name: &str, bytes: &[u8]) -> String {
        let p = f.work.join(name);
        fs::write(&p, bytes).unwrap();
        p.to_string_lossy().into_owned()
    }

    #[test]
    fn encrypt_then_decrypt_returns_the_original() {
        let key = derive_key("a passphrase", &[7u8; 16]).unwrap();
        let blob = encrypt(&key, b"secret", b"aad").unwrap();
        assert_ne!(&blob[NONCE_LEN..NONCE_LEN + 6], b"secret");
        assert_eq!(decrypt(&key, &blob, b"aad").unwrap().as_slice(), b"secret");
    }

    #[test]
    fn wrong_key_wrong_aad_and_tampering_are_all_rejected() {
        let key = derive_key("a passphrase", &[7u8; 16]).unwrap();
        let other = derive_key("another one", &[7u8; 16]).unwrap();
        let mut blob = encrypt(&key, b"secret", b"aad").unwrap();
        assert!(decrypt(&other, &blob, b"aad").is_none());
        assert!(decrypt(&key, &blob, b"different").is_none());
        let last = blob.len() - 1;
        blob[last] ^= 1;
        assert!(decrypt(&key, &blob, b"aad").is_none());
        assert!(decrypt(&key, &[1, 2, 3], b"aad").is_none());
    }

    #[test]
    fn two_encryptions_of_the_same_data_differ() {
        let key = derive_key("a passphrase", &[7u8; 16]).unwrap();
        assert_ne!(encrypt(&key, b"x", b"a").unwrap(), encrypt(&key, b"x", b"a").unwrap());
    }

    #[test]
    fn hex_round_trips_and_rejects_garbage() {
        assert_eq!(unhex(&hex(&[0, 15, 255])).unwrap(), vec![0, 15, 255]);
        assert!(unhex("abc").is_none());
        assert!(unhex("zz").is_none());
        assert!(unhex("é1").is_none());
    }

    #[test]
    fn a_short_passphrase_is_refused_and_a_second_vault_is_too() {
        let db = Db::open_in_memory().unwrap();
        let mut session = VaultSession::default();
        assert_eq!(create(&db, &mut session, "short").unwrap_err().code, "passphrase_too_short");
        create(&db, &mut session, "long enough passphrase").unwrap();
        assert_eq!(create(&db, &mut session, "long enough passphrase").unwrap_err().code, "vault_exists");
    }

    #[test]
    fn unlock_needs_the_right_passphrase_and_lock_wipes_the_session() {
        let mut f = fixture();
        f.session.lock();
        assert!(!status(&f.db, &f.session).unwrap().unlocked);
        assert_eq!(unlock(&f.db, &mut f.session, "wrong passphrase").unwrap_err().code, "wrong_passphrase");
        assert!(!f.session.is_unlocked());
        unlock(&f.db, &mut f.session, "correct horse battery").unwrap();
        assert!(status(&f.db, &f.session).unwrap().unlocked);
    }

    #[test]
    fn nothing_works_while_locked() {
        let mut f = fixture();
        f.session.lock();
        assert_eq!(list(&f.db, &f.session).unwrap_err().code, "vault_locked");
        let src = write(&f, "a.txt", b"hello");
        assert_eq!(add_file(&f.db, &f.session, &f.dir, &src, false).unwrap_err().code, "vault_locked");
    }

    #[test]
    fn a_file_goes_in_comes_out_identical_and_is_encrypted_on_disk() {
        let f = fixture();
        let src = write(&f, "notes.txt", b"the launch code is 0000");
        let item = add_file(&f.db, &f.session, &f.dir, &src, false).unwrap();
        assert_eq!(item.name, "notes.txt");
        assert_eq!(item.size, 23);

        let stored = fs::read(item_path(&f.dir, &item.id)).unwrap();
        assert!(!String::from_utf8_lossy(&stored).contains("launch code"));
        let row = f.db.vault_row(&item.id).unwrap().unwrap();
        assert!(!String::from_utf8_lossy(&row.meta).contains("notes.txt"));

        let (items, damaged) = list(&f.db, &f.session).unwrap();
        assert_eq!((items.len(), damaged), (1, 0));
        assert_eq!(items[0], item);

        let out = f.work.join("restored.txt");
        export(&f.db, &f.session, &f.dir, &item.id, &out.to_string_lossy()).unwrap();
        assert_eq!(fs::read(out).unwrap(), b"the launch code is 0000");
    }

    #[test]
    fn export_never_overwrites() {
        let f = fixture();
        let src = write(&f, "a.txt", b"data");
        let item = add_file(&f.db, &f.session, &f.dir, &src, false).unwrap();
        let err = export(&f.db, &f.session, &f.dir, &item.id, &src).unwrap_err();
        assert_eq!(err.code, "destination_exists");
        assert_eq!(fs::read(&src).unwrap(), b"data");
    }

    #[test]
    fn remove_original_deletes_only_after_verification() {
        let f = fixture();
        let src = write(&f, "move.txt", b"move me");
        add_file(&f.db, &f.session, &f.dir, &src, true).unwrap();
        assert!(!Path::new(&src).exists());
        let kept = write(&f, "keep.txt", b"keep me");
        add_file(&f.db, &f.session, &f.dir, &kept, false).unwrap();
        assert!(Path::new(&kept).exists());
    }

    #[test]
    fn a_tampered_stored_file_fails_verification() {
        let f = fixture();
        let src = write(&f, "a.txt", b"important");
        let item = add_file(&f.db, &f.session, &f.dir, &src, false).unwrap();
        assert_eq!(verify(&f.db, &f.session, &f.dir, &item.id).unwrap(), "a.txt");

        let path = item_path(&f.dir, &item.id);
        let mut bytes = fs::read(&path).unwrap();
        bytes[30] ^= 0xff;
        fs::write(&path, bytes).unwrap();
        assert_eq!(verify(&f.db, &f.session, &f.dir, &item.id).unwrap_err().code, "vault_integrity_failed");
    }

    #[test]
    fn swapping_two_stored_files_is_detected() {
        let f = fixture();
        let a = add_file(&f.db, &f.session, &f.dir, &write(&f, "a.txt", b"AAAA"), false).unwrap();
        let b = add_file(&f.db, &f.session, &f.dir, &write(&f, "b.txt", b"BBBB"), false).unwrap();
        let (pa, pb) = (item_path(&f.dir, &a.id), item_path(&f.dir, &b.id));
        let (ba, bb) = (fs::read(&pa).unwrap(), fs::read(&pb).unwrap());
        fs::write(&pa, bb).unwrap();
        fs::write(&pb, ba).unwrap();
        assert_eq!(verify(&f.db, &f.session, &f.dir, &a.id).unwrap_err().code, "vault_integrity_failed");
    }

    #[test]
    fn delete_removes_the_row_and_the_file() {
        let f = fixture();
        let item = add_file(&f.db, &f.session, &f.dir, &write(&f, "a.txt", b"x"), false).unwrap();
        delete(&f.db, &f.session, &f.dir, &item.id).unwrap();
        assert!(!item_path(&f.dir, &item.id).exists());
        assert_eq!(list(&f.db, &f.session).unwrap().0.len(), 0);
        assert_eq!(delete(&f.db, &f.session, &f.dir, &item.id).unwrap_err().code, "vault_item_not_found");
    }

    #[test]
    fn ids_that_could_escape_the_vault_folder_are_refused() {
        let f = fixture();
        for bad in ["..\\..\\x", "../x", "", "zzzzzzzzzzzzzzzzzzzzzzzz"] {
            assert!(verify(&f.db, &f.session, &f.dir, bad).is_err());
            assert!(delete(&f.db, &f.session, &f.dir, bad).is_err());
        }
    }

    #[test]
    fn folders_and_missing_files_are_refused() {
        let f = fixture();
        let dir = f.work.to_string_lossy().into_owned();
        assert_eq!(add_file(&f.db, &f.session, &f.dir, &dir, false).unwrap_err().code, "not_a_file");
        let missing = f.work.join("nope.txt").to_string_lossy().into_owned();
        assert_eq!(add_file(&f.db, &f.session, &f.dir, &missing, false).unwrap_err().code, "path_not_found");
        assert_eq!(add_file(&f.db, &f.session, &f.dir, "relative.txt", false).unwrap_err().code, "path_not_absolute");
    }

    #[test]
    fn destinations_must_be_local_absolute_and_in_an_existing_folder() {
        assert!(validate_destination("").is_err());
        assert!(validate_destination("\\\\server\\share\\a.txt").is_err());
        assert!(validate_destination("a.txt").is_err());
        assert!(validate_destination("C:\\definitely\\not\\a\\folder\\a.txt").is_err());
    }
}
