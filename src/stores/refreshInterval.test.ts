import { describe, expect, it, vi } from "vitest";
import { DEFAULT_INTERVAL_MS, getInterval, parseInterval, setInterval, subscribe } from "./refreshInterval";

describe("parseInterval", () => {
  it("accepts only the offered values", () => {
    expect(parseInterval("1000")).toBe(1000);
    expect(parseInterval("5000")).toBe(5000);
    expect(parseInterval("3000")).toBe(DEFAULT_INTERVAL_MS);
    expect(parseInterval(null)).toBe(DEFAULT_INTERVAL_MS);
    expect(parseInterval("abc")).toBe(DEFAULT_INTERVAL_MS);
  });
});

describe("shared interval store", () => {
  it("notifies every subscriber once per real change, even without storage", () => {
    const a = vi.fn();
    const b = vi.fn();
    const offA = subscribe(a);
    const offB = subscribe(b);

    setInterval(5000);
    expect(getInterval()).toBe(5000);
    setInterval(5000);
    setInterval(1000);
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(2);

    offA();
    setInterval(2000);
    expect(a).toHaveBeenCalledTimes(2);
    expect(b).toHaveBeenCalledTimes(3);
    offB();
  });

  it("ignores values it does not offer", () => {
    setInterval(1000);
    setInterval(1234);
    expect(getInterval()).toBe(DEFAULT_INTERVAL_MS);
  });
});
