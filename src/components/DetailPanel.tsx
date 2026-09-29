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

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !e.defaultPrevented) onCloseRef.current();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <aside className={wide ? "pm-detail ev-detail" : "pm-detail"} aria-label={label}>
      <button type="button" className="detail-close" onClick={onClose} aria-label={`Close ${label.toLowerCase()}`}>
        Close
      </button>
      {children}
    </aside>
  );
}
