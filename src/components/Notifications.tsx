import { useEffect, useRef, useState } from "react";
import type { Navigate } from "../features/modules/navigation";
import { useNotifications } from "../stores/notifications";
import { severityLabel } from "../utils/securityEvents";
import { Icon } from "./icons";

function timeText(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

/** Pop-ups for new serious events. They go away on their own. */
export function Toasts({ onNavigate }: { onNavigate: Navigate }) {
  const { toasts, dismissToast } = useNotifications();
  if (toasts.length === 0) return null;
  return (
    <div className="toasts" role="region" aria-label="New security events" aria-live="polite">
      {toasts.map((n) => (
        <div key={n.id} className={`toast toast-${n.severity}`}>
          <button
            type="button"
            className="toast-body"
            onClick={() => {
              dismissToast(n.id);
              onNavigate("security-events", { eventId: n.eventId });
            }}
          >
            <span className={`toast-sev sev-text-${n.severity}`}>{severityLabel(n.severity)}</span>
            <span className="toast-title">{n.title}</span>
          </button>
          <button type="button" className="toast-close" aria-label="Dismiss" onClick={() => dismissToast(n.id)}>
            ×
          </button>
        </div>
      ))}
    </div>
  );
}

/** The bell in the top strip, with the list of everything since launch. */
export function NotificationBell({ onNavigate }: { onNavigate: Navigate }) {
  const { history, unread, markAllRead, clear, level } = useNotifications();
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  // Close on a click elsewhere or Escape.
  useEffect(() => {
    if (!open) return;
    const onDown = (e: MouseEvent) => {
      if (!root.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  function toggle() {
    setOpen((o) => !o);
    markAllRead();
  }

  return (
    <div className="bell" ref={root}>
      <button
        type="button"
        className="bell-button"
        aria-label={unread > 0 ? `Notifications, ${unread} new` : "Notifications"}
        aria-expanded={open}
        onClick={toggle}
      >
        <Icon name="bell" />
        {unread > 0 && <span className="bell-count">{unread > 9 ? "9+" : unread}</span>}
      </button>

      {open && (
        <div className="bell-menu" role="dialog" aria-label="Notifications">
          <div className="bell-head">
            <strong>Notifications</strong>
            {history.length > 0 && (
              <button type="button" className="text-link" onClick={clear}>
                Clear
              </button>
            )}
          </div>
          {history.length === 0 ? (
            <p className="bell-empty">
              {level === "off"
                ? "Notifications are off. Turn them on in Settings."
                : "Nothing new. You will be told here when a serious event appears."}
            </p>
          ) : (
            <ul>
              {history.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    className="bell-item"
                    onClick={() => {
                      setOpen(false);
                      onNavigate("security-events", { eventId: n.eventId });
                    }}
                  >
                    <span className={`toast-sev sev-text-${n.severity}`}>{severityLabel(n.severity)}</span>
                    <span className="toast-title">{n.title}</span>
                    <span className="bell-time">{timeText(n.timeMs)}</span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
