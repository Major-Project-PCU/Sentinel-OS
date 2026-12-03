import { defineConfig } from "@playwright/test";

const PORT = 4317;

/**
 * Web-layer E2E: the real React UI (production build), with the Rust backend
 * replaced by e2e/web/fixtures/tauri-ipc-mock.js. Runs in Microsoft Edge,
 * the same Chromium engine as the WebView2 the desktop app uses.
 *
 * The desktop layer (real Rust backend) lives in e2e/desktop and runs with
 * WebdriverIO + tauri-driver; see e2e/README.md.
 */
export default defineConfig({
  testDir: "e2e/web",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"], ["html", { open: "never", outputFolder: "e2e/.report" }]],
  outputDir: "e2e/.results",
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: "msedge",
    viewport: { width: 1280, height: 800 },
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // Tests run against the production build, which is what Tauri packages,
  // on a port of their own so a running `npm run dev` is never reused.
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    reuseExistingServer: false,
    timeout: 180_000,
  },
});
