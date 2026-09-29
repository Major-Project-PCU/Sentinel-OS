import { getAppInfo } from "../services/systemApi";
import { usePolling } from "./usePolling";

const NEVER_REFRESH_MS = 24 * 60 * 60 * 1000;

export function useAppInfo() {
  const { data, error } = usePolling(getAppInfo, NEVER_REFRESH_MS);
  return { appInfo: data, error };
}
