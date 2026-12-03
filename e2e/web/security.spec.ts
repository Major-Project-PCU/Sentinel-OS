import { expect, openModule, test } from "./fixtures/app";

test.describe("Security Center", () => {
  test("shows score, factors and open events", async ({ app }) => {
    await expect(app.getByText("2 open security events")).toBeVisible();
    await expect(app.getByRole("img", { name: "Security score 70 of 100, Fair" })).toBeVisible();
    const open = app.getByRole("list").filter({ hasText: "update-helper.exe (PID 9300)" });
    await expect(open.getByRole("button")).toHaveCount(2);
  });

  test("severity chips open Security Events filtered to that severity", async ({ app }) => {
    const chips = app.getByRole("group", { name: "Open events by severity" });
    await expect(chips.getByRole("button")).toHaveText(["1high", "1medium"]);
    await chips.getByRole("button", { name: /medium/ }).click();

    await expect(app.getByRole("heading", { level: 1, name: "Security Events" })).toBeVisible();
    await expect(app.getByRole("radio", { name: /^Medium 1$/ })).toHaveAttribute("aria-checked", "true");
    await expect(app.locator("tbody tr")).toHaveCount(1);
  });

  test("shows when the score was last updated", async ({ app }) => {
    await expect(app.getByText("Updated just now")).toBeVisible();
  });

  test("the last scan appears once a folder has been scanned", async ({ app }) => {
    await expect(app.getByRole("heading", { name: "Scan files" })).toBeVisible();
    await openModule(app, "Threat Scanner");
    await app.getByRole("button", { name: "Downloads" }).click();
    await expect(app.getByRole("heading", { name: "1 file flagged" })).toBeVisible();

    await openModule(app, "Security Center");
    await expect(app.getByRole("heading", { name: "Last scan" })).toBeVisible();
    await expect(app.getByText("C:\\Users\\operator\\Downloads")).toBeVisible();
  });

  test("an open event opens in Security Events with its details", async ({ app }) => {
    await app.getByRole("button", { name: /update-helper\.exe \(PID 9300\)/ }).click();
    await expect(app.getByRole("heading", { level: 1, name: "Security Events" })).toBeVisible();
    const detail = app.getByRole("complementary", { name: "Event details" });
    await expect(detail.getByRole("heading", { name: "update-helper.exe (PID 9300)" })).toBeVisible();
    await expect(detail.getByText("Runs from a temporary folder")).toBeVisible();
  });
});

