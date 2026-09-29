use tauri::State;

use crate::error::AppError;
use crate::network::models::ConnectionInfo;
use crate::system::lock;
use crate::AppState;

#[tauri::command]
pub fn get_connections(state: State<AppState>) -> Result<Vec<ConnectionInfo>, AppError> {
    lock(&state.network).collect()
}
