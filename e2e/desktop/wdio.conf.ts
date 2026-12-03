import { spawn, spawnSync, type ChildProcess } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

/**
 * Desktop E2E: drives the real SentinelOS executable, with the real Rust
 * backend, through tauri-driver (Tauri's WebDriver server) and msedgedriver.
 *
 * Prerequisites (see e2e/README.md):
 *   - Rust toolchain:          https://rustup.rs
 *   - tauri-driver:            cargo install tauri-driver --locked
 *   - msedgedriver matching the installed WebView2 version, either on PATH or
 *     pointed to by MSEDGEDRIVER_PATH.
 *
 * Run with: npm run test:e2e:desktop
 */

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const application = path.join(root, "src-tauri", "target", "debug", "sentinel-os.exe");
const cargoBin = path.join(os.homedir(), ".cargo", "bin");
const tauriDriver = path.join(cargoBin, process.platform === "win32" ? "tauri-driver.exe" : "tauri-driver");

let driver: ChildProcess | undefined;
let exiting = false;

function fail(message: string): never {
  console.error(`\n[desktop e2e] ${message}\n`);
  process.exit(1);
}

export const config: WebdriverIO.Config = {
  runner: "local",
  specs: ["./specs/**/*.e2e.ts"],
  maxInstances: 1,
  hostname: "127.0.0.1",
  port: 4444,
  capabilities: [
    {
      // @ts-expect-error tauri-driver's own capability
      "tauri:options": { application },
    },
  ],
  logLevel: "warn",
  outputDir: path.join(root, "e2e", "desktop", ".logs"),
  framework: "mocha",
  reporters: ["spec"],
  mochaOpts: { ui: "bdd", timeout: 90_000 },
  waitforTimeout: 15_000,

  // Build a debug binary without bundling; it loads the production frontend.
  onPrepare: () => {
    if (!fs.existsSync(tauriDriver)) {
      fail(`tauri-driver not found at ${tauriDriver}. Install it with: cargo install tauri-driver --locked`);
    }
    if (process.env.SKIP_TAURI_BUILD !== "1") {
      const build = spawnSync("npx", ["tauri", "build", "--debug", "--no-bundle"], {
        cwd: root,
        stdio: "inherit",
        shell: true,
      });
      if (build.status !== 0) fail("tauri build failed; see the output above.");
    }
    if (!fs.existsSync(application)) fail(`Built app not found at ${application}.`);
  },

  beforeSession: () => {
    const args = process.env.MSEDGEDRIVER_PATH ? ["--native-driver", process.env.MSEDGEDRIVER_PATH] : [];
    driver = spawn(tauriDriver, args, { stdio: [null, process.stdout, process.stderr] });
    driver.on("exit", (code) => {
      if (!exiting) fail(`tauri-driver exited early with code ${code}.`);
    });
  },

  afterSession: () => {
    exiting = true;
    driver?.kill();
  },
};
