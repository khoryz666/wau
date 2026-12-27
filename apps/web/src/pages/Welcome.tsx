/**
 * Welcome: sign up or sign in on one screen (UX-08: the first of at most three screens before the
 * first bite). The promise is stated before the form so a new student knows why to sign up.
 */
import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { Wordmark } from "../components/Logo";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";

export function Welcome() {
  const [mode, setMode] = useState<"signup" | "signin">("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const { refresh } = useAuth();
  const navigate = useNavigate();

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError("");
    try {
      if (mode === "signup") await api.signUp(email, password, name);
      else await api.signIn(email, password);
      await refresh();
      navigate("/", { replace: true });
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="screen screen--flow" style={{ justifyContent: "center", paddingBottom: 40 }}>
      <Wordmark />
      <div className="stack" style={{ marginTop: 8 }}>
        <h1>See the whole course. Then learn it, five minutes at a time.</h1>
        <p className="muted">
          Turn your slides and past papers into a course map, short lessons and mock exams that mark
          you instantly.
        </p>
      </div>

      <div className="chips" role="tablist" aria-label="Account">
        <button
          type="button"
          role="tab"
          className="chip"
          aria-pressed={mode === "signup"}
          aria-selected={mode === "signup"}
          onClick={() => setMode("signup")}
        >
          New here
        </button>
        <button
          type="button"
          role="tab"
          className="chip"
          aria-pressed={mode === "signin"}
          aria-selected={mode === "signin"}
          onClick={() => setMode("signin")}
        >
          I have an account
        </button>
      </div>

      <form className="stack" onSubmit={submit}>
        {mode === "signup" && (
          <label className="field">
            <span className="field__label">What should we call you?</span>
            <input
              className="input"
              value={name}
              onChange={(e) => setName(e.target.value)}
              autoComplete="given-name"
              required
            />
          </label>
        )}
        <label className="field">
          <span className="field__label">Email</span>
          <input
            className="input"
            type="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            autoComplete="email"
            required
          />
        </label>
        <label className="field">
          <span className="field__label">Password</span>
          <input
            className="input"
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            autoComplete={mode === "signup" ? "new-password" : "current-password"}
            minLength={mode === "signup" ? 8 : undefined}
            required
          />
          {mode === "signup" && <span className="hint">At least 8 characters.</span>}
        </label>
        {error && <div className="alert">{error}</div>}
        <button className="button button--primary" disabled={busy}>
          {busy ? "One moment" : mode === "signup" ? "Create my account" : "Sign in"}
        </button>
      </form>
      <p className="small muted center">
        Free to start. Everything you make is yours to export, always.
      </p>
    </main>
  );
}
