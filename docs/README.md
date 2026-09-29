# SentinelOS Documentation

Welcome. This folder explains everything about SentinelOS, from "what is this?" to "how do I ship it?". You do not need to know Rust, Tauri or cybersecurity to start. Each guide explains the terms it uses.

## Which guide do you need?

| I want to... | Read this |
|---|---|
| Understand what SentinelOS is and what it can do today | [User guide: using SentinelOS](user-guide/using-sentinelos.md) |
| Install and run the app on my PC | [User guide: installation](user-guide/installation.md) |
| Set up my computer to work on the code | [Development: setup](development/setup.md) |
| Find my way around the code | [Development: project structure](development/project-structure.md) |
| Add a new feature (a new Rust command and page) | [Development: adding a feature](development/adding-a-feature.md) |
| Use Git the way our team does | [Development: Git workflow](development/git-workflow.md) |
| Build an installer and release a version | [Development: build and deploy](development/build-and-deploy.md) |
| Understand how the pieces fit together | [Architecture: overview](architecture/overview.md) |
| Look up a Rust command the frontend can call | [Architecture: IPC reference](architecture/ipc-reference.md) |
| Understand what SentinelOS can and cannot do to your PC | [Security: security model](security/security-model.md) |
| See exactly why something gets flagged, or add a rule | [Security: detection rules](security/detection-rules.md) |
| Run or write tests | [Testing: testing guide](testing/testing-guide.md) |
| Fix an error | [Troubleshooting](troubleshooting.md) |
| See what is built and what is next | [Roadmap](roadmap.md) |

## A 60-second summary

SentinelOS is a **desktop app for Windows** that shows you what your computer is doing: how busy it is, which programs are running, and which programs are talking to the network. It flags suspicious behaviour using plain, listed rules, scans folders for disguised files, and explains every flag. A local AI assistant that helps explain findings is planned.

It is built with:

- **Rust** for the parts that talk to Windows (reading CPU, processes, network connections).
- **React and TypeScript** for the user interface.
- **Tauri** to glue them together and turn them into one `.exe`.

Everything runs on your machine. Nothing is sent to the internet.

## Words you will see a lot

| Term | Plain meaning |
|---|---|
| **Tauri** | A toolkit that packages a web-style interface and a Rust program into one desktop app. |
| **Frontend** | The screens you see and click. Lives in `src/`. Written in React and TypeScript. |
| **Backend / Rust core** | The part that reads information from Windows. Lives in `src-tauri/`. Written in Rust. |
| **Command** | A Rust function the frontend is allowed to call, such as `get_processes`. |
| **IPC** | "Inter-process communication". The messages that travel between the frontend and the Rust core when a command is called. |
| **Telemetry** | Measurements about the computer, such as CPU percentage. |
| **PID** | Process ID. The number Windows gives each running program. |
| **Indicator** | One reason something was flagged, such as "runs from a temporary folder". |
| **Security event** | A record that something matched the detection rules, with its reasons and evidence. |
| **SHA-256** | A fingerprint of a file's contents. The same file always gives the same fingerprint. |
| **Socket / connection** | One open network link between a program and something else. |
| **Crate** | A Rust library. |
| **Hook** | A React function whose name starts with `use`. It holds state or behaviour shared by screens. |

## Documentation rules

- Commands are written for **Windows PowerShell** unless a guide says otherwise.
- Every guide states the folder a command must be run from.
- If a guide and the code disagree, the code is right. Please fix the guide.
