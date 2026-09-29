import { useAppInfo } from "../hooks/useAppInfo";

export function Settings() {
  const { appInfo, error } = useAppInfo();

  return (
    <div className="sc">
      <section className="infolist">
        <div className="infolist-row">
          <span>Application</span>
          <span className="infolist-value">{appInfo?.name ?? "..."}</span>
        </div>
        <div className="infolist-row">
          <span>Version</span>
          <span className="infolist-value">{appInfo?.version ?? "..."}</span>
        </div>
        <div className="infolist-row">
          <span>Platform</span>
          <span className="infolist-value">
            {appInfo ? `${appInfo.os} · ${appInfo.arch}` : "..."}
          </span>
        </div>
      </section>

      {error && <p className="stub-body">Couldn't reach the Rust backend: {error}</p>}

      <p className="stub-body">
        Preferences will appear here as each module is built. There's nothing
        to configure yet.
      </p>
    </div>
  );
}
