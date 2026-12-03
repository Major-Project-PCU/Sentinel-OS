import { test as base, expect, type Page } from "@playwright/test";

const RELEASE_API = "https://api.github.com/repos/*/*/releases/latest";

export const SAMPLE_RELEASE = {
  tag_name: "v1.0.0",
  published_at: "2026-11-20T10:00:00Z",
  html_url: "https://github.com/Major-Project-PCU/Sentinal-OS/releases/tag/v1.0.0",
  prerelease: false,
  assets: [
    {
      name: "SentinelOS_1.0.0_x64_en-US.msi",
      browser_download_url: "https://github.com/x/y/releases/download/v1.0.0/SentinelOS_1.0.0_x64_en-US.msi",
      size: 5_400_000,
      digest: "sha256:" + "b".repeat(64),
    },
    {
      name: "SentinelOS_1.0.0_x64-setup.exe",
      browser_download_url: "https://github.com/x/y/releases/download/v1.0.0/SentinelOS_1.0.0_x64-setup.exe",
      size: 3_800_000,
      digest: "sha256:" + "a".repeat(64),
    },
    // Not an installer: must be ignored.
    { name: "latest.json", browser_download_url: "https://github.com/x/y/latest.json", size: 900, digest: null },
  ],
};

export type ReleaseMode = "release" | "none" | "error";

/** Answers GitHub's releases API the way the given scenario needs. */
export async function mockReleases(page: Page, mode: ReleaseMode) {
  await page.route(RELEASE_API, (route) => {
    if (mode === "release") return route.fulfill({ json: SAMPLE_RELEASE });
    if (mode === "none") return route.fulfill({ status: 404, json: { message: "Not Found" } });
    return route.abort("failed");
  });
}

/**
 * Every page loads with a release mocked, and fails the test on any script
 * error or console error (the expected GitHub failures are excluded).
 */
export const test = base.extend<{ errors: string[] }>({
  errors: [
    async ({ page }, use) => {
      const errors: string[] = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (m) => {
        if (m.type() !== "error") return;
        const text = m.text();
        if (/api\.github\.com|status of 404|ERR_FAILED/.test(text)) return;
        errors.push(text);
      });
      await use(errors);
      expect(errors, "console errors").toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
