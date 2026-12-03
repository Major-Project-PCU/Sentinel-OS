import { expect, mock, openModule, test } from "./fixtures/app";

test.describe("Threat Scanner", () => {
  test.beforeEach(async ({ app }) => {
    await openModule(app, "Threat Scanner");
  });

  test("starts empty and offers quick targets", async ({ app }) => {
    await expect(app.getByText("No scans yet.")).toBeVisible();
    await expect(app.getByRole("group", { name: "Quick scan" }).getByRole("button")).toHaveCount(5);
  });

  test("a quick scan shows findings that link to their event", async ({ app }) => {
    await app.getByRole("button", { name: "Downloads" }).click();
    const report = app.getByRole("region", { name: "Scan result" });
    await expect(report.getByRole("heading", { name: "1 file flagged" })).toBeVisible();
    await expect(report.getByText("report.pdf.exe").first()).toBeVisible();
    await expect(app.getByRole("complementary", { name: "Scan history" })).toBeVisible();

    await report.getByRole("button", { name: "Open event" }).click();
    await expect(app.getByRole("heading", { level: 1, name: "Security Events" })).toBeVisible();
    await expect(app.getByRole("complementary", { name: "Event details" })).toContainText("report.pdf.exe");
  });

  test("a running scan shows its target and progress, then confirms", async ({ app }) => {
    await mock(app, "delay", "scan_path", 1500);
    await app.getByRole("button", { name: "Downloads" }).click();

    const progress = app.getByRole("status", { name: "Scan in progress" });
    await expect(progress).toBeVisible();
    await expect(progress).toContainText("C:\\Users\\operator\\Downloads");
    await expect(app.getByRole("button", { name: "Scanning" })).toBeDisabled();

    await expect(progress).toBeHidden({ timeout: 5_000 });
    const toasts = app.getByRole("region", { name: "Notifications" });
    await expect(toasts).toContainText("Scan finished. 1 file flagged.");
    await toasts.getByRole("button", { name: "View event" }).click();
    await expect(app.getByRole("heading", { level: 1, name: "Security Events" })).toBeVisible();
  });

  test("a clean folder says what a clean result means", async ({ app }) => {
    await app.getByRole("button", { name: "Desktop" }).click();
    await expect(app.getByRole("heading", { name: "Nothing flagged" })).toBeVisible();
    await expect(app.getByText("not a guarantee that the files are safe")).toBeVisible();
  });

  test("typed paths are validated by the backend", async ({ app }) => {
    const input = app.getByLabel("File or folder to scan");
    const scan = app.getByRole("button", { name: "Scan", exact: true });

    await expect(scan).toBeDisabled();
    await input.fill("\\\\server\\share");
    await scan.click();
    await expect(app.getByRole("alert")).toContainText("Network and device paths are not scanned");

    await input.fill("relative\\folder");
    await scan.click();
    await expect(app.getByRole("alert")).toContainText("Use a full path");
  });

  test("Choose folder uses the system dialog", async ({ app }) => {
    await app.getByRole("button", { name: "Choose folder" }).click();
    await expect(app.getByText("C:\\Users\\operator\\Downloads", { exact: true }).first()).toBeVisible();
    await expect(app.getByRole("heading", { name: "1 file flagged" })).toBeVisible();
  });

  test("history keeps earlier reports selectable", async ({ app }) => {
    await app.getByRole("button", { name: "Downloads" }).click();
    await expect(app.getByRole("heading", { name: "1 file flagged" })).toBeVisible();
    await app.getByRole("button", { name: "Desktop" }).click();
    await expect(app.getByRole("heading", { name: "Nothing flagged" })).toBeVisible();

    const history = app.getByRole("complementary", { name: "Scan history" });
    await history.getByRole("button", { name: /Downloads/ }).click();
    await expect(app.getByRole("heading", { name: "1 file flagged" })).toBeVisible();
  });
});
