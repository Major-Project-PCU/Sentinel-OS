import { useCallback, useEffect, useRef, useState } from "react";

function messageOf(err: unknown): string {
  if (err instanceof Error) return err.message;
  // Rust commands reject with { code, message }.
  if (typeof err === "object" && err !== null && "message" in err) {
    return String((err as { message: unknown }).message);
  }
  return String(err);
}

/**
 * Calls `fetcher` on an interval. Skips a tick while the previous call is still
 * running or the window is hidden, and refreshes as soon as it becomes visible.
 * A successful call clears an earlier error.
 */
export function usePolling<T>(fetcher: () => Promise<T>, intervalMs: number) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const fetcherRef = useRef(fetcher);
  const tickRef = useRef<() => Promise<void>>(async () => {});

  useEffect(() => {
    fetcherRef.current = fetcher;
  }, [fetcher]);

  useEffect(() => {
    let cancelled = false;
    let inFlight = false;

    const tick = async () => {
      if (inFlight || document.hidden) return;
      inFlight = true;
      try {
        const next = await fetcherRef.current();
        if (!cancelled) {
          setData(next);
          setError(null);
        }
      } catch (err) {
        if (!cancelled) setError(messageOf(err));
      } finally {
        inFlight = false;
      }
    };

    tickRef.current = tick;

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

  /** Fetch again now, for example after the user changes something. */
  const refresh = useCallback(() => tickRef.current(), []);

  return { data, error, refresh };
}
