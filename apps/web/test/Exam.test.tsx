import { act, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, type ExamView } from "../src/lib/api";
import { Exam } from "../src/pages/Exam";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

/** Open an exam that ends in one second by a server clock running `serverAheadMs` ahead of ours. */
function openExam(serverAheadMs: number) {
  vi.useFakeTimers();
  const serverNow = Date.now() + serverAheadMs;
  vi.spyOn(api, "exam").mockResolvedValue({
    exam: { id: "e", courseId: "c", kind: "quiz", status: "in_progress", durationMin: 5 },
    courseTitle: "Course",
    now: new Date(serverNow).toISOString(),
    endsAt: new Date(serverNow + 1000).toISOString(),
    items: [{ question: { id: "q", type: "cloze", prompt: "Gap", options: [] }, draft: "" }],
  } as unknown as ExamView);
  const submit = vi
    .spyOn(api, "submitExam")
    .mockRejectedValue(new ApiError(0, "offline", "You seem to be offline."));
  const router = createMemoryRouter([{ path: "/exam/:examId", element: <Exam /> }], {
    initialEntries: ["/exam/e"],
  });
  return { submit, view: render(<RouterProvider router={router} />) };
}

describe("Exam", () => {
  it("counts down by the server clock when the device clock is wrong", async () => {
    const { submit } = openExam(-3_600_000); // This device runs an hour fast.
    await act(() => vi.advanceTimersByTimeAsync(500));
    expect(submit).not.toHaveBeenCalled();
    await act(() => vi.advanceTimersByTimeAsync(2000));
    expect(submit).toHaveBeenCalledTimes(1);
  });

  it("submits once when time runs out, even if the server is unreachable", async () => {
    const { submit, view } = openExam(0);
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(submit).toHaveBeenCalledTimes(1);
    expect(view.getByText("You seem to be offline.")).toBeInTheDocument();
  });
});
