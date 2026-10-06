use serde::Serialize;
use tauri::State;

use crate::system::models::AppInfo;
use crate::AppState;

#[tauri::command]
pub fn get_app_info() -> AppInfo {
    AppInfo {
        name: env!("CARGO_PKG_NAME").to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        os: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
    }
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct StorageStatus {
    /// Events, scans, settings and the audit log are saved between runs.
    pub persistent: bool,
    pub data_dir: String,
    pub error: Option<String>,
}

#[tauri::command]
pub fn get_storage_status(state: State<AppState>) -> StorageStatus {
    StorageStatus {
        persistent: state.db.is_some(),
        data_dir: state.data_dir.to_string_lossy().into_owned(),
        error: state.storage_error.clone(),
    }
}
