# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

Two surfaces share this record: the SentinelOS desktop app (a Tauri 2 window whose interface is a React web UI in WebView2, Windows 10 and 11, 64-bit) and its marketing and documentation site in `website/` (static, Vite).

## Users

Everyday Windows users. People who want to know whether their PC is healthy and safe without being security experts. They open SentinelOS when the PC feels slow or odd, when they have downloaded something they are unsure about, or to check in now and then. Plain language comes first; the technical detail (processes, ports, hashes, rule weights) is there for anyone who wants it, never required to understand the screen.

## Product Purpose

SentinelOS shows what a Windows PC is doing and explains when something looks wrong. Success: a non-expert can open it, understand the state of their machine in seconds, and know what, if anything, deserves a closer look.

## Positioning

One calm place. System monitoring, processes, network connections, explainable threat detection and a safe file scanner live in one desktop app instead of five separate Windows tools, and the app stays calm: it explains rather than alarms.

## Operating Context

- Used at a desk on a personal Windows 10 or 11 PC, in short sessions or left open beside other work.
- The marketing site is where people decide to install it, download the installer from GitHub Releases, and read the guides (installation, using the app, security model, detection rules, FAQ, troubleshooting, developer docs rendered from `docs/`).

## Capabilities and Constraints

- Working modules: Security Center (0 to 100 security score from open events, live CPU, memory and disk), System Monitor (1, 5 and 15 minute history, refresh control), Process Manager (search, sort, details, digital signatures via WinVerifyTrust), Network Monitor (connections, filters, internet traffic marked), Security Events (documented detection rules, evidence, review, dismiss, undo), Threat Scanner (file and folder scan, SHA-256, disguised-file checks, scan history).
- Planned, not built: Secure Files, Sentinel AI (local Mistral 7B through Ollama), Controlled Terminal, Reports, Notifications. Never presented as available.
- Local only: the app makes no network requests; no account, cloud, analytics or telemetry. Read-only: nothing in the app deletes, ends, edits or downloads anything.
- Detection is deterministic rules with weighted indicators; the wording never goes beyond "high risk" and never says "malware".
- Installers are not code-signed yet, so Windows SmartScreen may warn.
- Undecided: a licence (none in the repository yet, so the site must not claim "open source"); the first public release (none published yet).

## Brand Commitments

- Name: SentinelOS.
- Origin line, as the user worded it: built for the Major Project at PCU by Team B-14 SentinelOS. The site mentions this; it does not feature individual team profiles.
- Copy: plain, calm, explanatory; sentence case; no em dashes anywhere.

## Evidence on Hand

- Real app screenshots captured from the production UI with deterministic data: `website/public/screens/*.jpg` (regenerate with `npm run site:screens`).
- Documentation in `docs/` (19 guides) including the security model and every detection rule with its weight.
- No users, testimonials, reviews, download counts, benchmarks or press exist. None may be invented.

## Product Principles

1. Calm over alarm: explain what is happening and how sure the app is, then let the person decide.
2. Evidence before verdicts: every flag carries its reasons; nothing is called malicious.
3. Local and read-only by default: nothing leaves the PC, nothing changes without explicit confirmation.
4. Honest about gaps: if something is not measured or not built yet, say so instead of guessing.
5. Plain language first, depth on demand.

## Accessibility & Inclusion

Full keyboard operation, visible focus, screen-reader labels and live regions, reduced-motion support, and WCAG AA contrast in both app themes (light and dark).
