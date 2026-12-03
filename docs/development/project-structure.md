# Project structure

A map of the repository. Paths are relative to the project root.

```
sentinel-OS/
|-- README.md                  Project overview
|-- CONTRIBUTING.md            How to contribute
|-- SECURITY.md                How to report a vulnerability
|-- CHANGELOG.md               What changed in each version
|-- package.json               JavaScript dependencies and npm scripts
|-- vite.config.ts             Frontend dev server settings (port 3000)
|-- tsconfig.json              TypeScript settings
|-- index.html                 The single HTML page the app loads
|-- docs/                      This documentation
|-- public/                    Static files copied as they are
|-- src/                       FRONTEND (React + TypeScript)
`-- src-tauri/                 BACKEND (Rust + Tauri)
```

## Frontend: `src/`

```
src/
|-- main.tsx                   Entry point. Loads fonts and mounts <App />.
|-- App.tsx                    Chooses which page to show for the selected menu item.
|-- App.css                    All styles (plain CSS using design tokens).
|-- styles/
|   |-- tokens.css             Colours, fonts and radii used everywhere.
|   |-- security.css           Styles for severity tags, events and the scanner.
|   |-- tools.css              Bell, pop-ups, vault, terminal, Sentinel AI.
|   `-- components.css         Badges, chips, detail panels, notices, settings.
|-- layouts/
|   `-- DesktopShell.tsx       The left rail, top strip and page area.
|-- pages/                     One file per screen.
|   |-- SecurityCenter.tsx
|   |-- SystemMonitor.tsx
|   |-- ProcessManager.tsx
|   |-- NetworkMonitor.tsx
|   |-- SecurityEvents.tsx
|   |-- ThreatScanner.tsx
|   |-- SecureFiles.tsx        The encrypted vault.
|   |-- SentinelAI.tsx         Ask about events (local model or built-in).
|   |-- Terminal.tsx           The fixed list of read-only commands.
|   |-- Reports.tsx            Report export and the activity log.
|   `-- Settings.tsx
|-- components/                Small reusable pieces.
|   |-- icons.tsx              The line icons and the SentinelOS logo.
|   |-- Notifications.tsx      The bell and the pop-ups.
|   |-- MetricRow.tsx          A label + bar + value row.
|   |-- HistoryChart.tsx       A Recharts area chart.
|   |-- Segmented.tsx          A row of toggle buttons.
|   |-- SortHeader.tsx         Sortable table header.
|   |-- DetailPanel.tsx        Side panel with Close and Escape.
|   |-- StaleNotice.tsx        "Live updates paused" message.
|   `-- SeverityTag.tsx        LOW / MEDIUM / HIGH / CRITICAL label.
|-- features/modules/
|   |-- moduleRegistry.ts      The list of pages: name, icon, description.
|   `-- navigation.ts          Navigate to a page with an event or process selected.
|-- stores/                  State shared by the whole app.
|   |-- security.tsx           One feed of security events and the score.
|   |-- notifications.tsx      New-event pop-ups and the bell list.
|   `-- refreshInterval.ts     The refresh setting, shared and remembered.
|-- hooks/                     Reusable React logic.
|   |-- usePolling.ts          Call a function every N seconds, safely.
|   |-- useRefreshInterval.ts  The user's chosen refresh speed.
|   |-- useSystemStats.ts      Latest CPU/memory/disk reading.
|   |-- useSecurity.ts         Security events and the score (from the shared store).
|   |-- useSearchShortcut.ts   Ctrl+F or / focuses the page search.
|   `-- useAppInfo.ts          App name and version.
|-- services/
|   |-- systemApi.ts           System, process and network calls, with types.
|   |-- securityApi.ts         Security events, score and scanner calls, with types.
|   `-- toolsApi.ts            Vault, terminal, AI, report and storage calls, with types.
`-- utils/                     Plain functions, easy to test.
    |-- format.ts              Turn numbers into "12.4 GB", "3h 5m", etc.
    |-- processTable.ts        Filter and sort processes.
    |-- connectionTable.ts     Filter, sort and summarise connections.
    |-- securityEvents.ts      Filter, sort and word security events.
    |-- notifications.ts       Decide which events deserve a pop-up.
    `-- errors.ts              Turn any error into readable text.
