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
| 5 | Process Manager | Done, no signature status yet | System core |
| 6 | Network Monitor | Done, observation only | System core |
| 7 | Security event engine | Not started | Security engine |
| 8 | Threat detection engine | Not started | Security engine |
| 9 | File scanner | Not started | Security engine |
| 10 | SQLite persistence | Not started | AI and database |
| 11 | Sentinel AI | Not started | AI and database |
| 12 | AI tooling (read-only tools) | Not started | AI and database |
| 13 | Secure file vault | Not started | To be assigned |
| 14 | Controlled terminal | Not started | To be assigned |
| 15 | Reporting | Not started | To be assigned |
| 16 | Notifications | Not started | Frontend |
| 17 | Security hardening | Partly started (see below) | All |
| 18 | Testing | Ongoing | All |
| 19 | Performance | Not started | All |
| 20 | Documentation | In progress (this folder) | All |
| 21 | Windows release | Not started | All |

## What each upcoming phase delivers

**Phases 7 and 8: security engine.** A shared event model (id, time, type, severity, evidence, status) and deterministic rules. Example: an unsigned program running from a temporary folder that opens an outbound connection is flagged HIGH, with the three reasons listed and a note that this is suspicious, not proven malicious.

**Phase 9: file scanner.** Choose a file or folder, get size, dates, SHA-256 hash, suspicious extension and path checks, and a scan history.

**Phase 10: SQLite.** Saves events, snapshots, scan results and settings between runs, using SQLx and versioned migrations. Also moves the System Monitor history out of memory.

**Phases 11 and 12: Sentinel AI.** A local Mistral 7B model through Ollama that explains events using only structured evidence, through read-only tools. It never acts.

**Phase 13: secure file vault.** Encrypted local storage using established cryptography libraries. Needs a security review before it is called done.

**Phase 14: controlled terminal.** A fixed list of read-only diagnostic commands, with confirmation and an audit log for anything sensitive.

**Phases 15 and 16.** Local JSON reports (CSV and PDF later) and non-spammy notifications.

**Phase 21: release.** Signed installer, icon and version metadata, tested on a clean Windows install.

## Security hardening already done (Phase 17 groundwork)

- Removed the unused opener plugin, leaving only `core:default` permission.
- Added a strict Content Security Policy.
- Bundled fonts so the app makes no external requests.
- Structured errors and lock-poisoning recovery in Rust.

Still to do: input validation for path-taking commands, audit logging, dependency review before release, code signing.

## Known gaps in finished phases

| Area | Gap | Planned in |
|---|---|---|
| System Monitor | History is lost on exit | Phase 10 |
| Process Manager | No signature status; no way to end a process (intentional) | Phase 8 and later |
| Network Monitor | No flagging of unusual connections; snapshot only | Phase 8 |
| Interface | No Tailwind or shadcn/ui; plain CSS with design tokens is used | Team decision |
| All | Windows only, not tested elsewhere | After v1 |
| Settings | Read-only About list | As features add options |

## Out of scope for version 1

Linux and macOS builds, a custom SentinelOS Linux distribution, an enterprise or centralised server, plugin system, YARA and Sigma support, threat-intelligence feeds.
