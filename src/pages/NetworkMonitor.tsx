import { useMemo, useRef, useState } from "react";
import { Segmented } from "../components/Segmented";
import { SeverityTag } from "../components/SeverityTag";
import { SortHeader, nextSort, type Column, type SortDir } from "../components/SortHeader";
import { StaleNotice } from "../components/StaleNotice";
import type { Navigate } from "../features/modules/navigation";
import { usePolling } from "../hooks/usePolling";
import { useRefreshInterval } from "../hooks/useRefreshInterval";
import { useSearchShortcut } from "../hooks/useSearchShortcut";
import { getConnections } from "../services/systemApi";
import { useSecurity } from "../stores/security";
import {
  applyFilter,
  formatEndpoint,
  searchConnections,
  sortConnections,
  summarize,
  type ConnFilter,
  type ConnSortKey,
} from "../utils/connectionTable";
import { openEventsByPid } from "../utils/securityEvents";
import { Skeleton, SkeletonRows } from "../components/Skeleton";
import { onRowKeyDown, rovingTab } from "../utils/rowNavigation";

const MIN_REFRESH_MS = 2000;

const FILTERS = [
  { value: "all", text: "All" },
  { value: "established", text: "Established" },
  { value: "listening", text: "Listening" },
  { value: "external", text: "Internet" },
] as const;

const COLUMNS: Column<ConnSortKey>[] = [
  { key: "process", label: "Process" },
  { key: "protocol", label: "Protocol" },
  { key: "local", label: "Local address" },
  { key: "remote", label: "Remote address" },
  { key: "state", label: "State" },
];

const SCOPE_LABEL: Record<string, string> = {
  loopback: "this machine",
  private: "local network",
  public: "internet",
  multicast: "multicast",
  unspecified: "",
};

export function NetworkMonitor({ onNavigate }: { onNavigate: Navigate }) {
  const { intervalMs } = useRefreshInterval();
  const { data, error } = usePolling(getConnections, Math.max(intervalMs, MIN_REFRESH_MS));
  const { events } = useSecurity();
  const flagged = useMemo(
    () => openEventsByPid((events ?? []).filter((e) => e.eventType === "network_anomaly")),
    [events],
  );

  const searchRef = useRef<HTMLInputElement>(null);
  useSearchShortcut(searchRef);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ConnFilter>("all");
  const [sort, setSort] = useState<{ key: ConnSortKey; dir: SortDir }>({ key: "state", dir: "asc" });

  const summary = useMemo(() => summarize(data ?? []), [data]);
  const rows = useMemo(
    () => sortConnections(searchConnections(applyFilter(data ?? [], filter), query), sort.key, sort.dir),
    [data, filter, query, sort],
  );

  if (error && !data) {
    return (
      <div className="stub">
        <p className="stub-body">Couldn't read network connections. {error}</p>
      </div>
    );
  }

  const stat = (value: number, label: string, onClick?: () => void) => (
    <div>
      <strong>{data ? value : <Skeleton />}</strong>
      {onClick ? (
        <button type="button" className="text-link summary-link" onClick={onClick}>
          {label}
        </button>
      ) : (
        <span>{label}</span>
      )}
    </div>
  );

  return (
    <div className="pm">
      <div className="pm-main">
        <div className="summary">
          {stat(summary.established, "established", () => setFilter("established"))}
          {stat(summary.listening, "listening", () => setFilter("listening"))}
          {stat(summary.external, "to the internet", () => setFilter("external"))}
          {stat(summary.remoteHosts, "remote hosts")}
          {flagged.size > 0 &&
            stat(flagged.size, flagged.size === 1 ? "flagged process" : "flagged processes", () =>
              onNavigate("security-events"),
            )}
        </div>

        <div className="toolbar">
          <input
            ref={searchRef}
            className="search"
            type="search"
            placeholder="Search process, port or address  (Ctrl+F)"
            aria-label="Search connections"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Segmented label="Connection filter" options={FILTERS} value={filter} onChange={setFilter} />
          <span className="pm-count">
            {data ? `${rows.length} of ${data.length} connections` : "Loading"}
          </span>
        </div>
        <StaleNotice error={data ? error : null} />

        <div className="pm-scroll" onKeyDown={(e) => onRowKeyDown(e, false)}>
          <table className="pm-table">
            <SortHeader
              columns={COLUMNS}
              sortKey={sort.key}
              sortDir={sort.dir}
              onSort={(key) => setSort((s) => nextSort(s, key, () => "asc"))}
            />
            {!data && <SkeletonRows columns={COLUMNS.length} />}
            <tbody>
              {rows.map((c, i) => {
                const event = c.pid !== null ? flagged.get(c.pid) : undefined;
                return (
                  <tr key={c.id}>
                    <td>
                      <span className="cell-name">
                        {c.pid !== null ? (
                          <button
                            type="button"
                            className="pm-name"
                            tabIndex={rovingTab(false, i, false)}
                            title="Show in Process Manager"
                            onClick={() => onNavigate("process-manager", { pid: c.pid! })}
                          >
                            {c.processName ?? "Unknown"}
                          </button>
                        ) : (
                          <span>{c.processName ?? "Unknown"}</span>
                        )}
                        {c.pid !== null && <span className="conn-pid mono">{c.pid}</span>}
                        {event && (
                          <button
                            type="button"
                            className="tag-button"
                            onClick={() => onNavigate("security-events", { eventId: event.id })}
                            aria-label={`Open ${event.severity} security event`}
                          >
                            <SeverityTag severity={event.severity} compact />
                          </button>
                        )}
                      </span>
                    </td>
                    <td className="mono">{c.protocol}</td>
                    <td className="mono">{formatEndpoint(c.localAddress, c.localPort)}</td>
                    <td className="mono">
                      {c.remoteAddress ? (
                        <>
                          {formatEndpoint(c.remoteAddress, c.remotePort)}
                          {c.remoteScope && SCOPE_LABEL[c.remoteScope] && (
                            <span className={c.remoteScope === "public" ? "scope scope-public" : "scope"}>
                              {SCOPE_LABEL[c.remoteScope]}
                            </span>
                          )}
                        </>
                      ) : (
                        <span className="conn-none">no peer</span>
                      )}
                    </td>
                    <td className="mono">{c.state ?? "n/a"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data && rows.length === 0 && (
            <p className="pm-empty">No connection matches. Clear the search or pick a different filter.</p>
          )}
        </div>

        <p className="pm-note">
          This page only observes. It reads the connection table Windows already keeps and never inspects packets.
          Click a process name to see it in Process Manager.
        </p>
      </div>
    </div>
  );
}
