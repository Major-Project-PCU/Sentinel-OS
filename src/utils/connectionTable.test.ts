import { describe, expect, it } from "vitest";
import type { ConnectionInfo } from "../services/systemApi";
import {
  applyFilter,
  formatEndpoint,
  searchConnections,
  sortConnections,
  summarize,
} from "./connectionTable";

function conn(over: Partial<ConnectionInfo>): ConnectionInfo {
  return {
    id: "x",
    protocol: "TCP",
    localAddress: "127.0.0.1",
    localPort: 1000,
    remoteAddress: null,
    remotePort: null,
    remoteScope: null,
    state: null,
    pid: null,
    processName: null,
    ...over,
  };
}

const list = [
  conn({ id: "a", processName: "chrome.exe", pid: 10, localPort: 50000, remoteAddress: "142.250.1.1", remotePort: 443, remoteScope: "public", state: "ESTABLISHED" }),
  conn({ id: "b", processName: "svchost.exe", pid: 20, localPort: 135, state: "LISTEN" }),
  conn({ id: "c", protocol: "UDP", processName: "dns.exe", pid: 30, localPort: 5353 }),
  conn({ id: "d", processName: "code.exe", pid: 40, localPort: 51000, remoteAddress: "192.168.1.5", remotePort: 22, remoteScope: "private", state: "ESTABLISHED" }),
];

describe("applyFilter", () => {
  it("keeps only established connections", () => {
    expect(applyFilter(list, "established").map((c) => c.id)).toEqual(["a", "d"]);
  });
  it("treats TCP LISTEN and peerless UDP as listening", () => {
    expect(applyFilter(list, "listening").map((c) => c.id)).toEqual(["b", "c"]);
  });
  it("external means a public remote address", () => {
    expect(applyFilter(list, "external").map((c) => c.id)).toEqual(["a"]);
  });
  it("all returns everything", () => {
    expect(applyFilter(list, "all")).toHaveLength(4);
  });
});

describe("searchConnections", () => {
  it("matches process name, port, address and state", () => {
    expect(searchConnections(list, "CHROME")).toHaveLength(1);
    expect(searchConnections(list, "443")).toHaveLength(1);
    expect(searchConnections(list, "192.168")).toHaveLength(1);
    expect(searchConnections(list, "listen")).toHaveLength(1);
  });
  it("matches a PID exactly", () => {
    expect(searchConnections(list, "40").map((c) => c.id)).toEqual(["d"]);
    expect(searchConnections(list, "99")).toHaveLength(0);
  });
  it("returns everything for a blank query", () => {
    expect(searchConnections(list, " ")).toHaveLength(4);
  });
});

describe("sortConnections", () => {
  it("sorts by local port", () => {
    expect(sortConnections(list, "local", "asc").map((c) => c.id)).toEqual(["b", "c", "a", "d"]);
  });
  it("puts connections without a remote first when ascending", () => {
    expect(sortConnections(list, "remote", "asc")[0].remotePort).toBeNull();
  });
  it("does not mutate its input", () => {
    const copy = [...list];
    sortConnections(list, "process", "desc");
    expect(list).toEqual(copy);
  });
});

describe("formatEndpoint", () => {
  it("formats IPv4, brackets IPv6 and handles no peer", () => {
    expect(formatEndpoint("1.2.3.4", 80)).toBe("1.2.3.4:80");
    expect(formatEndpoint("fe80::1", 443)).toBe("[fe80::1]:443");
    expect(formatEndpoint(null, null)).toBe("");
  });
});

describe("summarize", () => {
  it("counts each group and unique external hosts", () => {
    expect(summarize(list)).toEqual({
      total: 4,
      established: 2,
      listening: 2,
      external: 1,
      remoteHosts: 1,
    });
  });
});
