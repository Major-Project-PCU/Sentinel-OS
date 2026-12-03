import { Segmented } from "../components/Segmented";
import { useAppInfo } from "../hooks/useAppInfo";
import { usePolling } from "../hooks/usePolling";
import { REFRESH_OPTIONS, useRefreshInterval } from "../hooks/useRefreshInterval";
import { Skeleton } from "../components/Skeleton";
import { getStorageStatus } from "../services/toolsApi";
import { useNotifications } from "../stores/notifications";
import { NOTICE_LEVELS, type NoticeLevel } from "../utils/notifications";

const INTERVALS = REFRESH_OPTIONS.map((ms) => ({ value: ms, text: `${ms / 1000} s` }));
const LEVEL_TEXT: Record<NoticeLevel, string> = {
  off: "Off",
  critical: "Critical",
  high: "High and up",
  medium: "Medium and up",
  low: "All",
};
const LEVELS = NOTICE_LEVELS.map((value) => ({ value, text: LEVEL_TEXT[value] }));
const ONCE = 24 * 60 * 60 * 1000;

export function Settings() {
  const { appInfo, error } = useAppInfo();
  const { intervalMs, setIntervalMs } = useRefreshInterval();
  const { level, setLevel } = useNotifications();
  const { data: storage } = usePolling(getStorageStatus, ONCE);

  return (
    <div className="sc settings">
      <section aria-labelledby="settings-display">
        <h2 id="settings-display" className="settings-heading">
          Live updates
        </h2>
        <div className="setting-row">
          <div>
            <div className="setting-name">Refresh interval</div>
            <p className="setting-help">
              How often System Monitor, Process Manager and Network Monitor update. A longer interval uses
              slightly less CPU. Process and network lists never refresh faster than every 2 seconds.
            </p>
          </div>
          <Segmented label="Refresh interval" options={INTERVALS} value={intervalMs} onChange={setIntervalMs} />
        </div>
      </section>

      <section aria-labelledby="settings-detection">
        <h2 id="settings-detection" className="settings-heading">
          Detection
        </h2>
        <div className="setting-row">
          <div>
            <div className="setting-name">Background checks</div>
            <p className="setting-help">
              Running programs and network connections are checked every 15 seconds. Digital signatures of running
              programs are checked in the background and cached until the file changes.
            </p>
          </div>
          <span className="setting-value">Every 15 s</span>
        </div>
      </section>

      <section aria-labelledby="settings-notices">
        <h2 id="settings-notices" className="settings-heading">
          Notifications
        </h2>
        <div className="setting-row">
          <div>
            <div className="setting-name">Tell me about new events</div>
            <p className="setting-help">
              Show a pop-up and add to the bell list when a new open event reaches this severity, or an existing one
              gets worse. Events saved from earlier sessions do not notify when the app opens.
            </p>
          </div>
          <Segmented label="Notification level" options={LEVELS} value={level} onChange={setLevel} />
        </div>
      </section>

      <section aria-labelledby="settings-storage">
        <h2 id="settings-storage" className="settings-heading">
          Storage
        </h2>
        <div className="setting-row">
          <div>
            <div className="setting-name">Saved between runs</div>
            <p className="setting-help">
              Security events, scan history, the activity log and vault details are kept in a local database.
              {storage && storage.persistent && ` Location: ${storage.dataDir}`}
            </p>
            {storage && !storage.persistent && (
              <p className="scan-error" role="alert">
                {storage.error ?? "The local database is not available."} Detection still works, but nothing is saved
                and the vault is disabled until this is fixed.
              </p>
            )}
          </div>
          <span className="setting-value">{storage ? (storage.persistent ? "On" : "Unavailable") : "..."}</span>
        </div>
      </section>

      <section aria-labelledby="settings-privacy">
        <h2 id="settings-privacy" className="settings-heading">
          Privacy
        </h2>
        <p className="setting-help settings-prose">
          Everything SentinelOS reads stays on this computer. It makes no network requests, sends no analytics, and
          never uploads files you scan. Signature checks use only what Windows already has locally.
        </p>
      </section>

      <section aria-labelledby="settings-about">
        <h2 id="settings-about" className="settings-heading">
          About
        </h2>
        <div className="infolist">
          <div className="infolist-row">
            <span>Application</span>
            <span className="infolist-value">{appInfo?.name ?? <Skeleton />}</span>
          </div>
          <div className="infolist-row">
            <span>Version</span>
            <span className="infolist-value">{appInfo?.version ?? <Skeleton />}</span>
          </div>
          <div className="infolist-row">
            <span>Platform</span>
            <span className="infolist-value">{appInfo ? `${appInfo.os}, ${appInfo.arch}` : <Skeleton />}</span>
          </div>
        </div>
        {error && <p className="stub-body">Couldn't reach the Rust backend. {error}</p>}
      </section>
    </div>
  );
}
