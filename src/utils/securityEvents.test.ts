import { describe, expect, it } from "vitest";
import type { SecurityEvent } from "../services/securityApi";
import {
  assessmentText,
  confidenceText,
  countBySeverity,
  filterEvents,
  openEventsByPid,
  postureLabel,
  relativeTime,
  signatureText,
  sortEvents,
  worstOpenSeverity,
} from "./securityEvents";

function event(over: Partial<SecurityEvent>): SecurityEvent {
  return {
    id: "evt-000001",
    eventType: "process_anomaly",
    severity: "low",
    score: 25,
    confidence: "low",
    assessment: "suspicious",
    source: "security_engine",
    title: "Suspicious process: x.exe (PID 1) (LOW)",
    description: "",
    subject: "x.exe (PID 1)",
    pid: null,
    indicators: [],
    facts: [],
    status: "open",
    firstSeenMs: 0,
    lastSeenMs: 0,
    occurrences: 1,
    ...over,
  };
}

const list = [
  event({ id: "evt-000001", severity: "low", lastSeenMs: 300 }),
  event({ id: "evt-000002", severity: "critical", lastSeenMs: 100, subject: "evil.exe (PID 9)" }),
  event({ id: "evt-000003", severity: "high", lastSeenMs: 200, status: "dismissed" }),
  event({
    id: "evt-000004",
    severity: "high",
    lastSeenMs: 400,
    status: "reviewed",
    facts: [{ label: "Path", value: "C:\\Users\\Me\\Downloads\\a.exe" }],
  }),
];

const all = { status: "all", severity: "all", query: "" } as const;

describe("filterEvents", () => {
  it("open keeps only open events, closed keeps reviewed and dismissed", () => {
    expect(filterEvents(list, { ...all, status: "open" }).map((e) => e.id)).toEqual(["evt-000001", "evt-000002"]);
    expect(filterEvents(list, { ...all, status: "closed" }).map((e) => e.id)).toEqual(["evt-000003", "evt-000004"]);
    expect(filterEvents(list, all)).toHaveLength(4);
  });
  it("filters by severity", () => {
    expect(filterEvents(list, { ...all, severity: "high" })).toHaveLength(2);
  });
  it("searches subject, evidence values and exact id", () => {
    expect(filterEvents(list, { ...all, query: "EVIL" })).toHaveLength(1);
    expect(filterEvents(list, { ...all, query: "downloads" })).toHaveLength(1);
    expect(filterEvents(list, { ...all, query: "evt-000003" })).toHaveLength(1);
    expect(filterEvents(list, { ...all, query: "zzz" })).toHaveLength(0);
  });
  it("combines filters", () => {
    expect(filterEvents(list, { status: "closed", severity: "high", query: "" })).toHaveLength(2);
    expect(filterEvents(list, { status: "open", severity: "high", query: "" })).toHaveLength(0);
  });
});

describe("sortEvents", () => {
  it("puts the worst first, then the most recent", () => {
    expect(sortEvents(list).map((e) => e.id)).toEqual(["evt-000002", "evt-000004", "evt-000003", "evt-000001"]);
  });
  it("does not mutate its input", () => {
    const copy = [...list];
    sortEvents(list);
    expect(list).toEqual(copy);
  });
});

describe("countBySeverity", () => {
  it("counts every level including zeros", () => {
    expect(countBySeverity(list)).toEqual({ critical: 1, high: 2, medium: 0, low: 1 });
  });
});

describe("wording", () => {
  it("never says malware or confirmed", () => {
    for (const a of ["suspicious", "likelySuspicious", "highRisk"] as const) {
      expect(assessmentText(a).toLowerCase()).not.toMatch(/malware|malicious|confirmed/);
    }
    expect(assessmentText("likelySuspicious")).toBe("Likely suspicious");
  });
  it("formats confidence and posture levels", () => {
    expect(confidenceText("medium")).toBe("Medium confidence");
    expect(postureLabel("atRisk")).toBe("At risk");
  });
});

describe("relativeTime", () => {
  const now = 10_000_000;
  it("uses plain units", () => {
    expect(relativeTime(now - 10_000, now)).toBe("just now");
    expect(relativeTime(now - 5 * 60_000, now)).toBe("5 min ago");
    expect(relativeTime(now - 3 * 3_600_000, now)).toBe("3 h ago");
    expect(relativeTime(now - 2 * 86_400_000, now)).toBe("2 d ago");
  });
  it("treats a future time as just now", () => {
    expect(relativeTime(now + 5000, now)).toBe("just now");
  });
});

describe("openEventsByPid", () => {
  it("keeps the worst open event per process and ignores closed ones", () => {
    const map = openEventsByPid([
      event({ id: "a", pid: 7, severity: "low" }),
      event({ id: "b", pid: 7, severity: "high" }),
      event({ id: "c", pid: 8, severity: "critical", status: "dismissed" }),
      event({ id: "d", pid: null, severity: "critical" }),
    ]);
    expect([...map.keys()]).toEqual([7]);
    expect(map.get(7)?.id).toBe("b");
  });
});

describe("worstOpenSeverity", () => {
  it("returns the most serious open severity or null", () => {
    expect(worstOpenSeverity(list)).toBe("critical");
    expect(worstOpenSeverity([event({ status: "reviewed", severity: "critical" })])).toBeNull();
    expect(worstOpenSeverity([])).toBeNull();
  });
});

describe("signatureText", () => {
  it("describes every state without overclaiming", () => {
    expect(signatureText("signed")).toBe("Signed, trusted by Windows");
    expect(signatureText("unsigned")).toBe("No embedded signature");
    expect(signatureText(null)).toBe("Not checked yet");
    expect(signatureText("untrusted").toLowerCase()).not.toContain("malware");
  });
});
