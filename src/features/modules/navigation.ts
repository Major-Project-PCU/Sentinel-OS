import type { Severity } from "../../services/securityApi";
import type { ModuleId } from "./moduleRegistry";

/** Something to select once the page opens. */
export interface Focus {
  eventId?: string;
  pid?: number;
  /** Open Security Events filtered to open events of this severity. */
  severity?: Severity;
}

export interface Route {
  id: ModuleId;
  focus?: Focus;
  /** Changes on every navigation so a page can react to the same target twice. */
  seq: number;
}

export type Navigate = (id: ModuleId, focus?: Focus) => void;
