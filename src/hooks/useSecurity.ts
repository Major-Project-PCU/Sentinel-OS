import { useSecurity } from "../stores/security";

export function useSecurityEvents() {
  const { events, error, refresh } = useSecurity();
  return { events, error, refresh };
}

export function useSecurityScore() {
  const { score, error, refresh } = useSecurity();
  return { score, error, refresh };
}
