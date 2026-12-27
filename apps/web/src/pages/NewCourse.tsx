/**
 * Add a course (FR-10, FR-11, FR-26): create one, or join a classmate's shared map with a code.
 * Intent: ask only what is needed now (title, type, optional exam date). Files come next on the
 * course screen, where the student can see what they are building.
 */
import { useState, type FormEvent } from "react";
import { useNavigate, useSearchParams } from "react-router";
import { Dock, TopBar } from "../components/Chrome";
import { api, ApiError } from "../lib/api";

export function NewCourse() {
  const [params] = useSearchParams();
  const [mode, setMode] = useState<"create" | "join">(params.get("join") ? "join" : "create");
  const [title, setTitle] = useState("");
  const [kind, setKind] = useState<"conceptual" | "language">("conceptual");
  const [examDate, setExamDate] = useState("");
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const navigate = useNavigate();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      const { course } =
        mode === "create"
          ? await api.createCourse(title, kind, examDate || null)
          : await api.joinCourse(code);
      navigate(`/courses/${course.id}`, { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return (
    <main className="screen screen--flow">
      <TopBar fallback="/courses" />
      <h1>{mode === "create" ? "New course" : "Join a course"}</h1>
      <div className="chips" role="tablist">
        <button
          type="button"
          role="tab"
          className="chip"
          aria-pressed={mode === "create"}
          aria-selected={mode === "create"}
          onClick={() => setMode("create")}
        >
          Start from my files
        </button>
        <button
          type="button"
          role="tab"
          className="chip"
          aria-pressed={mode === "join"}
          aria-selected={mode === "join"}
          onClick={() => setMode("join")}
        >
          I have a code
        </button>
      </div>

      <form id="course-form" className="stack" onSubmit={submit}>
        {mode === "create" ? (
          <>
            <label className="field">
              <span className="field__label">Course name</span>
              <input
                className="input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Principles of Marketing"
                required
                minLength={2}
              />
            </label>
            <div className="field">
              <span className="field__label" id="kind-label">
                Type of course
              </span>
              <div className="chips" role="radiogroup" aria-labelledby="kind-label">
                <button
                  type="button"
                  role="radio"
                  className="chip"
                  aria-checked={kind === "conceptual"}
                  onClick={() => setKind("conceptual")}
                >
                  Conceptual
                </button>
                <button
                  type="button"
                  role="radio"
                  className="chip"
                  aria-checked={kind === "language"}
                  onClick={() => setKind("language")}
                >
                  Language
                </button>
              </div>
              <span className="hint">
                {kind === "conceptual"
                  ? "Ideas and theory, like marketing, law or psychology."
                  : "Vocabulary, grammar, reading and translation."}{" "}
                Wau does not support calculation or proof courses.
              </span>
            </div>
            <label className="field">
              <span className="field__label">Exam date (optional)</span>
              <input
                className="input"
                type="date"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
              />
              <span className="hint">
                Wau makes sure everything comes back for review before this date.
              </span>
            </label>
          </>
        ) : (
          <label className="field">
            <span className="field__label">Share code</span>
            <input
              className="input code"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              placeholder="ABC234"
              maxLength={6}
              autoCapitalize="characters"
              autoComplete="off"
              required
            />
            <span className="hint">
              You get your own copy of the course map. Your classmate's files are never shared.
            </span>
          </label>
        )}
        {error && <div className="alert">{error}</div>}
      </form>
      <Dock flow>
        <button form="course-form" className="button button--primary" disabled={busy}>
          {busy ? "One moment" : mode === "create" ? "Next: add files" : "Join course"}
        </button>
      </Dock>
    </main>
  );
}
