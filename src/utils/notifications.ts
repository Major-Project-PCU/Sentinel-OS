import type { SecurityEvent, Severity } from "../services/securityApi";

export interface Notice {
  id: string;
  eventId: string;
  severity: Severity;
  title: string;
  timeMs: number;
}

export const NOTICE_LEVELS = ["off", "critical", "high", "medium", "low"] as const;
export type NoticeLevel = (typeof NOTICE_LEVELS)[number];

const RANK: Record<Severity, number> = { low: 1, medium: 2, high: 3, critical: 4 };

export function parseNoticeLevel(raw: string | null): NoticeLevel {
  return (NOTICE_LEVELS as readonly string[]).includes(raw ?? "") ? (raw as NoticeLevel) : "high";
}

/** True when an event at `severity` should notify at the chosen level. */
export function meetsLevel(severity: Severity, level: NoticeLevel): boolean {
  return level !== "off" && RANK[severity] >= RANK[level];
}

/**
 * Notices for events that are open, meet the level, and were not seen before.
 * An event notifies again only when it gets worse, so a steady finding is
 * announced once, not every few seconds.
 *
 * `seen` maps event id to the highest severity already announced or present at
 * startup. It is updated in place. The first call seeds it without notifying,
 * so saved events from an earlier session do not flood the screen on launch.
 */
export function collectNotices(
  events: SecurityEvent[],
  seen: Map<string, Severity>,
  level: NoticeLevel,
  firstLoad: boolean,
  now: number,
): Notice[] {
  const notices: Notice[] = [];
  for (const e of events) {
    const before = seen.get(e.id);
    const isNew = before === undefined || RANK[e.severity] > RANK[before];
    if (!isNew) continue;
    seen.set(e.id, e.severity);
    if (firstLoad || e.status !== "open" || !meetsLevel(e.severity, level)) continue;
    notices.push({
      id: `${e.id}:${e.severity}`,
      eventId: e.id,
      severity: e.severity,
      title: e.title,
      timeMs: now,
    });
  }
  // Worst first, so a burst shows the most important one on top.
  return notices.sort((a, b) => RANK[b.severity] - RANK[a.severity]);
}
