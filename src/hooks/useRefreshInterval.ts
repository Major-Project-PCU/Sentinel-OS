import { useCallback, useState } from "react";

export const REFRESH_OPTIONS = [1000, 2000, 5000] as const;
const DEFAULT_INTERVAL_MS = 2000;
const STORAGE_KEY = "sentinelos.refreshIntervalMs";

function readStored(): number {
  try {
    const value = Number(window.localStorage.getItem(STORAGE_KEY));
    return (REFRESH_OPTIONS as readonly number[]).includes(value) ? value : DEFAULT_INTERVAL_MS;
  } catch {
    return DEFAULT_INTERVAL_MS;
  }
}

export function useRefreshInterval() {
  const [intervalMs, setIntervalState] = useState<number>(readStored);

  const setIntervalMs = useCallback((value: number) => {
    setIntervalState(value);
    try {
      window.localStorage.setItem(STORAGE_KEY, String(value));
    } catch {
      // Storage can be unavailable; the choice then lasts for this session only.
    }
  }, []);

  return { intervalMs, setIntervalMs };
}
