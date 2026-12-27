import { describe, expect, it, vi } from "vitest";
import { act, fireEvent, render, screen } from "@testing-library/react";
import { Reel } from "../src/components/Reel";

const scenes = [
  {
    headline: "Names carry value",
    line: "People pay for what a name promises.",
    visual: "title" as const,
    items: [],
  },
  {
    headline: "Two prices",
    line: "Same coffee, different cups.",
    visual: "contrast" as const,
    items: ["Brand", "No brand"],
  },
  {
    headline: "In one line",
    line: "Equity is the premium a name earns.",
    visual: "summary" as const,
    items: [],
  },
];

describe("Reel", () => {
  it("steps forward and back by hand and stops on the last scene", () => {
    render(<Reel scenes={scenes} />);
    expect(screen.getByText("Names carry value")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Next scene" })[0]!);
    expect(screen.getByText("Brand")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Previous scene" })[0]!);
    expect(screen.getByText("Names carry value")).toBeInTheDocument();
    fireEvent.click(screen.getAllByRole("button", { name: "Next scene" })[0]!);
    fireEvent.click(screen.getAllByRole("button", { name: "Next scene" })[0]!);
    fireEvent.click(screen.getAllByRole("button", { name: "Next scene" })[0]!);
    expect(screen.getByText("Equity is the premium a name earns.")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Play" })).toBeInTheDocument();
  });

  it("plays again from the start after the end", () => {
    render(<Reel scenes={scenes} />);
    for (let i = 0; i < 3; i++)
      fireEvent.click(screen.getAllByRole("button", { name: "Next scene" })[0]!);
    fireEvent.click(screen.getByRole("button", { name: "Play" }));
    expect(screen.getByText("Names carry value")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Pause" })).toBeInTheDocument();
  });

  it("advances on its own while playing", () => {
    vi.useFakeTimers();
    render(<Reel scenes={scenes} />);
    act(() => vi.advanceTimersByTime(6000));
    expect(screen.getByText("Two prices")).toBeInTheDocument();
    vi.useRealTimers();
  });
});
