# Build and deploy

How to turn the source code into an installer, test it, version it and publish it.

**Words used here**

- **Debug build:** what `npm run tauri dev` runs. Slow, big, with extra checks.
- **Release build:** optimised for users. Small and fast. Takes longer to compile.
- **Bundle / installer:** the file a user double-clicks to install the app.

## Build an installer

Run from the **project root**, with the tools from [Development setup](setup.md) installed.

```powershell
npm install
npm test
npm run tauri build
```

`npm run tauri build` does everything in order:

1. Runs `npm run build` (type-check, then build the frontend into `dist/`).
2. Compiles the Rust code in release mode.
3. Packs the installers.

### How long it takes

| Build | Time (measured on a development PC) |
|---|---|
| First release build | About 6 minutes to compile, plus about 1 minute to bundle |
| Later builds | Usually 1 to 2 minutes |

The first build needs **internet access** because Tauri downloads the WiX and NSIS installer tools once. They are cached afterwards.

### What you get

| File | Location | Size |
|---|---|---|
| Setup program (NSIS) | `src-tauri\target\release\bundle\nsis\SentinelOS_0.1.0_x64-setup.exe` | about 1.8 MB |
| Windows Installer (MSI) | `src-tauri\target\release\bundle\msi\SentinelOS_0.1.0_x64_en-US.msi` | about 2.4 MB |
| The bare app | `src-tauri\target\release\sentinel-os.exe` | about 4.5 MB |

Which to share?

- **`-setup.exe`** for most people. It installs for the current user and normally does not need administrator rights.
- **`.msi`** for IT departments that deploy with tools such as Group Policy or Intune. It installs for all users.
- The bare `.exe` runs without installing, but needs the WebView2 runtime already present.

To choose only one type:

```powershell
npm run tauri build -- --bundles nsis
```

Use `msi` instead of `nsis` for the MSI only.

## Test the installer

Test on a machine that has **no development tools**, ideally a fresh Windows 10 or 11 virtual machine.

1. Copy the setup file across and run it.
2. Launch SentinelOS from the Start menu.
3. Walk through the manual checklist in the [testing guide](../testing/testing-guide.md#testing-the-whole-app-by-hand).
4. Confirm live values appear and there are no error messages.
5. Uninstall from **Settings, Apps** and confirm it disappears.

## Set the version

The version lives in **three** files. Change all three to the same number:

| File | Field |
|---|---|
| `package.json` | `"version"` |
| `src-tauri/Cargo.toml` | `version` under `[package]` |
| `src-tauri/tauri.conf.json` | `"version"` |

Use semantic versioning: `MAJOR.MINOR.PATCH`.

| Change | Example | Bump |
|---|---|---|
| Bug fix | 0.1.0 to 0.1.1 | PATCH |
| New feature | 0.1.1 to 0.2.0 | MINOR |
| Breaking change | 0.9.0 to 1.0.0 | MAJOR |

The installer file names and the Settings page read from these.

Then record the change in [CHANGELOG.md](../../CHANGELOG.md).

## App icon and name

The current icons in `src-tauri/icons/` are Tauri's defaults. To use your own:

1. Prepare a square PNG, at least 1024 by 1024 pixels.
2. Run:

```powershell
npx tauri icon path\to\your-icon.png
```

This regenerates every size the installer needs.

The display name and window title come from `productName` and `app.windows[0].title` in `src-tauri/tauri.conf.json`. The unique app id `com.sentinelos.app` (`identifier`) should never change after release, because Windows uses it to recognise upgrades.

## Publish a release on GitHub

1. Make sure `develop` is stable, then merge it into `main` through a pull request.
2. Update the version and changelog (above), commit and merge.
3. Build the installers on a clean checkout of `main`.
4. Tag the release:

```powershell
git checkout main
git pull
git tag v0.2.0
git push origin v0.2.0
```

5. Create the release and attach the installers. With the GitHub command-line tool (`gh`):

```powershell
gh release create v0.2.0 `
  "src-tauri\target\release\bundle\nsis\SentinelOS_0.2.0_x64-setup.exe" `
  "src-tauri\target\release\bundle\msi\SentinelOS_0.2.0_x64_en-US.msi" `
  --title "SentinelOS 0.2.0" `
  --notes-file CHANGELOG.md
```

Or do it in the browser: **Releases, Draft a new release**, choose the tag, drag the files in.

Publishing is visible to everyone, so let a teammate confirm before you click publish.

## Automate with GitHub Actions (optional)

A workflow that tests every pull request and builds installers on request. Save as `.github/workflows/ci.yml`.

```yaml
name: CI

on:
  pull_request:
    branches: [develop, main]
  workflow_dispatch:

jobs:
  test-and-build:
    runs-on: windows-latest
    steps:
      - uses: actions/checkout@v4

      - uses: actions/setup-node@v4
        with:
          node-version: 22
          cache: npm

      - uses: dtolnay/rust-toolchain@stable

      - uses: Swatinem/rust-cache@v2
        with:
          workspaces: src-tauri

      - run: npm ci
      - run: npx tsc --noEmit
      - run: npm test

      - name: Rust tests
        working-directory: src-tauri
        run: cargo test

      - name: Build installers
        if: github.event_name == 'workflow_dispatch'
        run: npm run tauri build

      - name: Upload installers
        if: github.event_name == 'workflow_dispatch'
        uses: actions/upload-artifact@v4
        with:
          name: installers
          path: src-tauri/target/release/bundle/**/*
```

`npm ci` installs exactly what `package-lock.json` says, which makes builds repeatable.

## Code signing

Unsigned installers make Windows SmartScreen show "Windows protected your PC". Users can click **More info, Run anyway**, but it looks alarming for a security product.

To remove the warning:

1. Buy a code-signing certificate from a certificate authority.
2. Configure it under `bundle.windows` in `tauri.conf.json` (`certificateThumbprint`, `digestAlgorithm`, `timestampUrl`). See Tauri's "Windows Code Signing" guide.
3. Never commit the certificate or its password. Store them as CI secrets.

A new certificate still needs time to build reputation with SmartScreen.

## Updating installed copies

There is no automatic updater yet. Users install the newer setup file over the old one. Because the app id stays the same, Windows treats it as an upgrade and keeps their refresh-interval choice.

## Release checklist

- [ ] All tests pass: `npm test`, `npx tsc --noEmit`, `cargo test`.
- [ ] Manual checklist done in the real window.
- [ ] Version updated in all three files.
- [ ] CHANGELOG updated.
- [ ] Documentation matches the behaviour (especially the [IPC reference](../architecture/ipc-reference.md)).
- [ ] No secrets in the repository: `git log -p | Select-String -Pattern "password|token|secret"`.
- [ ] Installer tested on a clean Windows machine.
- [ ] Tag created and release notes written.
- [ ] A second person reviewed before publishing.

## Common build errors

| Error | Meaning and fix |
|---|---|
| `link.exe not found` | Install the C++ Build Tools. See [Troubleshooting](../troubleshooting.md#linkexe-not-found-or-linker-linkexe-failed). |
| `failed to read plugin permissions` | Stale cache after moving the folder. Run `cargo clean` inside `src-tauri`. |
| Error downloading WiX or NSIS | No internet, or a proxy blocks GitHub. Retry on an open connection. |
| `tsc` errors before the build starts | Fix the TypeScript errors. The build type-checks first. |
| Port 3000 in use | Only affects `tauri dev`, not `tauri build`. |
