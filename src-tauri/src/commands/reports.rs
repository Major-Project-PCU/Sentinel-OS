use tauri::State;

use crate::db::AuditEntry;
use crate::error::AppError;
use crate::report::{self, Format, Report};
use crate::security::posture;
use crate::system::{lock, now_ms};
use crate::AppState;

fn build(state: &AppState) -> Report {
    let (events, scans, posture) = {
        let security = lock(&state.security);
        (
            security.events.list(),
            security.scans.iter().cloned().collect(),
            posture::compute(security.events.open_events()),
        )
    };
    Report {
        generated_ms: now_ms(),
        app: "SentinelOS",
        version: env!("CARGO_PKG_VERSION"),
        system: lock(&state.telemetry).latest(),
        posture,
        events,
        scans,
    }
}

/// Writes a report to the path the user picked in the save dialog.
#[tauri::command]
pub fn export_report(state: State<AppState>, format: Format, destination: String) -> Result<String, AppError> {
    let path = report::write(&build(&state), format, &destination)?;
    let shown = path.to_string_lossy().into_owned();
    state.audit("report.export", &format!("{} report saved to {shown}", format.extension()));
    Ok(shown)
}

#[tauri::command]
pub fn get_audit_log(state: State<AppState>, limit: Option<u32>) -> Result<Vec<AuditEntry>, AppError> {
    match &state.db {
        Some(db) => db.audit_log(limit.unwrap_or(200).min(1000)),
        None => Ok(Vec::new()),
    }
}
