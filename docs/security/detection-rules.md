# Detection rules

Every rule SentinelOS uses to flag something, how scores work, and how to add or tune a rule. This is the page to read if you ask "why was this flagged?".

## The idea in one minute

1. SentinelOS looks at **running processes**, **network connections** and **files you scan**.
2. Each **rule** checks one simple, explainable thing (for example "this program runs from a temporary folder"). A rule that matches adds an **indicator** with a **weight**.
3. The weights add up to a **score** from 0 to 100.
4. A score of **20 or more** becomes a **security event**. Anything lower is ignored, so weak signals stay quiet unless several appear together.
5. The event lists **every reason**, so you can judge for yourself.

The rules are plain code. There is no AI and no guessing. The same input always gives the same result.

> A flagged item is **suspicious**, not proven harmful. Many legitimate programs trip a rule now and then. SentinelOS never says "malware".

## Scores and severity

| Score | Severity | Wording used |
|---|---|---|
| 0 to 19 | Not reported | (nothing) |
| 20 to 39 | LOW | Suspicious |
| 40 to 59 | MEDIUM | Likely suspicious |
| 60 to 79 | HIGH | High risk |
| 80 to 100 | CRITICAL | High risk |

**Confidence** counts how many independent indicators agree: one is low, two is medium, three or more is high. It is not a probability that something is harmful.

The wording never goes beyond "High risk". "Confirmed malicious" would need an authoritative outside source, and nothing here can provide one.

Every explanation ends with the same sentence: *These indicators are suspicious but do not independently confirm malicious activity.*

## Process rules

Checked every 15 seconds against the running process list.

| Rule id | Weight | What it looks for |
|---|---|---|
| `process.system_name_wrong_location` | 40 | A program named like a core Windows program (`svchost.exe`, `lsass.exe`, `csrss.exe`, `winlogon.exe`, `services.exe`, `smss.exe`, `wininit.exe`, `spoolsv.exe`, `explorer.exe`) running from somewhere other than its normal folder. |
| `process.temp_location` | 25 | Running from `AppData\Local\Temp`, `Windows\Temp` or the Recycle Bin. |
| `process.user_folder_location` | 15 | Running from a Downloads, Desktop or Public folder. |
| `process.double_extension` | 30 | A name like `invoice.pdf.exe`: a document name hiding a program extension. |
| `process.office_spawns_shell` | 35 | A Microsoft Office program (Word, Excel, PowerPoint, Outlook, OneNote, Access, Publisher) starting `cmd`, `powershell`, `wscript`, `mshta`, `regsvr32`, `rundll32`, `certutil` or `bitsadmin`. |
| `process.high_cpu` | 10 | Using 90% or more of the machine's CPU right now. |

### Command-line patterns

Checked against the text the program was started with. Once the command-line rules add 50 points, no more are added.

| Rule id | Weight | Pattern |
|---|---|---|
| `process.cmdline.encoded_command` | 25 | `-encodedcommand` |
| `process.cmdline.encoded_command_short` | 25 | PowerShell with `-enc` |
| `process.cmdline.download_string` | 25 | `downloadstring` |
| `process.cmdline.bitsadmin_transfer` | 25 | `bitsadmin` with `/transfer` |
| `process.cmdline.certutil_download` | 30 | `certutil` with `-urlcache` |
| `process.cmdline.mshta_remote` | 30 | `mshta` with `http` |
| `process.cmdline.regsvr32_remote` | 30 | `regsvr32` with `scrobj.dll` |
| `process.cmdline.rundll32_script` | 30 | `rundll32` with `javascript:` |
| `process.cmdline.hidden_window` | 15 | PowerShell with `-w hidden` |
| `process.cmdline.invoke_expression` | 10 | `invoke-expression` |
| `process.cmdline.from_base64` | 10 | `frombase64string` |

The last three are deliberately weak. Many legitimate admin scripts and tools use them, so on their own they stay below the reporting threshold and only count when combined with something else.

### Parent and child

A process's parent is only trusted if the parent **started before** the child. Windows reuses process IDs, so a "parent" that started later is a different program that happens to have the same number.

## Network rules

Checked against the connection table together with the process list.

| Rule id | Weight | What it looks for |
|---|---|---|
| `network.suspicious_port` | 25 | A connection to the internet on port 1337, 4444, 6666, 6667, 9001, 9050, 12345, 31337 or 54321. Remote-access tools use these, but so does some legitimate software. |
| `network.temp_process_outbound` | 30 | A program running from a temporary folder has a connection to the internet. |
| `network.user_folder_process_outbound` | 15 | The same from a Downloads, Desktop or Public folder. |
| `network.temp_process_listening` | 25 | A program from a temporary folder is listening for incoming connections (not only on the loopback address). |
| `network.user_folder_process_listening` | 15 | The same from a Downloads, Desktop or Public folder. |
| `network.many_connections` | 15 | More than 100 open internet connections from one process. |

