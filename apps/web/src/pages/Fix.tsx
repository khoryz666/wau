/**
 * Fix a wrong answer (FR-55): a targeted re-explanation, then one fresh question on the same idea.
 * Intent: close the loop while the mistake is fresh. With a queue (Fix all) it moves straight to
 * the next one.
 */
import { useState } from "react";
import { useNavigate, useParams, useSearchParams } from "react-router";
import { Dock, TopBar } from "../components/Chrome";
import { ErrorNote, Loading } from "../components/Feedback";
import { AnswerInput, FlagButton, QUESTION_FLAGGED, Verdict } from "../components/Answer";
import { api, type AnswerResult } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useLoad } from "../lib/useLoad";

/** Keyed so each fix in a queue starts fresh: no answer or verdict left from the one before. */
export function Fix() {
  const { attemptId = "" } = useParams();
  return <FixFlow key={attemptId} attemptId={attemptId} />;
}

function FixFlow({ attemptId }: { attemptId: string }) {
  const [params] = useSearchParams();
  const queue = (params.get("queue") ?? "").split(",").filter(Boolean);
  const navigate = useNavigate();
  const { refresh } = useAuth();
  const fix = useLoad(async () => {
    const r = await api.fix(attemptId);
    void refresh();
    return r;
  }, [attemptId]);
  const [response, setResponse] = useState("");
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (fix.loading && !fix.data)
    return (
      <main className="screen screen--flow">
        <Loading label="Working out where it went wrong" />
      </main>
    );
  if (!fix.data)
    return (
      <main className="screen screen--flow">
        <TopBar fallback="/" close />
        <ErrorNote message={fix.error?.message ?? "Could not load the fix."} onRetry={fix.reload} />
      </main>
    );
  const { conceptTitle, explanation, question } = fix.data;

  function next() {
    const [head, ...rest] = queue;
    if (head)
      navigate(`/fix/${head}${rest.length ? `?queue=${rest.join(",")}` : ""}`, { replace: true });
    else navigate(-1);
  }

  return (
    <main className="screen screen--flow">
      <TopBar title={queue.length ? `${queue.length} more to fix` : "Fix"} fallback="/" close />
      <span className="eyebrow">{conceptTitle}</span>
      <div className="card card--gold stack">
        <h2>Here is the catch</h2>
        <p style={{ fontSize: 16, lineHeight: 1.6 }}>{explanation}</p>
      </div>
      <h2>Try a fresh one</h2>
      <p>{question.prompt}</p>
      <AnswerInput question={question} value={response} onChange={setResponse} result={result} />
      {result && <Verdict result={result} type={question.type} />}
      {result && (
        <FlagButton flag={() => api.flagQuestion(question.id)} thanks={QUESTION_FLAGGED} />
      )}
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <Dock flow>
        {!result ? (
          <button
            type="button"
            className="button button--primary"
            disabled={!response.trim() || busy}
            onClick={async () => {
              setBusy(true);
              setError("");
              try {
                setResult(await api.answer(question.id, response));
              } catch (err) {
                setError(err instanceof Error ? err.message : "Could not check your answer.");
              } finally {
                setBusy(false);
              }
            }}
          >
            {busy ? "Checking" : "Check"}
          </button>
        ) : (
          <button type="button" className="button button--primary" onClick={next}>
            {queue.length ? "Next fix" : "Done"}
          </button>
        )}
      </Dock>
    </main>
  );
}
