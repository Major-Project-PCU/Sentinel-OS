# Testing guide

Tests are small programs that check your code still works. They catch mistakes before users do. SentinelOS has two sets: one for Rust and one for the frontend.

## Run everything

From the project root:

```powershell
npm test
npx tsc --noEmit
cd src-tauri
cargo test
cargo check
cd ..
```

Expected result today:

- `npm test`: 3 test files, 26 tests, all passing.
- `cargo test`: 17 tests, all passing.
- `tsc` and `cargo check`: no output or "Finished", no errors.

Run all of it before every commit.

## Frontend tests (Vitest)

| Command | Use |
|---|---|
| `npm test` | Run once. |
| `npx vitest` | Watch mode: re-runs when you save. |
| `npx vitest run src/utils/format.test.ts` | Run one file. |
| `npx vitest run -t "sorts names"` | Run tests whose name matches. |

Files are next to the code, named `*.test.ts`.

### What is covered

| File | Checks |
|---|---|
| `utils/format.test.ts` | Bytes, percentages, uptime and start-time formatting. |
| `utils/processTable.test.ts` | Searching and sorting processes, tie-breaking, no mutation. |
| `utils/connectionTable.test.ts` | Filters, search, sorting, IPv6 formatting, summary counts. |

### Writing one

```ts
import { describe, expect, it } from "vitest";
import { formatBytes } from "./format";

describe("formatBytes", () => {
  it("uses MB below one gigabyte", () => {
    expect(formatBytes(512 * 1024 ** 2)).toBe("512 MB");
  });
});
```

A good test:

- Has a name that says the behaviour ("sorts names ignoring case").
- Tests **one** thing.
- Includes edge cases: empty list, zero, missing value, weird input.

Keep logic in `utils/` as plain functions so tests need no browser and no Rust.

## Rust tests (`cargo test`)

Run inside `src-tauri`.

| Command | Use |
|---|---|
| `cargo test` | Run all. |
| `cargo test network` | Run tests whose path contains `network`. |
| `cargo test -- --nocapture` | Show `println!` output. |

Tests live at the bottom of each file in a `#[cfg(test)] mod tests` block.

### What is covered

| Module | Checks |
|---|---|
| `system::history` | Ring buffer keeps the newest samples, drops the oldest, respects limits. |
| `system` | Disk totals ignore removable drives, never underflow, live reading is plausible. |
| `system::processes` | CPU scaling and clamping, command-line joining and safe truncation, live list contains this process. |
| `network` | IPv4, IPv6 and IPv4-mapped classification, range boundaries, live listing has unique ids. |

### Live tests

Some tests read the real machine (`live_reading_is_plausible`, `live_process_list_contains_this_process`, `live_listing_works_and_ids_are_unique`). They assert **properties that must always be true** (memory used is at most memory total), never exact values, so they do not break when your PC is busy.

### Writing one

```rust
#[test]
fn cpu_is_clamped() {
    assert_eq!(normalize_cpu(900.0, 4), 100.0);
}
```

## Testing the whole app by hand

Automated tests cannot see the window, so also do this before a release:

1. `npm run tauri dev`.
2. Security Center: CPU, Memory and Disk bars move; no error text.
3. System Monitor: charts fill in; switching 1/5/15 min and 1/2/5 s works; the refresh choice survives restarting the app.
4. Process Manager: search, sort by each column, open and close the detail panel.
5. Network Monitor: each filter, search for `443`, sort by each column.
6. Settings: name, version and platform are filled in.
7. Resize to the smallest size (960 by 600) and check nothing overflows.
8. Press Tab repeatedly: every button and link shows a visible focus outline.

## Error and odd-input cases to always try

- Empty results (search for gibberish).
- A process that exits while its detail panel is open (should say "This process has exited").
- Very long names or paths.
- Running without Administrator rights.
- Running while offline (the app must work the same).

## Planned

| Test type | Tool | When |
|---|---|---|
| End-to-end window tests | Playwright | After the interface stabilises |
| Detection rule tests | `cargo test` | With the security engine |
| Database repository tests | `cargo test` | With SQLite |
| AI gateway tests | `cargo test` | With Sentinel AI |
