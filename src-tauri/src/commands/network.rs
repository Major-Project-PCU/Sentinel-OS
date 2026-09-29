use tauri::{AppHandle, Manager};

use crate::error::AppError;
use crate::network::models::ConnectionInfo;
use crate::system::lock;
use crate::AppState;

/// Runs off the main thread; listing sockets also refreshes process names.
#[tauri::command]
pub async fn get_connections(app: AppHandle) -> Result<Vec<ConnectionInfo>, AppError> {
    tauri::async_runtime::spawn_blocking(move || lock(&app.state::<AppState>().network).collect())
        .await
        .map_err(|_| AppError::new("network_unavailable", "The connection list could not be read."))?
}
