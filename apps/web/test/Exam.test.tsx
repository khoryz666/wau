import { act, render } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, ApiError, type ExamView } from "../src/lib/api";
import { Exam } from "../src/pages/Exam";

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("Exam", () => {
  it("submits once when time runs out, even if the server is unreachable", async () => {
    vi.useFakeTimers();
    vi.spyOn(api, "exam").mockResolvedValue({
      exam: { id: "e", courseId: "c", kind: "quiz", status: "in_progress", durationMin: 5 },
      courseTitle: "Course",
      endsAt: new Date(Date.now() + 1000).toISOString(),
      items: [{ question: { id: "q", type: "cloze", prompt: "Gap", options: [] }, draft: "" }],
    } as unknown as ExamView);
    const submit = vi
      .spyOn(api, "submitExam")
      .mockRejectedValue(new ApiError(0, "offline", "You seem to be offline."));
    const router = createMemoryRouter([{ path: "/exam/:examId", element: <Exam /> }], {
      initialEntries: ["/exam/e"],
    });
    const view = render(<RouterProvider router={router} />);
    await act(() => vi.advanceTimersByTimeAsync(10_000));
    expect(submit).toHaveBeenCalledTimes(1);
    expect(view.getByText("You seem to be offline.")).toBeInTheDocument();
  });
});
