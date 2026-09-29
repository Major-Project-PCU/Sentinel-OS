import type {
  Assessment,
  Confidence,
  EventStatus,
  EventType,
  PostureLevel,
  SecurityEvent,
  Severity,
} from "../services/securityApi";
import type { SignatureStatus } from "../services/systemApi";

export const SEVERITY_ORDER: Severity[] = ["critical", "high", "medium", "low"];

export function severityLabel(severity: Severity): string {
  return severity.toUpperCase();
}

/** The only wording SentinelOS uses. There is no "malware" or "confirmed" value. */
export function assessmentText(assessment: Assessment): string {
  switch (assessment) {
    case "suspicious":
      return "Suspicious";
    case "likelySuspicious":
      return "Likely suspicious";
    case "highRisk":
      return "High risk";
  }
}

export function confidenceText(confidence: Confidence): string {
  return `${confidence[0].toUpperCase()}${confidence.slice(1)} confidence`;
}

export function eventTypeLabel(type: EventType): string {
  switch (type) {
    case "process_anomaly":
      return "Process";
    case "network_anomaly":
      return "Network";
    case "file_anomaly":
      return "File";
  }
}

export function postureLabel(level: PostureLevel): string {
  switch (level) {
    case "good":
      return "Good";
    case "fair":
      return "Fair";
    case "poor":
      return "Poor";
    case "atRisk":
      return "At risk";
  }
}

export type StatusFilter = "open" | "closed" | "all";
export type SeverityFilter = Severity | "all";

export interface EventFilter {
  status: StatusFilter;
  severity: SeverityFilter;
  query: string;
}

function matchesStatus(status: EventStatus, filter: StatusFilter): boolean {
  if (filter === "all") return true;
  return filter === "open" ? status === "open" : status !== "open";
}

export function filterEvents(events: SecurityEvent[], filter: EventFilter): SecurityEvent[] {
  const q = filter.query.trim().toLowerCase();
  return events.filter(
    (e) =>
      matchesStatus(e.status, filter.status) &&
      (filter.severity === "all" || e.severity === filter.severity) &&
      (q === "" ||
        e.title.toLowerCase().includes(q) ||
        e.subject.toLowerCase().includes(q) ||
        e.id.toLowerCase() === q ||
        e.facts.some((f) => f.value.toLowerCase().includes(q))),
  );
}

/** Worst first, then most recently seen. Returns a new array. */
export function sortEvents(events: SecurityEvent[]): SecurityEvent[] {
  return [...events].sort(
    (a, b) =>
      SEVERITY_ORDER.indexOf(a.severity) - SEVERITY_ORDER.indexOf(b.severity) ||
      b.lastSeenMs - a.lastSeenMs ||
      b.id.localeCompare(a.id),
  );
}

export function countBySeverity(events: SecurityEvent[]): Record<Severity, number> {
  const counts: Record<Severity, number> = { critical: 0, high: 0, medium: 0, low: 0 };
  for (const e of events) counts[e.severity] += 1;
  return counts;
}

/** Open events keyed by PID, keeping the worst one per process. */
export function openEventsByPid(events: SecurityEvent[]): Map<number, SecurityEvent> {
  const map = new Map<number, SecurityEvent>();
  for (const e of events) {
    if (e.status !== "open" || e.pid === null) continue;
    const existing = map.get(e.pid);
    if (!existing || SEVERITY_ORDER.indexOf(e.severity) < SEVERITY_ORDER.indexOf(existing.severity)) {
      map.set(e.pid, e);
    }
  }
  return map;
}

/** The worst severity among open events, or null when nothing is open. */
export function worstOpenSeverity(events: SecurityEvent[]): Severity | null {
  let worst: Severity | null = null;
  for (const e of events) {
    if (e.status !== "open") continue;
    if (worst === null || SEVERITY_ORDER.indexOf(e.severity) < SEVERITY_ORDER.indexOf(worst)) worst = e.severity;
  }
  return worst;
}

export function signatureText(status: SignatureStatus | null): string {
  switch (status) {
    case "signed":
      return "Signed, trusted by Windows";
    case "unsigned":
      return "No embedded signature";
    case "untrusted":
      return "Signature present but not trusted";
    case "unknown":
      return "Could not be checked";
    default:
      return "Not checked yet";
  }
}

export function relativeTime(thenMs: number, nowMs: number): string {
  const seconds = Math.max(0, Math.floor((nowMs - thenMs) / 1000));
  if (seconds < 45) return "just now";
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return `${minutes} min ago`;
  const hours = Math.round(minutes / 60);
  if (hours < 24) return `${hours} h ago`;
  return `${Math.round(hours / 24)} d ago`;
}
