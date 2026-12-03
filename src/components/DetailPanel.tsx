import { useEffect, useRef, type ReactNode } from "react";

interface DetailPanelProps {
  label: string;
  onClose: () => void;
  wide?: boolean;
  children: ReactNode;
}

/** Side panel for one selected item. Escape or the Close button dismisses it. */
export function DetailPanel({ label, onClose, wide, children }: DetailPanelProps) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const panelRef = useRef<HTMLElement>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape" || e.defaultPrevented) return;
      // Escape inside a search box clears it; it should not also close the panel.
      if (e.target instanceof HTMLInputElement && e.target.type === "search" && e.target.value !== "") return;
      onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Focus stays on the row that opened the panel, so arrow keys keep moving
  // through the table; Tab moves on into the panel. If focus is inside the
  // panel when it closes, hand it back to where it came from.
  useEffect(() => {
    const panel = panelRef.current;
    let opener = document.activeElement instanceof HTMLElement ? document.activeElement : null;
    // Arrow keys change the selection while the panel stays open; remember
    // the latest row, not the first one.
    const track = (e: FocusEvent) => {
      if (e.target instanceof HTMLElement && !panel?.contains(e.target)) opener = e.target;
    };
    document.addEventListener("focusin", track);
    return () => {
      document.removeEventListener("focusin", track);
      const inside = panel?.contains(document.activeElement) || document.activeElement === document.body;
      if (inside && opener?.isConnected) opener.focus({ preventScroll: true });
    };
  }, []);

  return (
    <aside
      ref={panelRef}
      tabIndex={-1}
      className={wide ? "pm-detail ev-detail" : "pm-detail"}
      aria-label={label}
    >
      <button type="button" className="detail-close" onClick={onClose} aria-label={`Close ${label.toLowerCase()}`}>
        Close
      </button>
      {children}
    </aside>
  );
}
