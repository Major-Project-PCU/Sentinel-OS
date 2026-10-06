use tauri::{AppHandle, Manager, State};

use crate::ai::{self, AiAnswer, AiStatus};
use crate::error::AppError;
use crate::security::posture;
use crate::system::lock;
use crate::AppState;

#[tauri::command]
pub async fn get_ai_status(app: AppHandle) -> Result<AiStatus, AppError> {
    let model = lock(&app.state::<AppState>().ai_model).clone();
    tauri::async_runtime::spawn_blocking(move || ai::status(&model))
        .await
        .map_err(|_| AppError::new("ai_failed", "Sentinel AI stopped unexpectedly."))
}

#[tauri::command]
pub fn set_ai_model(state: State<AppState>, model: String) -> Result<String, AppError> {
    let model = ai::validate_model(&model)?;
    if let Some(db) = &state.db {
        db.set_setting("ai.model", &model)?;
    }
    *lock(&state.ai_model) = model.clone();
    Ok(model)
}

/// `event_id` focuses the answer on one security event.
#[tauri::command]
pub async fn ask_sentinel(app: AppHandle, question: String, event_id: Option<String>) -> Result<AiAnswer, AppError> {
    // Copy what the answer needs, then release the lock before the slow call.
    let (model, events, score) = {
        let state = app.state::<AppState>();
        let model = lock(&state.ai_model).clone();
        let security = lock(&state.security);
        let events = security.events.list();
        let score = posture::compute(security.events.open_events());
        (model, events, score)
    };
    tauri::async_runtime::spawn_blocking(move || ai::answer(&model, &question, &events, &score, event_id.as_deref()))
        .await
        .map_err(|_| AppError::new("ai_failed", "Sentinel AI stopped unexpectedly."))?
}
