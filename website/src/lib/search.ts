// Guide search, opened from the title bar on every page (Ctrl+K or /).
// The index is built from docs/ by scripts/build-docs.mjs and loaded lazily.

interface SearchEntry {
  title: string;
  section: string;
  url: string;
  headings: { text: string; id: string }[];
  text: string;
}

interface Hit {
  entry: SearchEntry;
  heading: { text: string; id: string } | null;
  score: number;
  snippet: string;
}

// ------------------------------------------------------------------ search

let index: SearchEntry[] | null = null;
async function loadIndex(): Promise<SearchEntry[]> {
  index ??= (await import("../generated/search.json")).default as SearchEntry[];
  return index;
}

/** Simple, predictable ranking: title beats heading beats body text. */
export function search(entries: SearchEntry[], raw: string): Hit[] {
  const terms = raw.toLowerCase().split(/\s+/).filter((t) => t.length > 1);
  if (!terms.length) return [];
  const hits: Hit[] = [];

  for (const entry of entries) {
    const title = entry.title.toLowerCase();
    const body = entry.text.toLowerCase();
    let score = 0;
    let heading: Hit["heading"] = null;
    let bestHeading = 0;

    for (const h of entry.headings) {
      const ht = h.text.toLowerCase();
      const matched = terms.filter((t) => ht.includes(t)).length;
      if (matched > bestHeading) {
        bestHeading = matched;
        heading = h;
      }
    }

    let allFound = true;
    for (const t of terms) {
      const inTitle = title.includes(t);
      const inBody = body.includes(t);
      if (!inTitle && !inBody && !entry.headings.some((h) => h.text.toLowerCase().includes(t))) allFound = false;
      if (inTitle) score += 10;
      if (inBody) score += 1 + Math.min(4, body.split(t).length - 1) * 0.5;
    }
    if (!allFound) continue;
    score += bestHeading * 6;

    const at = body.indexOf(terms[0]);
    const start = Math.max(0, at - 50);
    const snippet = at >= 0 ? `${start > 0 ? "…" : ""}${entry.text.slice(start, start + 140).trim()}…` : "";
    hits.push({ entry, heading: bestHeading ? heading : null, score, snippet });
  }
  return hits.sort((a, b) => b.score - a.score).slice(0, 8);
}

export function setupSearch() {
  const dialog = document.querySelector<HTMLDialogElement>("[data-search]");
  const input = document.querySelector<HTMLInputElement>("[data-search-input]");
  const list = document.querySelector<HTMLUListElement>("[data-search-results]");
  const empty = document.querySelector<HTMLElement>("[data-search-empty]");
  if (!dialog || !input || !list || !empty) return;

  let active = 0;

  const open = () => {
    if (dialog.open) return;
    dialog.showModal();
    input.select();
    void loadIndex();
  };

  const highlight = (i: number) => {
    const items = [...list.querySelectorAll<HTMLAnchorElement>("a")];
    if (!items.length) return;
    active = (i + items.length) % items.length;
    items.forEach((a, n) => a.setAttribute("aria-selected", String(n === active)));
    items[active].scrollIntoView({ block: "nearest" });
  };

  const render = async () => {
    const hits = search(await loadIndex(), input.value);
    list.replaceChildren(
      ...hits.map((h) => {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.href = h.heading ? `${h.entry.url}#${h.heading.id}` : h.entry.url;
        a.setAttribute("role", "option");
        const title = document.createElement("span");
        title.className = "search-hit-title";
        title.textContent = h.heading ? `${h.entry.title} › ${h.heading.text}` : h.entry.title;
        const meta = document.createElement("span");
        meta.className = "search-hit-section";
        meta.textContent = h.entry.section;
        const snip = document.createElement("span");
        snip.className = "search-hit-snippet";
        snip.textContent = h.snippet;
        a.append(title, meta, snip);
        li.append(a);
        return li;
      }),
    );
    empty.hidden = !(input.value.trim().length > 1 && hits.length === 0);
    highlight(0);
  };

  input.addEventListener("input", () => void render());
  input.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      // A search box would spend the first Escape clearing itself; close instead.
      e.preventDefault();
      dialog.close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      highlight(active + 1);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      highlight(active - 1);
    } else if (e.key === "Enter") {
      const target = list.querySelectorAll<HTMLAnchorElement>("a")[active];
      if (target) {
        e.preventDefault();
        dialog.close();
        window.location.href = target.href;
      }
    }
  });
  // Clicking the dark backdrop closes the dialog.
  dialog.addEventListener("click", (e) => {
    if (e.target === dialog) dialog.close();
  });
  list.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("a")) dialog.close();
  });

  for (const trigger of document.querySelectorAll("[data-open-search]")) trigger.addEventListener("click", open);
  document.addEventListener("keydown", (e) => {
    const typing = (e.target as HTMLElement).closest("input, textarea, [contenteditable='true']");
    if (((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") || (e.key === "/" && !typing)) {
      e.preventDefault();
      open();
    }
  });
}

