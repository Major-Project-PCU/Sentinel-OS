# SentinelOS

**A Windows desktop app that shows you what your computer is doing, and will explain when something looks wrong.**

SentinelOS runs on top of Windows and brings system monitoring, process inspection, network monitoring, rule-based threat detection, a file scanner, an encrypted file vault, a controlled terminal, reports and a local AI assistant into one security-focused desktop interface. It is not an operating system or a kernel. It is a native app designed to feel like a security workstation.

Everything runs on your machine. Nothing is uploaded, and there is no account, cloud or analytics.

## Status

| Feature | State |
|---|---|
| Desktop shell and navigation | Working |
| Security Center (live CPU, memory, disk, explainable security score) | Working |
| System Monitor (history charts, refresh control) | Working |
| Process Manager (search, sort, details, digital signatures) | Working |
| Network Monitor (connections, filters, summary) | Working |
| Security Events (detection rules, evidence, review workflow) | Working |
| Threat Scanner (file and folder scan, SHA-256, disguised-file checks) | Working |
| Saved between runs (events, scans, settings, activity log) | Working |
| Secure Files (encrypted vault) | Working |
| Sentinel AI (local model through Ollama, with a built-in fallback) | Working |
| Controlled Terminal (fixed read-only commands, confirmed and logged) | Working |
| Reports (JSON and CSV) and activity log | Working |
| Notifications (in-app pop-ups and bell) | Working |

See the [roadmap](docs/roadmap.md) for every phase.

## Quick start

You need Windows 10 or 11 with Git, Node.js 22+, Rust and the Microsoft C++ Build Tools. The full walk-through with links is in [Development setup](docs/development/setup.md).

```powershell
git clone https://github.com/Major-Project-PCU/sentinel-OS.git
cd sentinel-OS
npm install
npm run tauri dev
```

The first run compiles the Rust code and takes 3 to 10 minutes. Later runs start in seconds. A window called **SentinelOS** opens.

Open the app through that window, not through <http://localhost:3000> in a browser. Live data only works inside the window.

## Commands

Run from the project root unless noted.

| Command | What it does |
|---|---|
| `npm install` | Install JavaScript dependencies |
| `npm run tauri dev` | Run the desktop app with live reload |
| `npm run build` | Type-check and build the frontend to `dist/` |
| `npm run tauri build` | Build the Windows installer |
| `npm test` | Run frontend tests (Vitest) |
| `npx tsc --noEmit` | Type-check TypeScript |
| `cargo test` | Run Rust tests (inside `src-tauri`) |
| `cargo test live_detection_report -- --ignored --nocapture` | Show how the detection rules judge your own machine (inside `src-tauri`) |
| `cargo check` | Check Rust compiles (inside `src-tauri`) |

