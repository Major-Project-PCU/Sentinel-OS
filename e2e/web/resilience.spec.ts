import { expect, mock, openModule, test } from "./fixtures/app";

test.describe("Resilience", () => {
  test("a backend failure before any data shows a clear error", async ({ app }) => {
    await mock(app, "fail", "get_processes", "Access is denied.");
    await openModule(app, "Process Manager");
    await expect(app.getByText("Couldn't read the process list. Access is denied.")).toBeVisible();
  });

  test("a failure after data keeps the last reading and says so, then recovers", async ({ app }) => {
    await openModule(app, "Network Monitor");
    await expect(app.getByText("6 of 6 connections")).toBeVisible();

    await mock(app, "fail", "get_connections", "Timed out.");
    await expect(app.getByRole("status").filter({ hasText: "Live updates paused. Timed out." })).toBeVisible({
      timeout: 6_000,
    });
    await expect(app.getByText("6 of 6 connections")).toBeVisible();

    await mock(app, "heal", "get_connections");
    await expect(app.getByText("Live updates paused")).toBeHidden({ timeout: 6_000 });
  });

  test("a page that crashes is contained and can be left", async ({ app, allowedErrors }) => {
    // React logs the caught error; that is expected here.
    allowedErrors.push(/Cannot read properties of undefined|crashed|The above error occurred/);

    // Malformed event: indicators missing. The detail panel cannot render it.
    await mock(app, "override", "get_security_events", [
      {
        id: "evt-bad",
        eventType: "process_anomaly",
        severity: "high",
        score: 70,
        confidence: "high",
        assessment: "highRisk",
        source: "security_engine",
        title: "Broken",
        description: "Broken",
        subject: "broken.exe",
        pid: null,
        facts: [],
        status: "open",
        firstSeenMs: 0,
        lastSeenMs: 0,
        occurrences: 1,
      },
    ]);
    await openModule(app, "Security Events");
    await app.getByRole("button", { name: "broken.exe", exact: true }).click();

    await expect(app.getByRole("alert")).toContainText("Security Events stopped working");
    // The shell still works.
    await openModule(app, "System Monitor");
    await expect(app.locator("figure.chart")).toHaveCount(2);
  });
});
