import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { motionOK } from "./main";
import { latestRelease, NO_RELEASE } from "./lib/releases";
import "./styles/home.css";

gsap.registerPlugin(ScrollTrigger);

// ------------------------------------------------------------------ setting rows
// Rows are <details>, so they open and close without JavaScript. With it, the
// row grows to its new height instead of jumping.
function expandableRows() {
  for (const row of document.querySelectorAll<HTMLDetailsElement>("[data-xrow]")) {
    const summary = row.querySelector("summary");
    if (!summary) continue;
    let anim: Animation | null = null;

    summary.addEventListener("click", (e) => {
      if (!motionOK()) return;
      e.preventDefault();
      anim?.cancel();
      const from = row.offsetHeight;
      const opening = !row.open;
      if (opening) row.open = true;
      const to = opening ? row.scrollHeight : summary.offsetHeight + 2;
      row.style.overflow = "hidden";
      anim = row.animate([{ height: `${from}px` }, { height: `${to}px` }], {
        duration: opening ? 260 : 200,
        easing: "cubic-bezier(0.16, 1, 0.3, 1)",
      });
      anim.onfinish = () => {
        if (!opening) row.open = false;
        row.style.overflow = "";
        anim = null;
      };
    });
  }
}

// ------------------------------------------------------------------ navigation pane
// The pane marks the section in view, and one highlight slides between items.
function paneSpy() {
  const list = document.querySelector<HTMLElement>("[data-pane-list]");
  const sections = [...document.querySelectorAll<HTMLElement>("[data-section]")];
  if (!list || !sections.length) return;

  const indicator = document.createElement("span");
  indicator.className = "pane-indicator";
  indicator.setAttribute("aria-hidden", "true");
  list.prepend(indicator);
  list.classList.add("has-indicator");

  const links = new Map<string, HTMLAnchorElement>();
  for (const a of list.querySelectorAll<HTMLAnchorElement>("a[data-nav-link]")) links.set(a.dataset.navLink!, a);

  let current = "";
  const mark = (id: string) => {
    if (id === current) return;
    current = id;
    for (const [key, a] of links) {
      if (key === id) a.setAttribute("aria-current", "location");
      else a.removeAttribute("aria-current");
    }
    const a = links.get(id);
    if (!a) return;
    const li = a.parentElement!;
    indicator.style.transform = `translateY(${li.offsetTop}px)`;
    indicator.style.opacity = "1";
  };

  const update = () => {
    // The last section whose top has passed a line a third of the way down.
    const line = window.innerHeight * 0.33;
    let id = sections[0].id;
    for (const s of sections) if (s.getBoundingClientRect().top <= line) id = s.id;
    mark(id);
  };
  update();
  window.addEventListener("scroll", update, { passive: true });
  window.addEventListener("resize", update);
}

// ------------------------------------------------------------------ motion
function heroEntrance() {
  const tl = gsap.timeline({ defaults: { ease: "expo.out" } });
  tl.from("[data-hero-title]", { y: 24, opacity: 0, filter: "blur(8px)", duration: 1.1, clearProps: "filter" }).from(
    "[data-hero-item]",
    { y: 14, opacity: 0, duration: 0.8, stagger: 0.07 },
    "-=0.8",
  );
}

/** The scale fills from 0 to 100 once, when it first comes into view. */
function ruler() {
  const segs = document.querySelectorAll("[data-ruler] .seg");
  if (!segs.length) return;
  gsap.from(segs, {
    scaleX: 0,
    duration: 0.6,
    ease: "power2.out",
    stagger: 0.12,
    scrollTrigger: { trigger: "[data-ruler]", start: "top 85%", once: true },
  });
}

/** The scan stations light up in order, as a scan would pass through them. */
function stations() {
  const items = [...document.querySelectorAll<HTMLElement>("[data-stations] .station")];
  if (!items.length) return;
  if (!motionOK()) {
    items.forEach((s) => s.classList.add("is-lit"));
    return;
  }
  ScrollTrigger.create({
    trigger: "[data-stations]",
    start: "top 75%",
    once: true,
    onEnter: () => items.forEach((s, i) => window.setTimeout(() => s.classList.add("is-lit"), 180 + i * 260)),
  });
}

// ------------------------------------------------------------------ release label
async function releaseLabel() {
  const label = document.querySelector<HTMLElement>("[data-release-label]");
  const action = document.querySelector<HTMLElement>("[data-release-action]");
  if (!label) return;
  try {
    const release = await latestRelease();
    if (release === NO_RELEASE) {
      label.textContent = "Build from source today";
    } else {
      if (action) action.textContent = "Download for Windows";
      label.textContent = `Version ${release.version}, Windows 10 and 11, 64-bit`;
    }
  } catch {
    // Keep the static label; the download page explains any problem.
  }
}

expandableRows();
paneSpy();
stations();
if (motionOK()) {
  heroEntrance();
  ruler();
}
void releaseLabel();
