import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { defineConfig, type Plugin } from "vite";

const root = path.dirname(fileURLToPath(import.meta.url));

/**
 * Where the site is served from. "/" for a domain of its own; "/Sentinal-OS/"
 * for GitHub Pages under the repository. Docs links honour it too.
 */
const base = process.env.SITE_BASE ?? "/";

const config = JSON.parse(fs.readFileSync(path.join(root, "site.config.json"), "utf8")) as {
  github: { owner: string; repo: string };
};
const githubUrl = `https://github.com/${config.github.owner}/${config.github.repo}`;

/** Every HTML page: the hand-written ones plus the generated docs pages. */
function pages(): Record<string, string> {
  const entries: Record<string, string> = {};
  for (const file of fs.globSync("**/*.html", { cwd: root, exclude: (f) => /node_modules|dist|partials/.test(f) })) {
    entries[file.replace(/\.html$/, "").replace(/[\\/]/g, "_")] = path.join(root, file);
  }
  return entries;
}

/**
 * `<!-- include:header -->` pulls in partials/header.html, so every page
 * (hand-written or generated) shares one header and footer. Then, anywhere in
 * the page, `%BASE%` becomes the base path, `%GITHUB%` the repository URL and
 * `%REPO%` the repository name.
 */
const iconDir = path.join(root, "node_modules", "@phosphor-icons", "core", "assets");

/**
 * `<!-- icon:shield-check -->` inlines a Phosphor icon (regular weight);
 * `<!-- icon:shield-check:fill -->` picks another weight. Inline SVG keeps the
 * strict CSP (no icon font, no external sprite) and inherits currentColor.
 */
export function icon(name: string, weight = "regular"): string {
  const file = weight === "regular" ? `${name}.svg` : `${name}-${weight}.svg`;
  const svg = fs.readFileSync(path.join(iconDir, weight, file), "utf8");
  return svg.replace("<svg ", `<svg class="ph" aria-hidden="true" focusable="false" `);
}

function partials(): Plugin {
  return {
    name: "sentinel-partials",
    transformIndexHtml: {
      order: "pre",
      handler(html) {
        return html
          .replace(/<!--\s*include:([a-z-]+)\s*-->/g, (_, name: string) =>
            fs.readFileSync(path.join(root, "partials", `${name}.html`), "utf8"),
          )
          .replace(/<!--\s*icon:([a-z0-9-]+)(?::([a-z]+))?\s*-->/g, (_, name: string, weight?: string) =>
            icon(name, weight),
          )
          .replaceAll("%BASE%", base)
          .replaceAll("%GITHUB%", githubUrl)
          .replaceAll("%REPO%", config.github.repo);
      },
    },
  };
}

export default defineConfig({
  base,
  plugins: [partials()],
  build: {
    rollupOptions: { input: pages() },
    // Mermaid's optional diagram engines are large, but they are split out and
    // fetched only by a docs page that contains that kind of diagram.
    chunkSizeWarningLimit: 1600,
  },
  server: { port: 4320, strictPort: true },
  preview: { port: 4321, strictPort: true },
});
