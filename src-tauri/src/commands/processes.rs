use tauri::State;

use crate::system::{lock, models::ProcessInfo};
use crate::AppState;

#[tauri::command]
pub fn get_processes(state: State<AppState>) -> Vec<ProcessInfo> {
    lock(&state.processes).collect()
}
