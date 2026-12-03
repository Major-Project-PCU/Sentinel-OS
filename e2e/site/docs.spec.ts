import { mockReleases, test, expect } from "./fixtures";

test.beforeEach(async ({ page }) => {
  await mockReleases(page, "none");
});

test.describe("guides", () => {
  test("sidebar marks the current page; pager moves between guides", async ({ page }) => {
    await page.goto("/docs/installation.html");
    await expect(page.locator(".pane-docs a[aria-current='page']")).toHaveText(/Install/);
    await page.locator(".pager-next").click();
    await expect(page).not.toHaveURL(/installation\.html$/);
    await expect(page.locator("h1")).toBeVisible();
  });

  test("search opens with Ctrl+K and jumps to a matching section", async ({ page }) => {
    await page.goto("/docs/index.html");
    await page.keyboard.press("Control+k");
    const dialog = page.locator("[data-search]");
    await expect(dialog).toBeVisible();
    const input = page.locator("[data-search-input]");
    await expect(input).toBeFocused();

    await input.fill("smartscreen");
    const first = page.locator("[data-search-results] a").first();
    await expect(first).toBeVisible();
    await expect(first).toHaveAttribute("aria-selected", "true");
    await page.keyboard.press("Enter");
    await expect(dialog).toBeHidden();
    await expect(page.locator(".prose")).toContainText(/SmartScreen/i);
  });

  test("search opens with / and says when nothing matches", async ({ page }) => {
    await page.goto("/docs/faq.html");
    await page.keyboard.press("/");
    await page.locator("[data-search-input]").fill("zzqqxx");
    await expect(page.locator("[data-search-empty]")).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(page.locator("[data-search]")).toBeHidden();
  });

  test("diagrams render as SVG", async ({ page }) => {
    await page.goto("/docs/architecture.html");
    await expect(page.locator("pre.mermaid svg").first()).toBeVisible({ timeout: 15_000 });
  });

  test("code blocks copy their contents", async ({ page, context }) => {
    await context.grantPermissions(["clipboard-read", "clipboard-write"]);
    await page.goto("/docs/development-setup.html");
    const block = page.locator(".code-block").first();
    await block.getByRole("button", { name: "Copy code" }).click();
    const copied = await page.evaluate(() => navigator.clipboard.readText());
    expect(copied.length).toBeGreaterThan(0);
    expect((await block.locator("code").textContent())?.trim()).toBe(copied);
  });

  test("on small screens the guides menu toggles", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto("/docs/faq.html");
    const toggle = page.locator("[data-pane-toggle]");
    const sidebar = page.locator("#pane");
    await expect(sidebar).toBeHidden();
    await toggle.click();
    await expect(sidebar).toBeVisible();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
  });
});
