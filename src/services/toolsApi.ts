import { invoke } from "@tauri-apps/api/core";

// ---- Storage and audit log ----

export interface StorageStatus {
  persistent: boolean;
  dataDir: string;
  error: string | null;
}

export interface AuditEntry {
  id: number;
  timeMs: number;
  action: string;
  detail: string;
}

export const getStorageStatus = () => invoke<StorageStatus>("get_storage_status");
export const getAuditLog = (limit?: number) => invoke<AuditEntry[]>("get_audit_log", { limit });

// ---- Reports ----

export type ReportFormat = "json" | "csv";

export const exportReport = (format: ReportFormat, destination: string) =>
  invoke<string>("export_report", { format, destination });

// ---- Secure file vault ----

export interface VaultStatus {
  initialized: boolean;
  unlocked: boolean;
  itemCount: number;
}

export interface VaultItem {
  id: string;
  name: string;
  size: number;
  sha256: string;
  addedMs: number;
}

export interface VaultListing {
  items: VaultItem[];
  damaged: number;
}

export const getVaultStatus = () => invoke<VaultStatus>("get_vault_status");
export const createVault = (passphrase: string) => invoke<VaultStatus>("create_vault", { passphrase });
export const unlockVault = (passphrase: string) => invoke<VaultStatus>("unlock_vault", { passphrase });
export const lockVault = () => invoke<VaultStatus>("lock_vault");
export const listVaultItems = () => invoke<VaultListing>("list_vault_items");
export const addVaultFile = (path: string, removeOriginal: boolean) =>
  invoke<VaultItem>("add_vault_file", { path, removeOriginal });
export const verifyVaultItem = (id: string) => invoke<string>("verify_vault_item", { id });
export const exportVaultItem = (id: string, destination: string) =>
  invoke<string>("export_vault_item", { id, destination });
export const deleteVaultItem = (id: string) => invoke<void>("delete_vault_item", { id });

// ---- Controlled terminal ----

export interface TerminalCommand {
  id: string;
  title: string;
  description: string;
  commandLine: string;
  sensitive: boolean;
}

export interface TerminalResult {
  id: string;
  commandLine: string;
  output: string;
  exitCode: number | null;
  durationMs: number;
  truncated: boolean;
  timedOut: boolean;
}

export const listTerminalCommands = () => invoke<TerminalCommand[]>("list_terminal_commands");
export const runTerminalCommand = (id: string, confirmed: boolean) =>
  invoke<TerminalResult>("run_terminal_command", { id, confirmed });

// ---- Sentinel AI ----

export interface AiStatus {
  available: boolean;
  model: string;
  modelInstalled: boolean;
  installedModels: string[];
}

export interface AiAnswer {
  text: string;
  source: "model" | "built-in";
  model: string | null;
  evidenceEventIds: string[];
}

export const getAiStatus = () => invoke<AiStatus>("get_ai_status");
export const setAiModel = (model: string) => invoke<string>("set_ai_model", { model });
export const askSentinel = (question: string, eventId: string | null) =>
  invoke<AiAnswer>("ask_sentinel", { question, eventId });
