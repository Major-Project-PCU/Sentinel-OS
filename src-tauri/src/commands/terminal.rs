use tauri::{AppHandle, Manager};

use crate::error::AppError;
use crate::terminal::{self, CommandInfo, CommandResult};
use crate::AppState;

#[tauri::command]
pub fn list_terminal_commands() -> Vec<CommandInfo> {
    terminal::list()
}

/// `confirmed` only matters for commands marked sensitive; the frontend sends
/// it after the user clicks through the confirmation.
#[tauri::command]
pub async fn run_terminal_command(app: AppHandle, id: String, confirmed: bool) -> Result<CommandResult, AppError> {
    let (spec, line) = terminal::describe(&id)?;
    if spec.sensitive && !confirmed {
        return Err(AppError::new(
            "confirmation_required",
            "This command shows details about your network or system. Confirm to run it.",
        ));
    }
    let suffix = if spec.sensitive { " (confirmed)" } else { "" };
    app.state::<AppState>().audit("terminal.run", &format!("{line}{suffix}"));

    let result = tauri::async_runtime::spawn_blocking(move || terminal::run(&id, confirmed))
        .await
        .map_err(|_| AppError::new("command_failed", "The command stopped unexpectedly. Try again."))??;
    if result.timed_out {
        app.state::<AppState>()
            .audit("terminal.timeout", &format!("{} was stopped after the time limit", result.command_line));
    }
    Ok(result)
}
