import type { Severity } from "../services/securityApi";
import { severityLabel } from "../utils/securityEvents";

/** Colour plus a text label, so severity never relies on colour alone. */
export function SeverityTag({ severity }: { severity: Severity }) {
  return <span className={`sev sev-${severity}`}>{severityLabel(severity)}</span>;
}
