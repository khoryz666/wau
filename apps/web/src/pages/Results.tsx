/**
 * Exam results (FR-54, FR-55): the score, then what to fix.
 * Intent: lead with what to do next. Wrong answers come first, one line each; opening one shows the
 * reason, a strong answer and Fix. Fix all queues them so the student never has to pick.
 */
import { Link, useNavigate, useParams } from "react-router";
import { CREDIT_COST } from "@wau/core";
import { Dock, TopBar } from "../components/Chrome";
import { Icon } from "../components/Icon";
import { FlagButton, QUESTION_FLAGGED } from "../components/Answer";
import { ErrorNote, Loading } from "../components/Feedback";
import { api, type ExamResults } from "../lib/api";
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
          {wrong.length === 0 ? "Nothing to fix. Well done." : `${wrong.length} to fix`}
        </p>
      </div>

      {wrong.length > 0 && (
        <div className="card rows">
          {wrong.map((i) => (
            <WrongAnswer key={i.question.id} item={i} hosted={hosted} />
          ))}
        </div>
      )}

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

function WrongAnswer({ item, hosted }: { item: ExamResults["items"][number]; hosted: boolean }) {
  const { question, conceptTitle } = item;
  const attempt = item.attempt!;
  return (
    <details>
      <summary className="list-row">
        <span className="list-row__text">{question.prompt}</span>
        {attempt.score > 0 && <span className="tag">{Math.round(attempt.score * 100)}%</span>}
        <span className="fold__arrow">
          <Icon name="next" size={20} />
        </span>
      </summary>
      <div className="fold__body stack">
        <span className="eyebrow">{conceptTitle}</span>
        {!attempt.response ? (
          <p>Left blank.</p>
        ) : (
          question.type !== "mcq" && <p>{attempt.misconception ?? attempt.feedback}</p>
        )}
        {attempt.response && (
          <p>
            <strong>You wrote:</strong> {attempt.response}
          </p>
        )}
        <p>
          <strong>A strong answer:</strong> {question.answer}
        </p>
        {attempt.response && attempt.misconception && question.type !== "mcq" && (
          <p className="muted">{attempt.feedback}</p>
        )}
        <div className="spread">
          <Link to={`/fix/${attempt.id}`} className="button" style={{ minHeight: 44 }}>
            Fix
            {hosted && <span className="button__note">{credits(1)}</span>}
          </Link>
          <FlagButton flag={() => api.flagQuestion(question.id)} thanks={QUESTION_FLAGGED} />
        </div>
      </div>
    </details>
  );
}
