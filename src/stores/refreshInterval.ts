import { useSyncExternalStore } from "react";

export const REFRESH_OPTIONS = [1000, 2000, 5000] as const;
export const DEFAULT_INTERVAL_MS = 2000;
const STORAGE_KEY = "sentinelos.refreshIntervalMs";

export function parseInterval(raw: string | null): number {
  const value = Number(raw);
  return (REFRESH_OPTIONS as readonly number[]).includes(value) ? value : DEFAULT_INTERVAL_MS;
}

function readStored(): number {
  try {
    return parseInterval(window.localStorage.getItem(STORAGE_KEY));
  } catch {
    return DEFAULT_INTERVAL_MS;
  }
}

let current: number | null = null;
const listeners = new Set<() => void>();

export function getInterval(): number {
  current ??= readStored();
  return current;
}

/** One value for the whole app, so every page and hook sees a change at once. */
export function setInterval(value: number): void {
  const next = parseInterval(String(value));
  if (next === getInterval()) return;
  current = next;
  try {
    window.localStorage.setItem(STORAGE_KEY, String(next));
  } catch {
    // Storage can be unavailable; the choice then lasts for this session only.
  }
  listeners.forEach((l) => l());
}

export function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useRefreshInterval() {
  const intervalMs = useSyncExternalStore(subscribe, getInterval);
  return { intervalMs, setIntervalMs: setInterval };
}
