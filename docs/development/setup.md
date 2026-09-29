# Development setup

This guide takes you from a fresh Windows PC to a running copy of SentinelOS that you can edit. Allow about an hour, most of it waiting for downloads and the first Rust compile.

All commands are for **Windows PowerShell**. To open it, press the Windows key, type `PowerShell`, and press Enter.

## Step 1: Install the tools

You need five things. Install them in this order.

### 1. Git

Git tracks changes to the code.

- Download from <https://git-scm.com/download/win> and install with the default options.
- Check it worked:

```powershell
git --version
```

You should see something like `git version 2.47.1.windows.2`.

### 2. Node.js

Node.js runs the tools that build the user interface. Install the **LTS** version (22 or newer).

- Download from <https://nodejs.org>.
- Check it worked:

```powershell
node --version
npm --version
```

`npm` comes with Node.js and installs JavaScript libraries.

### 3. Microsoft C++ Build Tools

Rust on Windows needs Microsoft's C++ compiler to link programs.

1. Download **Build Tools for Visual Studio** from <https://visualstudio.microsoft.com/visual-cpp-build-tools/>.
2. In the installer, tick **Desktop development with C++**.
3. Install, then restart your PC if asked.

### 4. Rust

Rust is the language of the backend.

1. Download and run **rustup-init.exe** from <https://rustup.rs>.
2. Accept the default installation.
3. **Close and reopen PowerShell**, then check:

```powershell
rustc --version
cargo --version
```

`cargo` is Rust's build tool and package manager.

### 5. WebView2

Tauri shows the interface using the WebView2 component. Windows 11 already has it. On Windows 10, install the **Evergreen Bootstrapper** from <https://developer.microsoft.com/microsoft-edge/webview2/> if the app fails to open.

## Step 2: Get the code

Choose a folder for your projects, then:

```powershell
cd D:\
git clone https://github.com/Major-Project-PCU/sentinel-OS.git
cd sentinel-OS
```

Git creates a folder named `sentinel-OS`. Keep the path short and avoid spaces if you can.

Switch to the branch you were assigned (see [Git workflow](git-workflow.md)):

```powershell
git checkout feature/system-core
```

## Step 3: Install the JavaScript libraries

Run this inside the project folder (the one containing `package.json`):

```powershell
npm install
```

This creates the `node_modules` folder. It can take a few minutes. You only repeat it when `package.json` changes.

## Step 4: Run the app

```powershell
npm run tauri dev
```

What happens:

1. Vite (the frontend dev server) starts on <http://localhost:3000>.
2. Cargo compiles the Rust code. **The first run takes 3 to 10 minutes.** Later runs take seconds.
3. A window titled **SentinelOS** opens.

Leave that terminal running. Edit a file under `src/` and the window updates instantly. Edit a file under `src-tauri/src/` and Cargo rebuilds and restarts the app.

To stop, press `Ctrl+C` in the terminal.

> **Important:** open the app through the window Tauri creates, not by pasting <http://localhost:3000> into Chrome. In a normal browser the Rust commands do not exist, so every live number will show an error. See [Troubleshooting](../troubleshooting.md#invoke-is-undefined-or-cannot-read-properties-of-undefined).

## Step 5: Check that everything is healthy

Run these once after setup. They should all pass.

```powershell
npm test
npx tsc --noEmit
cd src-tauri
cargo test
cargo check
cd ..
```

## Command cheat sheet

Run from the **project root** unless it says otherwise.

| Command | What it does |
|---|---|
| `npm install` | Install JavaScript libraries. |
| `npm run tauri dev` | Run the full desktop app with live reload. **The command you will use most.** |
| `npm run dev` | Run only the frontend in the terminal. Rarely needed. Live data will not work. |
| `npm run build` | Type-check and build the frontend into `dist/`. |
| `npm run preview` | Serve the built `dist/` folder locally. |
| `npm test` | Run the frontend tests once (Vitest). |
| `npx vitest` | Run the frontend tests and re-run on every save. |
| `npx tsc --noEmit` | Check TypeScript types without producing files. |
| `npm run tauri build` | Build the installer. See [Build and deploy](build-and-deploy.md). |
| `cargo test` | Run the Rust tests. **Run inside `src-tauri`.** |
| `cargo check` | Check the Rust compiles, faster than a full build. **Inside `src-tauri`.** |
| `cargo fmt` | Auto-format Rust code. **Inside `src-tauri`.** |
| `cargo clippy` | Rust lint suggestions. **Inside `src-tauri`.** |
| `cargo add <name>` | Add a Rust library. **Inside `src-tauri`.** |
| `npm install <name>` | Add a JavaScript library. |

## Editor recommendation

[Visual Studio Code](https://code.visualstudio.com/) with these extensions:

- **rust-analyzer** for Rust.
- **Tauri** for Tauri configuration help.
- **ESLint** is optional; the project relies on `tsc` for correctness.

## Adding a dependency responsibly

Before adding a library, ask:

1. Does something we already have solve this?
2. Is it actively maintained and widely used?
3. Does it work on Windows and with Tauri?
4. Is it worth the size and the security risk?

Never run `npm audit fix --force` without understanding what it will change. It can upgrade packages across major versions and break the app.

## Next steps

- [Project structure](project-structure.md): what each folder is for.
- [Adding a feature](adding-a-feature.md): a guided walk-through.
