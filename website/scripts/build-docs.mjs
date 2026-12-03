// Builds the documentation section of the site from the repository's own
// Markdown (docs/, plus SECURITY.md, CONTRIBUTING.md and CHANGELOG.md), so the
// guides have one source of truth: edit docs/, rebuild the site.
//
// Output (both git-ignored):
//   website/docs/<slug>.html          one page per guide, built by Vite
//   website/src/generated/search.json the client-side search index
//
// Usage: node scripts/build-docs.mjs   (SITE_BASE=/sub-path/ to change the base)

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import GithubSlugger from "github-slugger";
import { Marked, Renderer } from "marked";

const here = path.dirname(fileURLToPath(import.meta.url));
const site = path.resolve(here, "..");
const repo = path.resolve(site, "..");
const config = JSON.parse(fs.readFileSync(path.join(site, "site.config.json"), "utf8"));
const BASE = process.env.SITE_BASE ?? "/";
const GH = `https://github.com/${config.github.owner}/${config.github.repo}`;

/** The guide sections, in sidebar order. `file` is relative to the repo root. */
const NAV = [
  {
    section: "Get started",
    pages: [
      { file: "docs/README.md", slug: "index", title: "Overview" },
      { file: "docs/user-guide/installation.md", slug: "installation" },
      { file: "docs/user-guide/using-sentinelos.md", slug: "using-sentinelos" },
      { file: "docs/faq.md", slug: "faq" },
    ],
  },
  {
    section: "Security & privacy",
    pages: [
      { file: "docs/security/security-model.md", slug: "security-model" },
      { file: "docs/security/detection-rules.md", slug: "detection-rules" },
      { file: "SECURITY.md", slug: "reporting-vulnerabilities", title: "Reporting a vulnerability" },
    ],
  },
  {
    section: "Developers",
    pages: [
      { file: "docs/development/setup.md", slug: "development-setup" },
      { file: "docs/development/project-structure.md", slug: "project-structure" },
      { file: "docs/architecture/overview.md", slug: "architecture" },
      { file: "docs/architecture/ipc-reference.md", slug: "ipc-reference" },
      { file: "docs/development/adding-a-feature.md", slug: "adding-a-feature" },
      { file: "docs/testing/testing-guide.md", slug: "testing" },
      { file: "docs/development/build-and-deploy.md", slug: "build-and-deploy" },
      { file: "docs/development/git-workflow.md", slug: "git-workflow" },
      { file: "CONTRIBUTING.md", slug: "contributing", title: "Contributing" },
    ],
  },
  {
    section: "Help",
    pages: [
      { file: "docs/troubleshooting.md", slug: "troubleshooting" },
      { file: "docs/roadmap.md", slug: "roadmap" },
      { file: "CHANGELOG.md", slug: "changelog", title: "Changelog" },
    ],
  },
];

const pages = NAV.flatMap((s) => s.pages.map((p) => ({ ...p, section: s.section })));
const byFile = new Map(pages.map((p) => [p.file, p]));
const pageUrl = (slug) => `${BASE}docs/${slug}.html`;

const escapeHtml = (s) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
const stripTags = (s) => s.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&#39;/g, "'");

