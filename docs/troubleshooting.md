# Troubleshooting

Find your symptom, then follow the fix. Commands are for Windows PowerShell.

## Contents

- [Setup and build problems](#setup-and-build-problems)
- [Problems when running the app](#problems-when-running-the-app)
- [Data looks wrong or missing](#data-looks-wrong-or-missing)
- [Git problems](#git-problems)
- [Still stuck?](#still-stuck)

---

## Setup and build problems

### `cargo` or `rustc` is not recognised

Rust is not installed, or PowerShell was open during installation.

1. Install Rust from <https://rustup.rs>.
2. Close **all** PowerShell windows and open a new one.
3. Run `cargo --version`.

### `link.exe not found` or "linker `link.exe` failed"

The Microsoft C++ Build Tools are missing.

1. Install **Build Tools for Visual Studio** from <https://visualstudio.microsoft.com/visual-cpp-build-tools/>.
2. Tick **Desktop development with C++**.
3. Restart the PC and retry.

### `Port 3000 is already in use`

Full message: `Error: Port 3000 is already in use` followed by `The "beforeDevCommand" terminated with a non-zero status code`.

An earlier `npm run tauri dev` left its dev server running. Find and stop it:

```powershell
Get-NetTCPConnection -LocalPort 3000 -State Listen |
  ForEach-Object { Get-CimInstance Win32_Process -Filter "ProcessId=$($_.OwningProcess)" |
    Select-Object ProcessId, Name, CommandLine }
```

If the command line points at this project's `vite.js`, stop it (replace `1234` with the ProcessId shown):

```powershell
Stop-Process -Id 1234
```

Port 3000 is fixed on purpose because Tauri expects it. Only stop a process you recognise.

### `failed to read plugin permissions ... The system cannot find the path specified`

The build cache remembers an old folder path. This happens after **moving or renaming the project folder**. The cache is safe to delete because it is rebuilt. From the project root:

```powershell
cd src-tauri
cargo clean
cd ..
```

The next build is slow again, then normal.

### `npm install` fails or hangs

- Check your internet connection and any company proxy.
- Delete `node_modules` and try again:

```powershell
Remove-Item -Recurse -Force node_modules
npm install
```

This only removes downloaded libraries; your code is untouched.

### First `npm run tauri dev` seems frozen

The first Rust compile downloads and builds several hundred libraries and takes 3 to 10 minutes. Wait for `Running target\debug\sentinel-os.exe`.

### `Command get_xyz not found`

A Rust command is missing from the list in `src-tauri/src/lib.rs`. Add it to `tauri::generate_handler![...]` and let the app rebuild. See [Adding a feature](development/adding-a-feature.md#step-4-register).

### TypeScript error after changing a Rust struct

The Rust `models.rs` and the TypeScript interface in `src/services/systemApi.ts` must match. Rust `snake_case` becomes `camelCase` in TypeScript.

---

## Problems when running the app

### `invoke` is undefined or "Cannot read properties of undefined"

The full text is usually `TypeError: Cannot read properties of undefined (reading 'invoke')`, shown on a page as "Couldn't reach the Rust backend".

You opened <http://localhost:3000> in Chrome or Edge. The Rust commands only exist inside the SentinelOS window. Close the browser tab and use the window that `npm run tauri dev` opens.

(The message appearing in a browser is expected. It proves the error handling works.)

### The window is blank or white

1. Make sure WebView2 is installed (see [setup](development/setup.md#5-webview2)).
2. Look at the terminal for red errors.
3. Right-click the window, choose **Inspect**, and read the Console tab. In development, a Content Security Policy message means a new external resource was added. Bundle it instead of loading it from the internet.

### The app window opens somewhere off screen

Uncommon, but Windows can restore a window to a monitor that is no longer connected. Select the app in the taskbar, press `Alt+Space`, choose **Move**, then press an arrow key and move the mouse.

### Live reload stopped working

Stop with `Ctrl+C` and run `npm run tauri dev` again.

### The app is slow or uses a lot of CPU

- Set **Refresh** on the System Monitor page to 5 s.
- Debug builds (`tauri dev`) are much slower than release builds. Judge performance on `npm run tauri build`.

### Windows Defender or SmartScreen warns about the installer

The installer is unsigned. See [Build and deploy: code signing](development/build-and-deploy.md#code-signing).

---

## Data looks wrong or missing

### CPU shows 0% just after launch

CPU is measured as a change over time. It settles within a second or two.

### A process shows "Not available" for its path or command line

Windows restricts access to system processes for normal users. This is expected. Running as Administrator reveals more.

### Memory in SentinelOS differs from Task Manager

Task Manager may show "in use" differently (it can treat cached memory separately). SentinelOS reports the operating system's used-memory counter. The numbers should be close, not identical.

### Disk total is smaller than my drives added together

Removable drives (USB sticks, card readers) are excluded on purpose. Network drives may also be excluded depending on how Windows reports them.

### A connection I saw in another tool is missing

The Network Monitor is a snapshot every few seconds. Connections that open and close between refreshes are not captured.

### A connection shows "Unknown" process

The process ended after the connection list was read, or Windows does not allow reading its name. Refresh and it usually resolves.

### The process list does not show "System Idle Process"

Hidden on purpose. See [Using SentinelOS](user-guide/using-sentinelos.md#process-manager).

### Security Events is empty

Nothing running matched a detection rule. That is normal on a healthy machine. To see the page work, scan a folder containing a file named `invoice.pdf.exe` (an empty file is enough). See [Detection rules](security/detection-rules.md).

### An event is flagged but the program is fine

Rules look for patterns, and legitimate software sometimes matches one. Open the event, read the reasons, and choose **Dismiss**. It stays hidden unless it later scores worse. If a rule is often wrong, tell the team so its weight can be tuned.

### A process shows "Not checked yet" for its signature

Signatures are checked in the background every 15 seconds, up to 400 new programs at a time. Wait a moment, or press **Check now** on Security Events.

### Lots of Windows programs show "No embedded signature"

Normal. Windows signs most of its own files in a separate catalog, which SentinelOS does not read yet. Those files are never flagged for it.

### "Choose folder" does nothing in the browser

The picker is a native Windows dialog and only works inside the SentinelOS window, not at `http://localhost:3000`.

### My events disappeared after restarting

Events and scan history are saved in `sentinelos.db` in the app data folder (Settings shows the exact location). If Settings says storage is unavailable, close the app, check that the folder is writable and not full, and start again. Process and network events from an earlier session show as "No longer active" until the same program or connection is seen again.

### Threat Scanner says "Network and device paths are not scanned"

The path starts with `\\` or `//`. Scanning network locations could make Windows send your login details to another machine, so SentinelOS refuses. Copy the files to a local drive and scan there.

### Threat Scanner says "Use a full path"

Type the whole path starting with a drive letter, such as `C:\Users\you\Downloads`. In File Explorer, click the address bar, copy, and paste. Relative paths such as `Downloads` or `..\folder` are not accepted.

### The scan says it stopped at its size limit

A scan covers up to 5,000 files and 10 levels of subfolders. Scan a smaller or more specific folder.

### The scan lists "access denied" files

Windows did not allow SentinelOS to read those files. They are skipped and listed. Running as Administrator can reveal more, but you do not need to.

### A scan says "A scan is already running"

Only one scan runs at a time. Wait for the first to finish.

---

## Git problems

### `error: failed to push some refs`

Someone pushed first. Run `git pull`, fix any conflicts, then push again. Never use `--force` to make it go through.

### I committed a file I should not have

If it has **not been pushed**, tell a teammate or ask before rewriting history. If it contains a secret and **was pushed**, treat the secret as leaked, replace it, and tell the team.

### I am on the wrong branch

```powershell
git status
git branch
git checkout feature/system-core
```

If you have uncommitted changes and Git refuses to switch, commit them first or ask for help. Do not delete files to get around it.

### Line ending warnings ("LF will be replaced by CRLF")

Harmless on Windows. Git is converting line endings.

---

## Still stuck?

1. Copy the **exact** error text.
2. Note the command you ran and the folder you ran it in.
3. Run `git status` and `git branch`.
4. Ask the team, or open an issue with all three.

Screenshots of the Process Manager or Network Monitor can include private information such as file paths and addresses. Check them before sharing.
