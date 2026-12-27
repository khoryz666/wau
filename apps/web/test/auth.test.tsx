import { act, render, screen } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import { api, ApiError, SIGNED_OUT_EVENT, type Me } from "../src/lib/api";
import { AuthProvider, useAuth } from "../src/lib/auth";

afterEach(() => vi.restoreAllMocks());

it("forgets an older load error when the session ends, so the welcome screen shows", async () => {
  vi.spyOn(api, "me")
    .mockResolvedValueOnce({ user: { displayName: "Ana" } } as Me)
    .mockRejectedValueOnce(new ApiError(0, "offline", "You seem to be offline."));
  let refresh = async () => {};
  function Probe() {
    const auth = useAuth();
    refresh = auth.refresh;
    return <p>{`${auth.me?.user.displayName ?? "nobody"}|${auth.error}`}</p>;
  }
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>,
  );
  await screen.findByText("Ana|");
  await act(() => refresh());
  expect(screen.getByText("Ana|You seem to be offline.")).toBeInTheDocument();
  act(() => void window.dispatchEvent(new Event(SIGNED_OUT_EVENT)));
  expect(screen.getByText("nobody|")).toBeInTheDocument();
});
