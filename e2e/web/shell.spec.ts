import { expect, mock, openModule, test } from "./fixtures/app";

const MODULES = [
  "System Monitor",
  "Process Manager",
  "Network Monitor",
  "Threat Scanner",
  "Security Events",
  "Secure Files",
  "Sentinel AI",
  "Terminal",
  "Security Center",
];

test.describe("App shell", () => {
  test("every module opens from the rail without errors", async ({ app }) => {
    for (const label of MODULES) {
      await openModule(app, label);
      await expect(
        app.getByRole("navigation", { name: "Modules" }).getByRole("button", { name: label }),
      ).toHaveAttribute("aria-current", "page");
    }
    await app.getByRole("button", { name: "Settings" }).click();
    await expect(app.getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  });

  test("header and rail show the live posture", async ({ app }) => {
    await expect(app.getByRole("button", { name: /Score 70, Fair/ })).toBeVisible();
    await expect(app.getByRole("button", { name: "2 open events" })).toBeVisible();
    await expect(app.getByLabel("2 open")).toBeVisible();
  });

  test("open-events link in the header goes to Security Events", async ({ app }) => {
    await app.getByRole("button", { name: "2 open events" }).click();
    await expect(app.getByRole("heading", { level: 1, name: "Security Events" })).toBeVisible();
  });

  test("navigation moves focus to the page heading", async ({ app }) => {
    await openModule(app, "Network Monitor");
    await expect(app.getByRole("heading", { level: 1, name: "Network Monitor" })).toBeFocused();
  });

  test("the newer modules open as real pages, not placeholders", async ({ app }) => {
    for (const name of ["Secure Files", "Sentinel AI", "Terminal", "Reports"]) {
      await openModule(app, name);
      await expect(app.getByRole("heading", { level: 1, name })).toBeVisible();
      await expect(app.getByRole("alert").filter({ hasText: "stopped working" })).toHaveCount(0);
    }
  });

  test("pages show placeholders, not blank space, while the backend is slow", async ({ app }) => {
    await mock(app, "delay", "get_processes", 2000);
    await openModule(app, "Process Manager");
    await expect(app.locator(".skeleton-rows")).toBeVisible();
    await expect(app.getByText("8 of 8 processes")).toBeVisible({ timeout: 5_000 });
    await expect(app.locator(".skeleton-rows")).toBeHidden();
  });
});
