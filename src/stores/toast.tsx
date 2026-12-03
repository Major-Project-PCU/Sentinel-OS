import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";

export type ToastTone = "info" | "success" | "error";

export interface ToastInput {
  message: string;
  tone?: ToastTone;
  /** One optional action, such as Undo or View. Running it closes the toast. */
  action?: { label: string; run: () => void };
}

interface Toast extends Required<Pick<ToastInput, "message" | "tone">> {
  id: number;
  action?: ToastInput["action"];
}

const MAX_VISIBLE = 3;
const DURATION_MS: Record<ToastTone, number> = { info: 5000, success: 5000, error: 9000 };

const ToastContext = createContext<((toast: ToastInput) => void) | null>(null);

/**
 * Brief confirmations for actions ("marked reviewed", "scan finished").
 * Announced politely to screen readers (errors assertively), paused while
 * hovered or focused so there is time to reach an action like Undo.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const nextId = useRef(1);

  const dismiss = useCallback((id: number) => setToasts((all) => all.filter((t) => t.id !== id)), []);

  const show = useCallback((input: ToastInput) => {
    const toast: Toast = { id: nextId.current++, message: input.message, tone: input.tone ?? "info", action: input.action };
    setToasts((all) => [...all, toast].slice(-MAX_VISIBLE));
  }, []);

  const value = useMemo(() => show, [show]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div className="toasts" role="region" aria-label="Notifications">
        {toasts.map((t) => (
          <ToastItem key={t.id} toast={t} onDismiss={() => dismiss(t.id)} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const [paused, setPaused] = useState(false);
  const onDismissRef = useRef(onDismiss);
  onDismissRef.current = onDismiss;

  useEffect(() => {
    if (paused) return;
    const id = window.setTimeout(() => onDismissRef.current(), DURATION_MS[toast.tone]);
    return () => window.clearTimeout(id);
  }, [paused, toast.tone]);

  return (
    <div
      className={`toast toast-${toast.tone}`}
      role={toast.tone === "error" ? "alert" : "status"}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <span className="toast-mark" aria-hidden />
      <span className="toast-message">{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            toast.action!.run();
            onDismiss();
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button type="button" className="toast-close" onClick={onDismiss} aria-label="Dismiss notification">
        ×
      </button>
    </div>
  );
}

export function useToast() {
  const show = useContext(ToastContext);
  if (!show) throw new Error("useToast must be used inside <ToastProvider>");
  return show;
}
