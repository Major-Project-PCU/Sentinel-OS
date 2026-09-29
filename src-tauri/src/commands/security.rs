use std::sync::atomic::Ordering;

use tauri::{AppHandle, Manager, State};

use crate::error::AppError;
use crate::filesystem::scanner::{validate_target, ScanLimits};
use crate::security::models::{EventStatus, SecurityEvent};
use crate::security::posture::{self, PostureScore};
use crate::security::scan::{run_scan, ScanReport};
use crate::security::{detect_now, DetectionRun};
use crate::system::lock;
use crate::AppState;

#[tauri::command]
pub fn get_security_events(state: State<AppState>) -> Vec<SecurityEvent> {
    lock(&state.security).events.list()
}

#[tauri::command]
pub fn set_event_status(state: State<AppState>, id: String, status: EventStatus) -> Result<(), AppError> {
    lock(&state.security).events.set_status(&id, status)
}

/// Runs the process and network rules once, right now.
#[tauri::command]
pub fn run_detection(state: State<AppState>) -> DetectionRun {
    detect_now(&state)
}

#[tauri::command]
pub fn get_security_score(state: State<AppState>) -> PostureScore {
    posture::compute(lock(&state.security).events.open_events())
}

#[tauri::command]
pub fn get_scan_history(state: State<AppState>) -> Vec<ScanReport> {
    lock(&state.security).scans.iter().cloned().collect()
}

/// Scans a file or folder chosen by the user. Runs off the main thread, and
/// only one scan can run at a time.
#[tauri::command]
pub async fn scan_path(app: AppHandle, path: String) -> Result<ScanReport, AppError> {
    let target = validate_target(&path)?;

    let state = app.state::<AppState>();
    if state.scan_running.swap(true, Ordering::SeqCst) {
        return Err(AppError::new(
            "scan_in_progress",
            "A scan is already running. Wait for it to finish.",
        ));
    }

    let worker = app.clone();
    let result = tauri::async_runtime::spawn_blocking(move || {
        let state = worker.state::<AppState>();
        run_scan(&target, &ScanLimits::default(), &state.security)
    })
    .await;

    state.scan_running.store(false, Ordering::SeqCst);
    result.map_err(|_| AppError::new("scan_failed", "The scan stopped unexpectedly. Try again."))
}
