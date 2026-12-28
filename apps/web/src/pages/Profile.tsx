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
import { api, ApiError, type Provider } from "../lib/api";
import { useAuth } from "../lib/auth";

const PLAN_NAME = { free: "Free plan", semester: "Semester Pass", monthly: "Monthly Pro" } as const;

export function Profile() {
  const { me, refresh, signOut } = useAuth();
  const navigate = useNavigate();
  const [key, setKey] = useState("");
  const [provider, setProvider] = useState<Provider>("anthropic");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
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
      await api.saveKey({
        provider,
        apiKey: key,
        baseUrl: provider === "openai-compatible" ? baseUrl : null,
        model: model.trim() || null,
      });
      setKey("");
      await refresh();
      setToast("Key saved");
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
              <span className="small muted">Resets {reset}. Reviews are free.</span>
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
              ? "Your own AI key. No limits."
              : "Offline draft mode. Nothing is charged."}
          </p>
        )}
        {usage.plan === "free" && (
          <button type="button" className="button" onClick={() => setShowPlans((s) => !s)}>
            See plans
          </button>
        )}
        {showPlans && (
          <div className="stack">
            <div className="card stack" style={{ gap: 4 }}>
              <div className="spread">
                <h3>Semester Pass</h3>
                <strong>RM 39</strong>
              </div>
              <p className="small">
                4 months, 300 credits a week, 8 course builds. Never auto-renews.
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
              FPX and e-wallets are coming soon. For now, ask a Wau ambassador for a campus code.
            </p>
          </div>
        )}
      </section>

      <div className="card rows">
        <details>
          <summary className="list-row">
            <Icon name="key" />
            <span className="list-row__text">Your own AI key</span>
            {ai.key && <span className="list-row__side">Ends in {ai.key.last4}</span>}
            <span className="fold__arrow">
              <Icon name="next" size={20} />
            </span>
          </summary>
          <div className="fold__body">
            {ai.key ? (
              <>
                <p style={{ marginBottom: 12 }}>
                  {ai.key.provider === "anthropic" ? "Anthropic" : "OpenAI-compatible"}
                  {ai.key.model ? `, ${ai.key.model}` : ""}. No credits used.
                </p>
                <button
                  type="button"
                  className="button"
                  onClick={async () => {
                    try {
                      await api.deleteKey();
                      await refresh();
                      setToast("Key removed");
                    } catch {
                      setToast("Could not remove the key. Try again.");
                    }
                  }}
                >
                  Remove key
                </button>
              </>
            ) : (
              <form className="stack" onSubmit={saveKey}>
                <p className="small muted">No limits. Stored encrypted, never shown again.</p>
                <div className="field">
                  <span className="field__label" id="provider-label">
                    Provider
                  </span>
                  <div className="chips" role="radiogroup" aria-labelledby="provider-label">
                    <button
                      type="button"
                      role="radio"
                      className="chip"
                      aria-checked={provider === "anthropic"}
                      onClick={() => setProvider("anthropic")}
                    >
                      Anthropic
                    </button>
                    <button
                      type="button"
                      role="radio"
                      className="chip"
                      aria-checked={provider === "openai-compatible"}
                      onClick={() => setProvider("openai-compatible")}
                    >
                      Other
                    </button>
                  </div>
                  {provider === "openai-compatible" && (
                    <span className="hint">Any OpenAI-compatible API.</span>
                  )}
                </div>
                {provider === "openai-compatible" && (
                  <label className="field">
                    <span className="field__label">API address</span>
                    <input
                      className="input"
                      type="url"
                      value={baseUrl}
                      onChange={(e) => setBaseUrl(e.target.value)}
                      placeholder="https://api.example.com/v1"
                      required
                    />
                  </label>
                )}
                <label className="field">
                  <span className="field__label">
                    Model {provider === "anthropic" && <span className="muted">(optional)</span>}
                  </span>
                  <input
                    className="input"
                    value={model}
                    onChange={(e) => setModel(e.target.value)}
                    placeholder="Model name"
                    required={provider === "openai-compatible"}
                    autoComplete="off"
                  />
                </label>
                <label className="field">
                  <span className="field__label">API key</span>
                  <input
                    className="input"
                    type="password"
                    value={key}
                    onChange={(e) => setKey(e.target.value)}
                    autoComplete="off"
                  />
                </label>
                {keyError && <div className="alert">{keyError}</div>}
                <button className="button" disabled={!key.trim()}>
                  Save key
                </button>
              </form>
            )}
          </div>
        </details>
        <Link to="/profile/memory" className="list-row">
          <Icon name="brain" />
          <span className="list-row__text">What Wau remembers</span>
          <span className="fold__arrow">
            <Icon name="next" size={20} />
          </span>
        </Link>
      </div>

      <div className="card rows">
        <button
          type="button"
          className="list-row"
          onClick={async () => {
            await signOut();
            navigate("/", { replace: true });
          }}
        >
          Sign out
        </button>
        {!confirmDelete ? (
          <button type="button" className="list-row" onClick={() => setConfirmDelete(true)}>
            Delete my account
          </button>
        ) : (
          <div className="stack" style={{ padding: 16 }}>
            <p>Delete your account, courses and progress for good? Export first to keep them.</p>
            <button
              type="button"
              className="button button--danger"
              onClick={async () => {
                try {
                  await api.deleteAccount();
                } catch {
                  setToast("Could not delete your account. Try again.");
                  return;
                }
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
      </div>
      {toast && <Toast message={toast} onDone={() => setToast("")} />}
    </main>
  );
}
