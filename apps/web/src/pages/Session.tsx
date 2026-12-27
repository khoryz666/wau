/**
 * Session runner: steps through Today's plan one item at a time, then shows a short summary.
 * Intent: zero decisions during study. Progress is saved after every item (UX-04), and the close
 * button keeps the place so the student can resume from Today.
 */
import { useState } from "react";
import { Link, useNavigate } from "react-router";
import { Dock, TopBar } from "../components/Chrome";
import { Empty } from "../components/Feedback";
import { endSession, loadSession, saveSession, type StoredSession } from "../lib/session";
import { BiteFlow } from "./Bite";
import { ReviewCard } from "./Review";

export function Session() {
  const navigate = useNavigate();
  const [session, setSession] = useState<StoredSession | null>(() => loadSession());

  if (!session || session.items.length === 0) {
    return (
      <main className="screen screen--flow">
        <TopBar fallback="/" close />
        <Empty
          title="No session running"
          body="Start one from Today."
          action={
            <Link to="/" className="button button--primary">
              Go to Today
            </Link>
          }
        />
      </main>
    );
  }

  const advance = (correct: boolean) => {
    const next = {
      ...session,
      index: session.index + 1,
      correct: session.correct + (correct ? 1 : 0),
    };
    saveSession(next);
    setSession(next);
    window.scrollTo(0, 0);
  };

  if (session.index >= session.items.length) {
    const total = session.items.length;
    return (
      <main className="screen screen--flow" style={{ justifyContent: "center" }}>
        <div className="stack center" style={{ alignItems: "center" }}>
          <span className="eyebrow">Session done</span>
          <div className="big-number">
            {session.correct} of {total}
          </div>
          <p className="muted">
            {session.correct === total
              ? "Every answer right. That sticks."
              : "Missed ones come back sooner, so they stick next time."}
          </p>
        </div>
        <Dock flow>
          <button
            type="button"
            className="button button--primary"
            onClick={() => {
              endSession();
              navigate("/", { replace: true });
            }}
          >
            Done
          </button>
        </Dock>
      </main>
    );
  }

  const item = session.items[session.index]!;
  return (
    <div>
      <div className="screen screen--flow" style={{ minHeight: 0, paddingBottom: 0, gap: 8 }}>
        <div className="spread">
          <TopBar title={`${session.index + 1} of ${session.items.length}`} fallback="/" close />
        </div>
      </div>
      {item.type === "bite" ? (
        <BiteFlow
          key={item.conceptId}
          conceptId={item.conceptId}
          inSession
          onDone={(_next, _course, correct) => advance(correct)}
        />
      ) : (
        <ReviewCard key={item.conceptId} conceptId={item.conceptId} inSession onDone={advance} />
      )}
    </div>
  );
}
