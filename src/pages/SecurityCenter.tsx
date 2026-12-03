import { useEffect, useState } from "react";
import { Icon } from "../components/icons";
import { MetricRow } from "../components/MetricRow";
import { SeverityTag } from "../components/SeverityTag";
import { useSystemStats } from "../hooks/useSystemStats";
import type { Navigate } from "../features/modules/navigation";
import { useSecurity } from "../stores/security";
import { getScanHistory, type PostureLevel, type Severity } from "../services/securityApi";
import { usePolling } from "../hooks/usePolling";
import { formatBytes, formatPercent } from "../utils/format";
import { countBySeverity, postureLabel, relativeTime, severityLabel, sortEvents } from "../utils/securityEvents";
import { Skeleton } from "../components/Skeleton";

const TICKS = Array.from({ length: 21 }, (_, i) => i);
const RADIUS = 64;
const CX = 78;
const CY = 78;

const LEVEL_COLOR: Record<PostureLevel, string> = {
  good: "var(--signal)",
  fair: "var(--sev-medium)",
  poor: "var(--sev-high)",
  atRisk: "var(--sev-critical)",
};

function point(fraction: number, radius: number) {
  const angle = Math.PI - fraction * Math.PI;
  return { x: CX + radius * Math.cos(angle), y: CY - radius * Math.sin(angle) };
}

function PostureDial({ score, level }: { score: number | null; level: PostureLevel | null }) {
  const end = point((score ?? 0) / 100, RADIUS);
  const color = level ? LEVEL_COLOR[level] : "var(--line)";

  return (
    <svg width={234} height={138} viewBox="0 0 156 92" className="dial" aria-hidden>
      {TICKS.map((i) => {
        const major = i % 5 === 0;
        const a = point(i / (TICKS.length - 1), RADIUS - (major ? 10 : 6));
        const b = point(i / (TICKS.length - 1), RADIUS);
        return (
          <line
            key={i}
            x1={a.x}
            y1={a.y}
            x2={b.x}
            y2={b.y}
            stroke="var(--line)"
            strokeWidth={major ? 1.6 : 1}
          />
        );
      })}
      <path
        d={`M ${CX - RADIUS} ${CY} A ${RADIUS} ${RADIUS} 0 0 1 ${CX + RADIUS} ${CY}`}
        fill="none"
        stroke="var(--line)"
        strokeWidth={1}
        strokeDasharray="2 4"
      />
      {score !== null && score > 0 && (
        <path
          d={`M ${CX - RADIUS} ${CY} A ${RADIUS} ${RADIUS} 0 0 1 ${end.x} ${end.y}`}
          fill="none"
          stroke={color}
          strokeWidth={3}
          strokeLinecap="round"
        />
      )}
    </svg>
  );
}

const SEVERITIES: Severity[] = ["critical", "high", "medium", "low"];
const SCAN_HISTORY_REFRESH_MS = 60_000;

/** When the score was last read. Normally "just now"; it ages if the backend stops answering. */
function UpdatedAgo({ at }: { at: number | null }) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 15_000);
    return () => window.clearInterval(id);
  }, []);
  if (at === null) return <span className="posture-updated">Connecting</span>;
  return (
    <span className="posture-updated" title={new Date(at).toLocaleString()}>
      Updated {relativeTime(at, Math.max(now, at))}
    </span>
  );
}

function LastScan({ onNavigate }: { onNavigate: Navigate }) {
  const { data: history } = usePolling(getScanHistory, SCAN_HISTORY_REFRESH_MS);
  const last = history?.[0];

  return (
    <div className="panel">
      <div className="panel-head">
        <h2>{last ? "Last scan" : "Scan files"}</h2>
        {last && (
          <button type="button" className="text-link" onClick={() => onNavigate("threat-scanner")}>
            Open scanner
          </button>
        )}
      </div>
      {!history ? (
        <div className="panel-empty">
          <Skeleton width="70%" />
          <Skeleton width="40%" />
        </div>
      ) : last ? (
        <div className="last-scan">
          <p className="last-scan-result">
            {last.findingsTotal === 0
              ? "Nothing flagged"
              : `${last.findingsTotal} ${last.findingsTotal === 1 ? "file" : "files"} flagged`}
          </p>
          <p className="last-scan-target mono" title={last.target}>
            {last.target}
          </p>
          <dl className="last-scan-facts">
            <div>
              <dt>Files</dt>
              <dd>{last.filesScanned.toLocaleString()}</dd>
            </div>
            <div>
              <dt>When</dt>
              <dd>{relativeTime(last.startedMs, Date.now())}</dd>
            </div>
          </dl>
        </div>
      ) : (
        <div className="panel-empty">
          <Icon name="radar" width={22} height={22} />
          <p>Check a folder such as Downloads for disguised programs and risky file names.</p>
          <button type="button" className="btn" onClick={() => onNavigate("threat-scanner")}>
            Open Threat Scanner
          </button>
        </div>
      )}
    </div>
  );
}

