/**
 * Course screen: set-up while there is no map, the course map once there is (FR-12 to FR-26).
 *
 * Intent: top-down first (product principle 3). The big problem sits above everything, then
 * modules, then concepts with how often they are examined and how well the student knows them.
 * The one primary action is always the obvious next step: add notes, build, continue learning,
 * resume an exam, or take a quiz when everything is studied.
 */
import { useCallback, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import {
  CREDIT_COST,
  daysUntil,
  EXAM_FORMAT,
  MASTERED,
  type ExamKind,
  type Job,
  type SourceKind,
} from "@wau/core";
import { Dock, TopBar } from "../components/Chrome";
import { ErrorNote, Loading, Meter, Toast } from "../components/Feedback";
import { MasteryKite } from "../components/Logo";
import { Icon } from "../components/Icon";
import { api, ApiError, type CourseDetail } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useJob } from "../lib/jobs";
import { useLoad } from "../lib/useLoad";

const EXAM_OPTIONS: { kind: ExamKind; label: string }[] = [
  { kind: "quiz", label: "Quick quiz" },
  { kind: "midterm", label: "Midterm" },
  { kind: "final", label: "Final" },
];

export function CourseHome() {
  const { courseId = "" } = useParams();
  const detail = useLoad(() => api.course(courseId), [courseId]);
  const exams = useLoad(() => api.exams(courseId), [courseId]);

  if (detail.loading && !detail.data)
    return (
      <main className="screen">
        <Loading label="Opening your course" />
      </main>
    );
  if (detail.error || !detail.data) {
    return (
      <main className="screen">
        <TopBar fallback="/courses" />
        <ErrorNote message={detail.error?.message ?? "Course not found."} onRetry={detail.reload} />
      </main>
    );
  }
  const d = detail.data;
  const hasMap = d.modules.length > 0;
  const building = d.job && (d.job.status === "queued" || d.job.status === "running");
  const activeExam = exams.data?.exams.find((e) => e.status === "in_progress") ?? null;

  return hasMap && !building ? (
    <CourseMap
      detail={d}
      activeExamId={activeExam?.id ?? null}
      reload={() => {
        detail.reload();
        exams.reload();
      }}
    />
  ) : (
    <CourseSetup detail={d} reload={detail.reload} />
  );
}

// ---------- set-up ----------

function CourseSetup({ detail, reload }: { detail: CourseDetail; reload: () => void }) {
  const { me, refresh } = useAuth();
  const [uploading, setUploading] = useState<SourceKind | null>(null);
  const [error, setError] = useState("");
  const [startedJob, setStartedJob] = useState<Job | null>(null);
  const onDone = useCallback(() => {
    void refresh();
    reload();
  }, [refresh, reload]);
  const job = useJob(startedJob ?? detail.job, onDone);
  const notesInput = useRef<HTMLInputElement>(null);
  const papersInput = useRef<HTMLInputElement>(null);
  const { course, files } = detail;
  const notes = files.filter((f) => f.kind === "notes");
  const papers = files.filter((f) => f.kind === "past_paper");
  const running = job && (job.status === "queued" || job.status === "running");

  async function upload(kind: SourceKind, list: FileList | null) {
    if (!list?.length) return;
    setUploading(kind);
    setError("");
    try {
      for (const file of Array.from(list)) await api.uploadFile(course.id, file, kind);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Upload failed.");
    } finally {
      setUploading(null);
      reload(); // Also after an error: files before the bad one were saved.
    }
  }

  async function remove(fileId: string) {
    await api.removeFile(course.id, fileId).catch(() => undefined);
    reload();
  }

  async function build() {
    setError("");
    try {
      const { job: started } = await api.build(course.id);
      setStartedJob(started);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not start the build.");
    }
  }

  if (running) {
    return (
      <main className="screen screen--flow" style={{ justifyContent: "center" }}>
        <div className="stack center" style={{ alignItems: "center" }}>
          <div className="spinner" />
          <h2>Building your course map</h2>
          <p className="muted" role="status">
            {job.message || "Starting"}
          </p>
          <div style={{ width: "100%" }}>
            <Meter value={job.progress} label="Build progress" />
          </div>
          <p className="small muted">It keeps building if you leave.</p>
          <Link to="/courses" className="button button--quiet">
            Back to courses
          </Link>
        </div>
      </main>
    );
  }

  const builds = me?.usage.builds;
  return (
    <main className="screen">
      <TopBar fallback="/courses" />
      <h1>{course.title}</h1>
      {job?.status === "failed" && <div className="alert">{job.error ?? "The build failed."}</div>}

      <section className="stack">
        <div className="spread">
          <h2>Lecture notes</h2>
          <span className="small muted">PDF, DOCX, TXT or MD</span>
        </div>
        <FileList files={notes} onRemove={remove} />
        <button
          type="button"
          className="button"
          onClick={() => notesInput.current?.click()}
          disabled={uploading !== null}
        >
          <Icon name="upload" size={20} />{" "}
          {uploading === "notes" ? "Reading the file" : "Add notes"}
        </button>
        <input
          ref={notesInput}
          type="file"
          accept=".pdf,.docx,.txt,.md"
          multiple
          hidden
          onChange={(e) => {
            void upload("notes", e.target.files);
            e.target.value = "";
          }}
        />
      </section>

      <section className="stack">
        <div className="spread">
          <h2>Past papers</h2>
          <span className="small muted">Optional</span>
        </div>
        <FileList files={papers} onRemove={remove} />
        <button
          type="button"
          className="button"
          onClick={() => papersInput.current?.click()}
          disabled={uploading !== null}
        >
          <Icon name="upload" size={20} />{" "}
          {uploading === "past_paper" ? "Reading the file" : "Add past papers"}
        </button>
        <input
          ref={papersInput}
          type="file"
          accept=".pdf,.docx,.txt,.md"
          multiple
          hidden
          onChange={(e) => {
            void upload("past_paper", e.target.files);
            e.target.value = "";
          }}
        />
      </section>

      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}

      <Dock>
        <button
          type="button"
          className="button button--primary"
          disabled={notes.length === 0}
          onClick={build}
        >
          {notes.length === 0 ? "Add notes to start" : "Build course map"}
        </button>
        {me?.ai.mode === "hosted" && builds && (
          <span className="small muted center">
            {builds.remaining} build{builds.remaining === 1 ? "" : "s"} left
          </span>
        )}
      </Dock>
    </main>
  );
}

