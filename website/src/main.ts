// Shared by every page: the typeface, base styles, the navigation pane and
// guide search in the title bar.
import "@fontsource-variable/mona-sans/wdth.css";
import "./styles/base.css";
import { setupSearch } from "./lib/search";

/** True unless the visitor asked the OS for reduced motion. */
export const motionOK = () => !window.matchMedia("(prefers-reduced-motion: reduce)").matches;

/** Below 960px the pane is a drawer opened from the title bar. */
function paneDrawer() {
  const toggle = document.querySelector<HTMLButtonElement>("[data-pane-toggle]");
  const pane = document.getElementById("pane");
  if (!toggle || !pane) return;

  const set = (open: boolean) => {
    toggle.setAttribute("aria-expanded", String(open));
    pane.classList.toggle("is-open", open);
    document.body.classList.toggle("pane-open", open);
  };
  toggle.addEventListener("click", () => set(toggle.getAttribute("aria-expanded") !== "true"));
  pane.addEventListener("click", (e) => {
    if ((e.target as HTMLElement).closest("a")) set(false);
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && pane.classList.contains("is-open")) {
      set(false);
      toggle.focus();
    }
  });
  // A click on the dimmed page beside the drawer closes it.
  document.addEventListener("click", (e) => {
    if (!pane.classList.contains("is-open")) return;
    const t = e.target as HTMLElement;
    if (!t.closest("#pane") && !t.closest("[data-pane-toggle]")) set(false);
  });
  window.matchMedia("(min-width: 960px)").addEventListener("change", (e) => e.matches && set(false));
}

/** Marks the pane item for the current page (the home page marks by scroll). */
function currentNav() {
  const page = document.body.dataset.page;
  if (!page || page === "home") return;
  document.querySelector(`[data-nav-link="${page}"]`)?.setAttribute("aria-current", "page");
}

paneDrawer();
currentNav();
setupSearch();
