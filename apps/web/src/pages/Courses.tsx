/** Courses tab: every course with its progress, plus the two ways to add one. */
import { Link } from "react-router";
import { Dock } from "../components/Chrome";
import { Empty, ErrorNote, Loading, Meter } from "../components/Feedback";
import { api } from "../lib/api";
import { useLoad } from "../lib/useLoad";

export function Courses() {
  const courses = useLoad(() => api.courses(), []);
  const list = courses.data?.courses ?? [];
  return (
    <main className="screen">
      <h1>Courses</h1>
      {courses.loading && !courses.data && <Loading label="Loading your courses" />}
      {courses.error && <ErrorNote message={courses.error.message} onRetry={courses.reload} />}
      {courses.data && list.length === 0 && <Empty title="No courses yet" />}
      <div className="stack">
        {list.map((c) => (
          <Link
            key={c.id}
            to={`/courses/${c.id}`}
            className="card card--link stack"
            style={{ gap: 8 }}
          >
            <h2>{c.title}</h2>
            {c.hasMap ? (
              <>
                <Meter
                  value={c.conceptCount ? c.masteredCount / c.conceptCount : 0}
                  good
                  label="Mastered"
                />
                <span className="spread small muted">
                  <span>
                    {c.masteredCount} of {c.conceptCount} mastered
                  </span>
                  {c.examDate && (
                    <span>
                      Exam{" "}
                      {new Date(c.examDate).toLocaleDateString(undefined, {
                        day: "numeric",
                        month: "short",
                        timeZone: "UTC",
                      })}
                    </span>
                  )}
                </span>
              </>
            ) : (
              <span className="small muted">Add notes to start</span>
            )}
          </Link>
        ))}
      </div>
      <Dock>
        <Link to="/courses/new" className="button button--primary">
          Add course
        </Link>
        <Link to="/courses/new?join=1" className="button button--quiet">
          Use a share code
        </Link>
      </Dock>
    </main>
  );
}
