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
      <div className="stack" style={{ marginBlock: "24px 12px" }}>
        <h1>See the whole course.</h1>
        <p className="muted">Then learn it, five minutes at a time.</p>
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
          Sign up
        </button>
        <button
          type="button"
          role="tab"
          className="chip"
          aria-pressed={mode === "signin"}
          aria-selected={mode === "signin"}
          onClick={() => setMode("signin")}
        >
          Sign in
        </button>
      </div>

      <form className="stack" onSubmit={submit}>
        {mode === "signup" && (
          <label className="field">
            <span className="field__label">Name</span>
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
            placeholder={mode === "signup" ? "8 characters or more" : undefined}
            required
          />
        </label>
        {error && <div className="alert">{error}</div>}
        <button className="button button--primary" disabled={busy}>
          {busy ? "One moment" : mode === "signup" ? "Create account" : "Sign in"}
        </button>
      </form>
    </main>
  );
}
