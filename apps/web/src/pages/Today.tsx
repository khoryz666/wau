/**
 * Today: the coach screen (FR-70 to FR-73, product principle 1).
 *
 * Intent: open the app, see one plan, press one button. The plan comes from the server planner
 * (due reviews, then weak spots, then new high-weight concepts). New students see a clear first
 * step instead of an empty screen (FR-16, UX-05, UX-08).
 */
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import type { SessionItem } from "@wau/core";
import { Dock } from "../components/Chrome";
import { Empty, ErrorNote, Loading } from "../components/Feedback";
import { useAuth } from "../lib/auth";
import { api } from "../lib/api";
import { useLoad } from "../lib/useLoad";
import { loadSession, startSession } from "../lib/session";
import { useExampleCourse } from "../lib/example";

const LENGTHS = [2, 5, 15] as const;

function greeting(name: string): string {
  const h = new Date().getHours();
  const part = h < 12 ? "Good morning" : h < 18 ? "Good afternoon" : "Good evening";
  return `${part}, ${name}`;
}

const TYPE_LABEL: Record<SessionItem["type"], string> = {
  review: "Review",
  refresh: "Refresh",
  bite: "New",
};

export function Today() {
  const { me } = useAuth();
  const [minutes, setMinutes] = useState<(typeof LENGTHS)[number]>(5);
  const today = useLoad(() => api.today(minutes), [minutes]);
  const navigate = useNavigate();
  const example = useExampleCourse();

  const t = today.data;
  const unfinished = loadSession();
  const canResume =
    unfinished && unfinished.index > 0 && unfinished.index < unfinished.items.length;
  return (
    <main className="screen">
      <div className="stack" style={{ gap: 4 }}>
        <h1>{greeting(me?.user.displayName ?? "there")}</h1>
        {t?.nextExam && (
          <p className="muted">
            {t.nextExam.courseTitle} exam{" "}
            {t.nextExam.daysLeft === 0
              ? "is today"
              : `in ${t.nextExam.daysLeft} day${t.nextExam.daysLeft === 1 ? "" : "s"}`}
          </p>
        )}
      </div>

      {today.loading && !t && <Loading label="Planning your session" />}
      {today.error && <ErrorNote message={today.error.message} onRetry={today.reload} />}

      {t && t.courseCount === 0 && (
        <Empty
          title="Let's start with one course"
          body="Upload your lecture notes and past papers, or try a sample course first to see how Wau works."
          action={
            <div className="stack" style={{ width: "100%" }}>
              <button
                type="button"
                className="button button--primary"
                onClick={example.start}
                disabled={example.busy}
              >
                {example.busy ? example.message : "Try the sample course"}
              </button>
              <Link to="/courses/new" className="button">
                Add my own course
              </Link>
              <Link to="/courses/new?join=1" className="button button--quiet">
                I have a share code
              </Link>
              {example.error && <div className="alert">{example.error}</div>}
            </div>
          }
        />
      )}

      {t && t.courseCount > 0 && t.conceptCount === 0 && (
        <Empty
          title="Finish setting up your course"
          body="Add your notes and build the course map. Then your daily plan appears here."
          action={
            <Link to="/courses" className="button button--primary">
              Go to my courses
            </Link>
          }
        />
      )}

      {t && t.conceptCount > 0 && (
        <>
          <div className="stack" style={{ gap: 8 }}>
            <span className="eyebrow" id="length-label">
              How much time do you have?
            </span>
            <div className="chips" role="radiogroup" aria-labelledby="length-label">
              {LENGTHS.map((m) => (
                <button
                  key={m}
                  type="button"
                  role="radio"
                  className="chip"
                  aria-checked={minutes === m}
                  onClick={() => setMinutes(m)}
                >
                  {m} min
                </button>
              ))}
            </div>
          </div>

          {canResume && (
            <Link to="/session" className="card card--gold card--link spread">
              <div className="stack" style={{ gap: 2 }}>
                <h3>Pick up where you left off</h3>
                <span className="small muted">
                  {unfinished.index} of {unfinished.items.length} done in your last session
                </span>
              </div>
              <span className="tag">Resume</span>
            </Link>
          )}

          {t.items.length === 0 ? (
            <Empty
              title="All caught up"
              body="Nothing is due. A quick quiz shows what to work on next."
              action={
                <Link to="/courses" className="button">
                  Pick a course
                </Link>
              }
            />
          ) : (
            <div className="stack">
              <div className="card card--ink">
                <h2>Your {minutes} minutes</h2>
                <p className="muted small">{summary(t.items)}</p>
              </div>
              {t.items.map((item) => (
                <div key={`${item.type}-${item.conceptId}`} className="card spread">
                  <div className="stack" style={{ gap: 2 }}>
                    <h3>{item.title}</h3>
                    <span className="small muted">
                      {item.courseTitle}. {item.reason}.
                    </span>
                  </div>
                  <span className={`tag ${item.type === "bite" ? "tag--gold" : ""}`}>
                    {TYPE_LABEL[item.type]}
                  </span>
                </div>
              ))}
            </div>
          )}

          {t.items.length > 0 && (
            <Dock>
              <button
                type="button"
                className="button button--primary"
                onClick={() => {
                  startSession(t.items);
                  navigate("/session");
                }}
              >
                Start session
              </button>
            </Dock>
          )}
        </>
      )}
    </main>
  );
}

function summary(items: SessionItem[]): string {
  const reviews = items.filter((i) => i.type !== "bite").length;
  const bites = items.filter((i) => i.type === "bite").length;
  const parts = [];
  if (reviews) parts.push(`${reviews} review${reviews > 1 ? "s" : ""}`);
  if (bites) parts.push(`${bites} new bite${bites > 1 ? "s" : ""}`);
  return `${parts.join(" and ")}, about ${items.reduce((s, i) => s + i.minutes, 0)} minutes.`;
}
