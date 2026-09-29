import { invoke } from "@tauri-apps/api/core";

export interface AppInfo {
  name: string;
  version: string;
  os: string;
  arch: string;
}

export interface SystemSample {
  timestampMs: number;
  cpuUsagePercent: number;
  memoryUsedBytes: number;
  memoryTotalBytes: number;
  diskUsedBytes: number;
  diskTotalBytes: number;
}

export interface SystemStats extends SystemSample {
  uptimeSeconds: number;
  hostname: string;
  osName: string;
  osVersion: string;
}

export type SignatureStatus = "signed" | "unsigned" | "untrusted" | "unknown";

export interface ProcessInfo {
  pid: number;
  name: string;
  parentPid: number | null;
  cpuPercent: number;
  memoryBytes: number;
  exePath: string | null;
  user: string | null;
  startTime: number;
  commandLine: string | null;
  /** null until the background check has looked at this file. */
  signature: SignatureStatus | null;
}

export type AddressScope = "unspecified" | "loopback" | "private" | "multicast" | "public";

export interface ConnectionInfo {
  id: string;
  protocol: "TCP" | "UDP";
  localAddress: string;
  localPort: number;
  remoteAddress: string | null;
  remotePort: number | null;
  remoteScope: AddressScope | null;
  state: string | null;
  pid: number | null;
  processName: string | null;
}

export function getAppInfo(): Promise<AppInfo> {
  return invoke<AppInfo>("get_app_info");
}

export function getSystemStats(): Promise<SystemStats> {
  return invoke<SystemStats>("get_system_stats");
}

export function getSystemHistory(limit?: number): Promise<SystemSample[]> {
  return invoke<SystemSample[]>("get_system_history", { limit });
}

export function getProcesses(): Promise<ProcessInfo[]> {
  return invoke<ProcessInfo[]>("get_processes");
}

export function getConnections(): Promise<ConnectionInfo[]> {
  return invoke<ConnectionInfo[]>("get_connections");
}
