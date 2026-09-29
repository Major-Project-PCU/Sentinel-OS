import { getSystemStats } from "../services/systemApi";
import { useRefreshInterval } from "./useRefreshInterval";
import { usePolling } from "./usePolling";

export function useSystemStats() {
  const { intervalMs } = useRefreshInterval();
  const { data, error } = usePolling(getSystemStats, intervalMs);
  return { stats: data, error };
}
