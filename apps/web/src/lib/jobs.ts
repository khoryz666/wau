/**
 * Poll a background job until it finishes (FR-24). Intent: the build screen can be left and
 * reopened; polling simply resumes from the job id stored on the course.
 */
import { useEffect, useState } from "react";
import type { Job } from "@wau/core";
import { api } from "./api";

export function useJob(initial: Job | null, onDone: (job: Job) => void): Job | null {
  const [job, setJob] = useState<Job | null>(initial);

  useEffect(() => setJob(initial), [initial?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (!job || job.status === "done" || job.status === "failed") return;
    const t = setTimeout(async () => {
      try {
        const { job: next } = await api.job(job.id);
        setJob(next);
        if (next.status === "done" || next.status === "failed") onDone(next);
      } catch {
        // Keep polling; a brief network drop should not end the build screen.
        setJob({ ...job });
      }
    }, 1200);
    return () => clearTimeout(t);
  }, [job, onDone]);

  return job;
}

export async function waitForJob(jobId: string, onProgress?: (job: Job) => void): Promise<Job> {
  for (;;) {
    const { job } = await api.job(jobId);
    onProgress?.(job);
    if (job.status === "done" || job.status === "failed") return job;
    await new Promise((r) => setTimeout(r, 1000));
  }
}