export function SecurityCenter({ onNavigate }: { onNavigate: Navigate }) {
  const { stats } = useSystemStats();
  const { score, events, updatedAt } = useSecurity();

  const openAll = (events ?? []).filter((e) => e.status === "open");
  const open = sortEvents(openAll).slice(0, 4);
  const bySeverity = countBySeverity(openAll);
  const now = Date.now();

  const heading = !score
    ? "Checking"
    : score.openEvents === 0
      ? "No open security events"
      : `${score.openEvents} open security ${score.openEvents === 1 ? "event" : "events"}`;

  return (
    <div className="sc">
      <section className="posture">
        <div className="posture-text">
          <div className="posture-state">{score ? heading : <Skeleton width="12em" height="1em" />}</div>
          <p className="posture-detail">{score?.summary ?? "Reading the current state of this machine."}</p>
          {openAll.length > 0 && (
            <div className="sev-chips" role="group" aria-label="Open events by severity">
              {SEVERITIES.filter((sev) => bySeverity[sev] > 0).map((sev) => (
                <button
                  key={sev}
                  type="button"
                  className={`sev-chip sev-${sev}`}
                  onClick={() => onNavigate("security-events", { severity: sev })}
                >
                  <span className="sev-chip-count">{bySeverity[sev]}</span>
                  {severityLabel(sev).toLowerCase()}
                </button>
              ))}
            </div>
          )}
          {score && score.factors.length > 0 && (
            <ul className="posture-factors">
              {score.factors.map((f) => (
                <li key={f.label}>
                  <span>
                    {f.count} x {f.label}
                  </span>
                  <span className="mono">-{f.pointsLost}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
        <div className="posture-gauge">
          <div
            className="posture-dial-wrap"
            role="img"
            aria-label={score ? `Security score ${score.score} of 100, ${postureLabel(score.level)}` : "Security score loading"}
          >
            <PostureDial score={score?.score ?? null} level={score?.level ?? null} />
            <div className="posture-score">
              <span>{score ? score.score : <Skeleton width="1.6em" height="0.8em" />}</span>
              <small>{score ? postureLabel(score.level) : ""}</small>
            </div>
          </div>
          <UpdatedAgo at={updatedAt} />
        </div>
      </section>

      <section className="telemetry" aria-labelledby="telemetry-heading">
        <div className="section-head">
          <h2 id="telemetry-heading">This machine now</h2>
          <button type="button" className="text-link" onClick={() => onNavigate("system-monitor")}>
            History and details
          </button>
        </div>
        <MetricRow
          label="CPU"
          percent={stats?.cpuUsagePercent ?? null}
          value={stats ? formatPercent(stats.cpuUsagePercent) : <Skeleton />}
          note={stats ? "live" : "connecting"}
        />
        <MetricRow
          label="Memory"
          percent={
            stats && stats.memoryTotalBytes > 0 ? (stats.memoryUsedBytes / stats.memoryTotalBytes) * 100 : null
          }
          value={stats ? formatBytes(stats.memoryUsedBytes) : <Skeleton />}
          note={stats ? `of ${formatBytes(stats.memoryTotalBytes)}` : "connecting"}
        />
        <MetricRow
          label="Disk"
          percent={
            stats && stats.diskTotalBytes > 0 ? (stats.diskUsedBytes / stats.diskTotalBytes) * 100 : null
          }
          value={stats ? formatBytes(stats.diskUsedBytes) : <Skeleton />}
          note={stats ? `of ${formatBytes(stats.diskTotalBytes)}` : "connecting"}
        />
      </section>

      <section className="split">
        <div className="panel">
          <div className="panel-head">
            <h2>Open events</h2>
            <button type="button" className="text-link" onClick={() => onNavigate("security-events")}>
              View all
            </button>
          </div>
          {!events ? (
            <div className="panel-empty">
              <Skeleton width="80%" />
              <Skeleton width="65%" />
            </div>
          ) : open.length === 0 ? (
            <div className="panel-empty">
              <Icon name="log" width={22} height={22} />
              <p>
                Nothing open. SentinelOS checks running programs and connections every 15 seconds and lists
                anything that matches a detection rule.
              </p>
            </div>
          ) : (
            <ul className="event-list">
              {open.map((e) => (
                <li key={e.id}>
                  <button type="button" onClick={() => onNavigate("security-events", { eventId: e.id })}>
                    <SeverityTag severity={e.severity} />
                    <span className="event-list-title">{e.subject}</span>
                    <span className="event-list-time">{relativeTime(e.lastSeenMs, now)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        <LastScan onNavigate={onNavigate} />
      </section>
    </div>
  );
}
