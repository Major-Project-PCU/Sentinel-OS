import { useEffect, type RefObject } from "react";

/** Ctrl+F or "/" moves focus to the page's search box. */
export function useSearchShortcut(ref: RefObject<HTMLInputElement | null>) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target instanceof Element ? e.target : null;
      const typing = target?.closest("input, textarea, select, [contenteditable='true']") ?? null;
      const ctrlF = (e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "f";
      if (ctrlF || (e.key === "/" && !typing)) {
        e.preventDefault();
        ref.current?.focus();
        ref.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [ref]);
}
