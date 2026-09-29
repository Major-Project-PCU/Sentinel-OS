import { lazy, Suspense, useState } from "react";
import "./App.css";
import { DesktopShell } from "./layouts/DesktopShell";
import { SecurityCenter } from "./pages/SecurityCenter";
import { ProcessManager } from "./pages/ProcessManager";
import { NetworkMonitor } from "./pages/NetworkMonitor";
import { Settings } from "./pages/Settings";
import { ModuleStub } from "./pages/ModuleStub";
import { moduleMap, type ModuleId } from "./features/modules/moduleRegistry";

// Recharts is large, so the page that uses it loads on first visit.
const SystemMonitor = lazy(() =>
  import("./pages/SystemMonitor").then((m) => ({ default: m.SystemMonitor })),
);

function renderPage(id: ModuleId) {
  switch (id) {
    case "security-center":
      return <SecurityCenter />;
    case "system-monitor":
      return <SystemMonitor />;
    case "process-manager":
      return <ProcessManager />;
    case "network-monitor":
      return <NetworkMonitor />;
    case "settings":
      return <Settings />;
    default:
      return <ModuleStub module={moduleMap[id]} />;
  }
}

function App() {
  const [activeId, setActiveId] = useState<ModuleId>("security-center");
  const active = moduleMap[activeId];

  return (
    <DesktopShell activeId={activeId} onSelect={setActiveId} tagline={active.tagline}>
      <Suspense fallback={null}>{renderPage(activeId)}</Suspense>
    </DesktopShell>
  );
}

export default App;
