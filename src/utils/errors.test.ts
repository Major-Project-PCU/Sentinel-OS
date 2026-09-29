import { describe, expect, it } from "vitest";
import { errorMessage } from "./errors";

describe("errorMessage", () => {
  it("reads Error objects and Rust { code, message } rejections", () => {
    expect(errorMessage(new Error("boom"))).toBe("boom");
    expect(errorMessage({ code: "path_empty", message: "Enter a path." })).toBe("Enter a path.");
  });
  it("keeps non-empty strings and falls back for anything else", () => {
    expect(errorMessage("plain")).toBe("plain");
    expect(errorMessage("")).toBe("Something went wrong. Try again.");
    expect(errorMessage(undefined)).toBe("Something went wrong. Try again.");
    expect(errorMessage(42)).toBe("Something went wrong. Try again.");
  });
});
