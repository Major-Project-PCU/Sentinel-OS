import { lazy, Suspense, useCallback, useState } from "react";
import "./App.css";
import { DesktopShell } from "./layouts/DesktopShell";
import { ErrorBoundary } from "./components/ErrorBoundary";
import { SecurityCenter } from "./pages/SecurityCenter";
import { ProcessManager } from "./pages/ProcessManager";
import { NetworkMonitor } from "./pages/NetworkMonitor";
import { SecurityEvents } from "./pages/SecurityEvents";
import { ThreatScanner } from "./pages/ThreatScanner";
import { Settings } from "./pages/Settings";
import { ModuleStub } from "./pages/ModuleStub";
import { moduleMap } from "./features/modules/moduleRegistry";
import type { Navigate, Route } from "./features/modules/navigation";
import { SecurityProvider } from "./stores/security";
import { ToastProvider } from "./stores/toast";

// Recharts is large, so the page that uses it loads on first visit.
const SystemMonitor = lazy(() =>
  import("./pages/SystemMonitor").then((m) => ({ default: m.SystemMonitor })),
);

function renderPage(route: Route, navigate: Navigate) {
  switch (route.id) {
    case "security-center":
      return <SecurityCenter onNavigate={navigate} />;
    case "system-monitor":
      return <SystemMonitor />;
    case "process-manager":
      return <ProcessManager focus={route} onNavigate={navigate} />;
    case "network-monitor":
      return <NetworkMonitor onNavigate={navigate} />;
    case "security-events":
      return <SecurityEvents focus={route} onNavigate={navigate} />;
    case "threat-scanner":
      return <ThreatScanner onNavigate={navigate} />;
    case "settings":
      return <Settings />;
    default:
      return <ModuleStub module={moduleMap[route.id]} />;
  }
}

function App() {
  const [route, setRoute] = useState<Route>({ id: "security-center", seq: 0 });
  const navigate = useCallback<Navigate>(
    (id, focus) => setRoute((r) => ({ id, focus, seq: r.seq + 1 })),
    [],
  );

  return (
    <ToastProvider>
      <SecurityProvider>
        <DesktopShell activeId={route.id} onSelect={navigate} tagline={moduleMap[route.id].tagline}>
          {/* Keyed by page so leaving a crashed page resets the boundary. */}
          <ErrorBoundary key={route.id} label={moduleMap[route.id].label}>
            <Suspense fallback={<p className="page-loading">Loading</p>}>{renderPage(route, navigate)}</Suspense>
          </ErrorBoundary>
        </DesktopShell>
      </SecurityProvider>
    </ToastProvider>
  );
}

export default App;
