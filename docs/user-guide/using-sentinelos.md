# Using SentinelOS

A tour of every screen, what the numbers mean, and what is not built yet.

## The layout

```
+----------------+--------------------------------------------------+
|  SentinelOS    |  Page title and one-line description   clock     |
|                +--------------------------------------------------+
|  Security      |                                                  |
|  System        |                                                  |
|  Process       |             The page you selected                |
|  Network       |                                                  |
|  ...           |                                                  |
|  Settings      |                                                  |
+----------------+--------------------------------------------------+
```

- The **left rail** switches between pages. The page you are on is highlighted. A number next to **Security Events** shows how many events are open, coloured by the most serious one.
- The score at the bottom of the rail opens the Security Center.
- The **top strip** names the page and shows the current time. When events are open, it shows how many; click it to go to them.
- The bottom of the rail shows how long this session has been open.

## Shortcuts

| Key | Does |
|---|---|
| `Ctrl+F` or `/` | Jump to the search box on Process Manager, Network Monitor and Security Events. |
| `Escape` | Close the details panel. |
| `Tab` | Move between buttons; every button shows a visible outline. |

## When live updates pause

If SentinelOS cannot refresh a page (for example Windows briefly refuses the process list), the page keeps showing the last reading with a yellow **Live updates paused** note. It clears by itself on the next successful refresh.

## What works today

| Page | Status |
|---|---|
| Security Center | Working. Live CPU, memory and disk, plus a security score you can check by hand. |
| System Monitor | Working. Live values, history charts, refresh control. |
| Process Manager | Working. Every running process, searchable and sortable. |
| Network Monitor | Working. Every open connection, searchable, filterable and sortable. |
| Security Events | Working. Everything the detection rules flagged, with the reasons. |
| Threat Scanner | Working. Scans a file or folder you choose. |
| Secure Files | Working. An encrypted vault protected by a passphrase. |
| Sentinel AI | Working. Explains events in plain language. Uses a local model if Ollama is installed. |
| Terminal | Working. A short list of read-only diagnostic commands. |
| Reports | Working. Save a report and see the activity log. |
| Settings | Refresh speed, notifications, storage status and app details. |

## Security Center

The home page.

- The heading says how many **open security events** there are. The **dial** shows the security score out of 100.
- The score is simple arithmetic: 100 minus a fixed number of points for each open event (Critical 30, High 20, Medium 10, Low 4). The list under the heading shows exactly where the points went. Mark an event reviewed or dismissed and the points come back.
- A score of 100 does **not** mean the computer is safe. It means nothing matched the rules SentinelOS runs.
- The three bars show **CPU**, **Memory** and **Disk** right now.
  - The bar turns **orange** above 85% and **red** above 95%.
  - "Memory 12.4 GB of 16.0 GB" means 12.4 GB is in use out of 16 GB installed.
- **Open events** lists the most serious open events. Click one to open it directly; **View all** opens the Security Events page.
- **History and details** opens the System Monitor.

## System Monitor

Shows how the machine's load changes over time.

- **CPU chart** and **Memory chart** plot the last few minutes. Hover a chart to see the exact value and time.
- **History** picks how far back to look: 1, 5 or 15 minutes.
- **Refresh** picks how often the screen updates: every 1, 2 or 5 seconds. Your choice is remembered. A slower refresh uses slightly less CPU.
- **Disk** adds up your fixed drives. USB sticks and other removable drives are left out.
- The list at the bottom shows your computer name, Windows version and uptime (how long since the last restart).

The chart covers the last hour and is cleared when you close the app. Security events and scan history are different: those are saved.

## Process Manager

A **process** is a running program. Chrome, for example, runs many processes.

- **Search** matches a name, an exact PID, a user name or part of a file path.
- Click a **column heading** to sort. Click it again to reverse the order.
- Click a **row** to open the detail panel: process ID, parent process, user, start time, **digital signature**, file path and the command line it was started with. **Close** or `Escape` hides it.
- **Show** switches between **All**, **Flagged** (processes with an open security event, with the count) and **Not signed** (programs outside the Windows folder with no signature or an untrusted one).
- A flagged process shows its severity next to its name; its detail panel links to the event.

### Digital signatures

A signature shows who published a program and that it was not changed afterwards. "No embedded signature" is normal for many small tools and for Windows system files, which are signed in a separate catalog. "Signature present but not trusted" is more serious: the file may have been altered. Signatures are checked in the background, so a new program shows "Not checked yet" for a few seconds.
- **CPU** is the share of the *whole machine*, not of one core. A process using every core fully shows about 100%.
- The **System Idle Process** is hidden on purpose. Its "CPU" figure is really unused time and would look like a busy program.

### What "Not available" means

Windows does not let a normal user read every detail of every process. System services, for example, often hide their file path and command line. SentinelOS shows "Not available" instead of guessing. Running the app as Administrator reveals more, but you do not need to.

## Network Monitor

Lists the network connections Windows currently has open, like the `netstat` command but readable.

**Summary numbers at the top**

| Number | Meaning |
|---|---|
| established | Connections that are open and talking right now. |
| listening | Programs waiting for someone to connect to them. |
| to the internet | Connections whose other end is a public internet address. |
| remote hosts | How many different internet addresses those connections go to. |

**Filters:** All, Established, Listening, Internet. Clicking a number in the summary applies its filter.

- Click a **process name** to open it in the Process Manager.
- A connection whose process has an open network event shows its severity; click it to open the event.

**Columns**

