use serde::Serialize;

/// Error returned to the frontend. `code` is stable and machine-readable;
/// `message` is safe to show to the user.
#[derive(Debug, Serialize)]
pub struct AppError {
    pub code: &'static str,
    pub message: String,
}

impl AppError {
    pub fn new(code: &'static str, message: impl Into<String>) -> Self {
        Self {
            code,
            message: message.into(),
        }
    }
}
