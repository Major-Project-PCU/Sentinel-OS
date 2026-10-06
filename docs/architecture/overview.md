# Architecture overview

How SentinelOS is put together, explained from the outside in.

## The big picture

SentinelOS is **one program** made of two halves that talk to each other:

```mermaid
flowchart TB
    subgraph EXE["SentinelOS.exe (one desktop app)"]
        subgraph FE["Frontend: what you see"]
            UI["React + TypeScript screens"]
        end
        subgraph BE["Rust core: what talks to Windows"]
            CMD["Commands (the doorway)"]
            SYS["system: CPU, memory, disk, processes"]
            NET["network: connections"]
        end
        UI <-->|"IPC messages"| CMD
        CMD --> SYS
        CMD --> NET
    end
    SYS --> WIN["Windows"]
    NET --> WIN
```

- The **frontend** cannot read your CPU or your processes. A web page is not allowed to.
- The **Rust core** can, but it has no screen.
- **Tauri** shows the frontend in a small browser window (WebView2) and lets it call Rust functions safely.

## Why two halves?

| Need | Best tool |
|---|---|
| Fast, safe access to Windows internals | Rust |
| Flexible, good-looking screens and charts | React and TypeScript |
| Ship as one small `.exe` instead of a server plus a website | Tauri |

## How a request travels

What happens when you open the Process Manager:

```mermaid
sequenceDiagram
    participant Page as ProcessManager page
    participant Hook as usePolling
    participant API as systemApi.ts
    participant Tauri as Tauri IPC
    participant Cmd as get_processes command
    participant Mon as ProcessMonitor
    participant Win as Windows

    Page->>Hook: I need processes, refresh every 2s
    Hook->>API: getProcesses()
    API->>Tauri: invoke("get_processes")
    Tauri->>Cmd: call the Rust function
    Cmd->>Mon: lock and collect()
    Mon->>Win: list processes (sysinfo)
    Win-->>Mon: raw data
    Mon-->>Cmd: Vec of ProcessInfo
    Cmd-->>Tauri: serialise to JSON
    Tauri-->>API: JSON
    API-->>Hook: typed ProcessInfo[]
    Hook-->>Page: data (or error)
```

1. The page asks a **hook** for data.
2. The hook calls a **service function**, which calls `invoke("get_processes")`.
3. Tauri delivers the message to the matching **Rust command**.
4. The command asks the **monitor** to read from Windows, and the result is turned into **JSON**.
5. JSON returns to the page, typed as `ProcessInfo[]`, and the table redraws.

## The layers in detail

### Frontend

| Layer | Folder | Job |
|---|---|---|
| Pages | `src/pages` | One screen each. Layout and wording. |
| Components | `src/components` | Reusable visual pieces. |
| Hooks | `src/hooks` | Fetching, refreshing and remembering settings. |
| Services | `src/services` | The only place that calls Rust. Holds the TypeScript types. |
| Utils | `src/utils` | Pure functions: formatting, filtering, sorting. |

### Rust core

| Layer | Folder | Job |
|---|---|---|
| Commands | `src-tauri/src/commands` | The doorway. Thin. No logic. |
| System | `src-tauri/src/system` | CPU, memory, disk, processes, history. |
| Network | `src-tauri/src/network` | Connections and address classification. |
| Security | `src-tauri/src/security` | Detection rules, scoring, the event store and the Security Center score. |
| Filesystem | `src-tauri/src/filesystem` | The bounded, read-only file scanner. |
| Errors | `src-tauri/src/error.rs` | One error shape for everything. |
| State | `src-tauri/src/lib.rs` | `AppState`, shared by all commands. |

## Frontend state

- **One security feed.** `src/stores/security.tsx` polls events and the score once for the whole app. The rail badge, Security Center, Process Manager, Network Monitor and Security Events all read it, so marking an event reviewed updates every screen at once.
- **One refresh setting.** `src/stores/refreshInterval.ts` is a small shared store. Changing the interval in Settings or System Monitor applies everywhere immediately and is remembered.
- **Navigation with a target.** `navigate(page, { eventId })` or `navigate(page, { pid })` opens a page with something already selected. That is how the Security Center opens an event, and an event jumps to its process.
- **Polling rules.** `usePolling` never runs two calls at once, pauses while the window is hidden, and `await refresh()` always returns data newer than the request. If a refresh fails but older data exists, pages keep showing it with a "live updates paused" notice.

## Shared state and threads