function FileList({
  files,
  onRemove,
}: {
  files: CourseDetail["files"];
  onRemove: (id: string) => void;
}) {
  if (files.length === 0) return null;
  return (
    <div className="stack" style={{ gap: 8 }}>
      {files.map((f) => (
        <div key={f.id} className="card spread" style={{ padding: "10px 8px 10px 14px" }}>
          <div className="row" style={{ minWidth: 0 }}>
            <Icon name="file" size={20} />
            <div style={{ minWidth: 0 }}>
              <div
                style={{
                  fontWeight: 600,
                  overflow: "hidden",
                  textOverflow: "ellipsis",
                  whiteSpace: "nowrap",
                }}
              >
                {f.filename}
              </div>
              <div className="small muted">
                {f.pageCount
                  ? `${f.pageCount} pages`
                  : `${f.charCount.toLocaleString()} characters`}
              </div>
            </div>
          </div>
          <button
            type="button"
            className="icon-button"
            aria-label={`Remove ${f.filename}`}
            onClick={() => onRemove(f.id)}
          >
            <Icon name="trash" size={20} />
          </button>
        </div>
      ))}
    </div>
  );
}

// ---------- map ----------

function CourseMap({
  detail,
  activeExamId,
  reload,
}: {
  detail: CourseDetail;
  activeExamId: string | null;
  reload: () => void;
}) {
  const { me, refresh } = useAuth();
  const navigate = useNavigate();
  const [busy, setBusy] = useState<ExamKind | null>(null);
  const [error, setError] = useState("");
  const [toast, setToast] = useState("");
  const [shareCode, setShareCode] = useState(detail.shareCode);
  const { course, modules } = detail;
  const concepts = modules.flatMap((m) => m.concepts);
  const nextConcept = concepts.find((c) => !c.studied);
  const mastered = concepts.filter((c) => c.mastery >= MASTERED).length;
  const hosted = me?.ai.mode === "hosted";
  const daysLeft = course.examDate ? daysUntil(course.examDate, new Date()) : null;

  async function startExam(kind: ExamKind) {
    setBusy(kind);
    setError("");
    try {
      const exam = await api.createExam(course.id, kind);
      void refresh();
      navigate(`/exam/${exam.exam.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not create the exam.");
      setBusy(null);
    }
  }

  async function share() {
    try {
      const { code } = await api.share(course.id);
      setShareCode(code);
      // The clipboard is missing on plain HTTP and can be refused; the code is on screen either way.
      const copied = await navigator.clipboard?.writeText(code).then(
        () => true,
        () => false,
      );
      setToast(copied ? "Code copied" : "Send this code to classmates");
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not share.");
    }
  }

  async function abandon() {
    if (!activeExamId) return;
    await api.abandonExam(activeExamId).catch(() => undefined);
    reload();
  }

  return (
    <main className="screen">
      <TopBar fallback="/courses" />
      <div className="stack" style={{ gap: 8 }}>
        <h1>{course.title}</h1>
        <Meter
          value={concepts.length ? mastered / concepts.length : 0}
          good
          label="Course mastered"
        />
        <p className="spread muted small">
          <span>
            {mastered} of {concepts.length} mastered
          </span>
          {daysLeft !== null && daysLeft >= 0 && (
            <span>
              {daysLeft === 0 ? "Exam today" : `${daysLeft} day${daysLeft === 1 ? "" : "s"} left`}
            </span>
          )}
        </p>
      </div>

      <div className="quote">
        <span className="eyebrow">The big problem</span>
        <p className="lead">{course.bigProblem}</p>
      </div>

      {activeExamId && (
        <div className="card spread" style={{ paddingBlock: 8 }}>
          <h3>Unfinished exam</h3>
          <button
            type="button"
            className="button button--quiet"
            style={{ width: "auto" }}
            onClick={abandon}
          >
            Abandon
          </button>
        </div>
      )}

      <div className="card rows">
        {modules.map((m, i) => {
          const known = m.concepts.filter((c) => c.mastery >= MASTERED).length;
          return (
            <details key={m.id} open={m.concepts.some((c) => c.id === nextConcept?.id)}>
              <summary className="list-row">
                <span className="module__num">{i + 1}</span>
                <h3 className="list-row__text">{m.title}</h3>
                <span className="list-row__side" aria-label={`${known} mastered`}>
                  {known}/{m.concepts.length}
                </span>
                <span className="fold__arrow">
                  <Icon name="next" size={20} />
                </span>
              </summary>
              {m.summary && <p className="fold__body small muted">{m.summary}</p>}
              <ul className="rows concepts">
                {m.concepts.map((c) => (
                  <li key={c.id}>
                    <Link to={`/learn/${c.id}`} className="list-row">
                      <MasteryKite value={c.studied ? Math.max(c.mastery, 0.01) : 0} />
                      <span className="list-row__text">
                        {c.title}
                        {c.paperHits > 0 && (
                          <span className="small muted" style={{ display: "block" }}>
                            {c.hitsLabel}
                          </span>
                        )}
                      </span>
                    </Link>
                  </li>
                ))}
              </ul>
            </details>
          );
        })}
      </div>

      <section className="stack">
        <h2>Mock exams</h2>
        <div className="card rows">
          {EXAM_OPTIONS.map((o) => (
            <button
              key={o.kind}
              type="button"
              className="list-row"
              onClick={() => startExam(o.kind)}
              disabled={busy !== null || Boolean(activeExamId)}
            >
              <span className="list-row__text">
                {busy === o.kind ? "Writing your questions" : o.label}
              </span>
              <span className="list-row__side">
                {EXAM_FORMAT[o.kind].minutes} min
                {hosted && `, ${CREDIT_COST[o.kind]} credits`}
              </span>
              <span className="fold__arrow">
                <Icon name="next" size={20} />
              </span>
            </button>
          ))}
        </div>
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
      </section>

      <div className="card rows">
        {shareCode ? (
          <div className="list-row">
            <Icon name="share" size={20} />
            <span className="list-row__text">
              Share code
              <span className="small muted" style={{ display: "block" }}>
                Your files stay private
              </span>
            </span>
            <span className="code">{shareCode}</span>
          </div>
        ) : (
          <button type="button" className="list-row" onClick={share}>
            <Icon name="share" size={20} /> Share map
          </button>
        )}
        <a className="list-row" href={api.exportUrl(course.id)} download>
          <Icon name="download" size={20} /> Export
        </a>
        <DeleteCourse courseId={course.id} />
      </div>

      <Dock>
        {activeExamId ? (
          <Link to={`/exam/${activeExamId}`} className="button button--primary">
            Resume exam
          </Link>
        ) : nextConcept ? (
          <Link to={`/learn/${nextConcept.id}`} className="button button--primary">
            Continue
          </Link>
        ) : (
          <button
            type="button"
            className="button button--primary"
            onClick={() => startExam("quiz")}
            disabled={busy !== null}
          >
            Take a quick quiz
          </button>
        )}
      </Dock>
      {toast && <Toast message={toast} onDone={() => setToast("")} />}
    </main>
  );
}

function DeleteCourse({ courseId }: { courseId: string }) {
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const navigate = useNavigate();
  if (!confirm) {
    return (
      <button type="button" className="list-row" onClick={() => setConfirm(true)}>
        <Icon name="trash" size={20} /> Delete course
      </button>
    );
  }
  return (
    <div className="stack" style={{ padding: 16 }}>
      <p>Delete the map, bites and your progress? Export first to keep them.</p>
      {error && (
        <div className="alert" role="alert">
          {error}
        </div>
      )}
      <div className="row">
        <button
          type="button"
          className="button button--danger"
          onClick={async () => {
            try {
              await api.deleteCourse(courseId);
              navigate("/courses", { replace: true });
            } catch (err) {
              setError(err instanceof ApiError ? err.message : "Could not delete the course.");
            }
          }}
        >
          Delete
        </button>
        <button type="button" className="button" onClick={() => setConfirm(false)}>
          Keep it
        </button>
      </div>
    </div>
  );
}
