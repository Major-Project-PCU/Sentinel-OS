import { useEffect, useMemo, useRef, useState } from "react";
import { DetailPanel } from "../components/DetailPanel";
import { SeverityTag } from "../components/SeverityTag";
import { Segmented } from "../components/Segmented";
import { StaleNotice } from "../components/StaleNotice";
import type { Navigate, Route } from "../features/modules/navigation";
import { useSearchShortcut } from "../hooks/useSearchShortcut";
import { runDetection, setEventStatus, type EventStatus, type SecurityEvent } from "../services/securityApi";
import { useSecurity } from "../stores/security";
import { errorMessage } from "../utils/errors";
import { formatClockTime } from "../utils/format";
import {
  assessmentText,
  confidenceText,
  countBySeverity,
  eventTypeLabel,
  filterEvents,
  relativeTime,
  sortEvents,
  type SeverityFilter,
  type StatusFilter,
} from "../utils/securityEvents";

const STATUS_OPTIONS = [
  { value: "open", text: "Open" },
  { value: "closed", text: "Closed" },
  { value: "all", text: "All" },
] as const;

const STATUS_TEXT: Record<EventStatus, string> = {
  open: "Open",
  reviewed: "Reviewed",
  dismissed: "Dismissed",
  resolved: "No longer active",
};

function when(ms: number): string {
  return new Date(ms).toLocaleString();
}

function Detail({
  event,
  busy,
  onStatus,
  onClose,
  onNavigate,
}: {
  event: SecurityEvent;
  busy: boolean;
  onStatus: (status: EventStatus) => void;
  onClose: () => void;
  onNavigate: Navigate;
}) {
  return (
    <DetailPanel label="Event details" onClose={onClose} wide>
      <div className="ev-detail-head">
        <SeverityTag severity={event.severity} />
        <span className="ev-score">score {event.score} of 100</span>
      </div>
      <h2>{event.subject}</h2>
      <p className="ev-verdict">
        {assessmentText(event.assessment)}, {confidenceText(event.confidence).toLowerCase()}
      </p>
      <p className="ev-description">{event.description}</p>

      <h3>Why it was flagged</h3>
      <ul className="ev-indicators">
        {event.indicators.map((i) => (
          <li key={i.id}>
            <span>{i.description}</span>
            <span className="mono">+{i.weight}</span>
          </li>
        ))}
      </ul>

      <h3>Evidence</h3>
      <dl>
        {event.facts.map((f) => (
          <div key={f.label}>
            <dt>{f.label}</dt>
            <dd className="pm-wrap">{f.value}</dd>
          </div>
        ))}
        <div>
          <dt>First seen</dt>
          <dd>{when(event.firstSeenMs)}</dd>
        </div>
        <div>
          <dt>Last seen</dt>
          <dd>
            {when(event.lastSeenMs)} (seen {event.occurrences} {event.occurrences === 1 ? "time" : "times"})
          </dd>
        </div>
        <div>
          <dt>Event ID</dt>
          <dd>{event.id}</dd>
        </div>
      </dl>

      <div className="ev-actions">
        {event.status === "open" ? (
          <>
            <button type="button" className="btn" disabled={busy} onClick={() => onStatus("reviewed")}>
              Mark reviewed
            </button>
            <button type="button" className="btn btn-quiet" disabled={busy} onClick={() => onStatus("dismissed")}>
              Dismiss
            </button>
          </>
        ) : (
          <button type="button" className="btn" disabled={busy} onClick={() => onStatus("open")}>
            Reopen
          </button>
        )}
        {event.pid !== null && (
          <button type="button" className="btn btn-quiet" onClick={() => onNavigate("process-manager", { pid: event.pid! })}>
            Show process
          </button>
        )}
        <button type="button" className="btn btn-quiet" onClick={() => onNavigate("sentinel-ai", { eventId: event.id })}>
          Ask Sentinel AI
        </button>
      </div>
      <p className="pm-note">
        Dismissing hides this event until it gets worse. It does not make the program safe or unsafe.
      </p>
    </DetailPanel>
  );
}

