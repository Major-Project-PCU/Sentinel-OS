# Changelog

All notable changes are listed here, newest first. The format follows [Keep a Changelog](https://keepachangelog.com/) and the project uses [semantic versioning](https://semver.org/).

## [Unreleased]

### Added

- **Digital signature checks.** Running programs and scanned programs are checked with `WinVerifyTrust`, locally only (no revocation or network lookups), cached per file and done in the background. Shown in Process Manager and used by two new rules per area (untrusted signature, unsigned program). Windows folder files are exempt because they are catalog-signed.
- **Cross-links.** Security Center opens an event directly; an event jumps to its process; flagged processes and connections show their severity and link to the event; a connection's process name opens Process Manager.
- **Threat Scanner shortcuts.** One-click Downloads, Desktop, Documents and Temporary files, plus native Choose folder and Choose file pickers.
- **Process Manager views.** All, Flagged and Not signed.
- **Rail badge** with the open-event count, coloured by the worst severity; the top strip links to open events.
- **Keyboard.** `Ctrl+F` or `/` focuses search; `Escape` closes detail panels; focus moves to the page heading on navigation.
- **Settings** now holds the refresh interval, detection and privacy notes, and About.
- **Live updates paused** notice keeps the last data visible when a refresh fails.

- **Security event engine (Phase 7).** A shared event model with severity (LOW to CRITICAL), confidence, evidence, and Open, Reviewed and Dismissed status. Repeat sightings update one event instead of adding duplicates, and a dismissed event reopens only if it gets worse.
- **Threat detection (Phase 8).** Deterministic rules for processes (system-name impostors, temporary and Downloads locations, Office starting a shell, risky command lines), network connections (suspicious ports, temporary-folder programs reaching the internet or listening) and files. Runs every 15 seconds and on demand. Every reason and its weight is shown, and every explanation says suspicious does not mean malicious. Rules are listed in `docs/security/detection-rules.md`.
- **Security score.** The Security Center shows 100 minus a fixed penalty per open event, with the arithmetic listed, replacing the "pending" placeholder.
- **File scanner (Phase 9).** Threat Scanner scans a file or folder for double extensions, programs disguised as other file types, hidden programs, risky locations and names. Calculates SHA-256, keeps a scan history, and turns findings into security events. It is read-only, refuses network and relative paths, does not follow links, and stays inside fixed limits.
- **Security Events page** with filters, search, an evidence panel and review actions.
- **Tauri commands:** `get_security_events`, `set_event_status`, `run_detection`, `get_security_score`, `scan_path`, `get_scan_history`.
- **Network Monitor.** Lists open TCP and UDP connections with owning process, state and an address scope (this machine, local network or internet). Includes a summary, filters, search and sorting.
- **Process Manager.** Searchable, sortable process table with a detail panel (parent, user, start time, path, command line).
- **System Monitor history.** A background sampler records CPU, memory and disk every second for one hour. CPU and memory charts with 1, 5 and 15 minute ranges and a 1, 2 or 5 second refresh setting.
- **Security Center** shows live CPU, memory and disk, the security score, and the most serious open events.
- **Desktop shell** with a left rail, top strip and a new dark design system (tokens, hand-drawn icons, bundled fonts).
- **Tauri commands:** `get_app_info`, `get_system_stats`, `get_system_history`, `get_processes`, `get_connections`.
- **Tests:** 118 Rust tests and 50 frontend tests.
- **Documentation:** full `docs/` folder, rewritten README, CONTRIBUTING and SECURITY.

### Changed

- Security events and the score are fetched once for the whole app, so a status change updates every screen together.
- The process list, connections, detection and scans run off the window's main thread.
- Severity filters show counts; reviewed and dismissed events are dimmed.
- Detail panels have a Close button.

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

### Fixed

- Changing the refresh interval on System Monitor did not change how often its own live numbers updated.
- The event detail panel was narrower than intended because of a CSS ordering clash.
- An explicit refresh during a running fetch could return data from before the change.

### Removed

- The demo `greet` command.
