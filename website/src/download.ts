import "./main";
import { formatDate, formatSize, latestRelease, NO_RELEASE, RELEASES_URL, type ReleaseInfo } from "./lib/releases";
import { enableCopyButtons } from "./lib/copy";
import "./styles/pages.css";

const card = document.querySelector<HTMLElement>("[data-release]");

/** Builds DOM from trusted strings only; release data is set as text. */
function el<K extends keyof HTMLElementTagNameMap>(tag: K, attrs: Record<string, string> = {}, ...children: (Node | string)[]) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) node.setAttribute(k, v);
  node.append(...children);
  return node;
}

/** The app mark, reused from the page so the card keeps it when re-rendered. */
const mark = card?.querySelector(".release-icon")?.cloneNode(true) as HTMLElement | undefined;

function head(title: string, ...detail: (Node | string)[]) {
  return el(
    "div",
    { class: "release-head" },
    mark ? (mark.cloneNode(true) as HTMLElement) : "",
    el("div", { class: "release-text" }, el("h2", { class: "release-title" }, title), ...detail),
  );
}

function renderRelease(release: ReleaseInfo) {
  const [primary] = release.assets;
  const label = primary.kind === "exe" ? "Download installer (.exe)" : "Download installer (.msi)";

  const meta = el(
    "p",
    { class: "release-meta" },
    el("span", { class: "num" }, `Version ${release.version}`),
    release.prerelease ? el("span", { class: "sev sev-medium" }, "Pre-release") : "",
    el("span", {}, `Published ${formatDate(release.publishedAt)}`),
  );

  const main = el(
    "a",
    { class: "btn btn-primary btn-lg dl-primary", href: primary.url, "data-asset": primary.kind },
    el("span", {}, label, el("span", { class: "btn-sub" }, `${primary.name}, ${formatSize(primary.size)}`)),
  );

  const list = el("ul", { class: "dl-assets" });
  for (const a of release.assets) {
    const row = el(
      "li",
      {},
      el(
        "div",
        { class: "dl-asset-head" },
        el("a", { href: a.url }, a.name),
        el("span", { class: "dl-asset-size num" }, formatSize(a.size)),
      ),
    );
    if (a.sha256) {
      row.append(
        el(
          "div",
          { class: "dl-sha" },
          el("span", { class: "dl-sha-label" }, "SHA-256"),
          el("code", { class: "dl-sha-value" }, a.sha256),
          el("button", { type: "button", class: "code-copy", "data-copy": a.sha256, "aria-label": `Copy SHA-256 of ${a.name}` }, "Copy"),
        ),
      );
    }
    list.append(row);
  }

  card!.replaceChildren(
    head("SentinelOS for Windows", meta),
    el("div", { class: "release-actions" }, main),
    el(
      "div",
      { class: "release-files" },
      el("h3", { class: "release-sub" }, "All files"),
      list,
      el(
        "p",
        { class: "release-foot" },
        el("a", { href: release.pageUrl, target: "_blank", rel: "noopener noreferrer" }, "Release notes"),
        el("a", { href: RELEASES_URL, target: "_blank", rel: "noopener noreferrer" }, "All releases"),
      ),
    ),
  );
}

function renderNoRelease() {
  card!.replaceChildren(
    head(
      "The first release is on its way",
      el(
        "p",
        { class: "release-meta" },
        "No installer has been published yet. You can build SentinelOS from source today, or watch the repository on GitHub to hear when version 1 ships.",
      ),
    ),
    el(
      "div",
      { class: "release-actions" },
      el("a", { class: "btn btn-primary btn-lg", href: "#source-title" }, "Build from source"),
      el("a", { class: "btn btn-lg", href: RELEASES_URL, target: "_blank", rel: "noopener noreferrer" }, "Watch releases on GitHub"),
    ),
  );
  card!.dataset.state = "none";
}

function renderError() {
  card!.replaceChildren(
    head(
      "Couldn't reach GitHub",
      el(
        "p",
        { class: "release-meta" },
        "The latest release could not be loaded, possibly because of a network filter or GitHub's rate limit. Every installer is also listed on the releases page.",
      ),
    ),
    el(
      "div",
      { class: "release-actions" },
      el("a", { class: "btn btn-primary btn-lg", href: RELEASES_URL, target: "_blank", rel: "noopener noreferrer" }, "Open GitHub Releases"),
    ),
  );
  card!.dataset.state = "error";
}

async function load() {
  if (!card) return;
  try {
    const release = await latestRelease();
    if (release === NO_RELEASE) renderNoRelease();
    else {
      renderRelease(release);
      card.dataset.state = "ready";
    }
  } catch {
    renderError();
  }
}

enableCopyButtons();
void load();
