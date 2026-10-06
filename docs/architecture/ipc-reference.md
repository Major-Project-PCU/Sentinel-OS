# IPC reference

Every Rust command the frontend can call. "IPC" means the message passing between the interface and the Rust core. All commands are **read-only**.

## Threads

Commands that read the whole process table, list connections, run detection or scan files are `async` and do their work on a background thread, so the window never stutters. The others return instantly from memory.

## How to call a command

Never call `invoke` from a page. Use the wrapper in `src/services/systemApi.ts`:

```ts
import { getProcesses } from "../services/systemApi";

const processes = await getProcesses();
```

Field names in JSON are **camelCase**. Rust uses `snake_case` internally and converts.

## Errors

Commands that can fail reject with this shape:

```ts
{ code: string; message: string }
```

`message` is written for the user. `code` is stable for programs to check.

| Code | Meaning |
|---|---|
| `network_unavailable` | Windows did not return the list of network connections. |
| `processes_failed` | The process list could not be read. |
| `detection_failed` | A detection check stopped unexpectedly. |

`usePolling` already turns any rejection into a readable string, so pages do not parse it themselves.

If you call a command from a normal browser instead of the SentinelOS window, you get `TypeError: Cannot read properties of undefined (reading 'invoke')`. See [Troubleshooting](../troubleshooting.md).

---

## `get_app_info`

Basic facts about the app.

- **Rust:** `commands/app.rs`
- **TypeScript:** `getAppInfo(): Promise<AppInfo>`
- **Arguments:** none
- **Errors:** none

```ts
interface AppInfo {
  name: string;     // package name, e.g. "sentinel-os"
  version: string;  // e.g. "0.1.0"
  os: string;       // "windows"
  arch: string;     // "x86_64"
}
```

---

## `get_system_stats`

The most recent reading, plus slow-changing machine details. Taken from the background sampler, so it returns instantly.

- **Rust:** `commands/system.rs`
- **TypeScript:** `getSystemStats(): Promise<SystemStats>`
- **Arguments:** none
- **Errors:** none

```ts
interface SystemSample {
  timestampMs: number;        // Unix time in milliseconds
  cpuUsagePercent: number;    // 0 to 100, whole machine
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  diskUsedBytes: number;      // fixed drives only
  diskTotalBytes: number;
}

interface SystemStats extends SystemSample {
  uptimeSeconds: number;
  hostname: string;
  osName: string;
  osVersion: string;
}
```

---

## `get_system_history`

Past samples, **oldest first**, for charts.

- **Rust:** `commands/system.rs`
- **TypeScript:** `getSystemHistory(limit?: number): Promise<SystemSample[]>`
- **Arguments:** `limit` (optional) keeps only the most recent N samples. One sample per second, up to 3,600 (one hour).
- **Errors:** none

```ts
const lastFiveMinutes = await getSystemHistory(300);
```

---

## `get_processes`

Every running process.

- **Rust:** `commands/processes.rs`
- **TypeScript:** `getProcesses(): Promise<ProcessInfo[]>`
- **Arguments:** none
- **Errors:** none

```ts
interface ProcessInfo {
  pid: number;
  name: string;
  parentPid: number | null;
  cpuPercent: number;        // share of the whole machine, 0 to 100
  memoryBytes: number;
  exePath: string | null;    // null if Windows denies access
  user: string | null;
  startTime: number;         // Unix seconds, 0 if unknown
  commandLine: string | null; // cut at 512 characters
  signature: SignatureStatus | null; // null until checked in the background
}

type SignatureStatus = "signed" | "unsigned" | "untrusted" | "unknown";
```

Notes:

