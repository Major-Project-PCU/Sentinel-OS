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
| 7 | Security event engine | Done, events kept in memory | Security engine |
| 8 | Threat detection engine | Done, embedded signatures only | Security engine |
| 9 | File scanner | Done, SHA-256 only | Security engine |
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

## What each phase delivers

**Phases 7 and 8: security engine (done).** A shared event model (id, time, type, severity, evidence, status) and deterministic rules for processes, connections and files, with an explainable score. Example: a program named `svchost.exe` running from a temporary folder is flagged HIGH, with both reasons listed and a note that this is suspicious, not proven malicious. Every rule is listed in [Detection rules](security/detection-rules.md).

**Phase 9: file scanner (done).** Choose a file or folder, get size, dates, SHA-256 hash, disguised-program and double-extension checks, and a scan history. Findings become security events.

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

Also done: the file scanner refuses network and relative paths, resolves `..`, does not follow links and stays inside fixed limits (see [Security model](security/security-model.md#file-scanner-safety)).

Also done: signature checks never touch the network; heavy commands run off the main thread; the dialog plugin has only the open permission.

Still to do: audit logging, dependency review before release, code signing.

## Known gaps in finished phases

See also the limits listed in [Detection rules](security/detection-rules.md#limits-worth-knowing).

| Area | Gap | Planned in |
|---|---|---|
| System Monitor | History is lost on exit | Phase 10 |
| Process Manager | No way to end a process (intentional); catalog signatures not read | Later |
| Network Monitor | Snapshot only; very short connections can be missed | Not planned |
| Interface | No Tailwind or shadcn/ui; plain CSS with design tokens is used | Team decision |
| All | Windows only, not tested elsewhere | After v1 |
| Settings | Read-only About list | As features add options |
| Security | Events and scan history are lost on exit | Phase 10 |
| Security | No reputation checks; catalog-signed files not verified | Later |

## Out of scope for version 1

Linux and macOS builds, a custom SentinelOS Linux distribution, an enterprise or centralised server, plugin system, YARA and Sigma support, threat-intelligence feeds.
