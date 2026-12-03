import { useEffect, useMemo, useRef, useState } from "react";
import { DetailPanel } from "../components/DetailPanel";
import { Segmented } from "../components/Segmented";
import { SeverityTag } from "../components/SeverityTag";
import { SortHeader, nextSort, type Column } from "../components/SortHeader";
import { StaleNotice } from "../components/StaleNotice";
import type { Navigate, Route } from "../features/modules/navigation";
import { usePolling } from "../hooks/usePolling";
import { useRefreshInterval } from "../hooks/useRefreshInterval";
import { useSearchShortcut } from "../hooks/useSearchShortcut";
import type { SecurityEvent } from "../services/securityApi";
import { getProcesses, type ProcessInfo } from "../services/systemApi";
import { useSecurity } from "../stores/security";
import { formatBytes, formatPercent, formatStartTime } from "../utils/format";
import { applyView, defaultDir, filterProcesses, sortProcesses, type ProcessView, type SortDir, type SortKey } from "../utils/processTable";
import { openEventsByPid, signatureText } from "../utils/securityEvents";
import { onRowKeyDown, rovingTab } from "../utils/rowNavigation";
import { SkeletonRows } from "../components/Skeleton";

const MIN_PROCESS_REFRESH_MS = 2000;

const COLUMNS: Column<SortKey>[] = [
  { key: "name", label: "Name" },
  { key: "pid", label: "PID", numeric: true },
  { key: "cpu", label: "CPU", numeric: true },
  { key: "memory", label: "Memory", numeric: true },
  { key: "user", label: "User" },
];

function Detail({
  process,
  event,
  onClose,
  onNavigate,
}: {
  process: ProcessInfo;
  event: SecurityEvent | undefined;
  onClose: () => void;
  onNavigate: Navigate;
}) {
  const rows: [string, string][] = [
    ["Process ID", String(process.pid)],
    ["Parent ID", process.parentPid === null ? "None" : String(process.parentPid)],
    ["User", process.user ?? "Not available"],
    ["Started", formatStartTime(process.startTime)],
    ["CPU", formatPercent(process.cpuPercent)],
    ["Memory", formatBytes(process.memoryBytes)],
    ["Signature", signatureText(process.signature)],
  ];

  return (
    <DetailPanel label="Process details" onClose={onClose}>
      <h2>{process.name}</h2>
      {event && (
        <div className="detail-flag">
          <SeverityTag severity={event.severity} />
          <button type="button" className="text-link" onClick={() => onNavigate("security-events", { eventId: event.id })}>
            Open security event
          </button>
        </div>
      )}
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
      {process.signature === "unsigned" && (
        <p className="pm-note">
          Only signatures inside the file are checked. Windows system files are often signed through a separate
          catalog, so "no embedded signature" is normal for them.
        </p>
      )}
    </DetailPanel>
  );
}

export function ProcessManager({ focus, onNavigate }: { focus: Route; onNavigate: Navigate }) {
  const { intervalMs } = useRefreshInterval();
  const { data, error } = usePolling(getProcesses, Math.max(intervalMs, MIN_PROCESS_REFRESH_MS));
  const { events } = useSecurity();
  const flagged = useMemo(() => openEventsByPid(events ?? []), [events]);

  const searchRef = useRef<HTMLInputElement>(null);
  useSearchShortcut(searchRef);

  const [query, setQuery] = useState("");
  const [view, setView] = useState<ProcessView>("all");
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: "cpu", dir: "desc" });
  const [selectedPid, setSelectedPid] = useState<number | null>(null);

  // Arriving from an event selects its process.
  useEffect(() => {
    if (focus.focus?.pid !== undefined) {
      setSelectedPid(focus.focus.pid);
      setQuery("");
      setView("all");
    }
  }, [focus.seq, focus.focus?.pid]);

  const views = useMemo(
    () =>
      [
        { value: "all", text: "All" },
        { value: "flagged", text: `Flagged ${flagged.size}` },
        { value: "unsigned", text: "Not signed" },
      ] as const,
    [flagged.size],
  );

  const rows = useMemo(
    () =>
      sortProcesses(
        filterProcesses(applyView(data ?? [], view, new Set(flagged.keys())), query),
        sort.key,
        sort.dir,
      ),
    [data, view, flagged, query, sort],
  );

  const selectedInView = rows.some((p) => p.pid === selectedPid);
  const selected = selectedPid === null ? null : (data ?? []).find((p) => p.pid === selectedPid);
  const toggle = (pid: number) => setSelectedPid(pid === selectedPid ? null : pid);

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
            ref={searchRef}
            className="search"
            type="search"
            placeholder="Search name, PID, user or path  (Ctrl+F)"
            aria-label="Search processes"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Segmented label="Show" options={views} value={view} onChange={setView} />
          <span className="pm-count">
            {data ? `${rows.length} of ${data.length} processes` : "Loading"}
          </span>
        </div>
        <StaleNotice error={data ? error : null} />

        <div className="pm-scroll" onKeyDown={(e) => onRowKeyDown(e, true)}>
          <table className="pm-table">
            <SortHeader
              columns={COLUMNS}
              sortKey={sort.key}
              sortDir={sort.dir}
              onSort={(key) => setSort((s) => nextSort(s, key, defaultDir))}
            />
            {!data && <SkeletonRows columns={COLUMNS.length} />}
            <tbody>
              {rows.map((p, i) => {
                const event = flagged.get(p.pid);
                return (
                  <tr key={p.pid} className={p.pid === selectedPid ? "is-selected" : undefined} onClick={() => toggle(p.pid)}>
                    <td>
                      <span className="cell-name">
                        <button
                          type="button"
                          className="pm-name"
                          aria-pressed={p.pid === selectedPid}
                          tabIndex={rovingTab(p.pid === selectedPid, i, selectedInView)}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggle(p.pid);
                          }}
                        >
                          {p.name}
                        </button>
                        {event && <SeverityTag severity={event.severity} compact />}
                        {p.signature === "untrusted" && <span className="sig-flag">untrusted signature</span>}
                      </span>
                    </td>
                    <td className="is-numeric mono">{p.pid}</td>
                    <td className="is-numeric mono">{formatPercent(p.cpuPercent)}</td>
                    <td className="is-numeric mono">{formatBytes(p.memoryBytes)}</td>
                    <td className="pm-user">{p.user ?? "n/a"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          {data && rows.length === 0 && (
            <p className="pm-empty">
              {view === "flagged" && query === ""
                ? "No running process has an open security event."
                : view === "unsigned" && query === ""
                  ? "Every checked program outside the Windows folder is signed. Signatures are checked in the background, so new processes appear here after a few seconds."
                  : `No process matches "${query}". Try a name, a PID or part of a path.`}
            </p>
          )}
        </div>
      </div>

      {selectedPid !== null &&
        (selected ? (
          <Detail process={selected} event={flagged.get(selected.pid)} onClose={() => setSelectedPid(null)} onNavigate={onNavigate} />
        ) : (
          <DetailPanel label="Process details" onClose={() => setSelectedPid(null)}>
            <h2>Process {selectedPid}</h2>
            <p className="pm-note">{data ? "This process has exited." : "Loading the process list."}</p>
          </DetailPanel>
        ))}
    </div>
  );
}
