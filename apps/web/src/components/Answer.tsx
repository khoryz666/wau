/**
 * Answer input for any question type, and the feedback card shown after marking.
 *
 * Intent: one component for bite checks, reviews, fixes and exams, so a question behaves the same
 * everywhere. Multiple choice uses large tappable options with letters; other types use a text
 * box sized for the answer expected (one line for cloze, a paragraph otherwise).
 */
import { useState } from "react";
import type { PublicQuestion } from "@wau/core";
import type { AnswerResult } from "../lib/api";
import { Icon } from "./Icon";

const LETTERS = "ABCDEFGH";

export function AnswerInput({
  question,
  value,
  onChange,
  result,
}: {
  question: PublicQuestion;
  value: string;
  onChange: (value: string) => void;
  result?: Pick<AnswerResult, "correct" | "answer"> | null;
}) {
  if (question.type === "mcq") {
    return (
      <div className="stack" role="radiogroup" aria-label="Choose one answer">
        {question.options.map((option, i) => {
          const chosen = value === option;
          let state = "";
          if (result) {
            if (option === result.answer) state = "option--right";
            else if (chosen) state = "option--wrong";
          }
          return (
            <button
              key={option}
              type="button"
              role="radio"
              aria-checked={chosen}
              disabled={Boolean(result)}
              className={`option ${state}`}
              onClick={() => onChange(option)}
            >
              <span className="option__letter">{LETTERS[i]}</span>
              <span>{option}</span>
            </button>
          );
        })}
      </div>
    );
  }
  const oneLine = question.type === "cloze";
  return (
    <label className="field">
      <span className="sr-only">Your answer</span>
      {oneLine ? (
        <input
          className="input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="The missing word"
          disabled={Boolean(result)}
          autoComplete="off"
        />
      ) : (
        <textarea
          className="textarea"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="In your own words"
          disabled={Boolean(result)}
        />
      )}
    </label>
  );
}

export function Verdict({ result, type }: { result: AnswerResult; type: PublicQuestion["type"] }) {
  const closed = type === "mcq" || type === "cloze";
  // The right option is already highlighted, so only say what the screen does not.
  const text = closed ? result.explanation : result.feedback;
  return (
    <div className={`card ${result.correct ? "card--good" : "card--bad"} stack`} role="status">
      <h3>{result.correct ? "Correct" : closed ? "Not quite" : "Needs work"}</h3>
      {text && text !== result.answer && <p>{text}</p>}
      {!result.correct && type !== "mcq" && result.answer && (
        <p className="small">
          <strong>A strong answer:</strong> {result.answer}
        </p>
      )}
    </div>
  );
}

/** "Report" (FR-38): this is wrong. `flag` tells the server; `thanks` says what happens next. */
export function FlagButton({ flag, thanks }: { flag: () => Promise<unknown>; thanks: string }) {
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "failed">("idle");
  if (status === "sent")
    return (
      <p className="small muted" role="status">
        {thanks}
      </p>
    );
  return (
    <button
      type="button"
      className="button button--quiet"
      style={{ width: "auto", alignSelf: "flex-end" }}
      disabled={status === "sending"}
      onClick={() => {
        setStatus("sending");
        flag().then(
          () => setStatus("sent"),
          () => setStatus("failed"),
        );
      }}
    >
      <Icon name="flag" size={18} /> {status === "failed" ? "Could not send. Try again" : "Report"}
    </button>
  );
}

export const QUESTION_FLAGGED = "Reported. You will not see it again.";
