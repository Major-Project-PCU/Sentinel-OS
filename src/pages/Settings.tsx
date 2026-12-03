import { Segmented } from "../components/Segmented";
import { useAppInfo } from "../hooks/useAppInfo";
import { REFRESH_OPTIONS, useRefreshInterval } from "../hooks/useRefreshInterval";
import { Skeleton } from "../components/Skeleton";

const INTERVALS = REFRESH_OPTIONS.map((ms) => ({ value: ms, text: `${ms / 1000} s` }));

export function Settings() {
  const { appInfo, error } = useAppInfo();
  const { intervalMs, setIntervalMs } = useRefreshInterval();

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
