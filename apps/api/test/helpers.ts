// Test harness: an app on an in-memory database with a controllable clock and AI mode.
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OfflineGenerator, type AiMode, type Generator } from "@wau/core";
import { createApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import type { Deps } from "../src/context.js";
import { openDatabase } from "../src/db/database.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const examples = path.resolve(here, "../../../examples/marketing");
export const notes = readFileSync(path.join(examples, "notes.md"));
export const paper2024 = readFileSync(path.join(examples, "past-paper-2024.md"));
export const paper2023 = readFileSync(path.join(examples, "past-paper-2023.md"));

export interface Harness {
  deps: Deps;
  clock: { now: Date };
  ai: { mode: AiMode; generator: Generator };
  request: (
    method: string,
    url: string,
    init?: { json?: unknown; form?: FormData; cookie?: string; headers?: Record<string, string> },
  ) => Promise<Response>;
}

export function harness(): Harness {
  const db = openDatabase(":memory:");
  const config = { ...loadConfig({}), adminToken: "admin-test" };
  const clock = { now: new Date("2027-03-01T02:00:00Z") };
  const ai = { mode: "offline" as AiMode, generator: new OfflineGenerator() as Generator };
  const deps: Deps = { db, config, now: () => clock.now, aiFor: () => ai };
  const app = createApp(deps);
  return {
    deps,
    clock,
    ai,
    request: (method, url, init = {}) => {
      const headers: Record<string, string> = { ...init.headers };
      if (init.cookie) headers.cookie = init.cookie;
      let reqBody: RequestInit["body"];
      if (init.json !== undefined) {
        headers["content-type"] = "application/json";
        reqBody = JSON.stringify(init.json);
      } else if (init.form) {
        reqBody = init.form;
      }
      return Promise.resolve(app.request(url, { method, headers, body: reqBody }));
    },
  };
}

/** Sign up and return the session cookie. */
export async function signUp(h: Harness, email = "aina@example.com"): Promise<string> {
  const res = await h.request("POST", "/api/auth/signup", {
    json: { email, password: "correct horse", displayName: "Aina" },
  });
  if (res.status !== 201) throw new Error(`signup failed ${res.status} ${await res.text()}`);
  return res.headers.get("set-cookie")!.split(";")[0]!;
}

export function fileForm(
  name: string,
  content: Buffer | string,
  kind: "notes" | "past_paper",
): FormData {
  const form = new FormData();
  form.set("file", new File([content], name));
  form.set("kind", kind);
  return form;
}

/** Create the example marketing course, upload notes and two past papers, and build the map. */
export async function courseWithMap(h: Harness, cookie: string): Promise<string> {
  const created = await h.request("POST", "/api/courses", {
    cookie,
    json: { title: "Principles of Marketing", kind: "conceptual", examDate: "2027-03-20" },
  });
  const { course } = (await created.json()) as { course: { id: string } };
  for (const [name, content, kind] of [
    ["notes.md", notes, "notes"],
    ["final-2024.md", paper2024, "past_paper"],
    ["final-2023.md", paper2023, "past_paper"],
  ] as const) {
    const res = await h.request("POST", `/api/courses/${course.id}/files`, {
      cookie,
      form: fileForm(name, content, kind),
    });
    if (res.status !== 201) throw new Error(`upload failed ${await res.text()}`);
  }
  const build = await h.request("POST", `/api/courses/${course.id}/build`, { cookie });
  const { job } = (await build.json()) as { job: { id: string } };
  const { waitForJob } = await import("../src/services/build.js");
  await waitForJob(job.id);
  return course.id;
}

export async function json<T = any>(res: Response): Promise<T> {
  return (await res.json()) as T;
}
