import type { ReactNode } from "react";

function severityVar(percent: number): string {
  if (percent >= 95) return "var(--sev-critical)";
  if (percent >= 85) return "var(--sev-high)";
  return "var(--signal)";
}

interface MetricRowProps {
  label: string;
  percent?: number | null;
  value: ReactNode;
  note: string;
}

export function MetricRow({ label, percent, value, note }: MetricRowProps) {
  const pending = percent == null;

  return (
    <div className="telemetry-row">
      <span className="telemetry-label">{label}</span>
      <span className={pending ? "telemetry-track is-pending" : "telemetry-track"}>
        {!pending && (
          <span
            className="telemetry-fill"
            style={{ width: `${Math.min(100, Math.max(0, percent))}%`, background: severityVar(percent) }}
          />
        )}
      </span>
      <span className="telemetry-value">{value}</span>
      <span className="telemetry-note">{note}</span>
    </div>
  );
}