test.describe("Security Events", () => {
  test.beforeEach(async ({ app }) => {
    await openModule(app, "Security Events");
  });

  test("lists open events by default and filters by status and severity", async ({ app }) => {
    const rows = app.locator("tbody tr");
    await expect(rows).toHaveCount(2);

    await app.getByRole("radio", { name: "All" }).click();
    await expect(rows).toHaveCount(3);

    await app.getByRole("radio", { name: /^High 1$/ }).click();
    await expect(rows).toHaveCount(1);
    await expect(rows.first()).toContainText("update-helper.exe (PID 9300)");
  });

  test("search narrows the list and Ctrl+F focuses it", async ({ app }) => {
    await app.locator("body").click();
    await app.keyboard.press("Control+f");
    const search = app.getByRole("searchbox", { name: "Search security events" });
    await expect(search).toBeFocused();
    await search.fill("203.0.113");
    await expect(app.locator("tbody tr")).toHaveCount(1);
  });

  test("marking an event reviewed updates the list, badge and score", async ({ app }) => {
    await app.getByRole("button", { name: "update-helper.exe (PID 9300)", exact: true }).click();
    const detail = app.getByRole("complementary", { name: "Event details" });
    await detail.getByRole("button", { name: "Mark reviewed" }).click();

    await expect(app.getByRole("status").filter({ hasText: "marked reviewed" })).toBeVisible();
    await expect(app.getByRole("button", { name: "1 open event" })).toBeVisible();
    // Only the medium event (-10) is left open.
    await expect(app.getByRole("button", { name: /Score 90, Good/ })).toBeVisible();

    // It is still selected, now with a Reopen action.
    await detail.getByRole("button", { name: "Reopen" }).click();
    await expect(app.getByRole("button", { name: "2 open events" })).toBeVisible();
  });

  test("Escape closes the detail panel and focus stays on the row", async ({ app }) => {
    const subject = app.getByRole("button", { name: "update-helper.exe (PID 9300)", exact: true });
    await subject.click();
    const detail = app.getByRole("complementary", { name: "Event details" });
    await expect(detail).toBeVisible();
    await expect(subject).toBeFocused();
    await app.keyboard.press("Escape");
    await expect(detail).toBeHidden();
    await expect(subject).toBeFocused();
  });

  test("closing the panel from inside returns focus to the row", async ({ app }) => {
    const subject = app.getByRole("button", { name: "update-helper.exe (PID 9300)", exact: true });
    await subject.click();
    await app.getByRole("button", { name: "Close event details" }).click();
    await expect(app.getByRole("complementary", { name: "Event details" })).toBeHidden();
    await expect(subject).toBeFocused();
  });

  test("arrow keys move through rows and open each one", async ({ app }) => {
    const first = app.getByRole("button", { name: "update-helper.exe (PID 9300)", exact: true });
    const second = app.getByRole("button", { name: "update-helper.exe to 203.0.113.44:4444", exact: true });
    // The table is one Tab stop: the first row.
    await expect(first).toHaveAttribute("tabindex", "0");
    await expect(second).toHaveAttribute("tabindex", "-1");

    await first.focus();
    await app.keyboard.press("ArrowDown");
    await expect(second).toBeFocused();
    const detail = app.getByRole("complementary", { name: "Event details" });
    await expect(detail.getByRole("heading", { name: "update-helper.exe to 203.0.113.44:4444" })).toBeVisible();

    await app.keyboard.press("Home");
    await expect(first).toBeFocused();
    await expect(detail.getByRole("heading", { name: "update-helper.exe (PID 9300)" })).toBeVisible();
  });

  test("a status change can be undone from the notification", async ({ app }) => {
    await app.getByRole("button", { name: "update-helper.exe (PID 9300)", exact: true }).click();
    await app.getByRole("button", { name: "Dismiss", exact: true }).click();
    await expect(app.getByRole("button", { name: "1 open event" })).toBeVisible();

    const toasts = app.getByRole("region", { name: "Notifications" });
    await toasts.getByRole("button", { name: "Undo" }).click();
    await expect(app.getByRole("button", { name: "2 open events" })).toBeVisible();
    await expect(toasts.getByText("is open again")).toBeVisible();
  });

  test("Show process opens the process in Process Manager", async ({ app }) => {
    await app.getByRole("button", { name: "update-helper.exe (PID 9300)", exact: true }).click();
    await app.getByRole("button", { name: "Show process" }).click();
    await expect(app.getByRole("heading", { level: 1, name: "Process Manager" })).toBeVisible();
    await expect(
      app.getByRole("complementary", { name: "Process details" }).getByRole("heading", { name: "update-helper.exe" }),
    ).toBeVisible();
  });

  test("Check now reports the result", async ({ app }) => {
    await app.getByRole("button", { name: "Check now" }).click();
    await expect(app.getByText("Nothing new to report.")).toBeVisible();
  });

  test("a short list is not framed by a full-height empty box", async ({ app }) => {
    await expect(app.locator("tbody tr")).toHaveCount(2);
    const box = await app.locator(".pm-scroll").boundingBox();
    expect(box!.height).toBeLessThan(160);
  });

  test("filters that hide everything offer a way back", async ({ app }) => {
    await app.getByRole("searchbox", { name: "Search security events" }).fill("no-such-thing");
    await app.getByRole("button", { name: "Show all events" }).click();
    await expect(app.locator("tbody tr")).toHaveCount(3);
  });
});
