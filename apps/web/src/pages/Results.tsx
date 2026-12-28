/**
 * Exam results (FR-54, FR-55): the score, then what to fix.
 * Intent: lead with what to do next. Wrong answers come first, each with the reason and a Fix
 * button; Fix all queues them so the student never has to pick.
 */
import { useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { CREDIT_COST } from "@wau/core";
import { Dock, TopBar } from "../components/Chrome";
import { FlagButton, QUESTION_FLAGGED } from "../components/Answer";
import { ErrorNote, Loading } from "../components/Feedback";
import { api } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useLoad } from "../lib/useLoad";

const credits = (fixes: number) => {
  const n = fixes * CREDIT_COST.fix;
  return `${n} credit${n === 1 ? "" : "s"}`;
};

export function Results() {
  const { examId = "" } = useParams();
  const navigate = useNavigate();
  const results = useLoad(() => api.results(examId), [examId]);
  const { me } = useAuth();
  const hosted = me?.ai.mode === "hosted";
  const [open, setOpen] = useState<string | null>(null);

  if (results.loading && !results.data)
    return (
      <main className="screen screen--flow">
        <Loading label="Loading results" />
      </main>
    );
  if (!results.data)
    return (
      <main className="screen screen--flow">
        <TopBar fallback="/courses" />
        <ErrorNote message={results.error?.message ?? "Not found."} onRetry={results.reload} />
      </main>
    );
  const { exam, items, courseTitle } = results.data;
  const wrong = items.filter((i) => i.attempt && !i.attempt.correct);
  const right = items.filter((i) => i.attempt?.correct);
  const score = Math.round((exam.score ?? 0) * 10) / 10;

  return (
    <main className="screen screen--flow">
      <TopBar title={courseTitle} fallback={`/courses/${exam.courseId}`} close />
      <div className="stack" style={{ gap: 4 }}>
        <span className="eyebrow">Your score</span>
        <div className="big-number">
          {score} of {exam.maxScore}
        </div>
        <p className="muted">
          {wrong.length === 0
            ? "Nothing to fix. Well done."
            : `${wrong.length} answer${wrong.length > 1 ? "s" : ""} to fix. Fixing now is the fastest way to raise your score.`}
        </p>
      </div>

      {wrong.map((i) => (
        <div key={i.question.id} className="card stack" style={{ gap: 8 }}>
          <div className="spread">
            <span className="eyebrow">{i.conceptTitle}</span>
            <span className="tag tag--bad">{Math.round((i.attempt?.score ?? 0) * 100)}%</span>
          </div>
          <h3>{i.question.prompt}</h3>
          <p className="small">{i.attempt?.misconception ?? i.attempt?.feedback}</p>
          {open === i.question.id && (
            <div className="stack small" style={{ gap: 6 }}>
              <p>
                <strong>You wrote:</strong> {i.attempt?.response || "No answer"}
              </p>
              <p>
                <strong>A strong answer:</strong> {i.question.answer}
              </p>
              <p className="muted">{i.attempt?.feedback}</p>
              <FlagButton flag={() => api.flagQuestion(i.question.id)} thanks={QUESTION_FLAGGED} />
            </div>
          )}
          <div className="row">
            <Link
              to={`/fix/${i.attempt!.id}`}
              className="button button--primary"
              style={{ minHeight: 44 }}
            >
              Fix this
              {hosted && <span className="button__note">{credits(1)}</span>}
            </Link>
            <button
              type="button"
              className="button"
              style={{ minHeight: 44 }}
              onClick={() => setOpen(open === i.question.id ? null : i.question.id)}
            >
              {open === i.question.id ? "Hide" : "Details"}
            </button>
          </div>
        </div>
      ))}

      {right.length > 0 && (
        <div className="card card--good">
          <h3>{right.length} correct</h3>
          <p className="small">
            {right
              .map((i) => i.conceptTitle)
              .filter((t, n, a) => a.indexOf(t) === n)
              .join(", ")}
          </p>
        </div>
      )}

      <Dock flow>
        {wrong.length > 0 ? (
          <button
            type="button"
            className="button button--primary"
            onClick={() => {
              const [first, ...rest] = wrong.map((w) => w.attempt!.id);
              navigate(`/fix/${first}${rest.length ? `?queue=${rest.join(",")}` : ""}`);
            }}
          >
            {wrong.length === 1 ? "Fix it now" : `Fix all ${wrong.length}`}
            {hosted && <span className="button__note">{credits(wrong.length)}</span>}
          </button>
        ) : (
          <Link to={`/courses/${exam.courseId}`} className="button button--primary">
            Back to the map
          </Link>
        )}
        {wrong.length > 0 && (
          <Link to={`/courses/${exam.courseId}`} className="button button--quiet">
            Back to the map
          </Link>
        )}
      </Dock>
    </main>
  );
}
