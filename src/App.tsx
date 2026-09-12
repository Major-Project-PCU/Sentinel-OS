import "./App.css";

function App() {
  return (
    <div className="app">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-icon">S</div>
          <div>
            <h1>SentinelOS</h1>
            <span>Security Environment</span>
          </div>
        </div>

        <nav className="navigation">
          <button className="nav-item active">
            <span>⌂</span>
            Security Center
          </button>

          <button className="nav-item">
            <span>◈</span>
            System Monitor
          </button>

          <button className="nav-item">
            <span>▣</span>
            Process Manager
          </button>

          <button className="nav-item">
            <span>⌁</span>
            Network Monitor
          </button>

          <button className="nav-item">
            <span>◉</span>
            Threat Scanner
          </button>

          <button className="nav-item">
            <span>▤</span>
            Security Events
          </button>

          <button className="nav-item">
            <span>▱</span>
            Secure Files
          </button>

          <button className="nav-item">
            <span>✦</span>
            Sentinel AI
          </button>

          <button className="nav-item">
            <span>›_</span>
            Terminal
          </button>
        </nav>

        <div className="sidebar-bottom">
          <button className="nav-item">
            <span>⚙</span>
            Settings
          </button>

          <div className="system-status">
            <span className="status-dot" />
            <div>
              <strong>System Protected</strong>
              <small>All systems operational</small>
            </div>
          </div>
        </div>
      </aside>

      <main className="main">
        <header className="topbar">
          <div>
            <p className="eyebrow">SECURITY CENTER</p>
            <h2>Good afternoon.</h2>
          </div>

          <div className="topbar-right">
            <div className="connection">
              <span className="status-dot" />
              Protected
            </div>

            <div className="avatar">A</div>
          </div>
        </header>

        <section className="content">
          <div className="security-card">
            <div>
              <p className="card-label">SECURITY SCORE</p>
              <div className="score-row">
                <span className="score">98</span>
                <span className="score-max">/100</span>
              </div>
              <p className="score-message">
                Your system is in good security health.
              </p>
            </div>

            <div className="score-ring">
              <span>98%</span>
            </div>
          </div>

          <div className="section-header">
            <div>
              <h3>System Overview</h3>
              <p>Real-time security and system telemetry.</p>
            </div>
          </div>

          <div className="stats-grid">
            <div className="stat-card">
              <span className="stat-icon">CPU</span>
              <p>CPU Usage</p>
              <strong>--</strong>
              <small>Waiting for system data</small>
            </div>

            <div className="stat-card">
              <span className="stat-icon">RAM</span>
              <p>Memory Usage</p>
              <strong>--</strong>
              <small>Waiting for system data</small>
            </div>

            <div className="stat-card">
              <span className="stat-icon">NET</span>
              <p>Network</p>
              <strong>--</strong>
              <small>Waiting for system data</small>
            </div>

            <div className="stat-card">
              <span className="stat-icon">THR</span>
              <p>Threats</p>
              <strong>0</strong>
              <small>No active threats detected</small>
            </div>
          </div>

          <div className="bottom-grid">
            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3>Recent Security Events</h3>
                  <p>Latest activity detected by SentinelOS.</p>
                </div>
                <button className="text-button">View all</button>
              </div>

              <div className="empty-state">
                <div className="empty-icon">✓</div>
                <h4>No security events</h4>
                <p>
                  Security events will appear here once SentinelOS begins
                  monitoring your system.
                </p>
              </div>
            </div>

            <div className="panel">
              <div className="panel-header">
                <div>
                  <h3>Sentinel AI</h3>
                  <p>Your local security assistant.</p>
                </div>
              </div>

              <div className="ai-preview">
                <div className="ai-icon">✦</div>
                <div>
                  <h4>AI Security Assistant</h4>
                  <p>
                    Analyze threats, explain security events and help
                    investigate suspicious activity.
                  </p>
                </div>
              </div>

              <button className="primary-button">
                Open Sentinel AI
              </button>
            </div>
          </div>
        </section>

        <footer className="footer">
          <span>SentinelOS v0.1.0</span>
          <span>Windows Security Environment</span>
        </footer>
      </main>
    </div>
  );
}

export default App;