```

Test files sit next to the code they test and end in `.test.ts`.

### Rules of thumb

- **A page never calls `invoke` directly.** It uses a hook, and the hook uses a function from `services/systemApi.ts`. This keeps Rust calls in one place.
- **Logic goes in `utils/`, not in components.** Pure functions are easy to test.
- **Colours come from `tokens.css`.** Do not type hex colours into components (the charts are the one exception, because the chart library needs literal values).

## Backend: `src-tauri/`

```
src-tauri/
|-- Cargo.toml                 Rust dependencies and package info
|-- tauri.conf.json            Window, security policy and bundle settings
|-- capabilities/
|   `-- default.json           What the frontend is permitted to do
|-- icons/                     App icons used by the installer
`-- src/
    |-- main.rs                Starts the app (do not put logic here)
    |-- lib.rs                 Wires everything together and lists the commands
    |-- error.rs               The error type sent back to the frontend
    |-- db.rs                  SQLite: events, scans, settings, audit log, vault index
    |-- vault.rs               Encryption, key handling and vault file operations
    |-- terminal.rs            The fixed command list and the safe runner
    |-- ai.rs                  Ollama client, read-only evidence tools, built-in answers
    |-- report.rs              JSON and CSV report building
    |-- commands/              The thin layer the frontend can call
    |   |-- app.rs             get_app_info
    |   |-- system.rs          get_system_stats, get_system_history
    |   |-- processes.rs       get_processes
    |   |-- network.rs         get_connections
    |   |-- security.rs        Events, score, detection and scanning
    |   |-- vault.rs           Vault commands
    |   |-- terminal.rs        Terminal commands
    |   |-- ai.rs              Sentinel AI commands
    |   `-- reports.rs         Report export and audit log
    |-- system/                CPU, memory, disk, processes
    |   |-- mod.rs             Reads the numbers and runs the 1-second sampler
    |   |-- history.rs         The bounded one-hour history
    |   |-- processes.rs       Reads the process list
    |   |-- signature.rs       Digital signature check and cache
    |   `-- models.rs          The data shapes sent to the frontend
    |-- network/               Network connections
    |   |-- mod.rs             Reads connections and classifies addresses
    |   `-- models.rs          The data shapes sent to the frontend
    |-- security/              Detection
    |   |-- rules.rs           Every detection rule (pure functions)
    |   |-- scoring.rs         Score, severity, confidence, explanation text
    |   |-- store.rs           Event store: de-duplication and status
    |   |-- posture.rs         The Security Center score
    |   |-- scan.rs            Runs a scan and records events
    |   `-- models.rs          Event, indicator and finding types
    `-- filesystem/            Files
        `-- scanner.rs         Path validation, bounded walk, SHA-256
```

### How the Rust layers relate

```
commands/   ->   system/ or network/   ->   Windows
(boundary)       (real work)                (through libraries)
```

- **`commands/`** is deliberately thin. A command locks some shared state, calls a function elsewhere and returns the result. This is the only surface the frontend can touch.
- **`system/` and `network/`** hold the real logic and the unit tests.
- **`models.rs`** files define the structs that become JSON. Their field names must match the TypeScript interfaces in `services/systemApi.ts`.

## Generated folders (never edit, never commit)

| Folder | Created by | Contains |
|---|---|---|
| `node_modules/` | `npm install` | JavaScript libraries |
| `dist/` | `npm run build` | The built frontend |
| `src-tauri/target/` | `cargo` | Rust build output and installers |
| `src-tauri/gen/` | Tauri | Generated schema files |

They are listed in `.gitignore`.
