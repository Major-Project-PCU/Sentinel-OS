import { useEffect, useState, type FormEvent } from "react";
import { open } from "@tauri-apps/plugin-dialog";
import { SeverityTag } from "../components/SeverityTag";
import type { Navigate } from "../features/modules/navigation";
import { usePolling } from "../hooks/usePolling";
import {
  getScanHistory,
  getScanSuggestions,
  scanPath,
  type FileFinding,
  type ScanReport,
} from "../services/securityApi";
import { useSecurity } from "../stores/security";
import { useToast } from "../stores/toast";
import { errorMessage } from "../utils/errors";
import { formatBytes } from "../utils/format";
import { assessmentText, confidenceText } from "../utils/securityEvents";

const HISTORY_REFRESH_MS = 24 * 60 * 60 * 1000;

function seconds(ms: number): string {
  return ms < 1000 ? "under a second" : `${(ms / 1000).toFixed(1)} seconds`;
}

/** Shown while a scan runs: the target, a moving bar and the time so far. */
function ScanProgress({ target }: { target: string }) {
  const [started] = useState(() => Date.now());
  const [now, setNow] = useState(started);
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);
  const elapsed = Math.floor((now - started) / 1000);

  return (
    <div className="scan-progress" role="status" aria-label="Scan in progress">
      <div className="scan-progress-head">
        <span>Scanning. Large folders can take a minute.</span>
        <span className="scan-progress-time" aria-hidden>
          {Math.floor(elapsed / 60)}:{String(elapsed % 60).padStart(2, "0")}
        </span>
      </div>
      <div className="scan-progress-bar" aria-hidden />
      <p className="scan-progress-target">{target}</p>
    </div>
  );
}

function Finding({ finding, onNavigate }: { finding: FileFinding; onNavigate: Navigate }) {
  return (
    <li className="scan-finding">
      <div className="scan-finding-head">
        <SeverityTag severity={finding.severity} />
        <strong>{finding.name}</strong>
        <span className="scan-verdict">
          {assessmentText(finding.assessment)}, {confidenceText(finding.confidence).toLowerCase()}
        </span>
        {finding.eventId && (
          <button
            type="button"
            className="text-link finding-link"
            onClick={() => onNavigate("security-events", { eventId: finding.eventId! })}
          >
            Open event
          </button>
        )}
      </div>
      <p className="scan-path mono">{finding.path}</p>
      <p className="ev-description">{finding.description}</p>
      <ul className="ev-indicators">
        {finding.indicators.map((i) => (
          <li key={i.id}>
            <span>{i.description}</span>
            <span className="mono">+{i.weight}</span>
          </li>
        ))}
      </ul>
      <dl className="scan-facts">
        <div>
          <dt>Size</dt>
          <dd>{formatBytes(finding.size)}</dd>
        </div>
        <div>
          <dt>SHA-256</dt>
          <dd className="mono pm-wrap">{finding.sha256 ?? "Not calculated (file too large or hash limit reached)"}</dd>
        </div>
        {finding.modifiedMs !== null && (
          <div>
            <dt>Modified</dt>
            <dd>{new Date(finding.modifiedMs).toLocaleString()}</dd>
          </div>
        )}
      </dl>
    </li>
  );
}

function Report({ report, onNavigate }: { report: ScanReport; onNavigate: Navigate }) {
  return (
    <section className="scan-report" aria-label="Scan result">
      <h2>{report.findings.length === 0 ? "Nothing flagged" : `${report.findingsTotal} ${report.findingsTotal === 1 ? "file" : "files"} flagged`}</h2>
      <p className="scan-summary">
        Scanned {report.filesScanned.toLocaleString()} {report.filesScanned === 1 ? "file" : "files"} in{" "}
        {seconds(report.durationMs)}. {report.eventsCreated > 0 && `${report.eventsCreated} new security ${report.eventsCreated === 1 ? "event was" : "events were"} added. `}
        {report.findings.length === 0 &&
          "No file matched a detection rule. That is a statement about these rules only, not a guarantee that the files are safe."}
      </p>

      {(report.truncated || report.hashBudgetReached || report.filesSkipped > 0 || report.errors.length > 0) && (
        <ul className="scan-notes">
          {report.truncated && (
            <li>The scan stopped at its size limit. Scan a smaller folder to check the rest.</li>
          )}
          {report.hashBudgetReached && (
            <li>Some files were not hashed because the scan reached its read limit.</li>
          )}
          {report.filesSkipped > 0 && (
            <li>
              {report.filesSkipped} {report.filesSkipped === 1 ? "link was" : "links were"} not followed, to avoid
              scanning outside the folder you chose.
            </li>
          )}
          {report.errors.map((e) => (
            <li key={e}>Could not read {e}</li>
          ))}
        </ul>
      )}

      {report.findings.length > 0 && (
        <>
          <p className="scan-summary">
            Flagged files are suspicious, not proven harmful. Each one lists the reasons, and none of them was
            changed, moved or deleted.
          </p>
          <ul className="scan-findings">
            {report.findings.map((f) => (
              <Finding key={`${f.path}:${f.sha256 ?? f.size}`} finding={f} onNavigate={onNavigate} />
            ))}
          </ul>
          {report.findingsTotal > report.findings.length && (
            <p className="scan-summary">
              Showing the {report.findings.length} highest-scoring of {report.findingsTotal} findings.
            </p>
          )}
        </>
      )}
    </section>
  );
}

