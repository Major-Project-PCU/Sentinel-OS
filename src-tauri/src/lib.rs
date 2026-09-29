mod commands;
mod error;
mod filesystem;
mod network;
mod security;
mod system;

use std::sync::atomic::AtomicBool;
use std::sync::Mutex;
use std::thread;
use std::time::Duration;

use tauri::Manager;

use network::NetworkMonitor;
use security::SecurityState;
use system::{processes::ProcessMonitor, signature::SignatureCache, SharedStore};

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
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .manage(AppState {
            telemetry: system::start_sampler(),
            processes: Mutex::new(ProcessMonitor::new()),
            network: Mutex::new(NetworkMonitor::new()),
            security: Mutex::new(SecurityState::new()),
            signatures: Mutex::new(SignatureCache::default()),
            scan_running: AtomicBool::new(false),
        })
        .setup(|app| {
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
        .invoke_handler(tauri::generate_handler![
            commands::app::get_app_info,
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
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
