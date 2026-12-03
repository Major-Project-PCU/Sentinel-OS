import { useCallback, useMemo, useState } from "react";
import { HistoryChart } from "../components/HistoryChart";
import { MetricRow } from "../components/MetricRow";
import { Segmented } from "../components/Segmented";
import { StaleNotice } from "../components/StaleNotice";
import { usePolling } from "../hooks/usePolling";
import { REFRESH_OPTIONS, useRefreshInterval } from "../hooks/useRefreshInterval";
import { useSystemStats } from "../hooks/useSystemStats";
import { getSystemHistory } from "../services/systemApi";
import { formatBytes, formatPercent, formatUptime } from "../utils/format";
import { Skeleton } from "../components/Skeleton";

const RANGES = [
  { value: 60, text: "1 min" },
  { value: 300, text: "5 min" },
  { value: 900, text: "15 min" },
] as const;

const INTERVALS = REFRESH_OPTIONS.map((ms) => ({ value: ms, text: `${ms / 1000} s` }));

export function SystemMonitor() {
  const { stats, error } = useSystemStats();
  const { intervalMs, setIntervalMs } = useRefreshInterval();
  const [range, setRange] = useState<number>(300);

  const fetchHistory = useCallback(() => getSystemHistory(range), [range]);
  const { data: history } = usePolling(fetchHistory, intervalMs);

  const { cpu, memory } = useMemo(() => {
    const samples = history ?? [];
    return {
      cpu: samples.map((s) => ({ t: s.timestampMs, value: s.cpuUsagePercent })),
      memory: samples.map((s) => ({
        t: s.timestampMs,
        value: s.memoryTotalBytes > 0 ? (s.memoryUsedBytes / s.memoryTotalBytes) * 100 : 0,
      })),
    };
  }, [history]);

  if (error && !stats) {
    return (
      <div className="stub">
        <p className="stub-body">Couldn't read system telemetry. {error}</p>
      </div>
    );
  }

  const diskPercent =
    stats && stats.diskTotalBytes > 0 ? (stats.diskUsedBytes / stats.diskTotalBytes) * 100 : null;

  return (
    <div className="sc">
      <div className="toolbar">
        <div className="toolbar-group">
          <span className="toolbar-label">History</span>
          <Segmented label="History range" options={RANGES} value={range} onChange={setRange} />
        </div>
        <div className="toolbar-group">
          <span className="toolbar-label">Refresh</span>
          <Segmented
            label="Refresh interval"
            options={INTERVALS}
            value={intervalMs}
            onChange={setIntervalMs}
          />
        </div>
      </div>

      <StaleNotice error={stats ? error : null} />

      <section className="charts">
        <HistoryChart
          title="CPU"
          current={stats ? formatPercent(stats.cpuUsagePercent) : <Skeleton />}
          data={cpu}
          color="#3fb6ac"
          max={100}
          formatValue={(v) => `${Math.round(v)}%`}
        />
        <HistoryChart
          title="Memory"
          current={
            stats
              ? `${formatBytes(stats.memoryUsedBytes)} of ${formatBytes(stats.memoryTotalBytes)}`
              : <Skeleton />
          }
          data={memory}
          color="#6f8fd6"
          max={100}
          formatValue={(v) => `${Math.round(v)}%`}
        />
      </section>

      <section className="telemetry">
        <MetricRow
          label="Disk"
          percent={diskPercent}
          value={stats ? formatBytes(stats.diskUsedBytes) : <Skeleton />}
          note={stats ? `of ${formatBytes(stats.diskTotalBytes)}` : "connecting"}
        />
      </section>

      <section className="infolist">
        <div className="infolist-row">
          <span>Hostname</span>
          <span className="infolist-value">{stats?.hostname ?? <Skeleton />}</span>
        </div>
        <div className="infolist-row">
          <span>Operating system</span>
          <span className="infolist-value">
            {stats ? `${stats.osName} ${stats.osVersion}` : <Skeleton />}
          </span>
        </div>
        <div className="infolist-row">
          <span>Uptime</span>
          <span className="infolist-value">
            {stats ? formatUptime(stats.uptimeSeconds) : <Skeleton />}
          </span>
        </div>
      </section>

      <p className="stub-phase phase-note">
        History is kept in memory for this session. Saving it to disk comes with Phase 10.
      </p>
    </div>
  );
}
