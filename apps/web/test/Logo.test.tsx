import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { MASTERED } from "@wau/core";
import { MasteryKite } from "../src/components/Logo";

describe("MasteryKite", () => {
  it.each([
    [0, "New"],
    [0.01, "Learning, 1 of 4"],
    [MASTERED - 0.01, "Learning, 3 of 4"],
    [MASTERED, "Mastered"],
    [1, "Mastered"],
  ])("labels %s as %s", (value, label) => {
    render(<MasteryKite value={value} />);
    expect(screen.getByRole("img", { name: label })).toBeInTheDocument();
  });
});