More in the [command cheat sheet](docs/development/setup.md#command-cheat-sheet).

## Build an installer

```powershell
npm run tauri build
```

The installers appear under `src-tauri\target\release\bundle\`. See [Build and deploy](docs/development/build-and-deploy.md) for versioning, releases and code signing.

## Documentation

| Read | For |
|---|---|
| [Documentation index](docs/README.md) | Start here |
| [Installing](docs/user-guide/installation.md) and [using SentinelOS](docs/user-guide/using-sentinelos.md) | People who just want to run it |
| [Development setup](docs/development/setup.md) | New contributors |
| [Project structure](docs/development/project-structure.md) | Finding your way around the code |
| [Adding a feature](docs/development/adding-a-feature.md) | A guided walk-through |
| [Architecture](docs/architecture/overview.md) and [IPC reference](docs/architecture/ipc-reference.md) | How it fits together |
| [Security model](docs/security/security-model.md) | What the app can and cannot do |
| [Detection rules](docs/security/detection-rules.md) | Every rule, score and how to add one |
| [Testing guide](docs/testing/testing-guide.md) | Running and writing tests |
| [Troubleshooting](docs/troubleshooting.md) | Fixing errors |
| [Git workflow](docs/development/git-workflow.md) | Branches, commits, pull requests |

Also: [CONTRIBUTING](CONTRIBUTING.md), [SECURITY](SECURITY.md), [CHANGELOG](CHANGELOG.md).

## How it works

```mermaid
flowchart TB
    subgraph EXE["SentinelOS.exe"]
        UI["React + TypeScript interface"]
        CORE["Rust core (Tauri 2)"]
        UI <-->|"Tauri commands (IPC)"| CORE
    end
    CORE --> WIN["Windows: CPU, memory, disk, processes, network"]
    CORE -.->|planned| DB[("SQLite")]
    DB -.->|planned| AI["Local AI: Ollama + Mistral 7B"]
```

The interface can only call a short, explicit list of read-only Rust commands. Rust reads from Windows and returns typed data. Details in [Architecture](docs/architecture/overview.md).

## Tech stack

| Layer | Technology |
|---|---|
| Desktop shell | Tauri 2 |
| Native and system code | Rust, `sysinfo`, `netstat2`, `sha2`, `windows` (WinVerifyTrust), Tauri dialog plugin |
| Interface | React 19, TypeScript, Vite |
| Styling | Plain CSS with design tokens |
| Charts | Recharts |
| Tests | Vitest, Rust unit tests |
| Planned | SQLite with SQLx, Ollama with Mistral 7B, Playwright |

The original plan listed Tailwind CSS and shadcn/ui. They are not installed yet. The current interface uses plain CSS.

## Security principles

- **Local first.** No network requests. Fonts are bundled.
- **Read-only.** Nothing in the app deletes, ends, edits or downloads anything.
- **Evidence, not accusations.** Every detection shows its reasons and says that suspicious does not mean malicious. Severity levels are LOW, MEDIUM, HIGH and CRITICAL. The app never says "malware".
- **Rules, not guesses.** Detection is deterministic and every rule is documented. The planned AI will only explain evidence and never run commands.
- **Safe scanning.** The file scanner is read-only, refuses network paths, does not follow links and stays inside fixed limits.
- **Least privilege.** Two Tauri permissions (`core:default` and `dialog:allow-open` for the folder picker) and a strict Content Security Policy.

Details in the [security model](docs/security/security-model.md).

## Planned modules

Security Center, System Monitor, Process Manager, Network Monitor, Threat Scanner, Security Event Monitor, Secure File Vault, Sentinel AI, Controlled Terminal, Notifications, Security Reports and Settings.

### Detection pipeline

```mermaid
flowchart LR
    A[Indicators from rules] --> B[Score 0 to 100]
    B --> C["Severity: LOW / MEDIUM / HIGH / CRITICAL"]
    C --> D[Explanation and evidence]
    D --> E[Security event]
```

Example indicators: a Windows system program name running from the wrong folder, programs running from temporary folders, Office starting a command shell, connections to the internet on unusual ports, double file extensions, and Windows programs disguised as pictures. Digital signatures are checked locally with Windows' own `WinVerifyTrust`.

## Team and branches

| Person | Area | Branch |
|---|---|---|
| Ankit Singh | Frontend and desktop interface | `feature/frontend` |
| Aditya | Rust, Tauri and the Windows system layer | `feature/system-core` |
| Gauri | Security engine and threat detection | `feature/security-engine` |
| Anuj Kathal | SQLite and the local AI | `feature/ai-database` |

`main` holds stable releases only. `develop` combines finished work. Feature branches merge into `develop` through pull requests. See [Git workflow](docs/development/git-workflow.md).

## Project layout

```
src/         React + TypeScript interface
src-tauri/   Rust core and Tauri configuration
docs/        Documentation
```

A detailed tree is in [Project structure](docs/development/project-structure.md).

## Troubleshooting

The two most common problems:

- **"Port 3000 is already in use"**: an earlier dev server is still running. See the [fix](docs/troubleshooting.md#port-3000-is-already-in-use).
- **Live values show an error in Chrome**: use the SentinelOS window instead. See the [fix](docs/troubleshooting.md#invoke-is-undefined-or-cannot-read-properties-of-undefined).

## License

No license has been chosen yet. Add a `LICENSE` file (for example MIT or Apache 2.0) before publishing the project.