export function ThreatScanner({ onNavigate }: { onNavigate: Navigate }) {
  const { data: history, refresh } = usePolling(getScanHistory, HISTORY_REFRESH_MS);
  const { data: suggestions } = usePolling(getScanSuggestions, HISTORY_REFRESH_MS);
  const security = useSecurity();
  const toast = useToast();
  const [scanTarget, setScanTarget] = useState("");
  const [path, setPath] = useState("");
  const [scanning, setScanning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const reports = history ?? [];
  const shown = reports.find((r) => r.id === selectedId) ?? reports[0] ?? null;

  async function runScan(target: string) {
    if (scanning || target.trim() === "") return;
    setPath(target);
    setScanTarget(target.trim());
    setScanning(true);
    setError(null);
    try {
      const report = await scanPath(target);
      setSelectedId(report.id);
      await Promise.all([refresh(), security.refresh()]);
      const first = report.findings.find((f) => f.eventId);
      toast({
        tone: "success",
        message:
          report.findingsTotal === 0
            ? `Scan finished. ${report.filesScanned.toLocaleString()} files checked, nothing flagged.`
            : `Scan finished. ${report.findingsTotal} ${report.findingsTotal === 1 ? "file" : "files"} flagged.`,
        action: first
          ? { label: "View event", run: () => onNavigate("security-events", { eventId: first.eventId! }) }
          : undefined,
      });
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setScanning(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void runScan(path);
  }

  async function choose(directory: boolean) {
    try {
      const picked = await open({ directory, multiple: false, title: directory ? "Choose a folder to scan" : "Choose a file to scan" });
      if (typeof picked === "string") void runScan(picked);
    } catch (err) {
      setError(errorMessage(err));
    }
  }

  return (
    <div className="scanner">
      <form className="scan-form" onSubmit={onSubmit}>
        <label htmlFor="scan-path">File or folder to scan</label>
        <div className="scan-form-row">
          <input
            id="scan-path"
            className="search scan-input"
            type="text"
            placeholder="C:\Users\you\Downloads"
            value={path}
            onChange={(e) => setPath(e.target.value)}
            spellCheck={false}
            autoComplete="off"
          />
          <button type="submit" className="btn btn-primary" disabled={scanning || path.trim() === ""}>
            {scanning ? "Scanning" : "Scan"}
          </button>
        </div>
        <div className="scan-quick" role="group" aria-label="Quick scan">
          {(suggestions ?? []).map((sg) => (
            <button key={sg.path} type="button" className="chip" disabled={scanning} onClick={() => void runScan(sg.path)} title={sg.path}>
              {sg.label}
            </button>
          ))}
          <button type="button" className="chip" disabled={scanning} onClick={() => void choose(true)}>
            Choose folder
          </button>
          <button type="button" className="chip" disabled={scanning} onClick={() => void choose(false)}>
            Choose file
          </button>
        </div>
        <p className="pm-note">
          SentinelOS reads files to hash them and check their type. It never changes, moves or uploads them.
          Network paths are not scanned. Folders are limited to 5,000 files per scan.
        </p>
      </form>

      {error && (
        <p className="scan-error" role="alert">
          {error}
        </p>
      )}
      {scanning && <ScanProgress target={scanTarget} />}

      <div className="scan-layout">
        <div className="scan-main">
          {shown ? (
            <>
              <p className="scan-target mono">{shown.target}</p>
              <Report report={shown} onNavigate={onNavigate} />
            </>
          ) : (
            !scanning && (
              <p className="pm-empty">
                No scans yet. Pick Downloads above to check the folder most new files arrive in, or choose any
                folder or file.
              </p>
            )
          )}
        </div>

        {reports.length > 0 && (
          <aside className="scan-history" aria-label="Scan history">
            <h3>Recent scans</h3>
            <ul>
              {reports.map((r) => (
                <li key={r.id}>
                  <button
                    type="button"
                    className={r.id === shown?.id ? "scan-history-item is-on" : "scan-history-item"}
                    onClick={() => setSelectedId(r.id)}
                  >
                    <span className="mono scan-history-path">{r.target}</span>
                    <span className="scan-history-meta">
                      {new Date(r.startedMs).toLocaleTimeString()}, {r.filesScanned.toLocaleString()} files,{" "}
                      {r.findingsTotal} flagged
                    </span>
                  </button>
                </li>
              ))}
            </ul>
            <p className="pm-note">History lasts until you close the app. Saving it comes with Phase 10.</p>
          </aside>
        )}
      </div>
    </div>
  );
}
