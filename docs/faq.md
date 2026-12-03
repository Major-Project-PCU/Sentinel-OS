# Frequently asked questions

Short answers to the questions people ask most. Each one links to the guide with the full detail.

## What is SentinelOS?

A desktop app for Windows that shows you what your computer is doing (how busy it is, which programs are running, which ones are talking to the network) and flags behaviour that looks suspicious, with the reasons. It also scans files and folders for disguised programs. It is an app, not an operating system. See [Using SentinelOS](user-guide/using-sentinelos.md).

## Is it an antivirus? Should I uninstall Windows Security?

No, and no. SentinelOS does not remove, quarantine or block anything. It watches and explains. Keep Windows Security (Defender) running; SentinelOS works alongside it and helps you understand what is happening on your PC.

## Does SentinelOS send my data anywhere?

No. The app makes no network requests at all: no accounts, no cloud, no analytics, no update checks. Fonts are bundled inside the app, and digital signatures are checked with what Windows already has locally. See the [Security model](security/security-model.md).

## Can it change or delete my files?

No. Every feature in this version only reads. The Threat Scanner opens files to hash them and check their type, and never changes, moves or uploads them. See [file scanner safety](security/security-model.md#file-scanner-safety).

## Do I need administrator rights?

No. Without them, Windows hides some details of system processes (such as their path), and SentinelOS shows "Not available" for those. Everything else works.

## Which versions of Windows are supported?

Windows 10 and Windows 11, 64-bit. macOS and Linux are not supported in version 1. See [Installation](user-guide/installation.md).

## Why does Windows SmartScreen warn about the installer?

The installer is not code-signed yet, so Windows does not recognise the publisher. If you downloaded it from the project's official GitHub Releases page, choose **More info**, then **Run anyway**. Code signing is planned for the first stable release. See [Troubleshooting](troubleshooting.md#windows-defender-or-smartscreen-warns-about-the-installer).

## Something was flagged. Is it malware?

Not necessarily. A flag means a program matched one or more detection rules, such as running from a temporary folder. SentinelOS always lists the reasons and never says "malware", because a rule match is a suspicion, not proof. If you know the program is fine, mark the event reviewed or dismiss it. See [Detection rules](security/detection-rules.md).

## A scan found nothing. Does that mean my files are safe?

It means no rule matched. The rules look for specific signs, such as double extensions and programs disguised as pictures; they are not a complete malware check.

## Why did my events disappear after restarting the app?

Events and scan history are currently kept in memory. Saving them to disk is planned (Phase 10 in the [Roadmap](roadmap.md)).

## Will it slow my computer down?

Very little. Running programs and connections are checked every 15 seconds, and the live pages refresh every 1, 2 or 5 seconds, which you can choose in Settings. Closing the window stops everything; there is no background service.

## Is there an AI assistant?

It is planned. Sentinel AI will run on your machine (no cloud) and explain events and scores using only the evidence SentinelOS collected. It will not decide on its own what is malicious, and it will not run commands. See the [Roadmap](roadmap.md).

## How do I uninstall it?

Open **Settings, Apps, Installed apps**, find **SentinelOS** and choose **Uninstall**. See [Installation](user-guide/installation.md#uninstalling).

## I found a bug. Where do I report it?

Open an issue on the project's GitHub repository. For a security problem, please report it privately instead; see [Reporting a vulnerability](../SECURITY.md).
