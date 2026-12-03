import type { IconName } from "../../components/icons";

export type ModuleId =
  | "security-center"
  | "system-monitor"
  | "process-manager"
  | "network-monitor"
  | "threat-scanner"
  | "security-events"
  | "secure-files"
  | "sentinel-ai"
  | "terminal"
  | "settings";

export interface ModuleMeta {
  id: ModuleId;
  label: string;
  icon: IconName;
  tagline: string;
  description: string;
  phase?: string;
  /** For modules not built yet: what they will do, shown on the placeholder page. */
  highlights?: string[];
}

export const modules: ModuleMeta[] = [
  {
    id: "security-center",
    label: "Security Center",
    icon: "shield",
    tagline: "Overall posture and system health.",
    description: "",
  },
  {
    id: "system-monitor",
    label: "System Monitor",
    icon: "pulse",
    tagline: "CPU, memory, disk and uptime, tracked over time.",
    description:
      "CPU, memory and disk over time, with history kept on this machine.",
  },
  {
    id: "process-manager",
    label: "Process Manager",
    icon: "stack",
    tagline: "Every running process and what it's doing.",
    description:
      "Every running process with its resource use, owner and path, searchable and sortable.",
  },
  {
    id: "network-monitor",
    label: "Network Monitor",
    icon: "nodes",
    tagline: "Active connections, by address and process.",
    description:
      "Every open network connection with its address, port, protocol, state and owning process.",
  },
  {
    id: "threat-scanner",
    label: "Threat Scanner",
    icon: "radar",
    tagline: "On-demand file and directory scans.",
    description:
      "Scans a file or folder for disguised programs and risky names, and keeps a history.",
  },
  {
    id: "security-events",
    label: "Security Events",
    icon: "log",
    tagline: "What the detection engine has flagged.",
    description:
      "Everything the detection rules flagged, with the evidence and a severity of low, medium, high or critical.",
  },
  {
    id: "secure-files",
    label: "Secure Files",
    icon: "vault",
    tagline: "An encrypted vault for files you protect.",
    description:
      "Will let you move files into encrypted local storage, verify their integrity, and bring them back out.",
    phase: "Implemented in Phase 13",
    highlights: [
      "Encrypt files into a local vault, with keys that never leave this machine",
      "Verify integrity with SHA-256 before a file comes back out",
      "Restore to the original location or anywhere you choose",
    ],
  },
  {
    id: "sentinel-ai",
    label: "Sentinel AI",
    icon: "spark",
    tagline: "Explains events using only collected evidence.",
    description:
      "A local assistant, running on-device, that explains security events and scores using only the evidence the engine already collected. It does not decide what's malicious on its own.",
    phase: "Implemented in Phase 11 – 12",
    highlights: [
      "Explains any event or score in plain language",
      "Uses only evidence the detection engine collected, and cites it",
      "Runs on-device; nothing is sent to a cloud service",
    ],
  },
  {
    id: "terminal",
    label: "Terminal",
    icon: "terminal",
    tagline: "Read-only diagnostics, confirmed and logged.",
    description:
      "A restricted set of read-only diagnostic commands. Anything sensitive requires explicit confirmation and is written to an audit log.",
    phase: "Implemented in Phase 14",
    highlights: [
      "A fixed allow-list of read-only diagnostic commands",
      "Anything sensitive asks for confirmation first",
      "Every command is written to a local audit log",
    ],
  },
  {
    id: "settings",
    label: "Settings",
    icon: "gear",
    tagline: "Preferences for SentinelOS.",
    description:
      "Preferences will appear here as each module is built. There's nothing to configure yet.",
  },
];

export const moduleMap: Record<ModuleId, ModuleMeta> = Object.fromEntries(
  modules.map((m) => [m.id, m]),
) as Record<ModuleId, ModuleMeta>;
