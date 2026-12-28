/**
 * A single spaced review (FR-72): one stored question, marked locally, no credits.
 * Intent: quick retrieval with immediate feedback. Used inside a session.
 */
import { useState } from "react";
import { Dock } from "../components/Chrome";
import { ErrorNote, Loading } from "../components/Feedback";
import { AnswerInput, FlagButton, QUESTION_FLAGGED, Verdict } from "../components/Answer";
import { api, type AnswerResult } from "../lib/api";
import { useLoad } from "../lib/useLoad";

export function ReviewCard({
  conceptId,
  onDone,
}: {
  conceptId: string;
  onDone: (correct: boolean) => void;
}) {
  const review = useLoad(() => api.review(conceptId), [conceptId]);
  const [response, setResponse] = useState("");
  const [result, setResult] = useState<AnswerResult | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (review.loading && !review.data)
    return (
      <main className="screen screen--flow">
        <Loading label="Finding a question" />
      </main>
    );
  if (review.error || !review.data) {
    return (
      <main className="screen screen--flow">
        <ErrorNote
          message={review.error?.message ?? "Could not load this review."}
          onRetry={review.reload}
        />
        <button type="button" className="button" onClick={() => onDone(false)}>
          Skip
        </button>
      </main>
    );
  }
  const { concept, question } = review.data;

  async function check() {
    setBusy(true);
    setError("");
    try {
      setResult(await api.answer(question.id, response));
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not check your answer.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="screen screen--flow">
      <span className="eyebrow">Review: {concept.title}</span>
      <h2>{question.prompt}</h2>
      <AnswerInput question={question} value={response} onChange={setResponse} result={result} />
      {result && <Verdict result={result} type={question.type} />}
      {result && (
        <FlagButton flag={() => api.flagQuestion(question.id)} thanks={QUESTION_FLAGGED} />
      )}
      {error && <div className="alert">{error}</div>}
      <Dock flow>
        {!result ? (
          <button
            type="button"
            className="button button--primary"
            disabled={!response.trim() || busy}
            onClick={check}
          >
            {busy ? "Checking" : "Check"}
          </button>
        ) : (
          <button
            type="button"
            className="button button--primary"
            onClick={() => onDone(result.correct)}
          >
            Continue
          </button>
        )}
      </Dock>
    </main>
  );
}
