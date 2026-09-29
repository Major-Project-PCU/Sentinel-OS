import type { ConnectionInfo } from "../services/systemApi";

export type ConnSortKey = "process" | "protocol" | "local" | "remote" | "state";
export type ConnSortDir = "asc" | "desc";
export type ConnFilter = "all" | "established" | "listening" | "external";

export function isExternal(c: ConnectionInfo): boolean {
  return c.remoteScope === "public";
}

export function applyFilter(list: ConnectionInfo[], filter: ConnFilter): ConnectionInfo[] {
  switch (filter) {
    case "established":
      return list.filter((c) => c.state === "ESTABLISHED");
    case "listening":
      return list.filter((c) => c.state === "LISTEN" || (c.protocol === "UDP" && c.remoteAddress === null));
    case "external":
      return list.filter(isExternal);
    default:
      return list;
  }
}

export function searchConnections(list: ConnectionInfo[], query: string): ConnectionInfo[] {
  const q = query.trim().toLowerCase();
  if (!q) return list;
  return list.filter(
    (c) =>
      (c.processName ?? "").toLowerCase().includes(q) ||
      String(c.pid) === q ||
      String(c.localPort) === q ||
      String(c.remotePort) === q ||
      c.localAddress.toLowerCase().includes(q) ||
      (c.remoteAddress ?? "").toLowerCase().includes(q) ||
      (c.state ?? "").toLowerCase().includes(q),
  );
}

export function formatEndpoint(address: string | null, port: number | null): string {
  if (address === null) return "";
  // IPv6 addresses contain colons, so they need brackets to keep the port readable.
  const host = address.includes(":") ? `[${address}]` : address;
  return port === null ? host : `${host}:${port}`;
}

function compare(a: ConnectionInfo, b: ConnectionInfo, key: ConnSortKey): number {
  switch (key) {
    case "process":
      return (a.processName ?? "").localeCompare(b.processName ?? "", undefined, { sensitivity: "base" });
    case "protocol":
      return a.protocol.localeCompare(b.protocol);
    case "local":
      return a.localPort - b.localPort;
    case "remote":
      return (a.remotePort ?? -1) - (b.remotePort ?? -1);
    case "state":
      return (a.state ?? "").localeCompare(b.state ?? "");
  }
}

/** Returns a new array. Ties break on id so rows do not jump between refreshes. */
export function sortConnections(
  list: ConnectionInfo[],
  key: ConnSortKey,
  dir: ConnSortDir,
): ConnectionInfo[] {
  const sign = dir === "asc" ? 1 : -1;
  return [...list].sort((a, b) => compare(a, b, key) * sign || a.id.localeCompare(b.id));
}

export interface ConnectionSummary {
  total: number;
  established: number;
  listening: number;
  external: number;
  remoteHosts: number;
}

export function summarize(list: ConnectionInfo[]): ConnectionSummary {
  const hosts = new Set<string>();
  for (const c of list) {
    if (c.state === "ESTABLISHED" && c.remoteAddress && c.remoteScope === "public") hosts.add(c.remoteAddress);
  }
  return {
    total: list.length,
    established: applyFilter(list, "established").length,
    listening: applyFilter(list, "listening").length,
    external: list.filter(isExternal).length,
    remoteHosts: hosts.size,
  };
}
