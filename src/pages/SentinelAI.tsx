import { useState, type FormEvent } from "react";
import type { Route } from "../features/modules/navigation";
import { usePolling } from "../hooks/usePolling";
import { askSentinel, getAiStatus, setAiModel, type AiAnswer } from "../services/toolsApi";
import { useSecurity } from "../stores/security";
import { errorMessage } from "../utils/errors";

const STATUS_REFRESH_MS = 15_000;
const MAX_QUESTION = 1000;

interface Turn {
  question: string;
  eventId: string | null;
  answer: AiAnswer;
}

const SUGGESTIONS_EVENT = ["Explain this event in plain language.", "Is this likely to be harmful?", "What should I do next?"];
const SUGGESTIONS_GENERAL = ["Why is my security score what it is?", "What should I look at first?"];

export function SentinelAI({ focus }: { focus: Route }) {
  const { events } = useSecurity();
  const { data: status, refresh: refreshStatus } = usePolling(getAiStatus, STATUS_REFRESH_MS);
  const [eventId, setEventId] = useState<string>(focus.focus?.eventId ?? "");
  const [question, setQuestion] = useState("");
  const [turns, setTurns] = useState<Turn[]>([]);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [model, setModel] = useState<string | null>(null);
  const [modelNote, setModelNote] = useState<string | null>(null);

  const openEvents = (events ?? []).filter((e) => e.status === "open");
  // Keep an event chosen from elsewhere selectable even if it was closed since.
  const picked = (events ?? []).find((e) => e.id === eventId);
  const selectable = picked && !openEvents.includes(picked) ? [picked, ...openEvents] : openEvents;
  const validEventId = picked ? eventId : "";

  async function ask(text: string) {
    const q = text.trim();
    if (asking || q === "") return;
    setAsking(true);
    setError(null);
    try {
      const answer = await askSentinel(q, validEventId === "" ? null : validEventId);
      setTurns((t) => [{ question: q, eventId: validEventId === "" ? null : validEventId, answer }, ...t]);
      setQuestion("");
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setAsking(false);
    }
  }

  function onSubmit(e: FormEvent) {
    e.preventDefault();
    void ask(question);
  }

  async function saveModel() {
    if (model === null) return;
    try {
      await setAiModel(model);
      setModel(null);
      setModelNote(null);
      await refreshStatus();
    } catch (err) {
      setModelNote(errorMessage(err));
    }
  }

  const suggestions = validEventId === "" ? SUGGESTIONS_GENERAL : SUGGESTIONS_EVENT;

  return (
    <div className="ai">
      <section className="ai-status" aria-label="Model status">
        <span className={status?.available && status.modelInstalled ? "posture-dot level-good" : "posture-dot level-fair"} />
        <div>
          {!status && <strong>Checking for the local model</strong>}
          {status && !status.available && (
            <>
              <strong>Ollama is not running</strong>
              <p className="pm-note">
                Answers use SentinelOS's built-in explanations. To use a local model, install Ollama, then run{" "}
                <span className="mono">ollama pull {status.model}</span>.
              </p>
            </>
          )}
          {status && status.available && !status.modelInstalled && (
            <>
              <strong>Ollama is running, but {status.model} is not installed</strong>
              <p className="pm-note">
                Run <span className="mono">ollama pull {status.model}</span>, or choose an installed model below.
              </p>
            </>
          )}
          {status && status.available && status.modelInstalled && (
            <>
              <strong>Local model ready: {status.model}</strong>
              <p className="pm-note">It runs on this computer. Nothing is sent to the internet.</p>
            </>
          )}
        </div>
        <div className="ai-model">
          <label htmlFor="ai-model">Model</label>
          <input
            id="ai-model"
            className="search"
            list="ai-models"
            value={model ?? status?.model ?? ""}
            onChange={(e) => setModel(e.target.value)}
            spellCheck={false}
          />
          <datalist id="ai-models">
            {(status?.installedModels ?? []).map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>
          <button type="button" className="btn" disabled={model === null || model === status?.model} onClick={() => void saveModel()}>
            Use
          </button>
        </div>
        {modelNote && (
          <p className="scan-error" role="alert">
            {modelNote}
          </p>
        )}
      </section>

      <form className="ai-form" onSubmit={onSubmit}>
        <label htmlFor="ai-event">What to ask about</label>
        <select id="ai-event" className="search" value={validEventId} onChange={(e) => setEventId(e.target.value)}>
          <option value="">Overall security (no specific event)</option>
          {selectable.map((e) => (
            <option key={e.id} value={e.id}>
              {e.id}: {e.subject}
            </option>
          ))}
        </select>

        <label htmlFor="ai-question">Your question</label>
        <textarea
          id="ai-question"
          className="search ai-question"
          rows={3}
          maxLength={MAX_QUESTION}
          value={question}
          onChange={(e) => setQuestion(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
              e.preventDefault();
              void ask(question);
            }
          }}
          placeholder="For example: why was this flagged?"
        />
        <div className="scan-quick" role="group" aria-label="Suggested questions">
          {suggestions.map((s) => (
            <button key={s} type="button" className="chip" disabled={asking} onClick={() => void ask(s)}>
              {s}
            </button>
          ))}
        </div>
        <div>
          <button type="submit" className="btn btn-primary" disabled={asking || question.trim() === ""}>
            {asking ? "Thinking" : "Ask"}
          </button>
        </div>
      </form>

      {error && (
        <p className="scan-error" role="alert">
          {error}
        </p>
      )}
      {asking && (
        <p className="ev-notice" role="status">
          Working on an answer. A local model can take up to a minute.
        </p>
      )}

      <ol className="ai-turns" aria-label="Conversation">
        {turns.map((t, i) => (
          <li key={turns.length - i} className="ai-turn">
            <p className="ai-q">{t.question}</p>
            <p className="ai-a">{t.answer.text}</p>
            <p className="pm-note">
              {t.answer.source === "model" ? `Answered by ${t.answer.model}` : "Built-in explanation"}
              {t.answer.evidenceEventIds.length > 0 && `, using the evidence for ${t.answer.evidenceEventIds.join(", ")}`}
            </p>
          </li>
        ))}
      </ol>

      <p className="pm-note">
        Sentinel AI explains what SentinelOS already collected. It cannot run commands, change files or decide that
        something is malware, and its answers can be wrong. Treat them as a second opinion.
      </p>
    </div>
  );
}
