/**
 * "Try the sample course": creates the bundled example course, builds its map and opens the first
 * bite, so a brand new student reaches real content in three screens (UX-08).
 */
import { useState } from "react";
import { useNavigate } from "react-router";
import { api, ApiError } from "./api";
import { waitForJob } from "./jobs";

export function useExampleCourse() {
  const navigate = useNavigate();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("Setting up");
  const [error, setError] = useState("");

  async function start() {
    setBusy(true);
    setError("");
    try {
      setMessage("Adding the sample course");
      const { course } = await api.createExampleCourse();
      const { job } = await api.build(course.id);
      const done = await waitForJob(job.id, (j) =>
        setMessage(j.message || "Building the course map"),
      );
      if (done.status === "failed")
        throw new ApiError(500, "build_failed", done.error ?? "The build failed.");
      const detail = await api.course(course.id);
      const first = detail.modules[0]?.concepts[0];
      navigate(first ? `/learn/${first.id}` : `/courses/${course.id}`);
    } catch (err) {
      setError(err instanceof ApiError ? err.message : "Something went wrong.");
      setBusy(false);
    }
  }

  return { start, busy, message, error };
}
