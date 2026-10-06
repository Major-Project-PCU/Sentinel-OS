import { invoke } from "@tauri-apps/api/core";

export type Severity = "low" | "medium" | "high" | "critical";
export type EventStatus = "open" | "reviewed" | "dismissed" | "resolved";
export type EventType = "process_anomaly" | "network_anomaly" | "file_anomaly";
export type Confidence = "low" | "medium" | "high";
export type Assessment = "suspicious" | "likelySuspicious" | "highRisk";

export interface Indicator {
  id: string;
  description: string;
  weight: number;
}

export interface Fact {
  label: string;
  value: string;
}

export interface SecurityEvent {
  id: string;
  eventType: EventType;
  severity: Severity;
  score: number;
  confidence: Confidence;
  assessment: Assessment;
  source: string;
  title: string;
  description: string;
  subject: string;
  /** The process involved, when there is one. */
  pid: number | null;
  indicators: Indicator[];
  facts: Fact[];
  status: EventStatus;
  firstSeenMs: number;
  lastSeenMs: number;
  occurrences: number;
}

export type PostureLevel = "good" | "fair" | "poor" | "atRisk";

export interface PostureFactor {
  label: string;
  count: number;
  pointsLost: number;
}

export interface PostureScore {
  score: number;
  level: PostureLevel;
  openEvents: number;
  factors: PostureFactor[];
  summary: string;
}

export interface DetectionRun {
  created: number;
  updated: number;
  openEvents: number;
}

export interface FileFinding {
  path: string;
  name: string;
  size: number;
  sha256: string | null;
  modifiedMs: number | null;
  createdMs: number | null;
  score: number;
  severity: Severity;
  confidence: Confidence;
  assessment: Assessment;
  indicators: Indicator[];
  description: string;
  eventId: string | null;
}

export interface ScanReport {
  id: string;
  target: string;
  startedMs: number;
  durationMs: number;
  filesScanned: number;
  filesSkipped: number;
  bytesHashed: number;
  hashBudgetReached: boolean;
  truncated: boolean;
  findingsTotal: number;
  findings: FileFinding[];
  errors: string[];
  eventsCreated: number;
}

export function getSecurityEvents(): Promise<SecurityEvent[]> {
  return invoke<SecurityEvent[]>("get_security_events");
}

export function setEventStatus(id: string, status: EventStatus): Promise<void> {
  return invoke<void>("set_event_status", { id, status });
}

export function runDetection(): Promise<DetectionRun> {
  return invoke<DetectionRun>("run_detection");
}

export function getSecurityScore(): Promise<PostureScore> {
  return invoke<PostureScore>("get_security_score");
}

export function getScanHistory(): Promise<ScanReport[]> {
  return invoke<ScanReport[]>("get_scan_history");
}

export interface ScanSuggestion {
  label: string;
  path: string;
}

export function getScanSuggestions(): Promise<ScanSuggestion[]> {
  return invoke<ScanSuggestion[]>("get_scan_suggestions");
}

export function scanPath(path: string): Promise<ScanReport> {
  return invoke<ScanReport>("scan_path", { path });
}