| Column | Meaning |
|---|---|
| Process | The program that owns the connection, with its PID. "Unknown" means Windows did not say. |
| Protocol | **TCP** is a two-way conversation. **UDP** is one-way messages with no formal connection. |
| Local address | This computer's end: address and port. |
| Remote address | The other end. A tag says whether it is *this machine*, your *local network*, or the *internet*. "no peer" means there is no other end (listening sockets and UDP). |
| State | The TCP stage, such as ESTABLISHED, LISTEN or TIME_WAIT. UDP shows "n/a". |

This page only **observes**. It reads the list Windows already keeps. It never looks inside network traffic, and it cannot block or change anything.

A connection to the internet is normal (your browser, updates, chat apps). It is not a warning by itself. Unusual ones, such as a program from a temporary folder talking to the internet, appear on the Security Events page instead.

## Security Events

Every time something matches a detection rule, it becomes an **event** here. SentinelOS checks the running programs and network connections every 15 seconds. **Check now** does it immediately.

- **Severity** is LOW, MEDIUM, HIGH or CRITICAL. The word is always written out, not only shown as a colour.
- Click an event to open the detail panel:
  - The **wording** ("Suspicious", "Likely suspicious" or "High risk") and how many independent reasons agree.
  - A plain-language **explanation** of why it was flagged.
  - **Why it was flagged**: each reason with its points. The points add up to the score.
  - **Evidence**: the process, path, user, connection or file hash behind it.
- **Mark reviewed** means you looked at it. **Dismiss** means you do not want to see it again unless it gets worse. **Reopen** puts it back.
- The filters show Open, Closed or All events, one severity (each button shows how many), or a text search.
- **Show process** opens the process behind an event in the Process Manager.
- Opening an event from another page clears the filters so it is always visible.

SentinelOS never says a program is "malware". A flagged item is suspicious, not proven harmful, and many normal programs trip a rule now and then. Every rule is listed in [Detection rules](../security/detection-rules.md).

Events are kept while the app is open. They are not saved to disk yet.

## Threat Scanner

Checks files for signs of disguise. It never changes, moves, deletes or uploads anything.

1. Pick what to scan:
   - one click on **Downloads**, **Desktop**, **Documents** or **Temporary files**, or
   - **Choose folder** or **Choose file** to use the normal Windows picker, or
   - type or paste a **full path** such as `C:\Users\you\Downloads` and choose **Scan**.
2. Large folders can take a minute.
3. Read the result.

**What it checks:** digital signatures of programs; a name like `invoice.pdf.exe`; a Windows program pretending to be a picture or document; programs and scripts in temporary folders; hidden programs; names containing words like `keygen`; and the invisible character that reverses a file name to hide `.exe`.

**What it reports:** how many files were scanned, and for each flagged file the reasons, its size, dates and **SHA-256** fingerprint. Each flagged file also becomes a security event.

**Good to know**

- Only **local paths** work. Network paths (`\\server\share`) and relative paths (`Downloads`) are refused with a message saying why.
- A scan covers up to **5,000 files** and 10 levels of subfolders. The result tells you if it stopped early.
- Shortcuts and junctions are **not followed**, so a scan stays inside the folder you chose. The result says how many were skipped.
- Files Windows will not let SentinelOS read are listed as "access denied".
- Scanning the same folder again updates existing events instead of adding duplicates. If a file changes, it counts as a new finding.
- The recent-scans list on the right lasts until you close the app.

Nothing flagged does not prove a file is safe. It means no rule matched.

## Secure Files

1. Open **Secure Files** and choose a passphrase of at least 8 characters. **There is no way to recover it.** Write it down somewhere safe.
2. Click **Add a file** and pick a file. It is encrypted into the vault. Tick **Delete the original** to move it instead of copying it. The original is deleted only after the stored copy has been checked.
3. **Verify** checks that a stored file is intact. **Restore** saves a decrypted copy where you choose and never overwrites an existing file. **Delete** removes it from the vault for good.

The vault locks when you leave the page or close the app. Passphrase: a few random words is better than a short complicated one.

## Sentinel AI

Pick an event (or leave it on overall security), then ask a question or click a suggestion. You can also click **Ask Sentinel AI** on any event.

- **Without Ollama**, you get the built-in explanation: why the event was flagged and what to check next.
- **With Ollama**, a local model answers. Install [Ollama](https://ollama.com), then in PowerShell run `ollama pull mistral`. The page shows when the model is ready. Nothing leaves your computer.

Answers explain what SentinelOS found. They can be wrong and never prove that something is malware.

## Terminal

Click a command to run it. You cannot type your own. Commands marked **asks first** show details such as network addresses, so you are asked to confirm before they run. Every run is recorded in the activity log.

## Reports

Save a **full report (JSON)** or an **events list (CSV)** wherever you like. The **activity log** below lists terminal commands, vault actions, event reviews and exports. It never contains file contents or passphrases.

## Notifications

The bell in the top strip lists new serious events since the app opened, and a pop-up appears when one arrives. Choose which severities notify in **Settings**. Events saved from an earlier session do not notify when the app opens.

## Settings

- **Refresh interval:** how often live pages update (1, 2 or 5 seconds). The same setting as on System Monitor; changing either changes both.
- **Notifications:** which severities show a pop-up.
- **Storage:** whether data is saved, and where.
- **Detection** and **Privacy:** what runs in the background and what stays on your machine.
- **About:** application name, version and platform.

## Privacy in one paragraph

Everything SentinelOS shows is read from your own computer and displayed on your own computer. It makes no requests to the internet, has no analytics and uploads nothing, including the files you scan. Fonts are bundled inside the app rather than downloaded.

## Getting help

If something looks wrong, see [Troubleshooting](../troubleshooting.md).
