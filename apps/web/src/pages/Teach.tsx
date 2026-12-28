/**
 * Teach-back (FR-40, FR-41): explain the concept in your own words, get a score and what is missing.
 * Intent: self-explanation is one of the strongest techniques in the research, and it is the
 * honest test of "do I really get it" (product principle 4).
 */
import { useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Dock, TopBar } from "../components/Chrome";
import { MasteryKite } from "../components/Logo";
import { ErrorNote, Loading, Meter } from "../components/Feedback";
import { api, type TeachbackResult } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useLoad } from "../lib/useLoad";

export function Teach() {
  const { conceptId = "" } = useParams();
  const navigate = useNavigate();
  const { me, refresh } = useAuth();
  const bite = useLoad(() => api.bite(conceptId), [conceptId]);
  const [text, setText] = useState("");
  const [result, setResult] = useState<TeachbackResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (bite.loading && !bite.data)
    return (
      <main className="screen screen--flow">
        <Loading label="Loading" />
      </main>
    );
  if (!bite.data)
    return (
      <main className="screen screen--flow">
        <TopBar fallback="/courses" />
        <ErrorNote message={bite.error?.message ?? "Not found."} onRetry={bite.reload} />
      </main>
    );
  const { concept, next } = bite.data;

  async function check() {
    setBusy(true);
    setError("");
    try {
      setResult(await api.teachback(conceptId, text));
      void refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check that.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="screen screen--flow">
      <TopBar title={concept.title} fallback={`/courses/${concept.courseId}`} />
      <h1>Explain it to a friend</h1>
      <p className="muted">Your own words, one example.</p>
      <label className="field">
        <span className="sr-only">Your explanation</span>
        <textarea
          className="textarea"
          style={{ minHeight: 180 }}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={`${concept.title} is...`}
          disabled={Boolean(result)}
        />
      </label>
      {error && <div className="alert">{error}</div>}
      {result && (
        <div
          className={`card ${result.score >= 6 ? "card--good" : "card--bad"} stack`}
          role="status"
        >
          <div className="spread">
            <h2>{result.score} of 10</h2>
            <MasteryKite value={result.mastery} />
          </div>
          <Meter value={result.score / 10} good={result.score >= 6} label="Explanation score" />
          <p>{result.feedback}</p>
          {result.missing.length > 0 && (
            <p>
              <strong>Missing:</strong> {result.missing.join(", ")}
            </p>
          )}
        </div>
      )}
      <Dock flow>
        {!result ? (
          <button
            type="button"
            className="button button--primary"
            disabled={text.trim().length < 20 || busy}
            onClick={check}
          >
            {busy ? "Checking" : "Check"}
            {me?.ai.mode === "hosted" && <span className="button__note">1 credit</span>}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="button button--primary"
              onClick={() => navigate(next ? `/learn/${next}` : `/courses/${concept.courseId}`)}
            >
              {next ? "Next bite" : "Back to the map"}
            </button>
            <button
              type="button"
              className="button button--quiet"
              onClick={() => {
                setResult(null);
              }}
            >
              Try again
            </button>
          </>
        )}
      </Dock>
    </main>
  );
}
