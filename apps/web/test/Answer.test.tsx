import { describe, expect, it, vi } from "vitest";
import { fireEvent, render, screen } from "@testing-library/react";
import { AnswerInput } from "../src/components/Answer";

const mcq = {
  id: "q",
  courseId: "c",
  conceptId: "k",
  type: "mcq" as const,
  prompt: "Pick",
  options: ["Skimming", "Penetration"],
  flagged: false,
};

describe("AnswerInput", () => {
  it("lets the student pick an option and reports the choice", () => {
    const onChange = vi.fn();
    render(<AnswerInput question={mcq} value="" onChange={onChange} />);
    fireEvent.click(screen.getByRole("radio", { name: /Penetration/ }));
    expect(onChange).toHaveBeenCalledWith("Penetration");
  });

  it("marks the right and the wrong option after checking, and locks the choices", () => {
    render(
      <AnswerInput
        question={mcq}
        value="Skimming"
        onChange={() => undefined}
        result={{ correct: false, answer: "Penetration" }}
      />,
    );
    expect(screen.getByRole("radio", { name: /Penetration/ }).className).toContain("option--right");
    expect(screen.getByRole("radio", { name: /Skimming/ }).className).toContain("option--wrong");
    expect(screen.getByRole("radio", { name: /Skimming/ })).toBeDisabled();
  });

  it("uses a one-line box for cloze and a paragraph box for short answers", () => {
    const { rerender } = render(
      <AnswerInput
        question={{ ...mcq, type: "cloze", options: [] }}
        value=""
        onChange={() => undefined}
      />,
    );
    expect(screen.getByPlaceholderText("The missing word").tagName).toBe("INPUT");
    rerender(
      <AnswerInput
        question={{ ...mcq, type: "short", options: [] }}
        value=""
        onChange={() => undefined}
      />,
    );
    expect(screen.getByPlaceholderText(/own words/).tagName).toBe("TEXTAREA");
  });
});
