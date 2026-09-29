import { describe, expect, it } from "vitest";
import type { ProcessInfo } from "../services/systemApi";
import { defaultDir, filterProcesses, sortProcesses } from "./processTable";

function proc(over: Partial<ProcessInfo>): ProcessInfo {
  return {
    pid: 1,
    name: "app.exe",
    parentPid: null,
    cpuPercent: 0,
    memoryBytes: 0,
    exePath: null,
    user: null,
    startTime: 0,
    commandLine: null,
    ...over,
  };
}

const list = [
  proc({ pid: 10, name: "chrome.exe", cpuPercent: 5, memoryBytes: 900, user: "aditya", exePath: "C:\Chrome\chrome.exe" }),
  proc({ pid: 20, name: "Code.exe", cpuPercent: 20, memoryBytes: 500, user: "aditya" }),
  proc({ pid: 30, name: "svchost.exe", cpuPercent: 20, memoryBytes: 100, user: null }),
];

describe("filterProcesses", () => {
  it("returns everything for a blank query", () => {
    expect(filterProcesses(list, "   ")).toHaveLength(3);
  });
  it("matches name case-insensitively", () => {
    expect(filterProcesses(list, "CODE").map((p) => p.pid)).toEqual([20]);
  });
  it("matches an exact PID but not a PID fragment", () => {
    expect(filterProcesses(list, "10").map((p) => p.pid)).toEqual([10]);
    expect(filterProcesses(list, "1")).toHaveLength(0);
  });
  it("matches user and executable path", () => {
    expect(filterProcesses(list, "aditya")).toHaveLength(2);
    expect(filterProcesses(list, "chrome\chrome")).toHaveLength(1);
  });
});

describe("sortProcesses", () => {
  it("sorts numbers descending and breaks ties by PID", () => {
    expect(sortProcesses(list, "cpu", "desc").map((p) => p.pid)).toEqual([20, 30, 10]);
  });
  it("sorts names ignoring case", () => {
    expect(sortProcesses(list, "name", "asc").map((p) => p.name)).toEqual([
      "chrome.exe",
      "Code.exe",
      "svchost.exe",
    ]);
  });
  it("puts processes without a user first when ascending", () => {
    expect(sortProcesses(list, "user", "asc")[0].pid).toBe(30);
  });
  it("does not mutate its input", () => {
    const copy = [...list];
    sortProcesses(list, "memory", "asc");
    expect(list).toEqual(copy);
  });
});

describe("defaultDir", () => {
  it("starts numeric columns largest-first", () => {
    expect(defaultDir("cpu")).toBe("desc");
    expect(defaultDir("memory")).toBe("desc");
    expect(defaultDir("name")).toBe("asc");
  });
});
