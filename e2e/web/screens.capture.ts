import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Page } from "@playwright/test";
import { expect, mock, openModule, test } from "./fixtures/app";

/**
 * Captures the app screenshots used on the marketing site. Not part of the
 * test suite (it matches *.capture.ts); regenerate with:  npm run site:screens
 */
const OUT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../../website/public/screens");

test.use({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1.5 });

const shot = (name: string) => ({ path: path.join(OUT, `${name}.jpg`), type: "jpeg" as const, quality: 86 });

/**
 * The site shows the content pane only. The app sidebar also lists planned
 * modules (Secure Files, Sentinel AI, Terminal), which the site must never
 * present as available, and roadmap notes that name internal phases are
 * hidden for the same reason.
 */
async function capture(app: Page, name: string) {
  await app.evaluate(() => {
    for (const p of document.querySelectorAll<HTMLElement>("main.stage p"))
      if (/\bPhase \d+/.test(p.textContent ?? "")) p.style.visibility = "hidden";
  });
  await app.locator("main.stage").screenshot(shot(name));
}

test("capture website screenshots", async ({ app }) => {
  test.setTimeout(120_000);
  await app.addInitScript(() => {
    (window as unknown as { __SENTINEL_HOSTNAME__: string }).__SENTINEL_HOSTNAME__ = "WORKSTATION-01";
  });
  await app.reload();
  await expect(app.getByRole("heading", { level: 1, name: "Security Center" })).toBeVisible();

  // A scan first, so Security Center shows the last-scan card.
  await openModule(app, "Threat Scanner");
  await app.getByRole("button", { name: "Downloads" }).click();
  await expect(app.getByRole("heading", { name: "1 file flagged" })).toBeVisible();
  // Let the completion toast leave before taking pictures.
  await app.getByRole("button", { name: "Dismiss notification" }).click();
  await capture(app, "threat-scanner");

  await openModule(app, "Security Center");
  await app.waitForTimeout(1200);
  await capture(app, "security-center");

  await openModule(app, "Security Events");
  await app.getByRole("button", { name: "update-helper.exe (PID 9300)", exact: true }).click();
  await app.waitForTimeout(300);
  await capture(app, "security-events");

  await openModule(app, "Process Manager");
  await app.getByRole("button", { name: "update-helper.exe", exact: true }).click();
  await app.waitForTimeout(300);
  await capture(app, "process-manager");

  await openModule(app, "Network Monitor");
  await app.waitForTimeout(300);
  await capture(app, "network-monitor");

  await mock(app, "delay", "get_system_history", 15);
  await openModule(app, "System Monitor");
  await app.waitForTimeout(2500);
  await capture(app, "system-monitor");
});
