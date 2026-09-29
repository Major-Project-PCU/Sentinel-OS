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
      "Will hash files, flag suspicious extensions and paths, and keep a history of past scans.",
    phase: "Implemented in Phase 9",
  },
  {
    id: "security-events",
    label: "Security Events",
    icon: "log",
    tagline: "What the detection engine has flagged.",
    description:
      "Will hold every event the detection engine raises, each with the evidence behind it and a severity of low, medium, high or critical.",
    phase: "Implemented in Phase 7 – 8",
  },
  {
    id: "secure-files",
    label: "Secure Files",
    icon: "vault",
    tagline: "An encrypted vault for files you protect.",
    description:
      "Will let you move files into encrypted local storage, verify their integrity, and bring them back out.",
    phase: "Implemented in Phase 13",
  },
  {
    id: "sentinel-ai",
    label: "Sentinel AI",
    icon: "spark",
    tagline: "Explains events using only collected evidence.",
    description:
      "A local assistant, running on-device, that explains security events and scores using only the evidence the engine already collected. It does not decide what's malicious on its own.",
    phase: "Implemented in Phase 11 – 12",
  },
  {
    id: "terminal",
    label: "Terminal",
    icon: "terminal",
    tagline: "Read-only diagnostics, confirmed and logged.",
    description:
      "A restricted set of read-only diagnostic commands. Anything sensitive requires explicit confirmation and is written to an audit log.",
    phase: "Implemented in Phase 14",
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
