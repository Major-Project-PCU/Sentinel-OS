import { createContext, useContext, useMemo, type ReactNode } from "react";
import { usePolling } from "../hooks/usePolling";
import {
  getSecurityEvents,
  getSecurityScore,
  type PostureScore,
  type SecurityEvent,
} from "../services/securityApi";

const SECURITY_REFRESH_MS = 5000;

interface SecurityFeed {
  events: SecurityEvent[] | null;
  score: PostureScore | null;
  error: string | null;
  /** When the score was last read successfully. */
  updatedAt: number | null;
  /** Fetch events and score again now, for example after a status change. */
  refresh: () => Promise<void>;
}

const SecurityContext = createContext<SecurityFeed | null>(null);

/**
 * One poller for the whole app. The rail badge, Security Center and Security
 * Events page all read the same data, so a change shows everywhere at once.
 */
export function SecurityProvider({ children }: { children: ReactNode }) {
  const events = usePolling(getSecurityEvents, SECURITY_REFRESH_MS);
  const score = usePolling(getSecurityScore, SECURITY_REFRESH_MS);

  const refreshEvents = events.refresh;
  const refreshScore = score.refresh;

  const value = useMemo<SecurityFeed>(
    () => ({
      events: events.data,
      score: score.data,
      error: events.error ?? score.error,
      updatedAt: score.updatedAt,
      refresh: async () => {
        await Promise.all([refreshEvents(), refreshScore()]);
      },
    }),
    [events.data, events.error, score.data, score.error, score.updatedAt, refreshEvents, refreshScore],
  );

  return <SecurityContext.Provider value={value}>{children}</SecurityContext.Provider>;
}

export function useSecurity(): SecurityFeed {
  const feed = useContext(SecurityContext);
  if (!feed) throw new Error("useSecurity must be used inside <SecurityProvider>");
  return feed;
}
