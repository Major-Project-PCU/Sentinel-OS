import { describe, expect, it } from "vitest";
import { formatBytes, formatPercent, formatStartTime, formatUptime } from "./format";

describe("formatBytes", () => {
  it("uses GB, MB and KB at the right thresholds", () => {
    expect(formatBytes(16 * 1024 ** 3)).toBe("16.0 GB");
    expect(formatBytes(512 * 1024 ** 2)).toBe("512 MB");
    expect(formatBytes(300 * 1024)).toBe("300 KB");
    expect(formatBytes(0)).toBe("0 KB");
  });
});

describe("formatPercent", () => {
  it("shows one decimal place", () => {
    expect(formatPercent(12.345)).toBe("12.3%");
    expect(formatPercent(0)).toBe("0.0%");
  });
});

describe("formatUptime", () => {
  it("shows the two largest units", () => {
    expect(formatUptime(45)).toBe("0m");
    expect(formatUptime(3 * 3600 + 5 * 60)).toBe("3h 5m");
    expect(formatUptime(2 * 86400 + 4 * 3600)).toBe("2d 4h");
  });
});

describe("formatStartTime", () => {
  it("reports unknown when the OS gave no start time", () => {
    expect(formatStartTime(0)).toBe("Unknown");
  });
  it("formats a real timestamp", () => {
    expect(formatStartTime(1_700_000_000)).not.toBe("Unknown");
  });
});