- The "System Idle Process" (PID 0) is excluded because its CPU figure is unused time.
- `cpuPercent` needs two calls to be meaningful. The first call after startup reads 0.
- `signature` comes from a cache filled by the background detection pass. See [Detection rules: digital signatures](../security/detection-rules.md#digital-signatures).

---

## `get_connections`

Every open TCP and UDP socket, IPv4 and IPv6.

- **Rust:** `commands/network.rs`
- **TypeScript:** `getConnections(): Promise<ConnectionInfo[]>`
- **Arguments:** none
- **Errors:** `network_unavailable`

```ts
type AddressScope = "unspecified" | "loopback" | "private" | "multicast" | "public";

interface ConnectionInfo {
  id: string;                    // stable key, unique within one result
  protocol: "TCP" | "UDP";
  localAddress: string;
  localPort: number;
  remoteAddress: string | null;  // null for listening sockets and UDP
  remotePort: number | null;
  remoteScope: AddressScope | null;
  state: string | null;          // "ESTABLISHED", "LISTEN", ... ; null for UDP
  pid: number | null;
  processName: string | null;
}
```

Address scope meanings:

| Scope | Includes |
|---|---|
| `loopback` | `127.0.0.0/8`, `::1` (this machine) |
| `private` | `10/8`, `172.16/12`, `192.168/16`, `169.254/16`, `100.64/10`, IPv6 `fc00::/7` and `fe80::/10` |
| `multicast` | `224.0.0.0/4`, IPv6 `ff00::/8` |
| `unspecified` | `0.0.0.0`, `::` |
| `public` | Everything else |

IPv4 addresses wrapped in IPv6 (`::ffff:1.2.3.4`) are judged as IPv4.

If a socket belongs to several processes, the lowest PID is reported.

---

## Security commands

Types for these live in `src/services/securityApi.ts`. See [Detection rules](../security/detection-rules.md) for what the scores mean.

```ts
type Severity = "low" | "medium" | "high" | "critical";
type EventStatus = "open" | "reviewed" | "dismissed";
type EventType = "process_anomaly" | "network_anomaly" | "file_anomaly";
type Confidence = "low" | "medium" | "high";
type Assessment = "suspicious" | "likelySuspicious" | "highRisk";

interface Indicator { id: string; description: string; weight: number }
interface Fact { label: string; value: string }

interface SecurityEvent {
  id: string;               // "evt-000001", never reused
  eventType: EventType;
  severity: Severity;
  score: number;            // 20 to 100
  confidence: Confidence;
  assessment: Assessment;   // there is no "malicious" value on purpose
  source: string;           // "security_engine"
  title: string;
  description: string;      // full explanation, ends with the caveat sentence
  subject: string;          // e.g. "svchost.exe (PID 4820)"
  pid: number | null;       // the process involved, if any; used for cross-links
  indicators: Indicator[];  // every reason and its weight
  facts: Fact[];            // the evidence
  status: EventStatus;
  firstSeenMs: number;
  lastSeenMs: number;
  occurrences: number;
}
```

### `get_security_events`

All events, most recently seen first. The Security Events page sorts and filters them again on the frontend.

- **Rust:** `commands/security.rs`
- **TypeScript:** `getSecurityEvents(): Promise<SecurityEvent[]>`
- **Arguments:** none
- **Errors:** none

### `set_event_status`

Marks an event Open, Reviewed or Dismissed.

- **TypeScript:** `setEventStatus(id: string, status: EventStatus): Promise<void>`
- **Errors:** `event_not_found` if the id no longer exists (for example after the list was trimmed).

### `run_detection`

Runs the process and network rules once, immediately, including signature checks for programs not seen before. The same thing also runs on its own every 15 seconds.

- **TypeScript:** `runDetection(): Promise<DetectionRun>`
- **Errors:** `detection_failed`

```ts
interface DetectionRun { created: number; updated: number; openEvents: number }
```

### `get_security_score`

The Security Center score, with the arithmetic behind it.

- **TypeScript:** `getSecurityScore(): Promise<PostureScore>`
- **Errors:** none

```ts
type PostureLevel = "good" | "fair" | "poor" | "atRisk";

interface PostureScore {
  score: number;            // 0 to 100
  level: PostureLevel;
  openEvents: number;
  factors: { label: string; count: number; pointsLost: number }[];
  summary: string;
}
```

### `scan_path`

Scans one file or folder. Runs on a worker thread so the window stays responsive. Only one scan can run at a time.

- **Rust:** `commands/security.rs`, using `filesystem/scanner.rs`
- **TypeScript:** `scanPath(path: string): Promise<ScanReport>`
- **Arguments:** `path`, a full local path such as `C:\Users\you\Downloads`. Surrounding quotes and spaces are removed.
- **Read-only:** files are opened for reading only.

Errors:

| Code | Meaning |
|---|---|
| `path_empty` | Nothing was entered. |
| `path_invalid` | The path contains a null character. |
| `path_network_not_allowed` | A `\\server\share`, `//`, or device path (`\\.\`, `\\?\`), or a path that resolves to one. Refused so a pasted string cannot make Windows contact another machine. |
| `path_not_absolute` | The path does not start with a drive letter. |
| `path_not_found` | Nothing exists at that path. |
| `path_denied` | Windows does not allow access. |
| `path_unreadable` | Some other problem reading the path. |
| `scan_in_progress` | Another scan is still running. |
| `scan_failed` | The scan thread stopped unexpectedly. |

Limits per scan: 5,000 files, 10 levels of subfolders, no hashing of files over 256 MB, and at most 1 GB read in total. Links and junctions are not followed. When a limit is hit, the report says so.

```ts
interface FileFinding {
  path: string; name: string; size: number;
  sha256: string | null;          // null if the file was too large or the read budget ran out
  modifiedMs: number | null; createdMs: number | null;
  score: number; severity: Severity; confidence: Confidence; assessment: Assessment;
  indicators: Indicator[]; description: string;
  eventId: string | null;         // the security event this created or refreshed
}

interface ScanReport {
  id: string;                     // "scan-0001"
  target: string;
  startedMs: number; durationMs: number;
  filesScanned: number; filesSkipped: number;   // skipped = links not followed
  bytesHashed: number;
  hashBudgetReached: boolean;     // some files were not hashed
  truncated: boolean;             // a file or depth limit stopped the scan early
  findingsTotal: number;
  findings: FileFinding[];        // highest score first, at most 200
  errors: string[];               // up to 20, such as "path: access denied"
  eventsCreated: number;
}
```

### `get_scan_suggestions`

Common folders worth scanning that exist on this machine: Downloads, Desktop, Documents (also looked for inside OneDrive) and the temporary folder.

- **TypeScript:** `getScanSuggestions(): Promise<{ label: string; path: string }[]>`
- **Errors:** none

### Folder and file picker

The Threat Scanner's "Choose folder" and "Choose file" buttons use Tauri's dialog plugin (`@tauri-apps/plugin-dialog`, `open()`). The only permission granted is `dialog:allow-open`. The chosen path goes through `scan_path` and all its checks like a typed path.

### `get_scan_history`

The last 20 scan reports, newest first. They are saved and come back after a restart.

- **TypeScript:** `getScanHistory(): Promise<ScanReport[]>`
- **Errors:** none

---

## Storage and activity log

### `get_storage_status`

Whether data is saved between runs, and where.

- **TypeScript:** `getStorageStatus(): Promise<{ persistent: boolean; dataDir: string; error: string | null }>`
- **Errors:** none. A database that could not be opened is reported in `error`, and the app keeps working without saving.

### `get_audit_log`

Newest first. `limit` defaults to 200 and is capped at 1000. Returns `{ id, timeMs, action, detail }`. Never contains file contents or passphrases.

## Reports

### `export_report`

Writes a report to a path from the save dialog.

- **Arguments:** `format` (`"json"` or `"csv"`), `destination`
- **Returns:** the path written
- **Errors:** `report_extension` (file name must end in `.json` or `.csv`), `path_not_found`, `path_not_absolute`, `path_network_not_allowed`, `path_unwritable`
- CSV cells that start with `=`, `+`, `-` or `@` are prefixed with `'` so a spreadsheet cannot run them as formulas.

## Secure file vault

The vault needs the database. Without it every vault command fails with `storage_unavailable`.

| Command | Arguments | Returns | Notable errors |
|---|---|---|---|
| `get_vault_status` | none | `{ initialized, unlocked, itemCount }` | |
| `create_vault` | `passphrase` | status | `passphrase_too_short`, `vault_exists` |
| `unlock_vault` | `passphrase` | status | `wrong_passphrase`, `vault_missing` |
| `lock_vault` | none | status | |
| `list_vault_items` | none | `{ items, damaged }` | `vault_locked` |
| `add_vault_file` | `path`, `removeOriginal` | the new item | `file_too_large`, `not_a_file`, `vault_verify_failed` |
| `verify_vault_item` | `id` | the file name | `vault_integrity_failed` |
| `export_vault_item` | `id`, `destination` | the file name | `destination_exists`, `vault_integrity_failed` |
| `delete_vault_item` | `id` | nothing | `vault_item_not_found` |

`removeOriginal` deletes the source only after the stored copy has been read back, decrypted and compared with the original's hash.

## Controlled terminal

### `list_terminal_commands`

Returns `{ id, title, description, commandLine, sensitive }` for each allowed command.

### `run_terminal_command`

- **Arguments:** `id`, `confirmed`
- **Returns:** `{ id, commandLine, output, exitCode, durationMs, truncated, timedOut }`
- **Errors:** `command_not_allowed` (id is not on the list), `confirmation_required` (sensitive command sent with `confirmed: false`), `command_failed`
- There is no argument for a program or a command line. Output is capped at 256 KB and a command is stopped after 25 seconds.

## Sentinel AI

### `get_ai_status`

`{ available, model, modelInstalled, installedModels }`. `available` means Ollama answered on `127.0.0.1:11434`.

### `set_ai_model`

Saves the model name (letters, numbers and `. _ - : /` only). Error: `model_invalid`.

### `ask_sentinel`

- **Arguments:** `question` (up to 1000 characters), `eventId` (optional)
- **Returns:** `{ text, source, model, evidenceEventIds }`. `source` is `"model"` or `"built-in"`.
- **Errors:** `question_empty`, `question_too_long`, `event_not_found`. A model that is missing or not running is not an error; the answer comes back with `source: "built-in"`.

---

## Adding a command

Follow [Adding a feature](../development/adding-a-feature.md), then add a section here with the same headings: purpose, Rust file, TypeScript signature, arguments, errors and the data shape.
