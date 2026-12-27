/**
 * Profile (FR-80 to FR-84, FR-65, FR-03): plan and limits up front, your own AI key, what Wau
 * remembers, and account actions.
 * Intent: no surprise limits (lesson from competitor complaints). Credits, builds and the reset
 * time are always visible, and paying is never required to keep studying what you have.
 */
import { useState, type FormEvent } from "react";
import { Link, useNavigate } from "react-router";
import { ErrorNote, Meter, Toast } from "../components/Feedback";
import { Icon } from "../components/Icon";
import { api, ApiError } from "../lib/api";
import { useAuth } from "../lib/auth";

const PLAN_NAME = { free: "Free plan", semester: "Semester Pass", monthly: "Monthly Pro" } as const;

export function Profile() {
  const { me, refresh, signOut } = useAuth();
  const navigate = useNavigate();
  const [key, setKey] = useState("");
  const [keyError, setKeyError] = useState("");
  const [toast, setToast] = useState("");
  const [showPlans, setShowPlans] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  if (!me)
    return (
      <main className="screen">
        <ErrorNote message="Please sign in again." />
      </main>
    );
  const { user, usage, ai } = me;
  const reset = new Date(usage.credits.resetsAt).toLocaleDateString(undefined, { weekday: "long" });

  async function saveKey(e: FormEvent) {
    e.preventDefault();
    setKeyError("");
    try {
      await api.saveKey(key);
      setKey("");
      await refresh();
      setToast("Key saved. Generation now uses your key.");
    } catch (err) {
      setKeyError(err instanceof ApiError ? err.message : "Could not save the key.");
    }
  }

  return (
    <main className="screen">
      <div className="stack" style={{ gap: 2 }}>
        <h1>{user.displayName}</h1>
        <p className="muted small">{user.email}</p>
      </div>

      <section className="card stack">
        <div className="spread">
          <h2>{PLAN_NAME[usage.plan]}</h2>
          {user.planExpiresAt && usage.plan !== "free" && (
            <span className="tag">Until {new Date(user.planExpiresAt).toLocaleDateString()}</span>
          )}
        </div>
        {ai.mode === "hosted" ? (
          <>
            <div className="stack" style={{ gap: 6 }}>
              <div className="spread small">
                <span>Credits this week</span>
                <strong>
                  {usage.credits.remaining} of {usage.credits.allowance} left
                </strong>
              </div>
              <Meter
                value={usage.credits.remaining / usage.credits.allowance}
                label="Credits left"
              />
              <span className="small muted">Resets {reset}. Reviews are always free.</span>
            </div>
            <div className="spread small">
              <span>Course builds</span>
              <strong>
                {usage.builds.remaining} of {usage.builds.limit} left
              </strong>
            </div>
          </>
        ) : (
          <p className="small muted">
            {ai.mode === "byok"
              ? "You are using your own AI key, so there are no limits."
              : "Offline draft mode: content is built from your notes with simple rules, and nothing is charged."}
          </p>
        )}
        {usage.plan === "free" && (
          <button
            type="button"
            className="button button--primary"
            onClick={() => setShowPlans((s) => !s)}
          >
            See plans
          </button>
        )}
        {showPlans && (
          <div className="stack">
            <div className="card card--gold stack" style={{ gap: 4 }}>
              <div className="spread">
                <h3>Semester Pass</h3>
                <strong>RM 39</strong>
              </div>
              <p className="small">
                4 months, 300 credits a week, 8 course builds. Prepaid, never renews by itself.
              </p>
            </div>
            <div className="card stack" style={{ gap: 4 }}>
              <div className="spread">
                <h3>Monthly Pro</h3>
                <strong>RM 14.90</strong>
              </div>
              <p className="small">300 credits a week, 2 course builds a month.</p>
            </div>
            <p className="small muted">
              Online payment with FPX and e-wallets is coming soon. Until then, campus codes are
              available from Wau ambassadors.
            </p>
          </div>
        )}
      </section>

      <section className="card stack">
        <div className="row">
          <Icon name="key" />
          <h2>Your own AI key</h2>
        </div>
        {ai.keyLast4 ? (
          <>
            <p className="small">
              Saved key ending in {ai.keyLast4}. Generation uses it and costs no credits.
            </p>
            <button
              type="button"
              className="button"
              onClick={async () => {
                await api.deleteKey();
                await refresh();
                setToast("Key removed.");
              }}
            >
              Remove key
            </button>
          </>
        ) : (
          <form className="stack" onSubmit={saveKey}>
            <p className="small muted">
              Have an Anthropic API key? Add it for unlimited generation. It is encrypted and never
              shown again.
            </p>
            <label className="field">
              <span className="sr-only">Anthropic API key</span>
              <input
                className="input"
                type="password"
                value={key}
                onChange={(e) => setKey(e.target.value)}
                placeholder="sk-ant-..."
                autoComplete="off"
              />
            </label>
            {keyError && <div className="alert">{keyError}</div>}
            <button className="button" disabled={!key.trim()}>
              Save key
            </button>
          </form>
        )}
      </section>

      <Link to="/profile/memory" className="card card--link spread">
        <div className="row">
          <Icon name="brain" />
          <div>
            <h3>What Wau remembers</h3>
            <span className="small muted">Your weak spots and strengths, per course</span>
          </div>
        </div>
        <Icon name="next" />
      </Link>

      <section className="stack">
        <button
          type="button"
          className="button"
          onClick={async () => {
            await signOut();
            navigate("/", { replace: true });
          }}
        >
          Sign out
        </button>
        {!confirmDelete ? (
          <button
            type="button"
            className="button button--quiet"
            onClick={() => setConfirmDelete(true)}
          >
            Delete my account
          </button>
        ) : (
          <div className="card card--bad stack">
            <p className="small">
              This deletes your account, courses and progress for good. Export your courses first if
              you want to keep them.
            </p>
            <button
              type="button"
              className="button button--danger"
              onClick={async () => {
                await api.deleteAccount();
                await signOut();
                navigate("/", { replace: true });
              }}
            >
              Delete everything
            </button>
            <button type="button" className="button" onClick={() => setConfirmDelete(false)}>
              Keep my account
            </button>
          </div>
        )}
      </section>
      {toast && <Toast message={toast} onDone={() => setToast("")} />}
    </main>
  );
}
