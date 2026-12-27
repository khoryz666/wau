/**
 * Taking a mock exam (FR-50 to FR-57).
 *
 * Intent: feel like the real paper, minus the stress of losing work. One question per screen, a
 * calm timer, answers saved as you type (resume any time), and time running out submits for you.
 */
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router";
import { Dock, TopBar } from "../components/Chrome";
import { ErrorNote, Loading, Meter } from "../components/Feedback";
import { AnswerInput } from "../components/Answer";
import { api, ApiError } from "../lib/api";
import { useLoad } from "../lib/useLoad";

const SAVE_DELAY_MS = 600;

export function Exam() {
  const { examId = "" } = useParams();
  const navigate = useNavigate();
  const exam = useLoad(async () => {
    const view = await api.exam(examId);
    return { ...view, clockOffset: Date.parse(view.now) - Date.now() };
  }, [examId]);
  const [index, setIndex] = useState(0);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [now, setNow] = useState(Date.now());
  const saveTimers = useRef<Record<string, ReturnType<typeof setTimeout>>>({});

  useEffect(() => {
    if (exam.data) {
      const { status, courseId } = exam.data.exam;
      if (status === "submitted") navigate(`/exam/${examId}/results`, { replace: true });
      if (status === "abandoned") navigate(`/courses/${courseId}`, { replace: true });
      setAnswers(Object.fromEntries(exam.data.items.map((i) => [i.question.id, i.draft])));
    }
  }, [exam.data, examId, navigate]);

  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  const submit = useCallback(async () => {
    if (submitting) return;
    setSubmitting(true);
    setError("");
    for (const t of Object.values(saveTimers.current)) clearTimeout(t); // Sent with the exam below.
    try {
      await api.submitExam(examId, answers);
      navigate(`/exam/${examId}/results`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Could not submit. Your answers are saved.");
      setSubmitting(false);
    }
  }, [answers, examId, navigate, submitting]);

  const endsAt = exam.data ? new Date(exam.data.endsAt).getTime() : 0;
  const remaining = Math.max(0, endsAt - (now + (exam.data?.clockOffset ?? 0)));
  const timedOut = useRef(false);
  useEffect(() => {
    if (exam.data?.exam.status !== "in_progress" || remaining > 0 || timedOut.current) return;
    timedOut.current = true; // Once only: if it fails, the student retries with the button.
    void submit();
  }, [remaining, exam.data, submit]);

  if (exam.loading && !exam.data)
    return (
      <main className="screen screen--flow">
        <Loading label="Opening your exam" />
      </main>
    );
  if (exam.error || !exam.data)
    return (
      <main className="screen screen--flow">
        <TopBar fallback="/courses" close />
        <ErrorNote message={exam.error?.message ?? "Exam not found."} onRetry={exam.reload} />
      </main>
    );
  if (submitting)
    return (
      <main className="screen screen--flow">
        <Loading label="Marking your answers. Written answers take a few seconds." />
      </main>
    );

  const { items, exam: e, courseTitle } = exam.data;
  const item = items[index]!;
  const q = item.question;
  const totalMs = e.durationMin * 60_000;
  const answered = items.filter((i) => (answers[i.question.id] ?? "").trim()).length;

  function change(value: string) {
    setAnswers((a) => ({ ...a, [q.id]: value }));
    clearTimeout(saveTimers.current[q.id]);
    saveTimers.current[q.id] = setTimeout(
      () => void api.saveDraft(examId, q.id, value).catch(() => undefined),
      SAVE_DELAY_MS,
    );
  }

  const mins = Math.floor(remaining / 60_000);
  const secs = Math.floor((remaining % 60_000) / 1000);
  const last = index === items.length - 1;

  return (
    <main className="screen screen--flow">
      <TopBar
        title={`${courseTitle}, ${e.kind === "quiz" ? "quick quiz" : e.kind}`}
        fallback="/courses"
        close
      />
      <div className="card stack" style={{ gap: 8 }}>
        <div className="spread">
          <span style={{ fontWeight: 700 }} aria-live="off">
            {mins}:{String(secs).padStart(2, "0")} left
          </span>
          <span className="small muted">
            {answered} of {items.length} answered
          </span>
        </div>
        <Meter value={remaining / totalMs} thin label="Time left" />
      </div>
      <span className="eyebrow">
        Question {index + 1} of {items.length}
      </span>
      <h2>{q.prompt}</h2>
      <AnswerInput question={q} value={answers[q.id] ?? ""} onChange={change} />
      <p className="small muted">Answers save as you go. You can close this and resume later.</p>
      {error && <div className="alert">{error}</div>}
      <Dock flow>
        <button
          type="button"
          className="button button--primary"
          onClick={() => (last || remaining === 0 ? void submit() : setIndex(index + 1))}
        >
          {last || remaining === 0
            ? answered < items.length
              ? `Submit with ${items.length - answered} blank`
              : "Submit"
            : "Next question"}
        </button>
        {index > 0 && (
          <button
            type="button"
            className="button button--quiet"
            onClick={() => setIndex(index - 1)}
          >
            Previous question
          </button>
        )}
      </Dock>
    </main>
  );
}
