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
import { daysUntil, type ExamKind, type Job, type SourceKind } from "@wau/core";
import { Dock, TopBar } from "../components/Chrome";
import { ErrorNote, Loading, Meter, Toast } from "../components/Feedback";
import { Icon } from "../components/Icon";
import { api, ApiError, type CourseDetail } from "../lib/api";
import { useAuth } from "../lib/auth";
import { useJob } from "../lib/jobs";
import { useLoad } from "../lib/useLoad";

const EXAM_OPTIONS: { kind: ExamKind; label: string; detail: string; cost: number }[] = [
  { kind: "quiz", label: "Quick quiz", detail: "5 questions, 5 minutes", cost: 3 },
  { kind: "midterm", label: "Midterm", detail: "15 questions, 30 minutes", cost: 8 },
  { kind: "final", label: "Final", detail: "25 questions, 60 minutes", cost: 12 },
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
          <p className="small muted">You can leave this screen. The map keeps building.</p>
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
          <h2>1. Lecture notes</h2>
          {notes.length > 0 && <span className="tag tag--good">{notes.length} added</span>}
        </div>
        <p className="small muted">
          Slides or notes as PDF, DOCX, TXT or Markdown. Wau builds the map from these.
        </p>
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
          <h2>2. Past year papers</h2>
          {papers.length > 0 && <span className="tag tag--good">{papers.length} added</span>}
        </div>
        <p className="small muted">
          Optional, but they show what the exam really asks and shape your mock exams.
        </p>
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
          Build my course map
        </button>
        {me?.ai.mode === "hosted" && builds && (
          <span className="small muted center">
            Uses 1 of your {builds.remaining} course builds left
          </span>
        )}
        {notes.length === 0 && (
          <span className="small muted center">Add at least one notes file first.</span>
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
  const mastered = concepts.filter((c) => c.mastery >= 0.8).length;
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
      setToast(
        copied ? "Code copied. Send it to your classmates." : "Send this code to classmates.",
      );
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
      <TopBar fallback="/courses" title="Courses" />
      <div className="stack" style={{ gap: 6 }}>
        <h1>{course.title}</h1>
        <p className="muted small">
          {mastered} of {concepts.length} mastered
          {daysLeft !== null && daysLeft >= 0
            ? `. Exam in ${daysLeft} day${daysLeft === 1 ? "" : "s"}`
            : ""}
        </p>
        <Meter
          value={concepts.length ? mastered / concepts.length : 0}
          good
          label="Course mastered"
        />
      </div>

      <div className="card card--ink stack" style={{ gap: 6 }}>
        <span className="eyebrow" style={{ color: "var(--gold)" }}>
          The big problem
        </span>
        <p style={{ fontSize: 17, fontWeight: 600 }}>{course.bigProblem}</p>
      </div>

      {activeExamId && (
        <div className="card card--gold spread">
          <h3>You have an unfinished exam</h3>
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

      {modules.map((m, i) => (
        <section key={m.id} className="module">
          <div className="module__title">
            <span className="module__num">{i + 1}</span>
            <h2>{m.title}</h2>
          </div>
          {m.summary && <p className="small muted">{m.summary}</p>}
          <ul className="concepts">
            {m.concepts.map((c) => (
              <li key={c.id}>
                <Link to={`/learn/${c.id}`} className="concept">
                  <span className="concept__title">{c.title}</span>
                  {c.mastery >= 0.8 ? (
                    <span className="tag tag--good">Mastered</span>
                  ) : !c.studied ? (
                    <span className="tag">New</span>
                  ) : (
                    <span className="tag">Learning</span>
                  )}
                  <span className="concept__meta">
                    <Meter
                      value={c.mastery}
                      thin
                      good={c.mastery >= 0.8}
                      label={`${c.title} mastery`}
                    />
                    <span>{c.hitsLabel}</span>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="stack">
        <h2>Practise like the real exam</h2>
        {EXAM_OPTIONS.map((o) => (
          <button
            key={o.kind}
            type="button"
            className="card card--link spread"
            style={{ textAlign: "left", font: "inherit", color: "inherit" }}
            onClick={() => startExam(o.kind)}
            disabled={busy !== null || Boolean(activeExamId)}
          >
            <div className="stack" style={{ gap: 2 }}>
              <h3>{busy === o.kind ? "Writing your questions" : o.label}</h3>
              <span className="small muted">{o.detail}</span>
            </div>
            <span className="tag">{hosted ? `${o.cost} credits` : "Free"}</span>
          </button>
        ))}
        {error && (
          <div className="alert" role="alert">
            {error}
          </div>
        )}
      </section>

      <section className="stack">
        <h2>Course tools</h2>
        <div className="card stack">
          {shareCode ? (
            <div className="stack" style={{ gap: 4 }}>
              <span className="eyebrow">Share code</span>
              <span className="code">{shareCode}</span>
              <span className="small muted">
                Classmates enter this to get their own copy of the map. Your files stay private.
              </span>
            </div>
          ) : (
            <button type="button" className="button" onClick={share}>
              <Icon name="share" size={20} /> Share this map with classmates
            </button>
          )}
          <a className="button" href={api.exportUrl(course.id)} download>
            <Icon name="download" size={20} /> Export everything
          </a>
          <DeleteCourse courseId={course.id} />
        </div>
      </section>

      <Dock>
        {activeExamId ? (
          <Link to={`/exam/${activeExamId}`} className="button button--primary">
            Resume exam
          </Link>
        ) : nextConcept ? (
          <Link to={`/learn/${nextConcept.id}`} className="button button--primary">
            Continue: {nextConcept.title}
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
      <button type="button" className="button button--quiet" onClick={() => setConfirm(true)}>
        Delete course
      </button>
    );
  }
  return (
    <div className="stack">
      <p className="small">
        This deletes the map, bites and your progress for this course. Export first if you want to
        keep them.
      </p>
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
