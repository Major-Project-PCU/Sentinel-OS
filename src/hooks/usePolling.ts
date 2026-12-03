import { useCallback, useEffect, useRef, useState } from "react";
import { errorMessage } from "../utils/errors";

/**
 * Calls `fetcher` on an interval. Skips a tick while the previous call is still
 * running or the window is hidden, and refreshes as soon as it becomes visible.
 * A successful call clears an earlier error. `refresh` fetches immediately.
 */
export function usePolling<T>(fetcher: () => Promise<T>, intervalMs: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  /** When the last successful fetch finished, in ms since the epoch. */
  const [updatedAt, setUpdatedAt] = useState<number | null>(null);
  const fetcherRef = useRef(fetcher);
  const tickRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  useEffect(() => {
    let cancelled = false;
    let inFlight: Promise<void> | null = null;

    const run = (): Promise<void> => {
      inFlight = (async () => {
        try {
          const next = await fetcherRef.current();
          if (!cancelled) {
            setData(next);
            setError(null);
            setUpdatedAt(Date.now());
          }
        } catch (err) {
          if (!cancelled) setError(errorMessage(err));
        } finally {
          inFlight = null;
        }
      })();
      return inFlight;
    };

    // Timer ticks skip while a call is running or the window is hidden.
    const tick = () => (inFlight || document.hidden ? Promise.resolve() : run());

    // An explicit refresh waits for any running call, then fetches again, so
    // `await refresh()` always ends with data newer than the request.
    const refreshNow = async () => {
      while (inFlight) await inFlight;
      await run();
    };

    tickRef.current = refreshNow;

    const onVisibility = () => {
      if (!document.hidden) void tick();
    };

    void tick();
    const id = window.setInterval(tick, intervalMs);
    document.addEventListener("visibilitychange", onVisibility);

    return () => {
      cancelled = true;
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [intervalMs]);

  // The fetcher can change (for example a new history range). Fetch at once
  // instead of showing the old result until the next tick.
  const firstFetcher = useRef(true);
  useEffect(() => {
    if (firstFetcher.current) {
      firstFetcher.current = false;
      return;
    }
    void tickRef.current();
  }, [fetcher]);

  const refresh = useCallback(() => tickRef.current(), []);

  return { data, error, refresh, updatedAt };
}