export function SecurityEvents({ focus, onNavigate }: { focus: Route; onNavigate: Navigate }) {
  const { events, error, refresh } = useSecurity();
  const [status, setStatus] = useState<StatusFilter>("open");
  const [severity, setSeverity] = useState<SeverityFilter>("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const searchRef = useRef<HTMLInputElement>(null);
  useSearchShortcut(searchRef);

  // Arriving from another page opens the event and clears filters that could hide it.
  useEffect(() => {
    if (focus.focus?.eventId) {
      setSelectedId(focus.focus.eventId);
      setStatus("all");
      setSeverity("all");
      setQuery("");
    }
  }, [focus.seq, focus.focus?.eventId]);

  const inStatus = useMemo(() => filterEvents(events ?? [], { status, severity: "all", query }), [events, status, query]);
  const counts = useMemo(() => countBySeverity(inStatus), [inStatus]);
  const rows = useMemo(
    () => sortEvents(severity === "all" ? inStatus : inStatus.filter((e) => e.severity === severity)),
    [inStatus, severity],
  );
  const selected = (events ?? []).find((e) => e.id === selectedId) ?? null;

  const severityOptions = [
    { value: "all", text: `Any ${inStatus.length}` },
    { value: "critical", text: `Critical ${counts.critical}` },
    { value: "high", text: `High ${counts.high}` },
    { value: "medium", text: `Medium ${counts.medium}` },
    { value: "low", text: `Low ${counts.low}` },
  ] as const;

  // Keep the selected row visible after it is clicked from elsewhere.
  useEffect(() => {
    if (selectedId) document.getElementById(`event-row-${selectedId}`)?.scrollIntoView({ block: "nearest" });
  }, [selectedId, rows.length]);

  const now = Date.now();

  async function checkNow() {
    setBusy(true);
    setNotice("Checking running programs and connections.");
    try {
      const run = await runDetection();
      await refresh();
      setNotice(
        run.created === 0
          ? "Checked running programs and connections. Nothing new to report."
          : `Checked running programs and connections. ${run.created} new ${run.created === 1 ? "event" : "events"}.`,
      );
    } catch (err) {
      setNotice(`The check failed. ${errorMessage(err)}`);
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(next: EventStatus) {
    if (!selected) return;
    setBusy(true);
    try {
      await setEventStatus(selected.id, next);
      await refresh();
      setNotice(
        next === "open"
          ? `${selected.subject} is open again.`
          : `${selected.subject} marked ${next}. The score has been updated.`,
      );
    } catch (err) {
      setNotice(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (error && !events) {
    return (
      <div className="stub">
        <p className="stub-body">Couldn't read security events. {error}</p>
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
            placeholder="Search events, programs or paths  (Ctrl+F)"
            aria-label="Search security events"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <Segmented label="Status" options={STATUS_OPTIONS} value={status} onChange={setStatus} />
          <button type="button" className="btn toolbar-end" disabled={busy} onClick={checkNow}>
            {busy ? "Checking" : "Check now"}
          </button>
        </div>
        <div className="toolbar">
          <Segmented label="Severity" options={severityOptions} value={severity} onChange={setSeverity} />
        </div>

        <p className="ev-notice" role="status">
          {notice ??
            "SentinelOS checks running programs and network connections every 15 seconds. Scan a folder from Threat Scanner to add file findings."}
        </p>
        <StaleNotice error={events ? error : null} />

        <div className="pm-scroll">
          {events && events.length === 0 ? (
            <p className="pm-empty">
              No events yet. Nothing running on this machine has matched a detection rule. That is a statement
              about these rules only, not a guarantee.
            </p>
          ) : (
            <table className="pm-table">
              <thead>
                <tr>
                  <th><span className="th-text">Severity</span></th>
                  <th><span className="th-text">Event</span></th>
                  <th><span className="th-text">Type</span></th>
                  <th><span className="th-text">Last seen</span></th>
                  <th><span className="th-text">Status</span></th>
                </tr>
              </thead>
              <tbody>
                {rows.map((e) => (
                  <tr
                    key={e.id}
                    id={`event-row-${e.id}`}
                    className={e.id === selectedId ? "is-selected" : e.status !== "open" ? "is-muted" : undefined}
                    onClick={() => setSelectedId(e.id === selectedId ? null : e.id)}
                  >
                    <td>
                      <SeverityTag severity={e.severity} />
                    </td>
                    <td>
                      <button
                        type="button"
                        className="pm-name ev-title"
                        aria-pressed={e.id === selectedId}
                        onClick={(ev) => {
                          ev.stopPropagation();
                          setSelectedId(e.id === selectedId ? null : e.id);
                        }}
                      >
                        {e.subject}
                      </button>
                    </td>
                    <td>{eventTypeLabel(e.eventType)}</td>
                    <td title={formatClockTime(e.lastSeenMs)}>{relativeTime(e.lastSeenMs, now)}</td>
                    <td>{STATUS_TEXT[e.status]}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {events && events.length > 0 && rows.length === 0 && (
            <p className="pm-empty">
              No event matches these filters.{" "}
              <button
                type="button"
                className="text-link"
                onClick={() => {
                  setStatus("all");
                  setSeverity("all");
                  setQuery("");
                }}
              >
                Show all events
              </button>
            </p>
          )}
        </div>
      </div>

      {selected && (
        <Detail
          event={selected}
          busy={busy}
          onStatus={changeStatus}
          onClose={() => setSelectedId(null)}
          onNavigate={onNavigate}
        />
      )}
    </div>
  );
}
