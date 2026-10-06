# Security model

What SentinelOS can and cannot do, how it protects itself, and the rules every contributor follows. SentinelOS is a **defensive** tool. It watches and explains. It does not attack, and today it does not change anything on your PC.

## Principles

1. **Local first.** No cloud, no accounts, no analytics. Nothing leaves the machine.
2. **Read-only by default.** Every command reads information. None deletes, kills, edits or downloads anything.
3. **Confirmation for anything risky.** When actions arrive (ending a process, deleting a file), they will need an explicit click from the user.
4. **Evidence, not accusations.** A detection is a suspicion with reasons, never a verdict. The rules are listed in [Detection rules](detection-rules.md).
5. **Least privilege.** The app only asks for the permissions it uses.
6. **Honest interface.** If something is not measured yet, the screen says so.

## What the app can do today

| Area | Access |
|---|---|
| CPU, memory, disk, uptime | Read |
| Process list (name, PID, user, path, command line) | Read |
| Digital signatures of programs | Read, locally only (no revocation or network lookups) |
| Network connection table | Read |
| Files | Read-only when you scan a path (see [file scanner safety](#file-scanner-safety)). Writes only to its own app data folder, to a report or restored file you chose in a save dialog (never overwriting a vault restore), and deletes an original only if you tick the vault option |
| Local database | Read and write, in the app data folder only |
| Registry | No access |
| Firewall, antivirus, services | No access |
| Running commands | Only the fixed list in the Terminal, with no shell and no arguments from the user |
| Internet | No requests. Sentinel AI talks only to Ollama on `127.0.0.1` |

The riskiest abilities are the vault (it can delete an original on request), the terminal (it starts programs) and Sentinel AI (it reads text from the machine). Each has its own limits, described below.

## Vault safety

- Key: Argon2id over your passphrase and a random salt. Cipher: XChaCha20-Poly1305 with a fresh random nonce per item. Both come from established libraries; there is no custom cryptography.
- File names, sizes and hashes are encrypted. Each item's id is bound into its ciphertext, so swapping two stored files is detected.
- The key is held in memory only while the vault is open. It is wiped when you lock, leave the page or close the app.
- If the database cannot be opened, the vault refuses to work, because a vault created without a saved salt could never be opened again.
- Limits: a forgotten passphrase cannot be recovered. Malware running as you while the vault is open can read it. Deleting an original does not securely erase it from the disk, and files up to 256 MB are read into memory.

## Terminal safety

- The frontend sends a command id, never text. Programs are looked up in the Windows System32 folder by name, not through PATH.
- No shell is involved, so there is no quoting to get wrong.
- Output is capped, commands time out after 25 seconds, and each run is written to the audit log.

## Sentinel AI safety

- It connects only to `127.0.0.1`, and the address is fixed in code.
- It can only use read-only tools that return text about events and the score. It has no tool that changes anything.
- Evidence is wrapped as quoted data, long fields are cut, and line breaks are removed. The prompt tells the model not to follow instructions found inside the evidence. This lowers the risk of prompt injection but cannot remove it, which is why the model is not given any way to act.
- Answers can be wrong. The built-in fallback uses only the engine's own wording.

## How the app protects itself

### 1. A small, explicit doorway

The frontend can only call Rust functions listed in `src-tauri/src/lib.rs`. Anything not listed does not exist to the interface. See the [IPC reference](../architecture/ipc-reference.md).

### 2. Tauri capabilities (permissions)

`src-tauri/capabilities/default.json` grants the main window `core:default` and `dialog:allow-open` only. The dialog permission lets the Threat Scanner show the Windows folder and file picker; it cannot save, write or read files by itself. The opener plugin, which can open links and files, was **removed** because nothing used it. Before adding a plugin or permission, write down what needs it.

### 3. Content Security Policy (CSP)

`src-tauri/tauri.conf.json` sets a strict CSP. In plain terms, the page may only load scripts, styles, images and fonts from the app itself, may not embed frames or plugins, and may only talk to the Rust core.

| Directive | Value | Effect |
|---|---|---|
| `default-src` | `'self'` | Everything must come from the app. |
| `script-src` | `'self'` | No inline scripts, no remote scripts. |
| `connect-src` | `'self' ipc: http://ipc.localhost` | Only talks to the Rust core, not the internet. |
| `object-src` | `'none'` | No plugins. |
| `frame-ancestors` | `'none'` | Cannot be embedded in another page. |
| `form-action` | `'none'` | No form submissions. |

`style-src` allows `'unsafe-inline'` because the chart library sets inline styles. This is a known, accepted trade-off.

A separate `devCsp` is used while developing so the live-reload connection works. It is not shipped.

### 4. Fonts are bundled

Fonts come from npm packages and ship inside the app. Earlier versions loaded fonts from Google, which would have sent a request from every user's machine. That was removed to keep the "nothing leaves the machine" promise true.

### 5. Safe error handling

- Rust returns `Result` with a structured `AppError` instead of crashing.
- A crashed background thread cannot brick later requests: locks recover from being "poisoned".
- Messages shown to users describe what happened, not internal file paths or stack traces.

### 6. Bounded resources

- History is capped at one hour, so memory does not grow forever.
- Command lines are cut at 512 characters.
- Polling pauses while the window is hidden and never overlaps.

## File scanner safety

The Threat Scanner is the only feature that reads your files, so it has its own rules.

- **Read-only.** Files are opened for reading. They are never changed, moved, renamed, quarantined, deleted or uploaded.
- **You choose the path.** Nothing is scanned in the background.
- **No network paths.** `\\server\share`, `//server`, device paths (`\\.\`, `\\?\`) and paths that resolve to a network location are refused. Opening a network path makes Windows send your credentials to that server, which a security tool must never do because of a pasted string.
- **Full local paths only.** Relative paths (`..\..\`) are refused. The path is resolved to its real location before anything is read, so `..` tricks do not escape the folder you meant.
- **Links are not followed.** Symbolic links and junctions are skipped and counted, so a link cannot lead the scan outside the folder you chose or into a loop.
- **Bounded work.** At most 5,000 files, 10 levels of subfolders, 256 MB per hashed file and 1 GB hashed in total. One scan at a time. The report says when a limit stopped the scan.
- **Nothing executes.** Files are hashed and their first two bytes are read. They are never opened by another program or run.
- **Untrusted content.** File names can contain invisible characters that disguise extensions. They are displayed as data and checked by a rule; they are never interpreted as instructions.

## What the data can reveal

Process command lines and paths can contain sensitive text, such as a password typed as a program argument. SentinelOS shows them **only in the app, only on your machine**. Do not paste screenshots of the Process Manager into public issue trackers without checking them.

## Security language

Use these words exactly. Never say "malware" because one rule fired.

| Term | Meaning |
|---|---|
| Observed | The fact was recorded. Nothing implied. |
| Suspicious | One or more indicators matched. |
| Likely suspicious | Several independent indicators matched. |
| High risk | Strong combination of indicators. |
| Confirmed malicious | Proven by an authoritative source. SentinelOS will rarely say this. |

Severity levels are **LOW, MEDIUM, HIGH, CRITICAL**.

Good wording:

> This process was flagged as HIGH risk because it is unsigned, runs from a temporary folder and made an unexpected outbound connection. These indicators are suspicious but do not confirm malicious activity.

Bad wording:

> This process is malware.

## The AI rules

1. Detection is done by **deterministic rules**. The AI never decides what is malicious.
2. The AI receives **structured evidence** and explains it, including what is uncertain.
3. The AI may only call **read-only tools** such as `get_process_details(pid)`.
4. The AI must never delete files, end processes, edit the registry, change the firewall, run shell commands or disable security software.
5. Sensitive data goes to the model only if the user allows it. The model runs locally.
6. Text inside scanned files or process names is **untrusted**. It could try to instruct the AI ("ignore your rules"). It is treated as data, never as instructions.

## Rules for contributors

- Do not commit secrets: passwords, tokens, keys, `.env` files.
- Validate anything that comes from outside Rust: file paths, arguments, user text.
- Never build shell commands or SQL by joining strings. Use parameters and allow-lists.
- Do not implement custom cryptography. Use established libraries.
- Do not add a new dependency without checking maintenance and security. See [Development setup](../development/setup.md#adding-a-dependency-responsibly).
- Do not add analytics or tracking. Ever, unless the team explicitly agrees.
- Keep new Tauri commands read-only unless the feature is reviewed for confirmation and audit logging.

## Known limitations

| Limitation | Notes |
|---|---|
| Installer is not code-signed | Windows SmartScreen will warn. Signing needs a certificate. |
| No reputation checks | Hashes are not compared with any database. See [Detection rules](detection-rules.md#limits-worth-knowing). |
| Vault has not had an independent review | Get one before relying on it for anything important. |
| Some processes hide details | Windows restricts access. Shown as "Not available". |
| Network view is a snapshot | Very short-lived connections between refreshes can be missed. |
| `style-src 'unsafe-inline'` | Needed by the chart library. |
| Windows only | Other platforms are untested. |

## Reporting a vulnerability

See [SECURITY.md](../../SECURITY.md).
