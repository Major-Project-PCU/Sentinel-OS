import { mockReleases, test, expect } from "./fixtures";

const PAGES = ["/", "/download.html", "/about.html", "/docs/index.html", "/docs/architecture.html", "/docs/faq.html"];

test.describe("every page", () => {
  for (const path of PAGES) {
    test(`${path} has one h1, a title, a skip link and working landmarks`, async ({ page }) => {
      await mockReleases(page, "none");
      await page.goto(path);
      await expect(page.locator("h1")).toHaveCount(1);
      await expect(page).toHaveTitle(/SentinelOS|Sentinel/);
      await expect(page.locator("main#main")).toBeVisible();
      await expect(page.getByRole("banner")).toBeVisible();
      await expect(page.getByRole("contentinfo")).toBeVisible();

      // The skip link is the first stop for keyboard users.
      await page.keyboard.press("Tab");
      await expect(page.locator(":focus")).toHaveAttribute("href", "#main");
    });
  }

  test("all internal links resolve", async ({ page, request }) => {
    await mockReleases(page, "none");
    const seen = new Set<string>();
    for (const path of PAGES) {
      await page.goto(path);
      const hrefs = await page.$$eval("a[href]", (as) => as.map((a) => (a as HTMLAnchorElement).href));
      for (const href of hrefs) {
        const url = new URL(href);
        if (url.origin !== new URL(page.url()).origin) continue;
        url.hash = "";
        seen.add(url.pathname);
      }
    }
    expect(seen.size).toBeGreaterThan(20);
    for (const p of seen) {
      const res = await request.get(p);
      expect(res.status(), p).toBe(200);
    }
  });
});

test.describe("landing page", () => {
  test("hero, sections and the navigation pane", async ({ page }) => {
    await mockReleases(page, "none");
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toHaveText("SentinelOS");
    const pane = page.getByRole("navigation", { name: "Main" });
    await expect(pane.getByRole("link", { name: "Overview" })).toHaveAttribute("aria-current", "location");
    await pane.getByRole("link", { name: "Privacy" }).click();
    await expect(page).toHaveURL(/#privacy$/);
    await expect(page.getByRole("heading", { name: "Privacy", level: 2 })).toBeInViewport();
    // The pane follows the section in view.
    await expect(pane.getByRole("link", { name: "Privacy" })).toHaveAttribute("aria-current", "location");
    await expect(pane.getByRole("link", { name: "Overview" })).not.toHaveAttribute("aria-current", /.*/);
  });

  test("setting rows open to show their evidence, and close again", async ({ page }) => {
    await mockReleases(page, "none");
    await page.goto("/");
    // The example finding starts open, with its rules and weights.
    await expect(page.getByRole("cell", { name: "process.untrusted_signature" })).toBeVisible();
    const rules = page.locator("summary", { hasText: "Network rules" });
    const table = page.getByRole("table", { name: "Network rules" });
    await expect(table).toBeHidden();
    await rules.click();
    await expect(table).toBeVisible();
    await expect(table.getByRole("row")).toHaveCount(7);
    await rules.click();
    await expect(table).toBeHidden();
    // Keyboard works too: summary is a native toggle.
    await rules.focus();
    await page.keyboard.press("Enter");
    await expect(table).toBeVisible();
  });

  test("everything is visible after scrolling through, and the scan stations light up", async ({ page }) => {
    await mockReleases(page, "none");
    await page.goto("/");
    for (let y = 0; y < 9000; y += 500) {
      await page.mouse.wheel(0, 500);
      await page.waitForTimeout(40);
    }
    await page.waitForTimeout(1600);
    const hidden = await page.$$eval("[data-hero-item], [data-hero-title], .screen", (els) =>
      els.filter((e) => getComputedStyle(e).opacity !== "1").length,
    );
    expect(hidden).toBe(0);
    await expect(page.locator("[data-stations] .station.is-lit")).toHaveCount(5);
  });

  test("the download button shows the latest version", async ({ page }) => {
    await mockReleases(page, "release");
    await page.goto("/");
    await expect(page.locator("[data-release-label]")).toHaveText("Version 1.0.0, Windows 10 and 11, 64-bit");
  });

  test("guide search opens from the title bar on the landing page", async ({ page }) => {
    await mockReleases(page, "none");
    await page.goto("/");
    await page.getByRole("button", { name: /Find a guide/ }).click();
    const input = page.locator("[data-search-input]");
    await expect(input).toBeFocused();
    await input.fill("smartscreen");
    await expect(page.locator("[data-search-results] a").first()).toBeVisible();
  });

  test("all content is visible with reduced motion", async ({ browser }) => {
    const context = await browser.newContext({ reducedMotion: "reduce" });
    const page = await context.newPage();
    await mockReleases(page, "none");
    await page.goto("/");
    const hidden = await page.$$eval("[data-hero-item], [data-hero-title], .screen", (els) =>
      els.filter((e) => getComputedStyle(e).opacity !== "1").length,
    );
    expect(hidden).toBe(0);
    await expect(page.locator("[data-stations] .station.is-lit")).toHaveCount(5);
    await context.close();
  });

  test("the page is readable without JavaScript", async ({ browser }) => {
    const context = await browser.newContext({ javaScriptEnabled: false });
    const page = await context.newPage();
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(page.getByRole("heading", { name: "Security Events" })).toBeVisible();
    await expect(page.getByRole("cell", { name: "process.temp_location" }).first()).toBeVisible();
    await page.locator("summary", { hasText: "File rules" }).click();
    await expect(page.getByRole("table", { name: "File rules" })).toBeVisible();
    await context.close();
  });
});

test.describe("mobile", () => {
  test.use({ viewport: { width: 390, height: 844 } });

  test("the menu opens, closes on Escape and on navigation", async ({ page }) => {
    await mockReleases(page, "none");
    await page.goto("/");
    const toggle = page.locator("[data-pane-toggle]");
    const nav = page.locator("[data-nav]");
    await expect(nav.getByRole("link", { name: "Guides" })).toBeHidden();

    await toggle.click();
    await expect(toggle).toHaveAttribute("aria-expanded", "true");
    await expect(nav.getByRole("link", { name: "Guides" })).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(toggle).toHaveAttribute("aria-expanded", "false");
    await expect(toggle).toBeFocused();

    await toggle.click();
    await nav.getByRole("link", { name: "About" }).click();
    await expect(page).toHaveURL(/about\.html$/);
  });

  test("nothing overflows horizontally", async ({ page }) => {
    await mockReleases(page, "release");
    for (const path of PAGES) {
      await page.goto(path);
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth);
      expect(overflow, path).toBeLessThanOrEqual(0);
    }
  });
});
