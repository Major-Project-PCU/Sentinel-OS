import { describe, expect, it } from "vitest";
import { nextSort, type SortDir } from "./SortHeader";

describe("nextSort", () => {
  const natural = (k: string): SortDir => (k === "cpu" ? "desc" : "asc");
  it("flips direction on the same column", () => {
    expect(nextSort({ key: "cpu", dir: "desc" }, "cpu", natural)).toEqual({ key: "cpu", dir: "asc" });
  });
  it("starts a new column in its natural direction", () => {
    expect(nextSort({ key: "cpu", dir: "asc" }, "name", natural)).toEqual({ key: "name", dir: "asc" });
    expect(nextSort({ key: "name", dir: "desc" }, "cpu", natural)).toEqual({ key: "cpu", dir: "desc" });
  });
});
