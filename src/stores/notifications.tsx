import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import type { Severity } from "../services/securityApi";
import { collectNotices, parseNoticeLevel, type Notice, type NoticeLevel } from "../utils/notifications";
import { useSecurity } from "./security";

const LEVEL_KEY = "sentinelos.noticeLevel";
const HISTORY_LIMIT = 30;
const TOAST_MS = 9000;
const MAX_TOASTS = 3;

interface NotificationFeed {
  /** Shown as pop-ups for a few seconds. */
  toasts: Notice[];
  /** Everything since the app opened, newest first. */
  history: Notice[];
  unread: number;
  level: NoticeLevel;
  setLevel: (level: NoticeLevel) => void;
  dismissToast: (id: string) => void;
  markAllRead: () => void;
  clear: () => void;
}

const NotificationContext = createContext<NotificationFeed | null>(null);

function readLevel(): NoticeLevel {
  try {
    return parseNoticeLevel(window.localStorage.getItem(LEVEL_KEY));
  } catch {
    return "high";
  }
}

/**
 * Turns new, serious security events into pop-ups and a history list. It reads
 * the same feed as the rest of the app and makes no requests of its own.
 */
export function NotificationProvider({ children }: { children: ReactNode }) {
  const { events } = useSecurity();
  const [level, setLevelState] = useState<NoticeLevel>(readLevel);
  const [toasts, setToasts] = useState<Notice[]>([]);
  const [history, setHistory] = useState<Notice[]>([]);
  const [unread, setUnread] = useState(0);

  const seen = useRef(new Map<string, Severity>());
  const firstLoad = useRef(true);
  const levelRef = useRef(level);
  levelRef.current = level;

  useEffect(() => {
    if (!events) return;
    const fresh = collectNotices(events, seen.current, levelRef.current, firstLoad.current, Date.now());
    firstLoad.current = false;
    if (fresh.length === 0) return;
    setToasts((t) => [...fresh, ...t].slice(0, MAX_TOASTS));
    setHistory((h) => [...fresh, ...h].slice(0, HISTORY_LIMIT));
    setUnread((n) => n + fresh.length);
  }, [events]);

  // Each pop-up removes itself, whatever else happens on screen.
  useEffect(() => {
    if (toasts.length === 0) return;
    const timer = window.setTimeout(() => setToasts((t) => t.slice(0, -1)), TOAST_MS);
    return () => window.clearTimeout(timer);
  }, [toasts]);

  const setLevel = useCallback((next: NoticeLevel) => {
    setLevelState(next);
    try {
      window.localStorage.setItem(LEVEL_KEY, next);
    } catch {
      // The choice then lasts for this session only.
    }
  }, []);

  const value = useMemo<NotificationFeed>(
    () => ({
      toasts,
      history,
      unread,
      level,
      setLevel,
      dismissToast: (id) => setToasts((t) => t.filter((n) => n.id !== id)),
      markAllRead: () => setUnread(0),
      clear: () => {
        setHistory([]);
        setToasts([]);
        setUnread(0);
      },
    }),
    [toasts, history, unread, level, setLevel],
  );

  return <NotificationContext.Provider value={value}>{children}</NotificationContext.Provider>;
}

export function useNotifications(): NotificationFeed {
  const feed = useContext(NotificationContext);
  if (!feed) throw new Error("useNotifications must be used inside <NotificationProvider>");
  return feed;
}
