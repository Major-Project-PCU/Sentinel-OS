mod ai;
mod commands;
mod db;
mod error;
mod filesystem;
mod network;
mod report;
mod security;
mod system;
mod terminal;
mod vault;

use std::path::PathBuf;
use std::sync::atomic::AtomicBool;
use std::sync::{Arc, Mutex};
use std::thread;
use std::time::Duration;

use tauri::Manager;

use db::Db;
use network::NetworkMonitor;
use security::SecurityState;
use system::{lock, processes::ProcessMonitor, signature::SignatureCache, SharedStore};
use vault::VaultSession;

/// First background detection pass, so CPU readings have settled.
const DETECTION_FIRST_DELAY: Duration = Duration::from_secs(5);
const DETECTION_INTERVAL: Duration = Duration::from_secs(15);

pub struct AppState {
    pub telemetry: SharedStore,
    pub processes: Mutex<ProcessMonitor>,
    pub network: Mutex<NetworkMonitor>,
    pub security: Mutex<SecurityState>,
    pub signatures: Mutex<SignatureCache>,
    pub scan_running: AtomicBool,
    /// `None` when the database could not be opened. Detection and scanning
    /// still work, but nothing is saved and the vault is unavailable.
    pub db: Option<Arc<Db>>,
    pub storage_error: Option<String>,
    pub data_dir: PathBuf,
    pub vault_dir: PathBuf,
    pub vault: Mutex<VaultSession>,
    pub ai_model: Mutex<String>,
}

impl AppState {
    /// Records an action in the audit log. Never fails the action itself.
    pub fn audit(&self, action: &str, detail: &str) {
        if let Some(db) = &self.db {
            if let Err(e) = db.audit(action, detail) {
                eprintln!("audit: could not record {action}: {}", e.message);
            }
        }
    }
}

/// Opens the database in the app data folder. A failure is reported to the
/// user in Settings instead of stopping the app.
fn open_storage(data_dir: &PathBuf) -> (Option<Arc<Db>>, Option<String>) {
    if let Err(e) = std::fs::create_dir_all(data_dir) {
        eprintln!("storage: could not create {}: {e}", data_dir.display());
        return (None, Some("The app data folder could not be created.".to_string()));
    }
    match Db::open(&data_dir.join("sentinelos.db")) {
        Ok(db) => (Some(Arc::new(db)), None),
        Err(e) => (None, Some(e.message)),
    }
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let data_dir = app
                .path()
                .app_data_dir()
                .unwrap_or_else(|_| std::env::temp_dir().join("SentinelOS"));
            let (db, storage_error) = open_storage(&data_dir);

            let security = match &db {
                Some(db) => SecurityState::with_db(Arc::clone(db)),
                None => SecurityState::new(),
            };
            let ai_model = db
                .as_ref()
                .and_then(|d| d.get_setting("ai.model").ok().flatten())
                .filter(|m| ai::validate_model(m).is_ok())
                .unwrap_or_else(|| ai::DEFAULT_MODEL.to_string());

            app.manage(AppState {
                telemetry: system::start_sampler(),
                processes: Mutex::new(ProcessMonitor::new()),
                network: Mutex::new(NetworkMonitor::new()),
                security: Mutex::new(security),
                signatures: Mutex::new(SignatureCache::default()),
                scan_running: AtomicBool::new(false),
                db,
                storage_error,
                vault_dir: data_dir.join("vault"),
                data_dir,
                vault: Mutex::new(VaultSession::default()),
                ai_model: Mutex::new(ai_model),
            });
            app.state::<AppState>().audit("app.start", "SentinelOS started");

            let handle = app.handle().clone();
            thread::spawn(move || {
                let mut wait = DETECTION_FIRST_DELAY;
                loop {
                    thread::sleep(wait);
                    wait = DETECTION_INTERVAL;
                    security::detect_now(&handle.state::<AppState>());
                }
            });
            Ok(())
        })
        .on_window_event(|window, event| {
            // Closing the window locks the vault, wiping the key from memory.
            if matches!(event, tauri::WindowEvent::Destroyed) {
                lock(&window.app_handle().state::<AppState>().vault).lock();
            }
        })
        .invoke_handler(tauri::generate_handler![
            commands::app::get_app_info,
            commands::app::get_storage_status,
            commands::system::get_system_stats,
            commands::system::get_system_history,
            commands::processes::get_processes,
            commands::network::get_connections,
            commands::security::get_security_events,
            commands::security::set_event_status,
            commands::security::run_detection,
            commands::security::get_security_score,
            commands::security::get_scan_history,
            commands::security::scan_path,
            commands::security::get_scan_suggestions,
            commands::vault::get_vault_status,
            commands::vault::create_vault,
            commands::vault::unlock_vault,
            commands::vault::lock_vault,
            commands::vault::list_vault_items,
            commands::vault::add_vault_file,
            commands::vault::verify_vault_item,
            commands::vault::export_vault_item,
            commands::vault::delete_vault_item,
            commands::terminal::list_terminal_commands,
            commands::terminal::run_terminal_command,
            commands::ai::get_ai_status,
            commands::ai::set_ai_model,
            commands::ai::ask_sentinel,
            commands::reports::export_report,
            commands::reports::get_audit_log,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
