import { useEffect, useRef, useState, type ReactNode } from "react";
import { Icon, Logo } from "../components/icons";
import { NotificationBell, Toasts } from "../components/Notifications";
import { modules, type ModuleId } from "../features/modules/moduleRegistry";
import type { Navigate } from "../features/modules/navigation";
import { useSecurity } from "../stores/security";
import { postureLabel, worstOpenSeverity } from "../utils/securityEvents";

function useNow(intervalMs: number) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const id = window.setInterval(() => setNow(Date.now()), intervalMs);
    return () => window.clearInterval(id);
  }, [intervalMs]);
  return now;
}

// The clock and session timer tick every second in their own components, so
// the rest of the shell does not re-render with them.
function Clock() {
  const now = useNow(1000);
  return (
    <span className="strip-clock">
      {new Date(now).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit", second: "2-digit" })}
    </span>
  );
}

function SessionTimer() {
  const [start] = useState(() => Date.now());
  const elapsed = Math.floor((useNow(1000) - start) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return (
    <span className="rail-posture-session">
      session {pad(Math.floor(elapsed / 3600))}:{pad(Math.floor((elapsed % 3600) / 60))}:{pad(elapsed % 60)}
    </span>
  );
}

interface DesktopShellProps {
  activeId: ModuleId;
  onSelect: Navigate;
  tagline: string;
  children: ReactNode;
}

export function DesktopShell({ activeId, onSelect, tagline, children }: DesktopShellProps) {
  const { score, events } = useSecurity();
  const active = modules.find((m) => m.id === activeId)!;
  const openCount = score?.openEvents ?? 0;
  const worst = worstOpenSeverity(events ?? []);

  const stageRef = useRef<HTMLElement>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const firstRender = useRef(true);

  // A new page starts at the top, and screen-reader users hear its name.
  useEffect(() => {
    stageRef.current?.scrollTo({ top: 0 });
    if (firstRender.current) {
      firstRender.current = false;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
  }, [activeId]);

  const railButton = (id: ModuleId, icon: ReactNode, label: string, badge?: ReactNode) => (
    <button
      key={id}
      type="button"
      className={id === activeId ? "rail-item is-active" : "rail-item"}
      aria-current={id === activeId ? "page" : undefined}
      onClick={() => onSelect(id)}
    >
      {icon}
      <span className="rail-label">{label}</span>
      {badge}
    </button>
  );

  return (
    <div className="shell">
      <aside className="rail">
        <div className="rail-brand">
          <Logo size={24} className="rail-brand-mark" />
          <div>
            <div className="rail-brand-name">SentinelOS</div>
            <div className="rail-brand-sub">Security workstation</div>
          </div>
        </div>

        <nav className="rail-nav" aria-label="Modules">
          {modules
            .filter((m) => m.id !== "settings")
            .map((m) =>
              railButton(
                m.id,
                <Icon name={m.icon} />,
                m.label,
                m.id === "security-events" && openCount > 0 ? (
                  <span className={`rail-badge sev-text-${worst ?? "low"}`} aria-label={`${openCount} open`}>
                    {openCount}
                  </span>
                ) : undefined,
              ),
            )}
        </nav>

        <div className="rail-foot">
          {railButton("settings", <Icon name="gear" />, "Settings")}

          <button type="button" className="rail-posture" onClick={() => onSelect("security-center")}>
            <span className={score ? `posture-dot level-${score.level}` : "posture-dot"} />
            <span>
              <span className="rail-posture-label">
                {score ? `Score ${score.score}, ${postureLabel(score.level)}` : "Checking"}
              </span>
              <SessionTimer />
            </span>
          </button>
        </div>
      </aside>

      <div className="workspace">
        <header className="strip">
          <div>
            <h1 ref={headingRef} tabIndex={-1}>
              {active.label}
            </h1>
            <p>{tagline}</p>
          </div>
          <div className="strip-right">
            {score && openCount > 0 ? (
              <button type="button" className="strip-posture is-link" onClick={() => onSelect("security-events")}>
                {openCount} open {openCount === 1 ? "event" : "events"}
              </button>
            ) : (
              <span className="strip-posture">{score ? "No open events" : "Checking"}</span>
            )}
            <NotificationBell onNavigate={onSelect} />
            <Clock />
          </div>
        </header>

        <main className="stage" ref={stageRef}>
          {children}
        </main>
      </div>
      <Toasts onNavigate={onSelect} />
    </div>
  );
}
