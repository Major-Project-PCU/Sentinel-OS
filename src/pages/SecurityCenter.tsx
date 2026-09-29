import { Icon } from "../components/icons";
import { MetricRow } from "../components/MetricRow";
import { useSystemStats } from "../hooks/useSystemStats";
import { formatBytes, formatPercent } from "../utils/format";

const TICKS = Array.from({ length: 21 }, (_, i) => i);

function PostureDial() {
  // Semicircular instrument dial, 180deg sweep, drawn idle (no score yet).
  const radius = 64;
  const cx = 78;
  const cy = 78;

  return (
    <svg width={156} height={92} viewBox="0 0 156 92" className="dial">
      {TICKS.map((i) => {
        const angle = Math.PI - (i / (TICKS.length - 1)) * Math.PI;
        const major = i % 5 === 0;
        const r1 = radius - (major ? 10 : 6);
        const r2 = radius;
        const x1 = cx + r1 * Math.cos(angle);
        const y1 = cy - r1 * Math.sin(angle);
        const x2 = cx + r2 * Math.cos(angle);
        const y2 = cy - r2 * Math.sin(angle);
        return (
          <line
            key={i}
            x1={x1}
            y1={y1}
            x2={x2}
            y2={y2}
            stroke="var(--line)"
            strokeWidth={major ? 1.6 : 1}
          />
        );
      })}
      <path
        d={`M ${cx - radius} ${cy} A ${radius} ${radius} 0 0 1 ${cx + radius} ${cy}`}
        fill="none"
        stroke="var(--line)"
        strokeWidth={1}
        strokeDasharray="2 4"
      />
    </svg>
  );
}

export function SecurityCenter() {
  const { stats } = useSystemStats();

  return (
    <div className="sc">
      <section className="posture">
        <div className="posture-text">
          <div className="posture-state">Security scoring pending</div>
          <p className="posture-detail">
            System telemetry is live. The score itself needs the detection
            engine, which lands in Phase 8. Until then this dial has nothing
            to point at.
          </p>
        </div>
        <div className="posture-gauge">
          <PostureDial />
          <div className="posture-score">
            <span>N/A</span>
            <small>/ 100</small>
          </div>
        </div>
      </section>

      <section className="telemetry">
        <MetricRow
          label="CPU"
          percent={stats?.cpuUsagePercent ?? null}
          value={stats ? formatPercent(stats.cpuUsagePercent) : "..."}
          note={stats ? "live" : "connecting"}
        />
        <MetricRow
          label="Memory"
          percent={
            stats ? (stats.memoryUsedBytes / stats.memoryTotalBytes) * 100 : null
          }
          value={stats ? formatBytes(stats.memoryUsedBytes) : "..."}
          note={stats ? `of ${formatBytes(stats.memoryTotalBytes)}` : "connecting"}
        />
        <MetricRow
          label="Disk"
          percent={
            stats && stats.diskTotalBytes > 0
              ? (stats.diskUsedBytes / stats.diskTotalBytes) * 100
              : null
          }
          value={stats ? formatBytes(stats.diskUsedBytes) : "..."}
          note={stats ? `of ${formatBytes(stats.diskTotalBytes)}` : "connecting"}
        />
        <MetricRow
          label="Network"
          percent={null}
          value="no data"
          note="Phase 6"
        />
      </section>

      <section className="split">
        <div className="panel">
          <div className="panel-head">
            <h2>Security events</h2>
            <span className="panel-count">0</span>
          </div>
          <div className="panel-empty">
            <Icon name="log" width={22} height={22} />
            <p>
              No events recorded yet. The detection engine will populate this
              list once it's live in Phase 7 to 8.
            </p>
          </div>
        </div>

        <div className="panel">
          <div className="panel-head">
            <h2>Sentinel AI</h2>
          </div>
          <div className="panel-empty">
            <Icon name="spark" width={22} height={22} />
            <p>
              Sentinel AI connects in Phase 11, after the detection engine has
              real evidence for it to explain.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
