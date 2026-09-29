mod commands;
mod error;
mod network;
mod system;

use std::sync::Mutex;

use network::NetworkMonitor;
use system::{processes::ProcessMonitor, SharedStore};

pub struct AppState {
    pub telemetry: SharedStore,
    pub processes: Mutex<ProcessMonitor>,
    pub network: Mutex<NetworkMonitor>,
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(AppState {
            telemetry: system::start_sampler(),
            processes: Mutex::new(ProcessMonitor::new()),
            network: Mutex::new(NetworkMonitor::new()),
        })
        .invoke_handler(tauri::generate_handler![
            commands::app::get_app_info,
            commands::system::get_system_stats,
            commands::system::get_system_history,
            commands::processes::get_processes,
            commands::network::get_connections,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
