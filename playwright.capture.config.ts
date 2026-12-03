import { defineConfig } from "@playwright/test";
import base from "./playwright.config";

/** Regenerates website/public/screens from the real UI. `npm run site:screens` */
export default defineConfig({
  ...base,
  testMatch: "**/*.capture.ts",
  fullyParallel: false,
  reporter: [["list"]],
});
