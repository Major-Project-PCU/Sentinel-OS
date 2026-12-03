import { useState } from "react";
import { save } from "@tauri-apps/plugin-dialog";
import { usePolling } from "../hooks/usePolling";
import { exportReport, getAuditLog, type ReportFormat } from "../services/toolsApi";
import { useSecurity } from "../stores/security";
import { errorMessage } from "../utils/errors";

const AUDIT_REFRESH_MS = 10_000;

// A stable function: usePolling refetches whenever the fetcher changes.
const fetchLog = () => getAuditLog(200);

const FORMATS: { format: ReportFormat; label: string; help: string }[] = [
  { format: "json", label: "Full report (JSON)", help: "Events, scans, score and system details, for records or other tools." },
  { format: "csv", label: "Events (CSV)", help: "One row per security event, for a spreadsheet." },
];

function stamp(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function Reports() {
  const { events, score } = useSecurity();
  const { data: log, error: logError } = usePolling(fetchLog, AUDIT_REFRESH_MS);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ kind: "ok" | "error"; text: string } | null>(null);

  async function exportAs(format: ReportFormat) {
    setBusy(true);
    setMessage(null);
    try {
      const destination = await save({
        title: "Save report",
        defaultPath: `sentinelos-report-${stamp()}.${format}`,
        filters: [{ name: format.toUpperCase(), extensions: [format] }],
      });
      if (typeof destination !== "string") return;
      const written = await exportReport(format, destination);
      setMessage({ kind: "ok", text: `Report saved to ${written}` });
    } catch (err) {
      setMessage({ kind: "error", text: errorMessage(err) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="sc reports">
      <section aria-labelledby="reports-export">
        <h2 id="reports-export" className="settings-heading">
          Export a report
        </h2>
        <p className="setting-help settings-prose">
          Reports are built on this computer and saved where you choose. Nothing is uploaded. Right now there are{" "}
          {events?.length ?? 0} saved {events?.length === 1 ? "event" : "events"}
          {score ? `, and the security score is ${score.score} out of 100` : ""}.
        </p>
        {FORMATS.map((f) => (
          <div className="setting-row" key={f.format}>
            <div>
              <div className="setting-name">{f.label}</div>
              <p className="setting-help">{f.help}</p>
            </div>
            <button type="button" className="btn btn-primary" disabled={busy} onClick={() => void exportAs(f.format)}>
              Save as {f.format.toUpperCase()}
            </button>
          </div>
        ))}
        {message && (
          <p className={message.kind === "error" ? "scan-error" : "ev-notice"} role={message.kind === "error" ? "alert" : "status"}>
            {message.text}
          </p>
        )}
      </section>

      <section aria-labelledby="reports-log">
        <h2 id="reports-log" className="settings-heading">
          Activity log
        </h2>
        <p className="setting-help settings-prose">
          A record of what you and SentinelOS did: terminal commands, vault actions, reviewed events and exports. It
          never contains file contents or passphrases.
        </p>
        {logError && (
          <p className="scan-error" role="alert">
            {logError}
          </p>
        )}
        {log && log.length === 0 && <p className="pm-empty">Nothing recorded yet.</p>}
        {log && log.length > 0 && (
          <div className="pm-scroll audit-scroll">
            <table className="pm-table">
              <thead>
                <tr>
                  <th>Time</th>
                  <th>Action</th>
                  <th>Detail</th>
                </tr>
              </thead>
              <tbody>
                {log.map((entry) => (
                  <tr key={entry.id}>
                    <td className="mono">{new Date(entry.timeMs).toLocaleString()}</td>
                    <td className="mono">{entry.action}</td>
                    <td className="pm-wrap">{entry.detail}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
