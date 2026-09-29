import { getSecurityEvents, getSecurityScore } from "../services/securityApi";
import { usePolling } from "./usePolling";

const SECURITY_REFRESH_MS = 5000;

export function useSecurityEvents() {
  const { data, error, refresh } = usePolling(getSecurityEvents, SECURITY_REFRESH_MS);
  return { events: data, error, refresh };
}

export function useSecurityScore() {
  const { data, error, refresh } = usePolling(getSecurityScore, SECURITY_REFRESH_MS);
  return { score: data, error, refresh };
}
