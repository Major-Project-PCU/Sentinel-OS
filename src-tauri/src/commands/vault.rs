use std::sync::Arc;

use tauri::{AppHandle, Manager, State};

use crate::db::Db;
use crate::error::AppError;
use crate::system::lock;
use crate::vault::{self, VaultItem, VaultStatus};
use crate::AppState;

/// The vault needs a database that survives restarts. Without one, a vault
/// created now would lose its key material on exit and its files would be
/// unrecoverable, so it is refused instead.
fn db_of(state: &AppState) -> Result<&Arc<Db>, AppError> {
    state.db.as_ref().ok_or_else(|| {
        AppError::new(
            "storage_unavailable",
            "The vault needs the local database, which could not be opened. See Settings for details.",
        )
    })
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VaultListing {
    pub items: Vec<VaultItem>,
    /// Items whose details could not be decrypted or were changed.
    pub damaged: usize,
}

#[tauri::command]
pub fn get_vault_status(state: State<AppState>) -> Result<VaultStatus, AppError> {
    vault::status(db_of(&state)?, &lock(&state.vault))
}

/// Key derivation is deliberately slow, so these run off the main thread.
#[tauri::command]
pub async fn create_vault(app: AppHandle, passphrase: String) -> Result<VaultStatus, AppError> {
    blocking(app, move |state| {
        let db = db_of(state)?;
        let mut session = lock(&state.vault);
        vault::create(db, &mut session, &passphrase)?;
        state.audit("vault.create", "Vault created");
        vault::status(db, &session)
    })
    .await
}

#[tauri::command]
pub async fn unlock_vault(app: AppHandle, passphrase: String) -> Result<VaultStatus, AppError> {
    blocking(app, move |state| {
        let db = db_of(state)?;
        let mut session = lock(&state.vault);
        match vault::unlock(db, &mut session, &passphrase) {
            Ok(()) => state.audit("vault.unlock", "Vault unlocked"),
            Err(e) => {
                if e.code == "wrong_passphrase" {
                    state.audit("vault.unlock_failed", "Wrong passphrase");
                }
                return Err(e);
            }
        }
        vault::status(db, &session)
    })
    .await
}

#[tauri::command]
pub fn lock_vault(state: State<AppState>) -> Result<VaultStatus, AppError> {
    let db = db_of(&state)?;
    let mut session = lock(&state.vault);
    if session.is_unlocked() {
        session.lock();
        state.audit("vault.lock", "Vault locked");
    }
    vault::status(db, &session)
}

#[tauri::command]
pub fn list_vault_items(state: State<AppState>) -> Result<VaultListing, AppError> {
    let db = db_of(&state)?;
    let session = lock(&state.vault);
    let (items, damaged) = vault::list(db, &session)?;
    Ok(VaultListing { items, damaged })
}

#[tauri::command]
pub async fn add_vault_file(app: AppHandle, path: String, remove_original: bool) -> Result<VaultItem, AppError> {
    blocking(app, move |state| {
        let db = db_of(state)?;
        let session = lock(&state.vault);
        let item = vault::add_file(db, &session, &state.vault_dir, &path, remove_original)?;
        state.audit(
            "vault.add",
            &format!(
                "Stored {} ({} bytes){}",
                item.name,
                item.size,
                if remove_original { ", original removed" } else { "" }
            ),
        );
        Ok(item)
    })
    .await
}

#[tauri::command]
pub async fn verify_vault_item(app: AppHandle, id: String) -> Result<String, AppError> {
    blocking(app, move |state| {
        let session = lock(&state.vault);
        let name = vault::verify(db_of(state)?, &session, &state.vault_dir, &id)?;
        state.audit("vault.verify", &format!("Verified {name}"));
        Ok(name)
    })
    .await
}

#[tauri::command]
pub async fn export_vault_item(app: AppHandle, id: String, destination: String) -> Result<String, AppError> {
    blocking(app, move |state| {
        let session = lock(&state.vault);
        let name = vault::export(db_of(state)?, &session, &state.vault_dir, &id, &destination)?;
        state.audit("vault.export", &format!("Restored {name} to {destination}"));
        Ok(name)
    })
    .await
}

#[tauri::command]
pub fn delete_vault_item(state: State<AppState>, id: String) -> Result<(), AppError> {
    let session = lock(&state.vault);
    vault::delete(db_of(&state)?, &session, &state.vault_dir, &id)?;
    state.audit("vault.delete", &format!("Deleted item {id}"));
    Ok(())
}

async fn blocking<T, F>(app: AppHandle, work: F) -> Result<T, AppError>
where
    T: Send + 'static,
    F: FnOnce(&AppState) -> Result<T, AppError> + Send + 'static,
{
    tauri::async_runtime::spawn_blocking(move || work(&app.state::<AppState>()))
        .await
        .map_err(|_| AppError::new("vault_failed", "The vault operation stopped unexpectedly. Try again."))?
}