/** Straight quotes to curly ones: opening after a space or bracket, closing otherwise. */
function smartQuotes(s) {
  return s
    .replace(/(^|[\s([{])"/g, "$1“")
    .replace(/"/g, "”")
    .replace(/(^|[\s([{])'/g, "$1‘")
    .replace(/'/g, "’");
}

/** Turn a link in `fromFile` into a site page, a GitHub link, or leave it. */
function rewriteHref(href, fromFile) {
  if (!href || /^[a-z]+:/i.test(href) || href.startsWith("//")) return { href, external: /^https?:/i.test(href) };
  if (href.startsWith("#")) return { href };
  const [rawPath, hash] = href.split("#");
  const target = path.posix.normalize(path.posix.join(path.posix.dirname(fromFile), decodeURI(rawPath)));
  const page = byFile.get(target);
  if (page) return { href: pageUrl(page.slug) + (hash ? `#${hash}` : "") };
  // Anything else in the repository (code, config, README) lives on GitHub.
  const kind = target.endsWith("/") || !path.posix.extname(target) ? "tree" : "blob";
  return { href: `${GH}/${kind}/${config.github.branch}/${target}${hash ? `#${hash}` : ""}`, external: true };
}

function render(page) {
  const source = fs.readFileSync(path.join(repo, page.file), "utf8");
  const slugger = new GithubSlugger();
  const headings = [];
  let title = page.title ?? null;
  let firstParagraph = null;

  const marked = new Marked({ gfm: true });
  // Typographic quotes in prose (never inside code), to match the site.
  marked.use({
    walkTokens(token) {
      if (token.type === "text" && !token.tokens) token.text = smartQuotes(token.text);
    },
  });
  marked.use({
    renderer: {
      heading({ tokens, depth }) {
        const html = this.parser.parseInline(tokens);
        const text = stripTags(html);
        const id = slugger.slug(text);
        if (depth === 1) {
          title ??= text;
          return `<h1 id="${id}">${html}</h1>\n`;
        }
        if (depth <= 3) headings.push({ depth, text, id });
        return `<h${depth} id="${id}"><a class="anchor" href="#${id}" aria-label="Link to this section">#</a>${html}</h${depth}>\n`;
      },
      paragraph({ tokens }) {
        const html = this.parser.parseInline(tokens);
        firstParagraph ??= stripTags(html);
        return `<p>${html}</p>\n`;
      },
      link({ href, title: linkTitle, tokens }) {
        const text = this.parser.parseInline(tokens);
        const out = rewriteHref(href, page.file);
        const attrs = out.external ? ' target="_blank" rel="noopener noreferrer"' : "";
        const t = linkTitle ? ` title="${escapeHtml(linkTitle)}"` : "";
        return `<a href="${escapeHtml(out.href)}"${t}${attrs}>${text}</a>`;
      },
      code({ text, lang }) {
        if (lang === "mermaid") return `<pre class="mermaid">${escapeHtml(text)}</pre>\n`;
        const label = lang ? `<span class="code-lang">${escapeHtml(lang)}</span>` : "";
        return `<div class="code-block">${label}<button type="button" class="code-copy" aria-label="Copy code">Copy</button><pre><code${lang ? ` class="language-${escapeHtml(lang)}"` : ""}>${escapeHtml(text)}</code></pre></div>\n`;
      },
      table(token) {
        // Let the default renderer build the table, then make it scroll on narrow screens.
        const html = Renderer.prototype.table.call(this, token);
        return `<div class="table-wrap">${html}</div>\n`;
      },
    },
  });

  const body = marked.parse(source);
  title ??= page.slug;
  return {
    ...page,
    title,
    body,
    headings,
    description: (firstParagraph ?? config.description).slice(0, 180),
    text: stripTags(body).replace(/\s+/g, " ").trim(),
    hasMermaid: body.includes('class="mermaid"'),
  };
}

function sidebar(current) {
  return NAV.map(
    (s) => `
          <div class="docs-nav-group">
            <h2 class="docs-nav-title">${escapeHtml(s.section)}</h2>
            <ul class="pane-list">
              ${s.pages
                .map((p) => {
                  const r = rendered.get(p.slug);
                  const on = p.slug === current.slug;
                  return `<li><a href="${pageUrl(p.slug)}"${on ? ' aria-current="page"' : ""}><span>${escapeHtml(r.title)}</span></a></li>`;
                })
                .join("\n              ")}
            </ul>
          </div>`,
  ).join("");
}

function toc(page) {
  if (page.headings.length < 2) return "";
  return `
      <nav class="docs-toc" aria-label="On this page">
        <h2 class="docs-toc-title">On this page</h2>
        <ul>
          ${page.headings
            .map((h) => `<li class="toc-${h.depth}"><a href="#${h.id}">${escapeHtml(h.text)}</a></li>`)
            .join("\n          ")}
        </ul>
      </nav>`;
}

function pager(page) {
  const i = pages.findIndex((p) => p.slug === page.slug);
  const prev = pages[i - 1] && rendered.get(pages[i - 1].slug);
  const next = pages[i + 1] && rendered.get(pages[i + 1].slug);
  const link = (p, dir) =>
    p
      ? `<a class="pager-${dir}" href="${pageUrl(p.slug)}"><span>${dir === "prev" ? "Previous" : "Next"}</span><strong>${escapeHtml(p.title)}</strong></a>`
      : "<span></span>";
  return `<nav class="docs-pager" aria-label="Previous and next guide">${link(prev, "prev")}${link(next, "next")}</nav>`;
}

function template(page) {
  const editUrl = `${GH}/edit/${config.github.branch}/${page.file}`;
  return `<!doctype html>
<html lang="en">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <!-- include:head -->
    <title>${escapeHtml(page.title)} · SentinelOS Docs</title>
    <meta name="description" content="${escapeHtml(page.description)}" />
    <meta property="og:title" content="${escapeHtml(page.title)} · SentinelOS Docs" />
    <meta property="og:description" content="${escapeHtml(page.description)}" />
  </head>
  <body class="page-docs" data-page="docs"${page.hasMermaid ? " data-mermaid" : ""}>
    <div class="window">
      <!-- include:header -->
      <div class="shell">
        <nav id="pane" class="pane pane-docs" aria-label="Guides" data-nav>
          <ul class="pane-list">
            <li><a href="${BASE}"><!-- icon:house --><span>Home</span></a></li>
            <li><a href="${BASE}download.html"><!-- icon:download-simple --><span>Download</span></a></li>
          </ul>${sidebar(page)}
        </nav>
        <div class="content">
          <div class="docs-layout">
            <main id="main" class="docs-main">
              <p class="docs-crumb"><a href="${pageUrl("index")}">Guides</a><!-- icon:caret-right --><span>${escapeHtml(page.section)}</span></p>
              <article class="prose">
${page.body}
              </article>
              <p class="docs-edit"><a class="link-arrow" href="${editUrl}" target="_blank" rel="noopener noreferrer"><!-- icon:pencil-simple -->Edit this page on GitHub</a></p>
              ${pager(page)}
            </main>${toc(page)}
          </div>
          <!-- include:footer -->
        </div>
      </div>
    </div>
    <!-- include:search -->
    <script type="module" src="/src/docs.ts"></script>
  </body>
</html>
`;
}

// ---------------------------------------------------------------- build

const missing = pages.filter((p) => !fs.existsSync(path.join(repo, p.file)));
if (missing.length) {
  console.error(`build-docs: missing sources:\n  ${missing.map((p) => p.file).join("\n  ")}`);
  process.exit(1);
}

const rendered = new Map(pages.map((p) => [p.slug, render(p)]));

const outDir = path.join(site, "docs");
fs.rmSync(outDir, { recursive: true, force: true });
fs.mkdirSync(outDir, { recursive: true });
for (const page of rendered.values()) {
  fs.writeFileSync(path.join(outDir, `${page.slug}.html`), template(page));
}

const genDir = path.join(site, "src", "generated");
fs.mkdirSync(genDir, { recursive: true });
const index = [...rendered.values()].map((p) => ({
  title: p.title,
  section: p.section,
  url: pageUrl(p.slug),
  headings: p.headings.map((h) => ({ text: h.text, id: h.id })),
  text: p.text.slice(0, 4000),
}));
fs.writeFileSync(path.join(genDir, "search.json"), JSON.stringify(index));
fs.writeFileSync(
  path.join(genDir, "nav.json"),
  JSON.stringify(NAV.map((s) => ({ section: s.section, pages: s.pages.map((p) => ({ title: rendered.get(p.slug).title, url: pageUrl(p.slug) })) }))),
);

// Every internal link must reach a page that exists, and a heading on it.
const ids = new Map(
  [...rendered.values()].map((p) => [pageUrl(p.slug), new Set([...p.body.matchAll(/ id="([^"]+)"/g)].map((m) => m[1]))]),
);
const broken = [];
for (const p of rendered.values()) {
  for (const [, href] of p.body.matchAll(/<a href="([^"]+)"/g)) {
    if (/^https?:/.test(href)) continue;
    const [url, hash] = href.startsWith("#") ? [pageUrl(p.slug), href.slice(1)] : href.split("#");
    const targets = ids.get(url);
    if (!targets) broken.push(`${p.file}: ${href} (no such page)`);
    else if (hash && !targets.has(hash)) broken.push(`${p.file}: ${href} (no heading #${hash})`);
  }
}
if (broken.length) {
  console.error(`build-docs: ${broken.length} broken link(s):\n  ${broken.join("\n  ")}`);
  process.exit(1);
}

console.log(`build-docs: ${rendered.size} guides → website/docs/, search index ${(JSON.stringify(index).length / 1024).toFixed(0)} KB`);
