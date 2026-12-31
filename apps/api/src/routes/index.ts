/**
 * HTTP routes. Thin by design: parse input, call a service, return JSON.
 *
 * Intent: no business rules here. Every route under /api except auth requires a session, and
 * every service re-checks ownership of the ids it is given (NFR-06).
 */
import { createHash, timingSafeEqual } from "node:crypto";
import type { HttpBindings } from "@hono/node-server";
import { Hono, type Context } from "hono";
import { bodyLimit } from "hono/body-limit";
import { deleteCookie, getCookie, setCookie } from "hono/cookie";
import { z } from "zod";
import { SESSION_LENGTHS, type SessionLength, type SourceKind, type User } from "@wau/core";
import { aiModeLabel, type Deps } from "../context.js";
import { deleteApiKey, keyInfo, saveApiKey } from "../auth/keyVault.js";
import { PROVIDERS } from "../ai/models.js";
import { RateLimiter } from "../auth/rateLimit.js";
import {
  createSession,
  deleteSession,
  SESSION_COOKIE,
  SESSION_DAYS,
  userIdForSession,
} from "../auth/sessions.js";
import { badRequest, HttpError, unauthorized } from "../lib/errors.js";
import { MAX_UPLOAD_BYTES } from "../lib/extract.js";
import { getJob, startBuild } from "../services/build.js";
import {
  addFile,
  courseDetail,
  CreateCourseInput,
  createCourse,
  deleteCourse,
  joinSharedCourse,
  listCourses,
  removeFile,
  shareCourse,
} from "../services/courses.js";
import {
  abandonExam,
  createExam,
  examResults,
  getExam,
  listExams,
  saveDraft,
  submitExam,
} from "../services/exams.js";
import { createExampleCourse } from "../services/example.js";
import { exportCourse } from "../services/exporter.js";
import {
  answerQuestion,
  fixAttempt,
  flagBite,
  flagQuestion,
  getOrCreateBite,
  reviewQuestion,
  teachBack,
} from "../services/learning.js";
import { deleteMemory, listMemory } from "../services/memory.js";
import { todayFor } from "../services/today.js";
import { usageFor } from "../services/usage.js";
import {
  deleteAccount,
  getUser,
  PlanInput,
  setPlan,
  SignInInput,
  signIn,
  SignUpInput,
  signUp,
} from "../services/users.js";

type Env = { Variables: { user: User } };

async function body<S extends z.ZodType>(c: Context, schema: S): Promise<z.infer<S>> {
  let raw: unknown;
  try {
    raw = await c.req.json();
  } catch {
    throw badRequest("The request body must be JSON.");
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success)
    throw badRequest(parsed.error.issues[0]?.message ?? "Check the form and try again.");
  return parsed.data;
}

