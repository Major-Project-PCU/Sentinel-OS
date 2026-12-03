// Injected by Playwright (page.addInitScript) before the app loads. It stands
// in for the Rust backend by installing window.__TAURI_INTERNALS__, the object
// @tauri-apps/api calls into. It is test-only: nothing here ships in the app.
//
// Data is deterministic (no randomness) and stateful: status changes and
// scans update what later commands return, like the real backend.
//
// Tests drive it through window.__SENTINEL_E2E__:
//   fail(cmd, message)   make a command reject with { code, message }
//   heal(cmd)            stop failing it
//   override(cmd, value) make a command return `value` (e.g. malformed data)
//   delay(cmd, ms)       make a command slow, to see loading states
//   calls                every [cmd, args] received, in order
(() => {
  const GB = 1024 ** 3;
  const MB = 1024 ** 2;
  const BOOT = Date.now();

  // ---------------------------------------------------------------- telemetry
  let tick = 0;
  function sample(offsetSec = 0) {
    const i = tick + offsetSec;
    return {
      timestampMs: BOOT + i * 1000,
      cpuUsagePercent: 20 + ((i * 7) % 30),
      memoryUsedBytes: Math.round((9 + ((i % 10) / 10)) * GB),
      memoryTotalBytes: 16 * GB,
      diskUsedBytes: Math.round(412.6 * GB),
      diskTotalBytes: 512 * GB,
    };
  }

  // ---------------------------------------------------------------- processes
  const PROCESSES = [
    [4, "System", "NT AUTHORITY\\SYSTEM", "C:\\Windows\\System32\\ntoskrnl.exe", "signed"],
    [1024, "explorer.exe", "DESKTOP\\operator", "C:\\Windows\\explorer.exe", "signed"],
    [2048, "sentinel-os.exe", "DESKTOP\\operator", "C:\\Program Files\\SentinelOS\\sentinel-os.exe", "signed"],
    [3100, "chrome.exe", "DESKTOP\\operator", "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe", "signed"],
    [4200, "Code.exe", "DESKTOP\\operator", "C:\\Users\\operator\\AppData\\Local\\Programs\\Microsoft VS Code\\Code.exe", "signed"],
    [5120, "svchost.exe", "NT AUTHORITY\\SYSTEM", "C:\\Windows\\System32\\svchost.exe", "unsigned"],
    [6100, "ollama.exe", "DESKTOP\\operator", "C:\\Users\\operator\\AppData\\Local\\Ollama\\ollama.exe", "unsigned"],
    [9300, "update-helper.exe", "DESKTOP\\operator", "C:\\Users\\operator\\AppData\\Local\\Temp\\update-helper.exe", "untrusted"],
  ].map(([pid, name, user, exePath, signature], i) => ({
    pid,
    name,
    parentPid: pid === 4 ? null : 1024,
    cpuPercent: [0.1, 1.2, 2.5, 14.8, 6.3, 0.4, 3.1, 9.7][i],
    memoryBytes: [1, 180, 95, 820, 640, 24, 410, 12][i] * MB,
    exePath,
    user,
    startTime: Math.floor(BOOT / 1000) - (i + 1) * 2820,
    commandLine: `"${exePath}"`,
    signature,
  }));

  const CONNECTIONS = [
    ["c1", "TCP", "192.168.1.20", 51234, "142.250.72.14", 443, "public", "ESTABLISHED", 3100, "chrome.exe"],
    ["c2", "TCP", "192.168.1.20", 51235, "20.198.0.12", 443, "public", "ESTABLISHED", 4200, "Code.exe"],
    ["c3", "TCP", "127.0.0.1", 11434, "127.0.0.1", 11435, "loopback", "ESTABLISHED", 6100, "ollama.exe"],
    ["c4", "UDP", "0.0.0.0", 5353, null, null, null, null, 5120, "svchost.exe"],
    ["c5", "TCP", "0.0.0.0", 135, null, null, null, "LISTEN", 5120, "svchost.exe"],
    ["c6", "TCP", "192.168.1.20", 51299, "203.0.113.44", 4444, "public", "ESTABLISHED", 9300, "update-helper.exe"],
  ].map(([id, protocol, localAddress, localPort, remoteAddress, remotePort, remoteScope, state, pid, processName]) => ({
    id, protocol, localAddress, localPort, remoteAddress, remotePort, remoteScope, state, pid, processName,
  }));

  // ---------------------------------------------------------------- security
  const events = [
    {
      id: "evt-000001",
      eventType: "process_anomaly",
      severity: "high",
      score: 60,
      confidence: "high",
      assessment: "highRisk",
      source: "security_engine",
      title: "Suspicious process (high)",
      description: "update-helper.exe is running from a temporary folder with an untrusted signature.",
      subject: "update-helper.exe (PID 9300)",
      pid: 9300,
      indicators: [
        { id: "process.untrusted_signature", description: "Signature is present but not trusted", weight: 35 },
        { id: "process.temp_location", description: "Runs from a temporary folder", weight: 25 },
      ],
      facts: [
        { label: "Path", value: "C:\\Users\\operator\\AppData\\Local\\Temp\\update-helper.exe" },
        { label: "User", value: "DESKTOP\\operator" },
      ],
      status: "open",
      firstSeenMs: BOOT - 42 * 60_000,
      lastSeenMs: BOOT - 2 * 60_000,
      occurrences: 3,
    },
    {
      id: "evt-000002",
      eventType: "network_anomaly",
      severity: "medium",
      score: 55,
      confidence: "medium",
      assessment: "likelySuspicious",
      source: "security_engine",
      title: "Unusual network activity (medium)",
      description: "update-helper.exe connected to a public address on port 4444.",
      subject: "update-helper.exe to 203.0.113.44:4444",
      pid: 9300,
      indicators: [
        { id: "network.temp_process_outbound", description: "A program from a temporary folder has an internet connection", weight: 30 },
        { id: "network.suspicious_port", description: "Port 4444 is common for remote-access tools", weight: 25 },
      ],
      facts: [
        { label: "Remote", value: "203.0.113.44:4444" },
        { label: "Process", value: "update-helper.exe (PID 9300)" },
      ],
      status: "open",
      firstSeenMs: BOOT - 3 * 3_600_000,
      lastSeenMs: BOOT - 26 * 60_000,
      occurrences: 1,
    },
    {
      id: "evt-000003",
      eventType: "file_anomaly",
      severity: "medium",
      score: 40,
      confidence: "medium",
      assessment: "likelySuspicious",
      source: "security_engine",
      title: "Suspicious file (medium)",
      description: "report.pdf.exe has two extensions, a common way to disguise a program.",
      subject: "report.pdf.exe",
      pid: null,
      indicators: [{ id: "file.double_extension", description: "Double file extension", weight: 40 }],
      facts: [{ label: "Path", value: "C:\\Users\\operator\\Downloads\\report.pdf.exe" }],
      status: "reviewed",
      firstSeenMs: BOOT - 26 * 3_600_000,
      lastSeenMs: BOOT - 26 * 3_600_000,
      occurrences: 1,
    },
  ];

  // Same penalties as src-tauri/src/security/posture.rs.
  const PENALTY = { critical: 30, high: 20, medium: 10, low: 4 };
  function score() {
    const open = events.filter((e) => e.status === "open");
    const bySev = {};
    for (const e of open) bySev[e.severity] = (bySev[e.severity] || 0) + 1;
    const factors = Object.entries(bySev).map(([sev, count]) => ({
      label: `${sev} severity event`,
      count,
      pointsLost: count * PENALTY[sev],
    }));
    const value = Math.max(0, 100 - factors.reduce((n, f) => n + f.pointsLost, 0));
    const level = value >= 90 ? "good" : value >= 70 ? "fair" : value >= 40 ? "poor" : "atRisk";
    return {
      score: value,
      level,
      openEvents: open.length,
      factors,
      summary:
        open.length === 0
          ? "No open security events. Nothing running matches a detection rule."
          : `${open.length} open ${open.length === 1 ? "event needs" : "events need"} review.`,
    };
  }

  const scans = [];
  let scanSeq = 0;

  function scanReport(target) {
    scanSeq += 1;
    const flagged = /downloads/i.test(target);
    return {
      id: `scan-${String(scanSeq).padStart(4, "0")}`,
      target,
      startedMs: BOOT + scanSeq * 1000,
      durationMs: 1840,
      filesScanned: 214,
      filesSkipped: 2,
      bytesHashed: 96 * MB,
      hashBudgetReached: false,
      truncated: false,
      findingsTotal: flagged ? 1 : 0,
      findings: flagged
        ? [
            {
              path: `${target}\\report.pdf.exe`,
              name: "report.pdf.exe",
              size: 245_760,
              sha256: "9f2c4b7e1d0a3c6f8e5b2a1d4c7f0e3b6a9d2c5f8e1b4a7d0c3f6e9b2a5d8c1f",
              modifiedMs: BOOT - 86_400_000,
              createdMs: BOOT - 86_400_000,
              score: 40,
              severity: "medium",
              confidence: "medium",
              assessment: "likelySuspicious",
              indicators: [{ id: "file.double_extension", description: "Double file extension", weight: 40 }],
              description: "report.pdf.exe has two extensions, a common way to disguise a program.",
              eventId: "evt-000003",
            },
          ]
        : [],
      errors: [],
      eventsCreated: 0,
    };
  }

  // ---------------------------------------------------------------- commands
  const failing = new Map();
  const delays = new Map();
  const calls = [];

  const handlers = {
    get_app_info: () => ({ name: "SentinelOS", version: "0.1.0", os: "windows", arch: "x86_64" }),
    get_system_stats: () => {
      tick += 1;
      return { ...sample(), uptimeSeconds: 13_320 + tick, hostname: window.__SENTINEL_HOSTNAME__ ?? "SENTINEL-E2E", osName: "Windows", osVersion: "11 (26200)" };
    },
    get_system_history: ({ limit } = {}) =>
      Array.from({ length: Math.min(limit ?? 300, 120) }, (_, i) => sample(i - 119)),
    get_processes: () => PROCESSES.map((p) => ({ ...p })),
    get_connections: () => CONNECTIONS.map((c) => ({ ...c })),
    get_security_events: () =>
      events.map((e) => ({ ...e })).sort((a, b) => b.lastSeenMs - a.lastSeenMs),
    set_event_status: ({ id, status }) => {
      const event = events.find((e) => e.id === id);
      if (!event) throw { code: "event_not_found", message: "That security event no longer exists." };
      event.status = status;
      return null;
    },
    run_detection: () => ({ created: 0, updated: 2, openEvents: score().openEvents }),
    get_security_score: score,
    get_scan_history: () => scans.map((s) => ({ ...s })),
    get_scan_suggestions: () => [
      { label: "Downloads", path: "C:\\Users\\operator\\Downloads" },
      { label: "Desktop", path: "C:\\Users\\operator\\Desktop" },
      { label: "Temporary files", path: "C:\\Users\\operator\\AppData\\Local\\Temp" },
    ],
    scan_path: ({ path }) => {
      const trimmed = String(path).trim();
      if (trimmed.startsWith("\\\\")) {
        throw { code: "path_network_not_allowed", message: "Network and device paths are not scanned. Copy the item to a local drive first." };
      }
      if (!/^[a-z]:\\/i.test(trimmed)) {
        throw { code: "path_not_absolute", message: "Use a full path that starts with a drive letter, such as C:\\Users\\you\\Downloads." };
      }
      const report = scanReport(trimmed);
      scans.unshift(report);
      if (scans.length > 20) scans.pop();
      return report;
    },
    // The file dialog: tests pick a fixed folder.
    "plugin:dialog|open": () => "C:\\Users\\operator\\Downloads",
  };

  let callbackId = 0;
  const callbacks = new Map();

  window.__TAURI_INTERNALS__ = {
    metadata: { currentWindow: { label: "main" }, currentWebview: { windowLabel: "main", label: "main" } },
    transformCallback(cb, once) {
      const id = ++callbackId;
      callbacks.set(id, (data) => {
        if (once) callbacks.delete(id);
        return cb && cb(data);
      });
      return id;
    },
    unregisterCallback(id) {
      callbacks.delete(id);
    },
    convertFileSrc: (path) => path,
    async invoke(cmd, args = {}) {
      calls.push([cmd, args]);
      // A small delay so loading states render, like the real IPC hop.
      await new Promise((r) => setTimeout(r, delays.get(cmd) ?? 15));
      if (failing.has(cmd)) throw { code: "e2e_failure", message: failing.get(cmd) };
      const handler = handlers[cmd];
      if (!handler) throw { code: "unknown_command", message: `Command ${cmd} not found` };
      return handler(args);
    },
  };

  window.__SENTINEL_E2E__ = {
    calls,
    fail(cmd, message = "The backend did not respond.") {
      failing.set(cmd, message);
    },
    heal(cmd) {
      failing.delete(cmd);
    },
    /** Make a command take `ms` milliseconds to answer. */
    delay(cmd, ms) {
      delays.set(cmd, ms);
    },
    /** Make a command return exactly `value` from now on. */
    override(cmd, value) {
      handlers[cmd] = () => value;
    },
  };
})();
