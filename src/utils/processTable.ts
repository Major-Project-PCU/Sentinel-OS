import type { ProcessInfo } from "../services/systemApi";

export type SortKey = "name" | "pid" | "cpu" | "memory" | "user";
export type SortDir = "asc" | "desc";

export function filterProcesses(list: ProcessInfo[], query: string): ProcessInfo[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter(
    (p) =>
      p.name.toLowerCase().includes(q) ||
      String(p.pid) === q ||
      (p.user ?? "").toLowerCase().includes(q) ||
      (p.exePath ?? "").toLowerCase().includes(q),
  );
}

export type ProcessView = "all" | "flagged" | "unsigned";

/**
 * "flagged" keeps processes with an open security event. "unsigned" keeps
 * programs whose signature is missing or not trusted, outside the Windows
 * folder where catalog signing makes "missing" meaningless.
 */
export function applyView(
  list: ProcessInfo[],
  view: ProcessView,
  flaggedPids: ReadonlySet<number>,
  windowsDir = "c:\\windows\\",
): ProcessInfo[] {
  switch (view) {
    case "flagged":
      return list.filter((p) => flaggedPids.has(p.pid));
    case "unsigned":
      return list.filter(
        (p) =>
          p.signature === "untrusted" ||
          (p.signature === "unsigned" && !(p.exePath ?? "").toLowerCase().startsWith(windowsDir)),
      );
    default:
      return list;
  }
}

/** Numbers read best largest-first, text reads best A to Z. */
export function defaultDir(key: SortKey): SortDir {
  return key === "cpu" || key === "memory" ? "desc" : "asc";
}

function compare(a: ProcessInfo, b: ProcessInfo, key: SortKey): number {
  switch (key) {
    case "name":
      return a.name.localeCompare(b.name, undefined, { sensitivity: "base" });
    case "pid":
      return a.pid - b.pid;
    case "cpu":
      return a.cpuPercent - b.cpuPercent;
    case "memory":
      return a.memoryBytes - b.memoryBytes;
    case "user":
      return (a.user ?? "").localeCompare(b.user ?? "", undefined, { sensitivity: "base" });
  }
}

/** Returns a new array. Ties break on PID so rows do not jump between refreshes. */
export function sortProcesses(list: ProcessInfo[], key: SortKey, dir: SortDir): ProcessInfo[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...list].sort((a, b) => compare(a, b, key) * sign || a.pid - b.pid);
}
