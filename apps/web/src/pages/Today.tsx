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
import { LogoMark } from "../components/Logo";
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
  refresh: "Still shaky",
  bite: "New",
};

export function Today() {
  const { me } = useAuth();
  const [minutes, setMinutes] = useState<(typeof LENGTHS)[number]>(5);
  const today = useLoad(() => api.today(minutes), [minutes]);
  const navigate = useNavigate();
  const example = useExampleCourse();
  const [startNew, setStartNew] = useState(false);

  const t = today.data;
  const unfinished = loadSession();
  const resume =
    !startNew && unfinished && unfinished.index > 0 && unfinished.index < unfinished.items.length
      ? unfinished
      : null;
  const items = resume ? resume.items.slice(resume.index) : (t?.items ?? []);
  return (
    <main className="screen">
      <h1>{greeting(me?.user.displayName ?? "there")}</h1>

      {t?.nextExam && (
        <div className="spread">
          <div className="stack" style={{ gap: 4 }}>
            <span className="big-number">{t.nextExam.daysLeft || "Today"}</span>
            <span className="muted">
              {t.nextExam.daysLeft > 0 && `day${t.nextExam.daysLeft === 1 ? "" : "s"} to `}
              {t.nextExam.courseTitle}
            </span>
          </div>
          <LogoMark size={64} />
        </div>
      )}

      {today.loading && !t && <Loading label="Planning your session" />}
      {today.error && <ErrorNote message={today.error.message} onRetry={today.reload} />}

      {t && t.courseCount === 0 && (
        <Empty
          title="Start with one course"
          action={
            <div className="stack" style={{ width: "100%" }}>
              <button
                type="button"
                className="button button--primary"
                onClick={example.start}
                disabled={example.busy}
              >
                {example.busy ? example.message : "Try a sample"}
              </button>
              <Link to="/courses/new" className="button">
                Add my course
              </Link>
              <Link to="/courses/new?join=1" className="button button--quiet">
                Use a share code
              </Link>
              {example.error && <div className="alert">{example.error}</div>}
            </div>
          }
        />
      )}

      {t && t.courseCount > 0 && t.conceptCount === 0 && (
        <Empty
          title="Your course needs notes"
          action={
            <Link to="/courses" className="button button--primary">
              Finish set-up
            </Link>
          }
        />
      )}

      {t && t.conceptCount > 0 && (
        <>
          {!resume && (
            <div className="chips" role="radiogroup" aria-label="Session length">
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
          )}

          {items.length === 0 ? (
            <Empty
              title="All caught up"
              action={
                <Link to="/courses" className="button">
                  Take a quiz
                </Link>
              }
            />
          ) : (
            <ul className="card rows">
              {items.map((item) => (
                <li key={`${item.type}-${item.conceptId}`} className="list-row">
                  <span className="list-row__text">
                    {item.title}
                    {item.type === "bite" && item.reason && (
                      <span className="small muted" style={{ display: "block" }}>
                        {item.reason}
                      </span>
                    )}
                  </span>
                  <span className="list-row__side">{TYPE_LABEL[item.type]}</span>
                </li>
              ))}
            </ul>
          )}

          {items.length > 0 && (
            <Dock>
              {resume ? (
                <>
                  <Link to="/session" className="button button--primary">
                    Resume
                    <span className="button__note">{items.length} left</span>
                  </Link>
                  <button
                    type="button"
                    className="button button--quiet"
                    onClick={() => setStartNew(true)}
                  >
                    New session
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  className="button button--primary"
                  onClick={() => {
                    startSession(items);
                    navigate("/session");
                  }}
                >
                  Start
                  <span className="button__note">
                    {items.reduce((sum, i) => sum + i.minutes, 0)} min
                  </span>
                </button>
              )}
            </Dock>
          )}
        </>
      )}
    </main>
  );
}
