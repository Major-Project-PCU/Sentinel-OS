# Changelog

All notable changes are listed here, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/) and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

### Added

- **Network Monitor.** Lists open TCP and UDP connections with owning process, state and an address scope (this machine, local network or internet). Includes a summary, filters, search and sorting.
- **Process Manager.** Searchable, sortable process table with a detail panel (parent, user, start time, path, command line).
- **System Monitor history.** A background sampler records CPU, memory and disk every second for one hour. CPU and memory charts with 1, 5 and 15 minute ranges and a 1, 2 or 5 second refresh setting.
- **Security Center** shows live CPU, memory and disk. The score is marked as pending until the detection engine exists.
- **Desktop shell** with a left rail, top strip and a new dark design system (tokens, hand-drawn icons, bundled fonts).
- **Tauri commands:** `get_app_info`, `get_system_stats`, `get_system_history`, `get_processes`, `get_connections`.
- **Tests:** 17 Rust tests and 26 frontend tests.
- **Documentation:** full `docs/` folder, rewritten README, CONTRIBUTING and SECURITY.

### Changed

- Window is now titled SentinelOS, opens at 1280 by 800 and cannot shrink below 960 by 600.
- Package metadata replaced the scaffold defaults.
- Disk usage ignores removable drives.
- Polling skips ticks while a call is in flight or the window is hidden.
- Errors from Rust now arrive as `{ code, message }`.
- System Monitor loads on first visit to keep the initial bundle small.

### Security

- Removed the unused `tauri-plugin-opener` and its permission, leaving only `core:default`.
- Added a strict Content Security Policy.
- Fonts are bundled locally, so the app makes no external requests.
- Lock poisoning in Rust no longer breaks every later request.

### Removed

- The demo `greet` command.
