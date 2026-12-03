import { defineConfig } from "@playwright/test";

const PORT = 4321;

/**
 * Marketing site E2E (website/): the production build, served by
 * `vite preview`. GitHub's releases API is mocked per test, so every
 * download state is covered without touching the network.
 */
export default defineConfig({
  testDir: "e2e/site",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e/.report-site" }]],
  outputDir: "e2e/.results-site",
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "msedge",
    viewport: { width: 1440, height: 900 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  webServer: {
    command: `npm --prefix website run build && npm --prefix website run preview`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 240_000,
  },
});
