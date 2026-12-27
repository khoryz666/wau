/**
 * The bite flow (FR-30 to FR-38): hook, reel, short text, recall check.
 *
 * Intent: the student thinks before they see (product principle 2). The hook asks for a guess
 * first, and the guess is shown again next to the short text so the student can compare: that
 * closing of the curiosity gap is the moment learning sticks. Every step fits one screen and has
 * one primary action. Used on its own route and inside a session.
 */
import { useCallback, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { Dock, TopBar } from "../components/Chrome";
import { ErrorNote, Loading, Toast } from "../components/Feedback";
import { Icon } from "../components/Icon";
import { Reel } from "../components/Reel";
import { AnswerInput, Verdict } from "../components/Answer";
import { api, type AnswerResult } from "../lib/api";
import { useLoad } from "../lib/useLoad";
import { useAuth } from "../lib/auth";

type Step = "hook" | "reel" | "read" | "check";
const STEPS: Step[] = ["hook", "reel", "read", "check"];

export function BitePage() {
  const { conceptId = "" } = useParams();
  const navigate = useNavigate();
  return (
    <BiteFlow
      key={conceptId}
      conceptId={conceptId}
      onDone={(next, courseId) =>
        navigate(next ? `/learn/${next}` : `/courses/${courseId}`, { replace: true })
      }
    />
  );
}

export function BiteFlow({
  conceptId,
  onDone,
  inSession = false,
}: {
  conceptId: string;
  onDone: (nextConceptId: string | null, courseId: string, correct: boolean) => void;
  inSession?: boolean;
}) {
  const { refresh } = useAuth();
  const bite = useLoad(async () => {
    const result = await api.bite(conceptId);
    void refresh(); // credits may have changed
    return result;
  }, [conceptId]);
  const [step, setStep] = useState<Step>("hook");
  const [guess, setGuess] = useState("");
  const [response, setResponse] = useState("");
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const onReelFinished = useCallback(() => undefined, []);

  if (bite.loading && !bite.data)
    return (
      <main className="screen screen--flow">
        <Loading label="Writing your bite. The first time takes a few seconds." />
      </main>
    );
  if (bite.error || !bite.data) {
    return (
      <main className="screen screen--flow">
        {!inSession && <TopBar fallback="/" close />}
        <ErrorNote
          message={bite.error?.message ?? "Could not load this bite."}
          onRetry={bite.reload}
        />
        {inSession && (
          <button type="button" className="button" onClick={() => onDone(null, "", false)}>
            Skip
          </button>
        )}
      </main>
    );
  }

  const { concept, bite: b, check, next, courseTitle } = bite.data;

  async function submitCheck() {
    setChecking(true);
    setError("");
    try {
      setResult(await api.answer(check.id, response));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check your answer.");
    } finally {
      setChecking(false);
    }
  }

  async function flag() {
    await api.flagBite(concept.id).catch(() => undefined);
    setToast("Thanks. This bite will be rewritten next time.");
  }

  return (
    <main className="screen screen--flow">
      {!inSession && <TopBar title={courseTitle} fallback={`/courses/${concept.courseId}`} close />}
      <div className="steps" aria-label={`Step ${STEPS.indexOf(step) + 1} of ${STEPS.length}`}>
        {STEPS.map((s, i) => (
          <span
            key={s}
            className={`steps__dot ${i <= STEPS.indexOf(step) ? "steps__dot--done" : ""}`}
          />
        ))}
      </div>
      <span className="eyebrow">{concept.title}</span>

      {step === "hook" && (
        <>
          <h1>Guess first</h1>
          <div className="card card--gold">
            <h2 style={{ fontSize: 19 }}>{concept.hookQuestion}</h2>
          </div>
          <label className="field">
            <span className="field__label">Your guess</span>
            <textarea
              className="textarea"
              style={{ minHeight: 96 }}
              value={guess}
              onChange={(e) => setGuess(e.target.value)}
              placeholder="One line is enough"
            />
          </label>
          <p className="small muted">
            A wrong guess still helps. You will remember the answer better.
          </p>
          <Dock flow>
            <button
              type="button"
              className="button button--primary"
              onClick={() => setStep("reel")}
            >
              {guess.trim() ? "Show me" : "Skip and show me"}
            </button>
          </Dock>
        </>
      )}

      {step === "reel" && (
        <>
          <Reel scenes={b.reel} onFinished={onReelFinished} />
          <Dock flow>
            <button
              type="button"
              className="button button--primary"
              onClick={() => setStep("read")}
            >
              Continue
            </button>
          </Dock>
        </>
      )}

      {step === "read" && (
        <>
          <h1>The short version</h1>
          {guess.trim() && (
            <div className="card">
              <span className="eyebrow">You guessed</span>
              <p>{guess}</p>
            </div>
          )}
          <div className="card">
            <p style={{ fontSize: 17, lineHeight: 1.6 }}>{b.text}</p>
          </div>
          {b.keyTerms.length > 0 && (
            <div className="chips" aria-label="Key terms">
              {b.keyTerms.map((t) => (
                <span key={t} className="tag">
                  {t}
                </span>
              ))}
            </div>
          )}
          <p className="small muted">Why it matters: {concept.whyItMatters}</p>
          <Dock flow>
            <button
              type="button"
              className="button button--primary"
              onClick={() => setStep("check")}
            >
              Test yourself
            </button>
          </Dock>
        </>
      )}

      {step === "check" && (
        <>
          <h2>{check.prompt}</h2>
          <AnswerInput question={check} value={response} onChange={setResponse} result={result} />
          {result && <Verdict result={result} type={check.type} />}
          {error && <div className="alert">{error}</div>}
          {result && (
            <div className="row" style={{ justifyContent: "space-between" }}>
              {!inSession ? (
                <Link
                  to={`/teach/${concept.id}`}
                  className="button button--quiet"
                  style={{ width: "auto" }}
                >
                  Explain it back
                </Link>
              ) : (
                <span />
              )}
              <button
                type="button"
                className="button button--quiet"
                style={{ width: "auto" }}
                onClick={flag}
              >
                <Icon name="flag" size={18} /> Something wrong?
              </button>
            </div>
          )}
          <Dock flow>
            {!result ? (
              <button
                type="button"
                className="button button--primary"
                disabled={!response.trim() || checking}
                onClick={submitCheck}
              >
                {checking ? "Checking" : "Check"}
              </button>
            ) : (
              <button
                type="button"
                className="button button--primary"
                onClick={() => onDone(next, concept.courseId, result.correct)}
              >
                {inSession ? "Continue" : next ? "Next bite" : "Back to the map"}
              </button>
            )}
          </Dock>
        </>
      )}
      {toast && <Toast message={toast} onDone={() => setToast("")} />}
    </main>
  );
}