export function apiRoutes(deps: Deps) {
  const api = new Hono<Env>();
  // A whole class can share one campus address, so only failed sign-ins count and sign-up allows a
  // full lecture hall.
  const signInLimiter = new RateLimiter(10, 10 * 60_000);
  const signUpLimiter = new RateLimiter(100, 60 * 60_000);

  const startSession = (c: Context, userId: string) => {
    const token = createSession(deps.db, userId, deps.now());
    setCookie(c, SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: "Lax",
      secure: deps.config.production,
      path: "/",
      maxAge: SESSION_DAYS * 86_400,
    });
  };

  /** Count one try for the caller's address, which is returned. Throws once there are too many. */
  const limit = (c: Context, limiter: RateLimiter, wait: string): string => {
    // Anyone can send X-Forwarded-For, so it counts only behind our own proxy, which appends the
    // real address last. `c.env` holds the Node request; it is missing when tests call the app.
    const ip =
      (deps.config.trustProxy
        ? c.req.header("x-forwarded-for")?.split(",").at(-1)?.trim()
        : (c.env as Partial<HttpBindings> | undefined)?.incoming?.socket.remoteAddress) ?? "local";
    if (!limiter.allow(ip, deps.now().getTime()))
      throw new HttpError(429, `Too many attempts. Wait ${wait} and try again.`, "rate_limited");
    return ip;
  };

  const tooLarge = () => {
    throw new HttpError(413, "That file is over 20 MB. Split it into smaller files.", "too_large");
  };
  const uploadLimit = bodyLimit({ maxSize: MAX_UPLOAD_BYTES + 1024 * 1024, onError: tooLarge });
  const jsonLimit = bodyLimit({
    maxSize: 1024 * 1024,
    onError: () => {
      throw new HttpError(413, "That is too much text to send at once.", "too_large");
    },
  });
  api.use("*", (c, next) => (c.req.path.endsWith("/files") ? uploadLimit : jsonLimit)(c, next));

  // ---------- public ----------
  api.post("/auth/signup", async (c) => {
    limit(c, signUpLimiter, "an hour");
    const user = await signUp(deps, await body(c, SignUpInput));
    startSession(c, user.id);
    return c.json({ user }, 201);
  });

  api.post("/auth/signin", async (c) => {
    // Counted before the password check, so parallel guesses cannot slip through.
    const ip = limit(c, signInLimiter, "ten minutes");
    const user = await signIn(deps, await body(c, SignInInput));
    signInLimiter.forgive(ip);
    startSession(c, user.id);
    return c.json({ user });
  });

  api.post("/auth/signout", (c) => {
    const token = getCookie(c, SESSION_COOKIE);
    if (token) deleteSession(deps.db, token);
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  // Plan changes until a payment gateway is integrated (FR-85). Disabled when no token is set.
  api.post("/admin/plan", async (c) => {
    const token = deps.config.adminToken;
    const given = c.req.header("x-admin-token") ?? "";
    const same =
      Boolean(token) &&
      timingSafeEqual(
        createHash("sha256").update(given).digest(),
        createHash("sha256").update(token).digest(),
      );
    if (!same) throw new HttpError(403, "Not allowed.", "forbidden");
    const input = await body(c, PlanInput);
    return c.json({ user: setPlan(deps, input.email, input.plan, input.expiresAt ?? null) });
  });

  // ---------- everything below needs a session ----------
  api.use("*", async (c, next) => {
    const token = getCookie(c, SESSION_COOKIE);
    const userId = token ? userIdForSession(deps.db, token, deps.now()) : null;
    if (!userId) throw unauthorized();
    c.set("user", getUser(deps, userId));
    await next();
  });

  // ---------- profile ----------
  api.get("/me", (c) => {
    const user = c.get("user");
    const mode = deps.aiFor(user.id).mode;
    return c.json({
      user,
      usage: usageFor(deps, user),
      ai: { mode, label: aiModeLabel(mode), key: keyInfo(deps.db, user.id) },
    });
  });

  api.delete("/me", (c) => {
    deleteAccount(deps, c.get("user").id);
    deleteCookie(c, SESSION_COOKIE, { path: "/" });
    return c.json({ ok: true });
  });

  // Any service that speaks the chat completions format.
  api.put("/me/key", async (c) => {
    const input = await body(
      c,
      z
        .object({
          provider: z.enum(PROVIDERS),
          apiKey: z.string().trim().min(10, "That key looks too short."),
          baseUrl: z
            .string()
            .trim()
            .url("Enter the service's API address, starting with https://")
            .nullable()
            .optional(),
          model: z.string().trim().min(1).max(200).nullable().optional(),
        })
        .refine(
          (k) => k.provider !== "openai-compatible" || (k.baseUrl && k.model),
          "For this provider, add its API address and the model name.",
        ),
    );
    saveApiKey(
      deps.db,
      deps.config.secret,
      c.get("user").id,
      {
        provider: input.provider,
        apiKey: input.apiKey,
        baseUrl: input.baseUrl ?? null,
        model: input.model ?? null,
      },
      deps.now(),
    );
    return c.json({ key: keyInfo(deps.db, c.get("user").id) });
  });

  api.delete("/me/key", (c) => {
    deleteApiKey(deps.db, c.get("user").id);
    return c.json({ ok: true });
  });

  api.get("/me/memory", (c) => c.json({ entries: listMemory(deps, c.get("user").id) }));
  api.delete("/me/memory/:id", (c) => {
    deleteMemory(deps, c.get("user").id, c.req.param("id"));
    return c.json({ ok: true });
  });

  // ---------- today ----------
  api.get("/today", (c) => {
    const minutes = Number(c.req.query("minutes") ?? 5);
    const length = (SESSION_LENGTHS as readonly number[]).includes(minutes)
      ? (minutes as SessionLength)
      : 5;
    return c.json(todayFor(deps, c.get("user").id, length));
  });

  // ---------- courses ----------
  api.get("/courses", (c) => c.json({ courses: listCourses(deps, c.get("user").id) }));
  api.post("/courses", async (c) =>
    c.json({ course: createCourse(deps, c.get("user").id, await body(c, CreateCourseInput)) }, 201),
  );
  api.post("/courses/example", async (c) =>
    c.json({ course: await createExampleCourse(deps, c.get("user").id) }, 201),
  );
  api.post("/courses/join", async (c) => {
    const { code } = await body(
      c,
      z.object({ code: z.string().trim().min(4, "Enter the share code.") }),
    );
    return c.json({ course: joinSharedCourse(deps, c.get("user").id, code) }, 201);
  });
  api.get("/courses/:id", (c) => c.json(courseDetail(deps, c.get("user").id, c.req.param("id"))));
  api.delete("/courses/:id", (c) => {
    deleteCourse(deps, c.get("user").id, c.req.param("id"));
    return c.json({ ok: true });
  });

  api.post("/courses/:id/files", async (c) => {
    const form = await c.req.formData().catch(() => {
      throw badRequest("Choose a file to upload.");
    });
    const file = form.get("file");
    const kind = form.get("kind");
    if (!(file instanceof File)) throw badRequest("Choose a file to upload.");
    if (kind !== "notes" && kind !== "past_paper")
      throw badRequest("Say whether the file is notes or a past paper.");
    const saved = await addFile(
      deps,
      c.get("user").id,
      c.req.param("id"),
      kind as SourceKind,
      file.name,
      new Uint8Array(await file.arrayBuffer()),
    );
    return c.json({ file: saved }, 201);
  });
  api.delete("/courses/:id/files/:fileId", (c) => {
    removeFile(deps, c.get("user").id, c.req.param("id"), c.req.param("fileId"));
    return c.json({ ok: true });
  });

  api.post("/courses/:id/build", (c) =>
    c.json({ job: startBuild(deps, c.get("user"), c.req.param("id")) }, 202),
  );
  api.get("/jobs/:id", (c) => c.json({ job: getJob(deps, c.get("user").id, c.req.param("id")) }));
  api.post("/courses/:id/share", (c) =>
    c.json({ code: shareCourse(deps, c.get("user").id, c.req.param("id")) }),
  );
  api.get("/courses/:id/export", (c) => {
    const { filename, zip } = exportCourse(deps, c.get("user").id, c.req.param("id"));
    return new Response(zip, {
      headers: {
        "content-type": "application/zip",
        "content-disposition": `attachment; filename="${filename}"`,
      },
    });
  });

  // ---------- learning ----------
  api.get("/concepts/:id/bite", async (c) =>
    c.json(await getOrCreateBite(deps, c.get("user"), c.req.param("id"))),
  );
  api.post("/concepts/:id/bite/flag", (c) => {
    flagBite(deps, c.get("user").id, c.req.param("id"));
    return c.json({ ok: true });
  });
  api.get("/concepts/:id/review", (c) =>
    c.json(reviewQuestion(deps, c.get("user").id, c.req.param("id"))),
  );
  api.post("/concepts/:id/teachback", async (c) => {
    const { explanation } = await body(
      c,
      z.object({
        explanation: z.string().trim().min(20, "Write at least a sentence or two.").max(3000),
      }),
    );
    return c.json(await teachBack(deps, c.get("user"), c.req.param("id"), explanation));
  });
  api.post("/questions/:id/answer", async (c) => {
    const { response } = await body(c, z.object({ response: z.string().max(5000) }));
    return c.json(await answerQuestion(deps, c.get("user"), c.req.param("id"), response));
  });
  api.post("/questions/:id/flag", (c) => {
    flagQuestion(deps, c.get("user").id, c.req.param("id"));
    return c.json({ ok: true });
  });
  api.post("/attempts/:id/fix", async (c) =>
    c.json(await fixAttempt(deps, c.get("user"), c.req.param("id"))),
  );

  // ---------- exams ----------
  api.get("/courses/:id/exams", (c) =>
    c.json({ exams: listExams(deps, c.get("user").id, c.req.param("id")) }),
  );
  api.post("/courses/:id/exams", async (c) => {
    const { kind } = await body(c, z.object({ kind: z.enum(["quiz", "midterm", "final"]) }));
    return c.json(await createExam(deps, c.get("user"), c.req.param("id"), kind), 201);
  });
  api.get("/exams/:id", (c) => c.json(getExam(deps, c.get("user").id, c.req.param("id"))));
  api.put("/exams/:id/answers", async (c) => {
    const { questionId, response } = await body(
      c,
      z.object({ questionId: z.string(), response: z.string().max(5000) }),
    );
    saveDraft(deps, c.get("user").id, c.req.param("id"), questionId, response);
    return c.json({ ok: true });
  });
  api.post("/exams/:id/submit", async (c) => {
    const { answers } = await body(
      c,
      z.object({ answers: z.record(z.string(), z.string()).optional() }),
    );
    return c.json(await submitExam(deps, c.get("user"), c.req.param("id"), answers));
  });
  api.post("/exams/:id/abandon", (c) => {
    abandonExam(deps, c.get("user").id, c.req.param("id"));
    return c.json({ ok: true });
  });
  api.get("/exams/:id/results", (c) =>
    c.json(examResults(deps, c.get("user").id, c.req.param("id"))),
  );

  return api;
}
