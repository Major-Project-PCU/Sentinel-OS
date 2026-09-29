# IPC reference

Every Rust command the frontend can call. "IPC" means the message passing between the interface and the Rust core. All commands are **read-only**.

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
}
```

Notes:

- The "System Idle Process" (PID 0) is excluded because its CPU figure is unused time.
- `cpuPercent` needs two calls to be meaningful. The first call after startup reads 0.
- Signature status is not included yet. It arrives with the detection engine.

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

## Adding a command

Follow [Adding a feature](../development/adding-a-feature.md), then add a section here with the same headings: purpose, Rust file, TypeScript signature, arguments, errors and the data shape.
