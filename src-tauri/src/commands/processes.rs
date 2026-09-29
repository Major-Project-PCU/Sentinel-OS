use tauri::{AppHandle, Manager};

use crate::error::AppError;
use crate::system::{lock, models::ProcessInfo};
use crate::AppState;

/// Reading the whole process table takes tens of milliseconds, so it runs off
/// the main thread to keep the window smooth. Signatures come from the cache
/// only; they are computed by the background detection pass.
#[tauri::command]
pub async fn get_processes(app: AppHandle) -> Result<Vec<ProcessInfo>, AppError> {
    tauri::async_runtime::spawn_blocking(move || {
        let state = app.state::<AppState>();
        let mut list = lock(&state.processes).collect();
        let cache = lock(&state.signatures);
        for p in &mut list {
            p.signature = p.exe_path.as_deref().and_then(|path| cache.get(path));
        }
        list
    })
    .await
    .map_err(|_| AppError::new("processes_failed", "The process list could not be read."))
}
