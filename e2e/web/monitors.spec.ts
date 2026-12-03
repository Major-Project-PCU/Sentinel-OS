import { expect, openModule, test } from "./fixtures/app";

test.describe("Process Manager", () => {
  test.beforeEach(async ({ app }) => {
    await openModule(app, "Process Manager");
  });

  test("lists, searches and sorts processes", async ({ app }) => {
    await expect(app.getByText("8 of 8 processes")).toBeVisible();

    // Default sort is CPU, highest first.
    await expect(app.locator("tbody tr").first()).toContainText("chrome.exe");

    await app.getByRole("searchbox", { name: "Search processes" }).fill("svchost");
    await expect(app.getByText("1 of 8 processes")).toBeVisible();
  });

  test("view filters use arrow keys like a radio group", async ({ app }) => {
    const all = app.getByRole("radio", { name: "All" });
    await all.focus();
    await app.keyboard.press("ArrowRight");
    await expect(app.getByRole("radio", { name: "Flagged 1" })).toBeFocused();
    await expect(app.getByRole("radio", { name: "Flagged 1" })).toHaveAttribute("aria-checked", "true");
    await expect(app.getByText("1 of 8 processes")).toBeVisible();

    await app.keyboard.press("ArrowRight");
    await expect(app.getByRole("radio", { name: "Not signed" })).toHaveAttribute("aria-checked", "true");
    await expect(app.getByText("2 of 8 processes")).toBeVisible();
  });

  test("details show signature and link to the security event", async ({ app }) => {
    await app.getByRole("button", { name: "update-helper.exe", exact: true }).click();
    const detail = app.getByRole("complementary", { name: "Process details" });
    await expect(detail.getByText("C:\\Users\\operator\\AppData\\Local\\Temp\\update-helper.exe").first()).toBeVisible();
    await detail.getByRole("button", { name: "Open security event" }).click();
    await expect(app.getByRole("heading", { level: 1, name: "Security Events" })).toBeVisible();
  });

  test("an empty search explains itself", async ({ app }) => {
    await app.getByRole("searchbox", { name: "Search processes" }).fill("zzz");
    await expect(app.getByText('No process matches "zzz"')).toBeVisible();
  });
});

test.describe("Network Monitor", () => {
  test.beforeEach(async ({ app }) => {
    await openModule(app, "Network Monitor");
  });

  test("summarises and filters connections", async ({ app }) => {
    await expect(app.getByText("6 of 6 connections")).toBeVisible();
    await app.getByRole("radio", { name: "Internet" }).click();
    await expect(app.getByText("3 of 6 connections")).toBeVisible();
    await app.getByRole("radio", { name: "Listening" }).click();
    await expect(app.getByText("2 of 6 connections")).toBeVisible();
  });

  test("a flagged connection links to its event, a process to Process Manager", async ({ app }) => {
    await app.getByRole("button", { name: "Open medium security event" }).click();
    await expect(app.getByRole("heading", { level: 1, name: "Security Events" })).toBeVisible();

    await openModule(app, "Network Monitor");
    await app.getByRole("button", { name: "Code.exe" }).click();
    await expect(app.getByRole("heading", { level: 1, name: "Process Manager" })).toBeVisible();
    await expect(app.getByRole("complementary", { name: "Process details" })).toContainText("Code.exe");
  });
});

test.describe("System Monitor and Settings", () => {
  test("charts render and the refresh interval is shared and remembered", async ({ app }) => {
    await openModule(app, "System Monitor");
    await expect(app.locator("figure.chart")).toHaveCount(2);
    await expect(app.locator(".recharts-area").first()).toBeVisible();
    await expect(app.getByText("SENTINEL-E2E")).toBeVisible();

    await app.getByRole("radiogroup", { name: "Refresh interval" }).getByRole("radio", { name: "5 s" }).click();

    await app.getByRole("button", { name: "Settings" }).click();
    await expect(
      app.getByRole("radiogroup", { name: "Refresh interval" }).getByRole("radio", { name: "5 s" }),
    ).toHaveAttribute("aria-checked", "true");

    await app.reload();
    await app.getByRole("button", { name: "Settings" }).click();
    await expect(
      app.getByRole("radiogroup", { name: "Refresh interval" }).getByRole("radio", { name: "5 s" }),
    ).toHaveAttribute("aria-checked", "true");
  });

  test("percentage axes run from 0% to 100%, never below zero", async ({ app }) => {
    await openModule(app, "System Monitor");
    for (const chart of await app.locator("figure.chart").all()) {
      const ticks = chart.locator(".recharts-yAxis .recharts-cartesian-axis-tick-value");
      await expect(ticks).toHaveText(["0%", "50%", "100%"]);
    }
  });

  test("settings shows the app version", async ({ app }) => {
    await app.getByRole("button", { name: "Settings" }).click();
    await expect(app.getByText("0.1.0")).toBeVisible();
    await expect(app.getByText("windows, x86_64")).toBeVisible();
  });
});
