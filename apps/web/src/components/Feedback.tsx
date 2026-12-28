/**
 * Loading, error, empty and toast states. Every wait says what is happening (UX-06), every error
 * says what to try (UX-07), every empty list offers the next step (UX-05).
 */
import { useEffect, type ReactNode } from "react";

export function Loading({ label }: { label: string }) {
  return (
    <div className="empty" role="status">
      <div className="spinner" />
      <p className="muted">{label}</p>
    </div>
  );
}

export function ErrorNote({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div className="stack" role="alert">
      <div className="alert">{message}</div>
      {onRetry && (
        <button type="button" className="button" onClick={onRetry}>
          Try again
        </button>
      )}
    </div>
  );
}

export function Empty({
  title,
  body,
  action,
}: {
  title: string;
  body?: string;
  action?: ReactNode;
}) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      {body && <p className="muted">{body}</p>}
      {action}
    </div>
  );
}

export function Toast({ message, onDone }: { message: string; onDone: () => void }) {
  useEffect(() => {
    const t = setTimeout(onDone, 2600);
    return () => clearTimeout(t);
  }, [onDone]);
  return (
    <div className="toast" role="status">
      {message}
    </div>
  );
}

export function Meter({
  value,
  good = false,
  thin = false,
  label,
}: {
  value: number;
  good?: boolean;
  thin?: boolean;
  label?: string;
}) {
  const pct = Math.round(Math.max(0, Math.min(1, value)) * 100);
  return (
    <div
      className={`meter ${thin ? "meter--thin" : ""}`}
      role="meter"
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      aria-label={label}
    >
      <div
        className={`meter__fill ${good ? "meter__fill--good" : ""}`}
        style={{ width: `${pct}%` }}
      />
    </div>
  );
}
