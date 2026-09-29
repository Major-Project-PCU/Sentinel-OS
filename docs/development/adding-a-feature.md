# Adding a feature: a guided walk-through

This tutorial adds a small but complete feature: a **Rust command** that reports how many CPU cores the machine has, and a **line on the Settings page** that shows it. You will touch every layer, so once you have done it you can add real features the same way.

Read [Architecture: overview](../architecture/overview.md) first if the words "command" or "IPC" are new.

## The seven steps

Every feature that needs Windows data follows the same path:

```
1. Model      Define the data shape in Rust
2. Logic      Write the function that gets the data (and test it)
3. Command    Expose it to the frontend
4. Register   Tell Tauri the command exists
5. Type       Mirror the shape in TypeScript
6. Hook       Give screens an easy way to call it
7. Screen     Show it
```

## Step 1: Model

Open `src-tauri/src/system/models.rs`. Add a struct. `Serialize` turns it into JSON, and `rename_all = "camelCase"` makes `core_count` arrive in JavaScript as `coreCount`.

```rust
#[derive(Serialize, Clone, Debug)]
#[serde(rename_all = "camelCase")]
pub struct CpuInfo {
    pub core_count: usize,
}
```

## Step 2: Logic, with a test

Open `src-tauri/src/system/mod.rs`. Add a plain function and a test at the bottom in the existing `tests` module.

```rust
pub fn cpu_info() -> models::CpuInfo {
    models::CpuInfo {
        core_count: std::thread::available_parallelism().map_or(1, |n| n.get()),
    }
}
```

```rust
#[test]
fn cpu_info_reports_at_least_one_core() {
    assert!(cpu_info().core_count >= 1);
}
```

Run it (from `src-tauri`):

```powershell
cargo test cpu_info
```

## Step 3: Command

Open `src-tauri/src/commands/system.rs`. A command is a normal function with `#[tauri::command]` above it.

```rust
use crate::system::models::CpuInfo;

#[tauri::command]
pub fn get_cpu_info() -> CpuInfo {
    crate::system::cpu_info()
}
```

Keep commands thin: no logic, just a call into `system/` or `network/`.

If the command can fail, return `Result<T, AppError>` (see `commands/network.rs` for an example) instead of panicking.

## Step 4: Register

Open `src-tauri/src/lib.rs` and add the command to the list:

```rust
.invoke_handler(tauri::generate_handler![
    commands::app::get_app_info,
    commands::system::get_system_stats,
    commands::system::get_system_history,
    commands::system::get_cpu_info,      // new
    commands::processes::get_processes,
    commands::network::get_connections,
])
```

Forgetting this step is the most common mistake. The symptom is the error `Command get_cpu_info not found` in the app.

## Step 5: TypeScript type and call

Open `src/services/systemApi.ts`:

```ts
export interface CpuInfo {
  coreCount: number;
}

export function getCpuInfo(): Promise<CpuInfo> {
  return invoke<CpuInfo>("get_cpu_info");
}
```

The command name is the Rust function name in `snake_case`. The field names are `camelCase` because of `rename_all` in step 1.

## Step 6: Hook

Create `src/hooks/useCpuInfo.ts`. The core count never changes, so poll it once a day (effectively once):

```ts
import { getCpuInfo } from "../services/systemApi";
import { usePolling } from "./usePolling";

const ONCE_A_DAY_MS = 24 * 60 * 60 * 1000;

export function useCpuInfo() {
  const { data, error } = usePolling(getCpuInfo, ONCE_A_DAY_MS);
  return { cpuInfo: data, error };
}
```

`usePolling` runs the function immediately and then on the interval, skips runs while the window is hidden, and never lets two calls overlap.

## Step 7: Screen

Open `src/pages/Settings.tsx`, import the hook, and add a row to the list:

```tsx
import { useCpuInfo } from "../hooks/useCpuInfo";

// inside the component
const { cpuInfo } = useCpuInfo();

// inside the <section className="infolist">
<div className="infolist-row">
  <span>CPU cores</span>
  <span className="infolist-value">{cpuInfo?.coreCount ?? "..."}</span>
</div>
```

Run `npm run tauri dev` and open Settings. You should see your core count.

## Before you commit

Run the full check. All of it must pass.

```powershell
npx tsc --noEmit
npm test
cd src-tauri
cargo test
cargo check
cd ..
```

Then follow the [Git workflow](git-workflow.md).

## Checklist for real features

- [ ] The command is **read-only**, or asks the user to confirm anything destructive. See [Security model](../security/security-model.md).
- [ ] Rust `models.rs` fields match the TypeScript interface exactly.
- [ ] Rust logic has a unit test, including odd input (empty lists, zero, missing values).
- [ ] Screens handle **loading**, **error** and **empty** states.
- [ ] Copy is plain language. Errors say what went wrong and what to do.
- [ ] No em dashes and no invented data. If a value is unknown, say "Not available".
- [ ] [IPC reference](../architecture/ipc-reference.md) is updated.
