import { useMemo, useState } from "react";
import { Segmented } from "../components/Segmented";
import { usePolling } from "../hooks/usePolling";
import { useRefreshInterval } from "../hooks/useRefreshInterval";
import { getConnections } from "../services/systemApi";
import {
  applyFilter,
  formatEndpoint,
  searchConnections,
  sortConnections,
  summarize,
  type ConnFilter,
  type ConnSortDir,
  type ConnSortKey,
} from "../utils/connectionTable";

const MIN_REFRESH_MS = 2000;

const FILTERS = [
  { value: "all", text: "All" },
  { value: "established", text: "Established" },
  { value: "listening", text: "Listening" },
  { value: "external", text: "External" },
] as const;

const COLUMNS: { key: ConnSortKey; label: string }[] = [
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

export function NetworkMonitor() {
  const { intervalMs } = useRefreshInterval();
  const { data, error } = usePolling(getConnections, Math.max(intervalMs, MIN_REFRESH_MS));

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<ConnFilter>("all");
  const [sortKey, setSortKey] = useState<ConnSortKey>("state");
  const [sortDir, setSortDir] = useState<ConnSortDir>("asc");

  const summary = useMemo(() => summarize(data ?? []), [data]);
  const rows = useMemo(
    () => sortConnections(searchConnections(applyFilter(data ?? [], filter), query), sortKey, sortDir),
    [data, filter, query, sortKey, sortDir],
  );

  function toggleSort(key: ConnSortKey) {
    if (key === sortKey) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir("asc");
    }
  }

  if (error && !data) {
    return (
      <div className="stub">
        <p className="stub-body">Couldn't read network connections. {error}</p>
      </div>
    );
  }

  return (
    <div className="pm">
      <div className="pm-main">
        <div className="summary">
          <div>
            <strong>{data ? summary.established : "..."}</strong>
            <span>established</span>
          </div>
          <div>
            <strong>{data ? summary.listening : "..."}</strong>
            <span>listening</span>
          </div>
          <div>
            <strong>{data ? summary.external : "..."}</strong>
            <span>to the internet</span>
          </div>
          <div>
            <strong>{data ? summary.remoteHosts : "..."}</strong>
            <span>remote hosts</span>
          </div>
        </div>

        <div className="toolbar">
          <input
            className="search"
            type="search"
            placeholder="Search by process, port or address"
            aria-label="Search connections"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Segmented label="Connection filter" options={FILTERS} value={filter} onChange={setFilter} />
          <span className="pm-count">
            {data ? `${rows.length} of ${data.length} connections` : "Loading"}
          </span>
        </div>

        <div className="pm-scroll">
          <table className="pm-table">
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th
                    key={c.key}
                    aria-sort={
                      c.key === sortKey ? (sortDir === "asc" ? "ascending" : "descending") : "none"
                    }
                  >
                    <button type="button" onClick={() => toggleSort(c.key)}>
                      {c.label}
                      <span className="sort-mark" aria-hidden>
                        {c.key === sortKey ? (sortDir === "asc" ? "↑" : "↓") : ""}
                      </span>
                    </button>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id}>
                  <td>
                    {c.processName ?? "Unknown"}
                    {c.pid !== null && <span className="conn-pid mono"> {c.pid}</span>}
                  </td>
                  <td className="mono">{c.protocol}</td>
                  <td className="mono">{formatEndpoint(c.localAddress, c.localPort)}</td>
                  <td className="mono">
                    {c.remoteAddress ? (
                      <>
                        {formatEndpoint(c.remoteAddress, c.remotePort)}
                        {c.remoteScope && SCOPE_LABEL[c.remoteScope] && (
                          <span
                            className={
                              c.remoteScope === "public" ? "scope scope-public" : "scope"
                            }
                          >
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
              ))}
            </tbody>
          </table>
          {data && rows.length === 0 && (
            <p className="pm-empty">No connection matches. Clear the search or pick a different filter.</p>
          )}
        </div>

        <p className="pm-note">
          This page only observes. It reads the connection table Windows already keeps and never inspects
          packets. Flagging suspicious connections comes with the detection engine.
        </p>
      </div>
    </div>
  );
}
