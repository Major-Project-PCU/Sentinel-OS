# End-to-end tests

SentinelOS has two E2E layers. Both drive the real React UI.

| Layer | Backend | Runner | Command |
| --- | --- | --- | --- |
| **Web** (`e2e/web`) | Deterministic mock of every Tauri command (`fixtures/tauri-ipc-mock.js`) | Playwright in Microsoft Edge | `npm run test:e2e` |
| **Desktop** (`e2e/desktop`) | The real Rust backend in the compiled app | WebdriverIO + tauri-driver | `npm run test:e2e:desktop` |

The web layer is fast (about a minute) and covers every page, every
cross-page link, keyboard behaviour, and failure handling (backend errors, stale
data, a page crash). The desktop layer is a smoke suite that proves the real
backend answers every page, detection runs, and the scanner flags a disguised
program without changing any file.

## Web layer

Runs against the production build (`vite build` + `vite preview` on port
4317), which is what Tauri packages. Uses the installed Microsoft Edge, so no
browser download is needed.

```sh
npm run test:e2e          # headless
npm run test:e2e:ui       # Playwright UI mode
npx playwright show-report e2e/.report
```

The mock is injected with `page.addInitScript` and never ships in the app.
Tests can steer it through `window.__SENTINEL_E2E__`: `fail(cmd, message)`,
`heal(cmd)`, `override(cmd, value)` and the `calls` log.

## Desktop layer

One-time setup on Windows:

1. Install Rust: <https://rustup.rs> (stable MSVC toolchain, with the
   Visual Studio C++ Build Tools).
2. `cargo install tauri-driver --locked`
3. Download the `msedgedriver` whose version matches the installed **WebView2
   Runtime** (see `C:\Program Files (x86)\Microsoft\EdgeWebView\Application`)
   from <https://developer.microsoft.com/microsoft-edge/tools/webdriver/>.
   Put it on `PATH` or set `MSEDGEDRIVER_PATH` to its full path.

Then:

```sh
npm run test:e2e:desktop                     # builds a debug app, then tests it
SKIP_TAURI_BUILD=1 npm run test:e2e:desktop  # reuse the last build
```
