use tauri::State;

use crate::system::{
    lock,
    models::{SystemSample, SystemStats},
};
use crate::AppState;

#[tauri::command]
pub fn get_system_stats(state: State<AppState>) -> SystemStats {
    lock(&state.telemetry).latest()
}

/// Oldest first. `limit` keeps only the most recent samples.
#[tauri::command]
pub fn get_system_history(state: State<AppState>, limit: Option<usize>) -> Vec<SystemSample> {
    lock(&state.telemetry).history(limit)
}