Several things happen at once, so shared data is protected.

```mermaid
flowchart LR
    T["Sampler thread<br/>(every 1 second)"] -->|"push a sample"| S[("TelemetryStore<br/>latest + 1 hour of history")]
    C1["get_system_stats"] -->|read| S
    C2["get_system_history"] -->|read| S
    C3["get_processes"] --> P[("ProcessMonitor")]
    C4["get_connections"] --> N[("NetworkMonitor")]
```

- A **background thread** samples CPU, memory and disk once a second and stores the result. That is why the System Monitor has history even while you are on another page.
- The store is a **ring buffer** of 3,600 samples (one hour). When full, the oldest sample is dropped, so memory use stays flat.
- Each shared object sits behind a **mutex** (a lock so only one thread uses it at a time). If a thread ever panics while holding a lock, the app recovers the data instead of crashing every later call.
- The first sample is taken **before** the window opens, so commands never see an empty store.

### Why CPU needs two readings

CPU usage is "how much did the counters change since last time". One reading alone gives 0%. That is why the sampler and the process monitor keep their `System` object alive between calls instead of creating a new one each time.

## Libraries and why they were chosen

| Library | Used for | Why |
|---|---|---|
| `tauri` | App shell and IPC | Small, secure, Rust-native. |
| `sysinfo` | CPU, memory, disk, processes, users | Well maintained. Avoids hand-written Windows FFI. |
| `netstat2` | Listing sockets with owning PIDs | Same. Uses the Windows IP Helper API underneath. |
| `serde` | Rust structs to JSON | The standard. |
| `react` | Screens | Team knowledge, large ecosystem. |
| `recharts` | Charts | Simple React API. Loaded only on the System Monitor page. |
| `vitest` | Frontend tests | Fast, works with Vite. |
| `@fontsource/*` | Fonts | Bundles fonts so no request leaves the machine. |

## Design decisions worth knowing

1. **Local first.** No server, no cloud, no telemetry.
2. **Observe, do not act.** Every command today is read-only.
3. **Real or nothing.** If data does not exist yet, the interface says so rather than showing a fake number. The Security Center says "scoring pending" instead of inventing a score.
4. **Commands are a small, explicit surface.** The frontend can only call functions listed in `lib.rs`.
5. **Events, scan reports and settings are saved to SQLite.** The event store keeps events in memory and tracks which ones changed; `SecurityState::flush` writes only those. The System Monitor history stays in memory only.
6. **Windows first.** The libraries used are cross-platform, so Linux and macOS support later is possible, but only Windows is tested.

## The security pipeline

```mermaid
flowchart LR
    P["Process list"] --> R["Rules<br/>(pure functions)"]
    C["Connections"] --> R
    F["Files you scan"] --> S["Scanner<br/>(gathers facts)"]
    S --> R
    R --> SC["Score and severity"]
    SC --> ST[("Event store<br/>(memory)")]
    ST --> UI["Security Events page"]
    ST --> POS["Security Center score"]
```

- A **background thread** runs the process and network rules every 15 seconds (first run after 5). "Check now" runs them immediately.
- The **file scanner** only gathers facts (hash, size, whether it starts with a Windows program marker). It does not judge them. The **rules** judge, so all decision logic lives in one place and is easy to test.
- Rules are **pure functions**: given the same input they return the same indicators. They never touch the disk, the network or the OS.
- The **event store** de-duplicates, tracks Open, Reviewed and Dismissed, and re-opens a dismissed event only if it gets worse.
- The **Security Center score** is `100` minus a fixed penalty per open event, so anyone can check the arithmetic.
- A file scan runs on a **worker thread** and holds the security lock only at the end, so the window never freezes.
- **Signatures** are checked in the detection pass, outside any lock, and cached. The process list only reads the cache.
- Heavy commands (process list, connections, detection, scans) are `async` and run on background threads. Tauri would otherwise run them on the window's main thread.

Details: [Detection rules](../security/detection-rules.md).

## Planned additions

```mermaid
flowchart LR
    SYS[system] --> SEC["Security engine<br/>(done)"]
    NET[network] --> SEC
    SEC --> DB[("SQLite")]
    DB --> AI["AI gateway + local Mistral<br/>(Phase 11-12)"]
    SEC --> UI[Events and alerts]
    AI --> UI
```

The AI will never decide what is malicious. Deterministic rules in the security engine detect; the AI only explains the evidence it is given. See the [Security model](../security/security-model.md).
