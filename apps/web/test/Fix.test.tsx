import { fireEvent, render, screen } from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, describe, expect, it, vi } from "vitest";
import { api, type AnswerResult, type FixResponse } from "../src/lib/api";
import { AuthProvider } from "../src/lib/auth";
import { Fix } from "../src/pages/Fix";

afterEach(() => vi.restoreAllMocks());

describe("Fix all", () => {
  it("starts every fix in the queue unanswered", async () => {
    vi.spyOn(api, "me").mockRejectedValue(new Error("not needed"));
    vi.spyOn(api, "fix").mockImplementation(async (id) => {
      const question = {
        id: `q-${id}`,
        type: "mcq",
        prompt: `Prompt ${id}`,
        options: ["Yes", "No"],
      };
      return { conceptId: id, conceptTitle: id, explanation: "Why", question } as FixResponse;
    });
    vi.spyOn(api, "answer").mockResolvedValue({
      correct: false,
      answer: "Yes",
      feedback: "The answer is Yes.",
    } as AnswerResult);
    const router = createMemoryRouter([{ path: "/fix/:attemptId", element: <Fix /> }], {
      initialEntries: ["/fix/a?queue=b"],
    });
    render(
      <AuthProvider>
        <RouterProvider router={router} />
      </AuthProvider>,
    );
    await screen.findByText("Prompt a");
    fireEvent.click(screen.getByRole("radio", { name: /No/ }));
    fireEvent.click(screen.getByRole("button", { name: "Check" }));
    const flag = vi
      .spyOn(api, "flagQuestion")
      .mockRejectedValueOnce(new Error("offline"))
      .mockResolvedValue({ ok: true });
    fireEvent.click(await screen.findByRole("button", { name: "Something wrong?" }));
    fireEvent.click(await screen.findByRole("button", { name: "Could not send. Try again" }));
    await screen.findByText(/will not see this question again/);
    expect(flag).toHaveBeenLastCalledWith("q-a");
    fireEvent.click(screen.getByRole("button", { name: "Next fix" }));
    await screen.findByText("Prompt b");
    expect(screen.queryByText("The answer is Yes.")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Check" })).toBeDisabled();
  });
});
