import { $, $$, browser, expect } from "@wdio/globals";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

/**
 * Smoke tests against the real backend. Values come from this machine, so
 * the checks are about shape and behaviour, not exact numbers.
 */

async function openModule(label: string) {
  const nav = await $('nav[aria-label="Modules"]');
  await nav.$(`button*=${label}`).click();
  await expect($("h1")).toHaveText(label);
}

describe("SentinelOS desktop", () => {
  it("starts on Security Center with a live score", async () => {
    await expect($("h1")).toHaveText("Security Center");
    // The score replaces "Checking" once the backend answers.
    await browser.waitUntil(async () => !(await $(".rail-posture-label").getText()).includes("Checking"), {
      timeoutMsg: "posture score never arrived from the backend",
    });
    await expect($(".rail-posture-label")).toHaveText(/Score \d+, (Good|Fair|Poor|At risk)/);
  });

  it("reads real telemetry in System Monitor", async () => {
    await openModule("System Monitor");
    await browser.waitUntil(async () => (await $$("figure.chart .recharts-area")).length === 2, {
      timeoutMsg: "charts never rendered",
    });
    await expect($(".infolist")).toHaveText(expect.stringContaining(os.hostname().toUpperCase()), {
      ignoreCase: true,
    });
  });

  it("lists running processes, including itself", async () => {
    await openModule("Process Manager");
    const search = await $('input[aria-label="Search processes"]');
    await search.setValue("sentinel-os");
    await browser.waitUntil(async () => (await $$("tbody tr")).length >= 1, {
      timeoutMsg: "the app's own process was not listed",
    });
  });

  it("lists network connections", async () => {
    await openModule("Network Monitor");
    await browser.waitUntil(async () => /\d+ of \d+ connections/.test(await $(".pm-count").getText()));
  });

  it("runs detection on demand", async () => {
    await openModule("Security Events");
    await $("button=Check now").click();
    await browser.waitUntil(async () => (await $(".ev-notice").getText()).startsWith("Checked running programs"), {
      timeout: 60_000,
      timeoutMsg: "detection did not finish",
    });
  });

  describe("Threat Scanner", () => {
    let dir: string;

    before(() => {
      // A disguised program name the file rules flag, and a clean file.
      dir = fs.mkdtempSync(path.join(os.tmpdir(), "sentinel-e2e-"));
      fs.writeFileSync(path.join(dir, "invoice.pdf.exe"), Buffer.from("MZ" + "\0".repeat(510), "binary"));
      fs.writeFileSync(path.join(dir, "notes.txt"), "plain text");
    });

    after(() => fs.rmSync(dir, { recursive: true, force: true }));

    it("refuses network paths", async () => {
      await openModule("Threat Scanner");
      await $("#scan-path").setValue("\\\\server\\share");
      await $("button=Scan").click();
      await expect($('[role="alert"]')).toHaveText(expect.stringContaining("Network and device paths are not scanned"));
    });

    it("flags a disguised program and links it to an event", async () => {
      await openModule("Threat Scanner");
      const input = await $("#scan-path");
      await input.clearValue();
      await input.setValue(dir);
      await $("button=Scan").click();

      const report = await $('section[aria-label="Scan result"]');
      await report.waitForDisplayed({ timeout: 60_000 });
      await expect(report.$("h2")).toHaveText(/file(s)? flagged/);
      await expect(report).toHaveText(expect.stringContaining("invoice.pdf.exe"));

      await report.$("button=Open event").click();
      await expect($("h1")).toHaveText("Security Events");
      await expect($('aside[aria-label="Event details"]')).toHaveText(expect.stringContaining("invoice.pdf.exe"));
    });

    it("never modifies scanned files", async () => {
      expect(fs.readFileSync(path.join(dir, "notes.txt"), "utf8")).toBe("plain text");
      expect(fs.existsSync(path.join(dir, "invoice.pdf.exe"))).toBe(true);
    });
  });
});
