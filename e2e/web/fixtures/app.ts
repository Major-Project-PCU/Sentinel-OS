import { test as base, expect, type Page } from "@playwright/test";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MOCK = path.join(path.dirname(fileURLToPath(import.meta.url)), "tauri-ipc-mock.js");

interface Fixtures {
  /** Push patterns for console errors a test expects; any other error fails it. */
  allowedErrors: RegExp[];
  /** The app, loaded on Security Center, with the mocked backend. */
  app: Page;
}

export const test = base.extend<Fixtures>({
  allowedErrors: async ({}, use) => {
    await use([]);
  },

  app: async ({ page, allowedErrors }, use) => {
    const problems: string[] = [];
    page.on("pageerror", (err) => problems.push(`pageerror: ${err.message}`));
    page.on("console", (msg) => {
      if (msg.type() === "error") problems.push(`console: ${msg.text()}`);
    });

    await page.addInitScript({ path: MOCK });
    await page.goto("/");
    await expect(page.getByRole("heading", { level: 1, name: "Security Center" })).toBeVisible();

    await use(page);

    const unexpected = problems.filter((p) => !allowedErrors.some((re) => re.test(p)));
    expect(unexpected, "unexpected console errors").toEqual([]);
  },
});

export { expect };

/** Click a module in the left rail and wait for its heading. */
export async function openModule(page: Page, label: string) {
  await page.getByRole("navigation", { name: "Modules" }).getByRole("button", { name: label }).click();
  await expect(page.getByRole("heading", { level: 1, name: label })).toBeVisible();
}

type MockAction = "fail" | "heal" | "override" | "delay";

/** Change how the mocked backend answers from now on. */
export async function mock(page: Page, action: MockAction, cmd: string, value?: unknown) {
  await page.evaluate(
    ({ action, cmd, value }) => {
      const e2e = (window as unknown as { __SENTINEL_E2E__: Record<MockAction, (c: string, v?: unknown) => void> })
        .__SENTINEL_E2E__;
      e2e[action](cmd, value);
    },
    { action, cmd, value },
  );
}
