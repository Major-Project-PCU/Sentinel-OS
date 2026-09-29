import { useMemo, useState } from "react";
import { usePolling } from "../hooks/usePolling";
import { useRefreshInterval } from "../hooks/useRefreshInterval";
import { getProcesses, type ProcessInfo } from "../services/systemApi";
import { formatBytes, formatPercent, formatStartTime } from "../utils/format";
import {
  defaultDir,
  filterProcesses,
  sortProcesses,
  type SortDir,
  type SortKey,
} from "../utils/processTable";

const MIN_PROCESS_REFRESH_MS = 2000;

const COLUMNS: { key: SortKey; label: string; numeric: boolean }[] = [
  { key: "name", label: "Name", numeric: false },
  { key: "pid", label: "PID", numeric: true },
  { key: "cpu", label: "CPU", numeric: true },
  { key: "memory", label: "Memory", numeric: true },
  { key: "user", label: "User", numeric: false },
];

function Detail({ process }: { process: ProcessInfo }) {
  const rows: [string, string][] = [
    ["Process ID", String(process.pid)],
    ["Parent ID", process.parentPid === null ? "None" : String(process.parentPid)],
    ["User", process.user ?? "Not available"],
    ["Started", formatStartTime(process.startTime)],
    ["CPU", formatPercent(process.cpuPercent)],
    ["Memory", formatBytes(process.memoryBytes)],
  ];

  return (
    <aside className="pm-detail" aria-label={`Details for ${process.name}`}>
      <h2>{process.name}</h2>
      <dl>
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
        <div>
          <dt>Path</dt>
          <dd className="pm-wrap">
            {process.exePath ?? "Not available. Windows restricts access to this process."}
          </dd>
        </div>
        <div>
          <dt>Command line</dt>
          <dd className="pm-wrap">{process.commandLine ?? "Not available"}</dd>
        </div>
      </dl>
      <p className="pm-note">
        Signature status and threat checks arrive with the detection engine in Phase 8.
      </p>
    </aside>
  );
}

export function ProcessManager() {
  const { intervalMs } = useRefreshInterval();
  const { data, error } = usePolling(getProcesses, Math.max(intervalMs, MIN_PROCESS_REFRESH_MS));

  const [query, setQuery] = useState("");
  const [sortKey, setSortKey] = useState<SortKey>("cpu");
  const [sortDir, setSortDir] = useState<SortDir>("desc");
  const [selectedPid, setSelectedPid] = useState<number | null>(null);

  const rows = useMemo(
    () => sortProcesses(filterProcesses(data ?? [], query), sortKey, sortDir),
    [data, query, sortKey, sortDir],
  );

  const selected = selectedPid === null ? null : (data ?? []).find((p) => p.pid === selectedPid);

  function toggleSort(key: SortKey) {
    if (key === sortKey) {
      setSortDir(sortDir === "asc" ? "desc" : "asc");
    } else {
      setSortKey(key);
      setSortDir(defaultDir(key));
    }
  }

  if (error && !data) {
    return (
      <div className="stub">
        <p className="stub-body">Couldn't read the process list. {error}</p>
      </div>
    );
  }

  return (
    <div className="pm">
      <div className="pm-main">
        <div className="toolbar">
          <input
            className="search"
            type="search"
            placeholder="Search by name, PID, user or path"
            aria-label="Search processes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <span className="pm-count">
            {data ? `${rows.length} of ${data.length} processes` : "Loading"}
          </span>
        </div>

        <div className="pm-scroll">
          <table className="pm-table">
            <thead>
              <tr>
                {COLUMNS.map((c) => (
                  <th
                    key={c.key}
                    className={c.numeric ? "is-numeric" : undefined}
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
              {rows.map((p) => (
                <tr
                  key={p.pid}
                  className={p.pid === selectedPid ? "is-selected" : undefined}
                  onClick={() => setSelectedPid(p.pid === selectedPid ? null : p.pid)}
                >
                  <td>
                    <button
                      type="button"
                      className="pm-name"
                      aria-pressed={p.pid === selectedPid}
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPid(p.pid === selectedPid ? null : p.pid);
                      }}
                    >
                      {p.name}
                    </button>
                  </td>
                  <td className="is-numeric mono">{p.pid}</td>
                  <td className="is-numeric mono">{formatPercent(p.cpuPercent)}</td>
                  <td className="is-numeric mono">{formatBytes(p.memoryBytes)}</td>
                  <td className="pm-user">{p.user ?? "n/a"}</td>
                </tr>
              ))}
            </tbody>
          </table>
          {data && rows.length === 0 && (
            <p className="pm-empty">No process matches "{query}". Try a name, a PID or part of a path.</p>
          )}
        </div>
      </div>

      {selectedPid !== null &&
        (selected ? (
          <Detail process={selected} />
        ) : (
          <aside className="pm-detail">
            <h2>Process {selectedPid}</h2>
            <p className="pm-note">This process has exited.</p>
          </aside>
        ))}
    </div>
  );
}
