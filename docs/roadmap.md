# Roadmap

Where the project is and what comes next. Work happens one phase at a time, and every phase must leave the app building and tested.

## Status at a glance

| Phase | Name | Status | Owner |
|---|---|---|---|
| 0 | Repository and environment | Done | All |
| 1 | Desktop shell | Done | Frontend |
| 2 | Tauri IPC foundation | Done | System core |
| 3 | Windows system telemetry | Done | System core |
| 4 | System Monitor (history, charts) | Done, history in memory only | System core |
| 5 | Process Manager | Done, with signature status | System core |
| 6 | Network Monitor | Done, observation only | System core |
| 7 | Security event engine | Done, events saved to SQLite | Security engine |
| 8 | Threat detection engine | Done, embedded signatures only | Security engine |
| 9 | File scanner | Done, SHA-256 only | Security engine |
| 10 | SQLite persistence | Done, System Monitor history not saved | AI and database |
| 11 | Sentinel AI | Done, needs Ollama for model answers | AI and database |
| 12 | AI tooling (read-only tools) | Done | AI and database |
| 13 | Secure file vault | Done, needs a security review | To be assigned |
| 14 | Controlled terminal | Done | To be assigned |
| 15 | Reporting | Done, JSON and CSV (PDF later) | To be assigned |
| 16 | Notifications | Done, in-app only | Frontend |
| 17 | Security hardening | Mostly done (see below) | All |
| 18 | Testing | Ongoing | All |
| 19 | Performance | Not started | All |
| 20 | Documentation | In progress (this folder) | All |
| 21 | Windows release | Icons and metadata done, signing not done | All |

## What each phase delivers

**Phases 7 and 8: security engine (done).** A shared event model (id, time, type, severity, evidence, status) and deterministic rules for processes, connections and files, with an explainable score. Example: a program named `svchost.exe` running from a temporary folder is flagged HIGH, with both reasons listed and a note that this is suspicious, not proven malicious. Every rule is listed in [Detection rules](security/detection-rules.md).

**Phase 9: file scanner (done).** Choose a file or folder, get size, dates, SHA-256 hash, disguised-program and double-extension checks, and a scan history. Findings become security events.

**Phase 10: SQLite (done).** Events, scan history, settings, the audit log and the vault index are saved in one local database (`sentinelos.db` in the app data folder) with versioned migrations. It uses `rusqlite` with a bundled SQLite instead of SQLx, because the app only needs simple local reads and writes and SQLx's async layer adds weight for no gain. Process and network events from an earlier session are closed as "No longer active" at startup and reopen if the same program or connection is seen again. The System Monitor history is still memory only; it is a one-hour rolling chart and was not worth writing to disk every second.

**Phases 11 and 12: Sentinel AI (done).** A local model (Mistral by default) through Ollama on `127.0.0.1` explains events using only evidence collected by read-only tools inside the app. The evidence is quoted as data, with a rule never to follow instructions found inside it. When Ollama is not running, the same page gives a plain built-in explanation, so it is useful without a model. It never acts.

**Phase 13: secure file vault (done, review pending).** Files are encrypted with XChaCha20-Poly1305 using a key from Argon2id. Names and sizes are encrypted too, every item is integrity-checked, and the vault locks when you leave the page or close the app. It should still get an independent security review before a public release.

**Phase 14: controlled terminal (done).** A fixed list of read-only Windows diagnostic commands. The frontend sends only a command id, so there is no text to inject into. Commands that reveal network or system details ask for confirmation, and every run is written to the audit log.

**Phases 15 and 16 (done).** Reports export to JSON (everything) or CSV (events) through a save dialog, and the Reports page shows the activity log. Notifications are in-app only: a pop-up and a bell list for new events at or above a severity you choose, and again only if an event gets worse. Native Windows toasts and PDF reports are not built.

**Phase 21: release.** The app icon (a shield with a radar sweep) is done for every size. Still to do: a code-signing certificate and a test on a clean Windows install.

## Security hardening already done (Phase 17 groundwork)

- Removed the unused opener plugin, leaving only `core:default` permission.
- Added a strict Content Security Policy.
- Bundled fonts so the app makes no external requests.
- Structured errors and lock-poisoning recovery in Rust.

Also done: the file scanner refuses network and relative paths, resolves `..`, does not follow links and stays inside fixed limits (see [Security model](security/security-model.md#file-scanner-safety)).

Also done: signature checks never touch the network; heavy commands run off the main thread; the dialog plugin has only the open permission.

Also done: an audit log (terminal runs, vault actions, event reviews, exports), a vault that refuses to work without a database that survives restarts, and a terminal that only accepts command ids from a fixed list.

Still to do: dependency review before release, an independent review of the vault, code signing.

## Known gaps in finished phases

See also the limits listed in [Detection rules](security/detection-rules.md#limits-worth-knowing).

| Area | Gap | Planned in |
|---|---|---|
| System Monitor | History is lost on exit (one-hour rolling chart) | Not planned |
| Process Manager | No way to end a process (intentional); catalog signatures not read | Later |
| Network Monitor | Snapshot only; very short connections can be missed | Not planned |
| Interface | No Tailwind or shadcn/ui; plain CSS with design tokens is used | Team decision |
| All | Windows only, not tested elsewhere | After v1 |
| Settings | Read-only About list | As features add options |
| Notifications | In-app only, no native Windows toast | Later |
| Security | No reputation checks; catalog-signed files not verified | Later |

## Out of scope for version 1

Linux and macOS builds, a custom SentinelOS Linux distribution, an enterprise or centralised server, plugin system, YARA and Sigma support, threat-intelligence feeds.
