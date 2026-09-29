import { useEffect, useState, type ReactNode } from "react";
import { Icon } from "../components/icons";
import { modules, type ModuleId } from "../features/modules/moduleRegistry";
import { useSecurityScore } from "../hooks/useSecurity";
import { postureLabel } from "../utils/securityEvents";

function useSessionClock() {
  const [now, setNow] = useState(() => Date.now());
  const [start] = useState(() => Date.now());

  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const elapsed = Math.floor((now - start) / 1000);
  const h = String(Math.floor(elapsed / 3600)).padStart(2, "0");
  const m = String(Math.floor((elapsed % 3600) / 60)).padStart(2, "0");
  const s = String(elapsed % 60).padStart(2, "0");

  return {
    clock: new Date(now).toLocaleTimeString([], {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    }),
    session: `${h}:${m}:${s}`,
  };
}

interface DesktopShellProps {
  activeId: ModuleId;
  onSelect: (id: ModuleId) => void;
  tagline: string;
  children: ReactNode;
}

export function DesktopShell({ activeId, onSelect, tagline, children }: DesktopShellProps) {
  const { clock, session } = useSessionClock();
  const { score } = useSecurityScore();
  const active = modules.find((m) => m.id === activeId)!;

  return (
    <div className="shell">
      <aside className="rail">
        <div className="rail-brand">
          <Icon name="shield" width={20} height={20} className="rail-brand-mark" />
          <div>
            <div className="rail-brand-name">SentinelOS</div>
            <div className="rail-brand-sub">Security workstation</div>
          </div>
        </div>

        <nav className="rail-nav">
          {modules
            .filter((m) => m.id !== "settings")
            .map((m) => (
              <button
                key={m.id}
                className={m.id === activeId ? "rail-item is-active" : "rail-item"}
                aria-current={m.id === activeId ? "page" : undefined}
                onClick={() => onSelect(m.id)}
              >
                <Icon name={m.icon} />
                <span>{m.label}</span>
              </button>
            ))}
        </nav>

        <div className="rail-foot">
          <button
            className={activeId === "settings" ? "rail-item is-active" : "rail-item"}
            aria-current={activeId === "settings" ? "page" : undefined}
            onClick={() => onSelect("settings")}
          >
            <Icon name="gear" />
            <span>Settings</span>
          </button>

          <div className="rail-posture">
            <span className={score ? `posture-dot level-${score.level}` : "posture-dot"} />
            <div>
              <div className="rail-posture-label">
                {score ? `Score ${score.score}, ${postureLabel(score.level)}` : "Checking"}
              </div>
              <div className="rail-posture-session">session {session}</div>
            </div>
          </div>
        </div>
      </aside>

      <div className="workspace">
        <header className="strip">
          <div>
            <h1>{active.label}</h1>
            <p>{tagline}</p>
          </div>
          <div className="strip-right">
            <span className="strip-posture">
              {score
                ? score.openEvents === 0
                  ? "no open events"
                  : `${score.openEvents} open ${score.openEvents === 1 ? "event" : "events"}`
                : "checking"}
            </span>
            <span className="strip-clock">{clock}</span>
          </div>
        </header>

        <main className="stage">{children}</main>
      </div>
    </div>
  );
}
