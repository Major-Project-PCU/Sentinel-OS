import { mockReleases, test, expect } from "./fixtures";

test.describe("download page", () => {
  test("a published release offers the setup .exe first, with sizes and checksums", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await mockReleases(page, "release");
    await page.goto("/download.html");

    const card = page.locator("[data-release]");
    await expect(card).toHaveAttribute("data-state", "ready");
    await expect(card.getByRole("heading", { name: "SentinelOS for Windows" })).toBeVisible();
    await expect(card).toContainText("Version 1.0.0");

    const primary = card.locator(".dl-primary");
    await expect(primary).toHaveAttribute("data-asset", "exe");
    await expect(primary).toHaveAttribute("href", /x64-setup\.exe$/);
    await expect(primary).toContainText("3.6 MB");

    // Installers only; latest.json is not offered.
    await expect(card.locator(".dl-assets li")).toHaveCount(2);
    await expect(card).not.toContainText("latest.json");

    const copy = card.getByRole("button", { name: /Copy SHA-256 of SentinelOS_1\.0\.0_x64-setup\.exe/ });
    await copy.click();
    await expect(copy).toHaveText("Copied");
    expect(await page.evaluate(() => navigator.clipboard.readText())).toBe("a".repeat(64));
    await expect(copy).toHaveText("Copy", { timeout: 4000 });
  });

  test("before the first release it points to building from source", async ({ page }) => {
    await mockReleases(page, "none");
    await page.goto("/download.html");
    const card = page.locator("[data-release]");
    await expect(card).toHaveAttribute("data-state", "none");
    await expect(card.getByRole("heading", { name: "The first release is on its way" })).toBeVisible();
    await card.getByRole("link", { name: "Build from source" }).click();
    await expect(page.getByRole("heading", { name: "Build from source" })).toBeInViewport();
  });

  test("if GitHub can't be reached it links to the releases page", async ({ page }) => {
    await mockReleases(page, "error");
    await page.goto("/download.html");
    const card = page.locator("[data-release]");
    await expect(card).toHaveAttribute("data-state", "error");
    await expect(card.getByRole("link", { name: "Open GitHub Releases" })).toHaveAttribute(
      "href",
      "https://github.com/Major-Project-PCU/Sentinal-OS/releases",
    );
  });

  test("the release is fetched once per session, not on every page", async ({ page }) => {
    let calls = 0;
    await page.route("https://api.github.com/**", (route) => {
      calls++;
      return route.fulfill({ status: 404, json: {} });
    });
    await page.goto("/download.html");
    await expect(page.locator("[data-release]")).toHaveAttribute("data-state", "none");
    await page.goto("/");
    await page.goto("/download.html");
    await expect(page.locator("[data-release]")).toHaveAttribute("data-state", "none");
    expect(calls).toBe(1);
  });

  test("build-from-source commands name the real repository", async ({ page }) => {
    await mockReleases(page, "none");
    await page.goto("/download.html");
    const code = page.locator("#source-title ~ .code-block code");
    await expect(code).toContainText("git clone https://github.com/Major-Project-PCU/Sentinal-OS.git");
    await expect(code).toContainText("cd Sentinal-OS");
    await expect(page.locator("body")).not.toContainText("%GITHUB%");
    await expect(page.locator("body")).not.toContainText("%REPO%");
  });
});
