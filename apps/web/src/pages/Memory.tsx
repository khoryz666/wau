/**
 * What Wau remembers (FR-65): every memory entry, grouped open first, each deletable.
 * Intent: memory personalises content, so students must be able to see and remove it.
 */
import { TopBar } from "../components/Chrome";
import { Empty, ErrorNote, Loading } from "../components/Feedback";
import { Icon } from "../components/Icon";
import { api } from "../lib/api";
import { useLoad } from "../lib/useLoad";

const KIND_LABEL = {
  misconception: "Working on",
  strength: "Strong at",
  preference: "Prefers",
} as const;

export function Memory() {
  const memory = useLoad(() => api.memory(), []);
  const entries = memory.data?.entries ?? [];
  return (
    <main className="screen">
      <TopBar fallback="/profile" title="Profile" />
      <h1>What Wau remembers</h1>
      <p className="muted small">
        Wau uses these to shape your next bites and questions. Delete anything you do not want used.
      </p>
      {memory.loading && !memory.data && <Loading label="Loading" />}
      {memory.error && <ErrorNote message={memory.error.message} onRetry={memory.reload} />}
      {memory.data && entries.length === 0 && (
        <Empty
          title="Nothing yet"
          body="As you answer questions, Wau notes what to work on and what you already know."
        />
      )}
      <div className="stack">
        {entries.map((e) => (
          <div key={e.id} className="card spread" style={{ opacity: e.resolvedAt ? 0.6 : 1 }}>
            <div className="stack" style={{ gap: 4 }}>
              <span className="row small" style={{ gap: 8 }}>
                <span
                  className={`tag ${e.kind === "strength" ? "tag--good" : e.kind === "misconception" ? "tag--bad" : ""}`}
                >
                  {e.resolvedAt ? "Fixed" : KIND_LABEL[e.kind]}
                </span>
                <span className="muted">{e.courseTitle}</span>
              </span>
              <p className="small">{e.text}</p>
            </div>
            <button
              type="button"
              className="icon-button"
              aria-label="Delete this memory"
              onClick={async () => {
                await api.deleteMemory(e.id).catch(() => undefined); // The reload shows the truth.
                memory.reload();
              }}
            >
              <Icon name="trash" size={20} />
            </button>
          </div>
        ))}
      </div>
    </main>
  );
}
