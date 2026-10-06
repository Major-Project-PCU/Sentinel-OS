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
    let mut security = lock(&state.security);
    security.events.set_status(&id, status)?;
    security.flush();
    drop(security);
    state.audit("event.status", &format!("{id} marked {status:?}"));
    Ok(())
}

/// Runs the process and network rules once, right now. Off the main thread,
/// because the first pass also checks signatures and can take seconds.
#[tauri::command]
pub async fn run_detection(app: AppHandle) -> Result<DetectionRun, AppError> {
    tauri::async_runtime::spawn_blocking(move || detect_now(&app.state::<AppState>()))
        .await
        .map_err(|_| AppError::new("detection_failed", "The check stopped unexpectedly. Try again."))
}

#[tauri::command]
pub fn get_security_score(state: State<AppState>) -> PostureScore {
    posture::compute(lock(&state.security).events.open_events())
}

#[tauri::command]
pub fn get_scan_history(state: State<AppState>) -> Vec<ScanReport> {
    lock(&state.security).scans.iter().cloned().collect()
}

#[derive(serde::Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScanSuggestion {
    pub label: &'static str,
    pub path: String,
}

/// Common places worth scanning that exist on this machine. Desktop and
/// Documents may be redirected into OneDrive, so both locations are tried.
#[tauri::command]
pub fn get_scan_suggestions() -> Vec<ScanSuggestion> {
    let env = |k: &str| std::env::var(k).ok().filter(|v| !v.is_empty());
    let home = env("USERPROFILE");
    let onedrive = env("OneDrive");

    let first_existing = |relative: &str| -> Option<String> {
        [home.as_deref(), onedrive.as_deref()]
            .into_iter()
            .flatten()
            .map(|root| format!("{}\\{relative}", root.trim_end_matches('\\')))
            .find(|p| std::path::Path::new(p).is_dir())
    };

    let mut out = Vec::new();
    for (label, relative) in [("Downloads", "Downloads"), ("Desktop", "Desktop"), ("Documents", "Documents")] {
        if let Some(path) = first_existing(relative) {
            out.push(ScanSuggestion { label, path });
        }
    }
    if let Some(temp) = env("TEMP").filter(|t| std::path::Path::new(t).is_dir()) {
        out.push(ScanSuggestion { label: "Temporary files", path: temp });
    }
    out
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
