import type { Severity } from "../services/securityApi";
import { severityLabel } from "../utils/securityEvents";

/** Colour plus a text label, so severity never relies on colour alone. */
export function SeverityTag({ severity, compact }: { severity: Severity; compact?: boolean }) {
  return <span className={compact ? `sev sev-compact sev-${severity}` : `sev sev-${severity}`}>{severityLabel(severity)}</span>;
}
