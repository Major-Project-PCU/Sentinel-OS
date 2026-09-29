# Security policy

## Reporting a vulnerability

Please **do not open a public issue** for a security problem.

Report it privately to the project team, using GitHub's private vulnerability reporting on the repository (Security tab, then "Report a vulnerability") or by contacting a maintainer directly.

Include:

- What the problem is and where it is.
- Steps to reproduce it.
- What an attacker could do with it.
- Any suggested fix.

You can expect an acknowledgement and a plan. Please give the team reasonable time to fix the issue before sharing details publicly.

## Supported versions

SentinelOS is pre-release (version 0.x). Only the latest commit on `develop` receives fixes.

## Scope

In scope:

- The Rust core and its Tauri commands.
- The Tauri configuration, permissions and Content Security Policy.
- Any code that reads files, paths or user input.
- Anything that could make the app send data off the machine.

Out of scope:

- Vulnerabilities in Windows, WebView2 or third-party libraries themselves (report those upstream). We do want to hear if we should update to a fixed version.
- Findings that need an attacker who already has administrator access to the machine.

## How the project handles security

See the [security model](docs/security/security-model.md) for the principles, permissions, Content Security Policy and known limitations.

## For contributors

- Never commit secrets (passwords, tokens, keys, `.env` files).
- Keep commands read-only unless a reviewed design says otherwise.
- Validate anything that crosses from the interface into Rust.
- Do not invent cryptography. Use established libraries.
- Do not add analytics or outbound network calls.
