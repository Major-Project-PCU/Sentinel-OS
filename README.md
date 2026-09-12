# 🛡️ SentinelOS

**A Windows-first cybersecurity desktop application, built to feel like its own security-focused operating environment.**

SentinelOS runs on top of Windows and unifies system monitoring, threat detection, network monitoring, file security, and a local AI assistant into a single desktop interface. It is **not** an actual OS or kernel — it's a native desktop app designed to *feel* like one.

> ⚠️ **Architecture note:** SentinelOS was initially scoped as a web-based SOC platform (React + Spring Boot + PostgreSQL, deployed via Docker). The project has since pivoted to a **local Windows desktop app** built on **Tauri 2 + Rust**, because it needs direct, low-latency access to Windows processes, files, and networking that a web backend can't provide well. This README reflects the current, desktop-first direction.

---

## Table of Contents

- [Overview](#overview)
- [Why a Desktop App, Not a Web Dashboard](#why-a-desktop-app-not-a-web-dashboard)
- [Modules](#modules)
- [Architecture](#architecture)
- [How It Works](#how-it-works)
- [Security Scoring Pipeline](#security-scoring-pipeline)
- [Tech Stack](#tech-stack)
- [Team & Responsibilities](#team--responsibilities)
- [Project Phases](#project-phases)
- [Git Workflow](#git-workflow)
- [Guiding Principles](#guiding-principles)
- [Getting Started](#getting-started)
- [License](#license)

---

## Overview

Modern security tooling (Splunk, Microsoft Sentinel, Wazuh) is powerful but expensive, server-based, and often overkill for an individual machine. SentinelOS takes the same core ideas — centralized monitoring, threat detection, AI-assisted analysis, incident reporting — and packages them into a **single installable Windows desktop app** with a local AI assistant that understands *your machine's own data*, not generic chat.

> 💡 **Elevator pitch:** SentinelOS is a Windows-first cybersecurity desktop application that monitors system activity, detects threats, scans files and processes, and uses a local AI assistant to explain what's happening on your machine — all in one self-contained, security-focused desktop environment.

## Why a Desktop App, Not a Web Dashboard

| | Original (Web SOC) | Current (Desktop) |
|---|---|---|
| **Frontend** | React + TS + Tailwind (web) | React + TS + Tailwind (Tauri webview) |
| **Backend** | Spring Boot + PostgreSQL | Rust core (Tauri) + SQLite |
| **AI** | FastAPI + Ollama + Qwen (server-side) | Ollama + Mistral 7B (local, on-device) |
| **Deployment** | Docker Compose, self-hosted server | Single `SentinelOS.exe` installer |
| **Reasoning** | Centralize logs across many machines | Needs direct, low-level access to one machine's processes, files, and network stack — Rust + Tauri is a far better fit than a web backend |

Both directions share the same underlying philosophy — collect data, detect threats, explain them with AI, report on them — just at a different scope (fleet-wide SOC vs. single-machine desktop guardian).

---

## Modules

The final application is planned to include:

- **Security Center** — central hub and overview
- **System Monitor** — CPU, RAM, disk, battery, uptime, network usage
- **Process Manager** — live process list with detail drill-down
- **Network Monitor** — active connections and endpoints
- **Threat/File Scanner** — on-demand file and hash scanning
- **Threat Detection Engine** — rule-based + heuristic detection
- **Security Event Monitor** — timeline of generated security events
- **Secure File Vault** — protected storage for sensitive files
- **Local AI Assistant (Sentinel AI)** — natural-language Q&A over your own system data
- **Controlled Terminal** — sandboxed terminal with restricted capabilities
- **Notifications** — real-time alerts across the desktop shell
- **Security Reports** — generated summaries for review/documentation
- **Settings** — app configuration and preferences

---

## Architecture

```mermaid
flowchart TB
    EXE["🖥️ SentinelOS.exe"]

    subgraph UI["React + TypeScript + Tailwind + shadcn/ui (inside Tauri webview)"]
        U1[Security Center]
        U2[System Monitor]
        U3[Process Manager]
        U4[Network Monitor]
        U5[Threat / File Scanner]
        U6[Secure File Vault]
        U7[Sentinel AI Chat]
        U8[Controlled Terminal]
        U9[Notifications & Reports]
    end

    subgraph Core["Rust Core (Tauri 2)"]
        R1[System Monitor Module]
        R2[Process Manager Module]
        R3[Network Monitor Module]
        R4[Security Engine]
        R5[AI Gateway]
    end

    subgraph Data["SQLite + SQLx"]
        D1[(Process Snapshots)]
        D2[(Network Connections)]
        D3[(Security Events / Threats)]
        D4[(Scan Results / File Metadata)]
        D5[(AI Conversations / Messages)]
        D6[(Audit Logs / Settings)]
    end

    subgraph AI["Local AI"]
        A1[Ollama Runtime]
        A2[Mistral 7B Instruct - GGUF Q2_K]
    end

    EXE --> UI
    UI <-->|Tauri IPC| Core
    R1 & R2 & R3 --> R4
    R1 & R2 & R3 & R4 --> Data
    R4 -->|Structured Events| R5
    R5 <--> AI
    R5 <--> Data
    UI <-->|Chat & Explanations| R5

    style Core fill:#111827,color:#fff,stroke:#10b981
    style AI fill:#1f2937,color:#fff,stroke:#6366f1
    style Data fill:#0f172a,color:#fff,stroke:#38bdf8
    style UI fill:#1e1b2e,color:#fff,stroke:#f59e0b
```

**High-level flow:**

```
             SentinelOS.exe
                   |
            React + Tauri
                   |
               Rust Core
                   |
   ---------------------------------
   |               |               |
System          Security        Network
Monitor          Engine         Monitor
   |               |               |
   ----------- SQLite -------------
                   |
              AI Gateway
                   |
                Mistral
                   |
            Local GGUF Model
```

---

## How It Works

```mermaid
sequenceDiagram
    participant Win as Windows System
    participant Rust as Rust Core
    participant Sec as Security Engine
    participant DB as SQLite
    participant AI as Sentinel AI (Mistral / Ollama)
    participant UI as React Desktop UI

    Win->>Rust: Raw system data (CPU, RAM, processes, network, files)
    Rust->>DB: Store snapshots (process, network, file metadata)
    Rust->>Sec: Pass structured system data
    Sec->>Sec: Apply detection rules & heuristics
    alt Suspicious indicator found
        Sec->>DB: Store security event (score, evidence, severity)
        Sec->>UI: Push real-time alert / notification
        UI->>AI: "Why was this alert generated?"
        AI->>DB: get_security_event(id) / get_process_details(pid)
        DB-->>AI: Structured evidence
        AI-->>UI: Plain-language explanation + recommendation
        UI->>Sec: Analyst marks reviewed / resolved
        Sec->>DB: Update event status
        Sec->>UI: Generate security report
    else Normal activity
        Sec->>DB: Log routine snapshot only
    end
```

### Step-by-step summary

1. **Rust core collects** live system data — CPU, RAM, disk, processes, network connections, file metadata.
2. Data is **stored in SQLite** as structured snapshots.
3. The **security engine** evaluates the data against detection rules and heuristics.
4. Suspicious indicators generate a **security event** with an evidence trail — not an automatic "malware" verdict.
5. **Sentinel AI** (Mistral 7B via Ollama) is queried through controlled functions (`get_process_details`, `get_security_event`, etc.) to explain the finding in plain language.
6. The **desktop UI** surfaces the alert, lets the analyst/user investigate, and lets them ask Sentinel AI follow-up questions.
7. Resolved events feed into **security reports** for later review.

---

## Security Scoring Pipeline

Gauri's security engine turns raw indicators into a structured, explainable verdict — never a blunt "this is malware" claim:

```mermaid
flowchart TD
    A[Raw Indicators] --> B[Security Score]
    B --> C[Risk Assessment]
    C --> D[Evidence Collected]
    D --> E[Severity Rating]
    E --> F[Recommendation]

    E --> G1[LOW]
    E --> G2[MEDIUM]
    E --> G3[HIGH]
    E --> G4[CRITICAL]
```

**Example process-level indicators checked:**
- Unsigned executables
- Executables running from temporary/suspicious locations
- Suspicious parent-child process relationships
- Unusually high resource usage
- Suspicious command-line patterns

**Network-level indicators:**
- Unusual outbound connections
- Suspicious ports
- Unexpected network activity
- Process/network anomalies

**File-level indicators:**
- SHA-256 / MD5 hashing
- File type and metadata mismatches
- Suspicious or double extensions
- Executables in unusual locations

> Every finding is presented with its **evidence and uncertainty** — the system explains *why* something looks suspicious rather than asserting it's confirmed malware.

---

## Tech Stack

```mermaid
flowchart LR
    subgraph Frontend
        F1[React]
        F2[TypeScript]
        F3[Vite]
        F4[Tailwind CSS]
        F5[shadcn/ui]
        F6[Recharts]
    end
    subgraph Desktop
        DT1[Tauri 2]
    end
    subgraph SystemLayer["Core / System Layer"]
        S1[Rust]
    end
    subgraph Database
        DB1[SQLite]
        DB2[SQLx]
    end
    subgraph AIStack["AI"]
        AI1[Ollama]
        AI2[Mistral 7B Instruct GGUF Q2_K]
    end
    subgraph Testing
        T1[Vitest]
        T2[Rust tests]
        T3[Playwright]
    end

    Frontend --> Desktop --> SystemLayer
    SystemLayer <--> Database
    SystemLayer <--> AIStack
    Testing -.-> Frontend
    Testing -.-> SystemLayer
```

| Layer | Technology |
|---|---|
| **Frontend** | React, TypeScript, Vite, Tailwind CSS, shadcn/ui and other UI libraries |
| **Desktop** | Tauri 2 |
| **Core / System Layer** | Rust |
| **Database** | SQLite + SQLx (with migrations) |
| **AI** | Local LLM — Mistral 7B Instruct (GGUF Q2_K) via Ollama initially |
| **Charts** | Recharts |
| **Testing** | Vitest, Rust tests, Playwright |
| **Version Control** | Git + GitHub |

We deliberately **do not use Spring Boot or PostgreSQL** — this is a local desktop application that needs direct interaction with Windows processes, files, networking, and system resources, which Rust + Tauri handles far better than a web server stack.

---

## Team & Responsibilities

| Person | Area | First Goal |
|---|---|---|
| **Ankit Singh** | Frontend + Desktop UI | Make SentinelOS look and behave like a desktop environment |
| **Aditya** | Rust + Windows System Layer | Get real system data (CPU/RAM/disk/process/network) flowing: Windows → Rust → Tauri → React |
| **Gauri** | Security Engine + Threat Detection | Build a real security engine that turns system information into structured security events |
| **Anuj Kathal** | Database + AI | Stand up SQLite/SQLx and get Mistral running locally, ready to analyze SentinelOS data |

### Ankit Singh — Frontend + Desktop UI
- React + TypeScript project setup, Tailwind + shadcn/ui
- Main SentinelOS desktop shell: sidebar/dock, app launcher, internal windows, notifications, clock/system status, theming
- Reusable UI components
- Initial screens for Security Center, System Monitor, Process Manager, Network Monitor, Threat Scanner, Secure Files, Sentinel AI, Terminal, Settings
- Mock data is fine short-term, but the UI must be structured to swap in real Rust data later

### Aditya — Rust + Windows System Layer
- Tauri + Rust project setup and structure
- React ↔ Rust communication (IPC)
- CPU, RAM, disk, battery, network usage, and system uptime monitoring
- **Process Manager data:** PID, process name, CPU usage, RAM usage, parent process, executable path, user, start time
- **Network Monitor data:** local address/port, remote address/port, protocol, connection state, associated process
- Target: Windows → Rust → Tauri → React, replacing mock data with real system information

### Gauri — Security Engine + Threat Detection
- Design the security event structure and overall detection system
- Process, network, and file-level indicator detection (see [Security Scoring Pipeline](#security-scoring-pipeline))
- Build the scoring pipeline: Security Score → Risk Assessment → Evidence → Severity → Recommendation (LOW/MEDIUM/HIGH/CRITICAL)
- Ensure suspicious ≠ confirmed malware — always explain evidence and uncertainty

### Anuj Kathal — Database + AI
- SQLite + SQLx setup with proper migrations
- Initial tables: settings, process snapshots, network connections, security events, threats, scan results, file metadata, AI conversations, AI messages, audit logs
- Local AI setup: Mistral 7B Instruct (GGUF Q2_K) via Ollama
- Controlled query functions the AI can call: `get_system_stats()`, `get_process_details(pid)`, `get_network_connection(id)`, `get_security_event(id)`, `get_recent_threats()`, `get_security_score()`
- Hard constraint: the AI must **never** directly execute commands, delete files, modify the registry, or disable security software — it explains and recommends, it doesn't act

---

## Project Phases

**Phase 1 — Foundations (current phase):**

| Owner | Deliverable |
|---|---|
| Ankit | SentinelOS desktop shell + UI |
| Aditya | Rust/Tauri foundation + real system monitoring |
| Gauri | Security engine structure + initial detection rules |
| Anuj | SQLite/SQLx + local Mistral setup |

**Phase 2 — Integration:** once the four foundations work independently, connect real Rust/system data into the UI, feed security engine output into the AI gateway, and wire the AI's controlled functions into SQLite.

**Guiding principle:** ship 10–12 features that work end-to-end and look professional, rather than 50 half-working ones.

---

## Git Workflow

```mermaid
gitGraph
    commit id: "init"
    branch develop
    checkout develop
    commit id: "setup"
    branch feature/frontend
    checkout feature/frontend
    commit id: "desktop shell"
    checkout develop
    branch feature/system-core
    checkout feature/system-core
    commit id: "rust+tauri"
    checkout develop
    branch feature/security-engine
    checkout feature/security-engine
    commit id: "detection rules"
    checkout develop
    branch feature/ai-database
    checkout feature/ai-database
    commit id: "sqlite+mistral"
    checkout develop
    merge feature/frontend
    merge feature/system-core
    merge feature/security-engine
    merge feature/ai-database
    checkout main
    merge develop
```

**Branches:**
- `main` — stable, installable builds only
- `develop` — integration branch
- `feature/frontend` — Ankit
- `feature/system-core` — Aditya
- `feature/security-engine` — Gauri
- `feature/ai-database` — Anuj

**Rules:**
- Never push unfinished work directly to `main`.
- Test your changes before merging.
- Communicate with the team about what changed before merging into `develop`.

---

## Guiding Principles

- This is a **desktop app that feels like an OS**, not an actual operating system or kernel.
- A suspicious indicator is **not** automatically malware — always show evidence and acknowledge uncertainty.
- Sentinel AI **explains and recommends**; it never executes commands, deletes files, modifies the registry, or disables security software.
- Favor a smaller set of features that are fully integrated and polished over a long list of half-working ones.
- Structure the frontend so mock data can be swapped for real Rust/system data without rework.

---

## Getting Started

> ⚠️ Update this section with real setup steps once the Phase 1 foundations land.

```bash
# Clone the repository
git clone https://github.com/Major-Project-PCU/sentinel-OS.git
cd sentinel-OS

# Frontend setup
npm install
npm run tauri dev

# Rust core (handled automatically by `tauri dev`, or run standalone for testing)
cargo build

# Local AI (one-time setup)
ollama pull mistral:7b-instruct-q2_K
ollama serve
```

---

## License

This project is open source. Add your chosen license (e.g., MIT, Apache 2.0) here.