Only connections to **public** addresses count as "the internet". Connections to your own machine or local network are ignored by these rules.

## File rules

Used by the Threat Scanner. The scanner gathers facts about each file and these rules judge them.

| Rule id | Weight | What it looks for |
|---|---|---|
| `file.double_extension` | 40 | A name like `photo.jpg.scr`. |
| `file.right_to_left_override` | 40 | The invisible "right-to-left override" character in the name, used to make `exe` look like `fdp`. |
| `file.program_disguised` | 35 | The file starts with the `MZ` marker of a Windows program but its extension says something else (or there is none). |
| `file.executable_in_temp` | 20 | A program or script stored in a temporary folder. |
| `file.hidden_executable` | 15 | A program or script with the hidden attribute. |
| `file.executable_in_user_folder` | 10 | A program or script in a Downloads, Desktop or Public folder. |
| `file.suspicious_name` | 10 | `keygen`, `crack`, `warez`, `payload` or `backdoor` in the name. |

"Program or script" means one of: `exe`, `scr`, `com`, `pif`, `bat`, `cmd`, `ps1`, `vbs`, `vbe`, `js`, `jse`, `wsf`, `wsh`, `hta`, `msi`, `jar`, `lnk`, `cpl`.

A normal installer in Downloads scores 10, which is below the threshold, so ordinary downloads do not fill the list.

## Places treated as risky

| Zone | Matches (case and slash direction ignored) |
|---|---|
| Temporary | `\appdata\local\temp\`, `\windows\temp\`, `\$recycle.bin\` |
| User folder | `\downloads\`, `\desktop\`, `\users\public\` |

`AppData\Local\Programs` is **not** risky. Many legitimate apps (browsers, editors, chat clients) install there without administrator rights, and flagging it would bury real findings.

## How events behave

- **One event per subject.** The same program seen again updates its event (last seen, times seen) instead of adding a duplicate. A subject is identified by PID plus start time and name (so a reused PID is a new subject), by process plus remote address and port for connections, and by path plus hash for files. A changed file is a new event.
- **Status.** Events start **Open**. You can mark them **Reviewed** or **Dismissed**.
- **Dismissed stays dismissed** when the same thing is seen again, so you are not nagged. If it later scores **worse** (higher severity), it reopens.
- **Score.** The Security Center score is `100` minus a fixed penalty per **open** event: Critical 30, High 20, Medium 10, Low 4. Closing an event gives its points back. A score of 90 or more is Good, 70 to 89 Fair, 40 to 69 Poor, below 40 At risk. It measures only what these rules checked. It does not prove a machine is safe.
- **Capacity.** The list keeps up to 1,000 events. When full it drops the oldest closed event first.
- **Storage.** Events are kept in memory until the app closes. Saving them to SQLite is Phase 10.

## Limits worth knowing

- **No signature check yet.** Whether a program is digitally signed is not checked. It is planned; the rules will get a new indicator when it is.
- **No reputation data.** Hashes are calculated but not compared with any database. Nothing is uploaded.
- **Snapshots.** Processes and connections are sampled every 15 seconds, so very short-lived ones can be missed.
- **Heuristics can be wrong.** Expect occasional harmless flags (for example a portable tool run from Downloads that also listens on a network port). Dismiss them.
- **Attackers can avoid rules.** These rules catch common, careless patterns, not a determined attacker. SentinelOS is a visibility tool, not a replacement for antivirus.

## Testing your machine against the rules

To see how the rules judge your own computer, run this in `src-tauri`:

```powershell
cargo test live_detection_report -- --ignored --nocapture
```

It prints how many processes and connections were checked and the ID and score of anything flagged. On a typical developer PC the result should be empty or nearly so.

## Adding or changing a rule

1. Pick the right place in `src-tauri/src/security/rules.rs`: `analyze_process`, `analyze_connections` or `analyze_file`.
2. Add an `indicator("area.rule_name", weight, "Plain reason.")`. Start the reason with a common word, not a proper name, because the explanation text lowercases the first letter.
3. Choose the weight so that a rule that is often harmless on its own stays under 20.
4. Add tests for the case it should catch **and** the harmless case it must not catch.
5. Run `cargo test`, then the live report above to check for noise.
6. Add the rule to the tables on this page.

Changing weights changes scores and severities for existing behaviour, so mention it in [CHANGELOG.md](../../CHANGELOG.md).

## Where the code lives

| File | Job |
|---|---|
| `security/rules.rs` | All the rules. Pure functions, no disk or network access. |
| `security/scoring.rs` | Score, severity, confidence, and the explanation sentence. |
| `security/store.rs` | Events: de-duplication, status changes, reopening. |
| `security/posture.rs` | The Security Center score. |
| `security/scan.rs` | Runs a scan and turns findings into events. |
| `filesystem/scanner.rs` | Walks folders and gathers facts (hash, header, attributes). |
