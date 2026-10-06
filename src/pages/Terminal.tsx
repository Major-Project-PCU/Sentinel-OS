import { useState } from "react";
import { usePolling } from "../hooks/usePolling";
import {
  listTerminalCommands,
  runTerminalCommand,
  type TerminalCommand,
  type TerminalResult,
} from "../services/toolsApi";
import { errorMessage } from "../utils/errors";

const ONCE = 24 * 60 * 60 * 1000;

export function Terminal() {
  const { data: commands, error: loadError } = usePolling(listTerminalCommands, ONCE);
  const [pending, setPending] = useState<TerminalCommand | null>(null);
  const [running, setRunning] = useState<string | null>(null);
  const [result, setResult] = useState<TerminalResult | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function run(command: TerminalCommand, confirmed: boolean) {
    setPending(null);
    setRunning(command.id);
    setError(null);
    try {
      setResult(await runTerminalCommand(command.id, confirmed));
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setRunning(null);
    }
  }

  function choose(command: TerminalCommand) {
    if (running) return;
    if (command.sensitive) setPending(command);
    else void run(command, false);
  }

  return (
    <div className="terminal">
      <p className="pm-note">
        This is not a command line. You can only run the read-only commands listed here, exactly as shown. Nothing you
        type is ever executed, and every run is written to the activity log in Reports.
      </p>

      {(loadError || error) && (
        <p className="scan-error" role="alert">
          {error ?? loadError}
        </p>
      )}

      <div className="terminal-layout">
        <ul className="terminal-list" aria-label="Allowed commands">
          {(commands ?? []).map((c) => (
            <li key={c.id}>
              <button
                type="button"
                className={result?.id === c.id ? "terminal-item is-on" : "terminal-item"}
                disabled={running !== null}
                onClick={() => choose(c)}
              >
                <span className="terminal-title">
                  {c.title}
                  {c.sensitive && <span className="terminal-flag">asks first</span>}
                </span>
                <span className="mono terminal-cmd">{c.commandLine}</span>
                <span className="terminal-desc">{c.description}</span>
              </button>
            </li>
          ))}
        </ul>

        <section className="terminal-out" aria-label="Command output" aria-live="polite">
          {pending && (
            <div className="terminal-confirm" role="alertdialog" aria-label="Confirm command">
              <p>
                <strong>{pending.title}</strong> will run <span className="mono">{pending.commandLine}</span>.
              </p>
              <p>
                It shows details about your computer or network, such as addresses and configuration. The output stays
                on this screen, and the run is recorded in the activity log. Only continue if you want to see it.
              </p>
              <div className="ev-actions">
                <button type="button" className="btn btn-primary" onClick={() => void run(pending, true)}>
                  Run command
                </button>
                <button type="button" className="btn btn-quiet" onClick={() => setPending(null)}>
                  Cancel
                </button>
              </div>
            </div>
          )}

          {running && <p className="ev-notice">Running. Some commands take several seconds.</p>}

          {result && !running && (
            <>
              <p className="terminal-head mono">
                &gt; {result.commandLine}
                <span>
                  {result.timedOut
                    ? " stopped at the time limit"
                    : ` exit ${result.exitCode ?? "unknown"}, ${result.durationMs} ms`}
                </span>
              </p>
              <pre className="terminal-pre mono">{result.output.trim() === "" ? "(no output)" : result.output}</pre>
              {result.truncated && <p className="pm-note">The output was long, so only the first part is shown.</p>}
            </>
          )}

          {!result && !pending && !running && <p className="pm-empty">Choose a command on the left to run it.</p>}
        </section>
      </div>
    </div>
  );
}
