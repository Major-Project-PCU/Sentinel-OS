import { Icon } from "../components/icons";
import { MetricRow } from "../components/MetricRow";
import { SeverityTag } from "../components/SeverityTag";
import { useSystemStats } from "../hooks/useSystemStats";
import type { Navigate } from "../features/modules/navigation";
import { useSecurity } from "../stores/security";
import type { PostureLevel } from "../services/securityApi";
import { formatBytes, formatPercent } from "../utils/format";
import { postureLabel, relativeTime, sortEvents } from "../utils/securityEvents";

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
    <svg width={156} height={92} viewBox="0 0 156 92" className="dial" aria-hidden>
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

export function SecurityCenter({ onNavigate }: { onNavigate: Navigate }) {
  const { stats } = useSystemStats();
  const { score, events } = useSecurity();

  const open = sortEvents((events ?? []).filter((e) => e.status === "open")).slice(0, 4);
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
          <div className="posture-state">{heading}</div>
          <p className="posture-detail">{score?.summary ?? "Reading the current state of this machine."}</p>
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
        <div className="posture-gauge" role="img" aria-label={score ? `Security score ${score.score} of 100, ${postureLabel(score.level)}` : "Security score loading"}>
          <PostureDial score={score?.score ?? null} level={score?.level ?? null} />
          <div className="posture-score">
            <span>{score ? score.score : "..."}</span>
            <small>{score ? postureLabel(score.level) : ""}</small>
          </div>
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
          value={stats ? formatPercent(stats.cpuUsagePercent) : "..."}
          note={stats ? "live" : "connecting"}
        />
        <MetricRow
          label="Memory"
          percent={stats ? (stats.memoryUsedBytes / stats.memoryTotalBytes) * 100 : null}
          value={stats ? formatBytes(stats.memoryUsedBytes) : "..."}
          note={stats ? `of ${formatBytes(stats.memoryTotalBytes)}` : "connecting"}
        />
        <MetricRow
          label="Disk"
          percent={
            stats && stats.diskTotalBytes > 0 ? (stats.diskUsedBytes / stats.diskTotalBytes) * 100 : null
          }
          value={stats ? formatBytes(stats.diskUsedBytes) : "..."}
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
          {open.length === 0 ? (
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

        <div className="panel">
          <div className="panel-head">
            <h2>Scan files</h2>
          </div>
          <div className="panel-empty">
            <Icon name="radar" width={22} height={22} />
            <p>Check a folder such as Downloads for disguised programs and risky file names.</p>
            <button type="button" className="btn" onClick={() => onNavigate("threat-scanner")}>
              Open Threat Scanner
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
