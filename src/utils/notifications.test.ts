import { describe, expect, it } from "vitest";
import type { SecurityEvent, Severity } from "../services/securityApi";
import { collectNotices, meetsLevel, parseNoticeLevel } from "./notifications";

function event(id: string, severity: Severity, status: SecurityEvent["status"] = "open"): SecurityEvent {
  return {
    id,
    eventType: "process_anomaly",
    severity,
    score: 50,
    confidence: "medium",
    assessment: "suspicious",
    source: "security_engine",
    title: `Title ${id}`,
    description: "",
    subject: id,
    pid: null,
    indicators: [],
    facts: [],
    status,
    firstSeenMs: 0,
    lastSeenMs: 0,
    occurrences: 1,
  };
}

describe("meetsLevel", () => {
  it("compares severities against the chosen level", () => {
    expect(meetsLevel("high", "high")).toBe(true);
    expect(meetsLevel("critical", "high")).toBe(true);
    expect(meetsLevel("medium", "high")).toBe(false);
    expect(meetsLevel("critical", "off")).toBe(false);
    expect(meetsLevel("low", "low")).toBe(true);
  });
});

describe("parseNoticeLevel", () => {
  it("falls back to high for missing or unknown values", () => {
    expect(parseNoticeLevel(null)).toBe("high");
    expect(parseNoticeLevel("loud")).toBe("high");
    expect(parseNoticeLevel("off")).toBe("off");
  });
});

describe("collectNotices", () => {
  it("does not notify on the first load but remembers what it saw", () => {
    const seen = new Map<string, Severity>();
    expect(collectNotices([event("a", "critical")], seen, "high", true, 1)).toEqual([]);
    expect(seen.get("a")).toBe("critical");
    expect(collectNotices([event("a", "critical")], seen, "high", false, 2)).toEqual([]);
  });

  it("notifies once for a new event that meets the level", () => {
    const seen = new Map<string, Severity>();
    collectNotices([], seen, "high", true, 0);
    const first = collectNotices([event("a", "high")], seen, "high", false, 1);
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ eventId: "a", severity: "high" });
    expect(collectNotices([event("a", "high")], seen, "high", false, 2)).toEqual([]);
  });

  it("notifies again when the same event gets worse", () => {
    const seen = new Map<string, Severity>();
    collectNotices([], seen, "medium", true, 0);
    collectNotices([event("a", "medium")], seen, "medium", false, 1);
    const worse = collectNotices([event("a", "critical")], seen, "medium", false, 2);
    expect(worse).toHaveLength(1);
    expect(worse[0].severity).toBe("critical");
  });

  it("skips events below the level, closed events and an off setting", () => {
    const seen = new Map<string, Severity>();
    collectNotices([], seen, "high", true, 0);
    expect(collectNotices([event("a", "low")], seen, "high", false, 1)).toEqual([]);
    expect(collectNotices([event("b", "critical", "dismissed")], seen, "high", false, 1)).toEqual([]);
    expect(collectNotices([event("c", "critical")], seen, "off", false, 1)).toEqual([]);
  });

  it("puts the worst event first in a burst", () => {
    const seen = new Map<string, Severity>();
    collectNotices([], seen, "medium", true, 0);
    const out = collectNotices([event("a", "medium"), event("b", "critical"), event("c", "high")], seen, "medium", false, 1);
    expect(out.map((n) => n.eventId)).toEqual(["b", "c", "a"]);
  });
});
