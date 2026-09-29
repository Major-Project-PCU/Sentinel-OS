# Installing SentinelOS

This guide is for people who want to **run** SentinelOS. If you want to change the code, read [Development: setup](../development/setup.md) instead.

## Requirements

| Item | Needed |
|---|---|
| Operating system | Windows 10 or Windows 11, 64-bit |
| WebView2 runtime | Already included in Windows 11 and up-to-date Windows 10. The installer adds it if it is missing. |
| Disk space | About 100 MB |
| Internet | Not needed to run the app |
| Administrator rights | Not required. Some processes will simply show less detail (see [What "Not available" means](using-sentinelos.md#what-not-available-means)). |

## Option 1: Use the installer (when a release is published)

1. Open the project's **Releases** page on GitHub.
2. Download the newest `SentinelOS_<version>_x64-setup.exe` (or the `.msi` file).
3. Double-click it and follow the steps.
4. Start **SentinelOS** from the Start menu.

Windows SmartScreen may say "Windows protected your PC" because the installer is not code-signed yet. Choose **More info**, then **Run anyway**, only if you downloaded it from the official project page.

## Option 2: Build it yourself

If no release exists yet, build the installer from the source code. This takes 10 to 20 minutes the first time.

1. Follow [Development: setup](../development/setup.md) to install the tools.
2. Follow [Development: build and deploy](../development/build-and-deploy.md) to create the installer.
3. Run the installer that appears in `src-tauri\target\release\bundle\`.

## Starting and stopping

- **Start:** Start menu, then SentinelOS.
- **Stop:** close the window. The app has no background service, so nothing keeps running after you close it.

## Uninstalling

Open **Settings, Apps, Installed apps**, find **SentinelOS**, and choose **Uninstall**.

SentinelOS currently stores one small setting (your chosen refresh interval) in the app's web storage, in a folder named `com.sentinelos.app` under `%LOCALAPPDATA%`. The uninstaller may offer to delete it. If not, you can delete that folder yourself. It stores no other data on disk in this version.

## Next step

Read [Using SentinelOS](using-sentinelos.md) for a tour of each screen.
