import "./main";
import { enableCopyButtons } from "./lib/copy";
import "./styles/pages.css";
import "./styles/docs.css";

// ------------------------------------------------------------------ "on this page"

function scrollSpy() {
  const links = new Map<string, HTMLAnchorElement>();
  for (const a of document.querySelectorAll<HTMLAnchorElement>(".docs-toc a")) links.set(a.hash.slice(1), a);
  if (!links.size) return;

  const headings = [...links.keys()].map((id) => document.getElementById(id)).filter((h): h is HTMLElement => !!h);
  const visible = new Set<string>();
  const observer = new IntersectionObserver(
    (entries) => {
      for (const e of entries) (e.isIntersecting ? visible.add(e.target.id) : visible.delete(e.target.id));
      const current = headings.find((h) => visible.has(h.id))?.id;
      if (!current) return;
      for (const [id, a] of links) a.classList.toggle("is-current", id === current);
    },
    { rootMargin: "-72px 0px -65% 0px" },
  );
  headings.forEach((h) => observer.observe(h));
}

// ------------------------------------------------------------------ diagrams

async function diagrams() {
  if (!document.body.hasAttribute("data-mermaid")) return;
  const { default: mermaid } = await import("mermaid");
  mermaid.initialize({
    startOnLoad: false,
    securityLevel: "strict",
    theme: "base",
    fontFamily: "Mona Sans Variable, sans-serif",
    themeVariables: {
      darkMode: false,
      background: "#ffffff",
      primaryColor: "#ffffff",
      primaryTextColor: "#1b1b1f",
      primaryBorderColor: "#1a5fd6",
      lineColor: "#5b616b",
      secondaryColor: "#f3f5f8",
      tertiaryColor: "#f3f5f8",
      clusterBkg: "#f3f5f8",
      clusterBorder: "#d5d9df",
      edgeLabelBackground: "#ffffff",
    },
  });
  await mermaid.run({ querySelector: "pre.mermaid" });
}

enableCopyButtons();
scrollSpy();
void diagrams();
