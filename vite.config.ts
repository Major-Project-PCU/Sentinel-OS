/// <reference types="vitest/config" />
import react from "@vitejs/plugin-react";
import process from "node:process";
import { defineConfig } from "vite";
const host = process.env.TAURI_DEV_HOST;

// https://vite.dev/config/
export default defineConfig(() => ({
  plugins: [react()],

  // System Monitor is lazy-loaded, so Vite would only discover Recharts on the
  // first visit and re-bundle mid-session (a slow load, sometimes a reload).
  optimizeDeps: {
    include: ["recharts"],
  },

  // Unit tests only; e2e/ is run by Playwright and WebdriverIO.
  test: {
    exclude: ["**/node_modules/**", "**/dist/**", "e2e/**"],
  },

  // Vite options tailored for Tauri development and only applied in `tauri dev` or `tauri build`
  //
  // 1. prevent Vite from obscuring rust errors
  clearScreen: false,
  // 2. tauri expects a fixed port, fail if that port is not available
  server: {
    port: 3000,
    strictPort: true,
    host: host || false,
    hmr: host
      ? {
          protocol: "ws",
          host,
          port: 3001,
        }
      : undefined,
    watch: {
      // 3. tell Vite to ignore watching `src-tauri`
      ignored: ["**/src-tauri/**"],
    },
  },
}));
