import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { pipeline, Readable } from "node:stream";
import { createGzip } from "node:zlib";
import { afterEach, describe, expect, it, vi } from "vitest";
import { z } from "zod";
import { formatModelRef, parseModelRef } from "../src/ai/models.js";
import { OpenAiCompatibleModel } from "../src/ai/openaiCompatibleModel.js";
import { loadConfig, hostedAvailable } from "../src/config.js";
import { makeDeps } from "../src/context.js";
import { openDatabase } from "../src/db/database.js";
import { createApp } from "../src/app.js";
import { fileForm, notes } from "./helpers.js";

const schema = z.object({ answer: z.string() });
const request = {
  system: "sys",
  cachedPrefix: "notes",
  prompt: "q",
  schema,
  schemaName: "t",
  effort: "low" as const,
};

function reply(content: string, status = 200) {
  return new Response(
    JSON.stringify({
      choices: [{ message: { content } }],
      usage: { prompt_tokens: 12, completion_tokens: 3 },
    }),
    { status },
  );
}

describe("model references", () => {
  it("parses provider:model and rejects unknown providers", () => {
    expect(parseModelRef("openai-compatible:vendor/model:7b")).toEqual({
      provider: "openai-compatible",
      model: "vendor/model:7b",
    });
    expect(formatModelRef(parseModelRef("openai-compatible:fast-model"))).toBe(
      "openai-compatible:fast-model",
    );
    expect(() => parseModelRef("mystery:model")).toThrow(/provider:model/);
    expect(() => parseModelRef("no-colon")).toThrow();
  });

  it("turns hosted AI on only when every job has a model and its provider has a key", () => {
    expect(hostedAvailable(loadConfig({}))).toBe(false);
    const creds = {
      OPENAI_COMPATIBLE_API_KEY: "o",
      OPENAI_COMPATIBLE_BASE_URL: "https://x.test/v1",
    };
    expect(hostedAvailable(loadConfig(creds))).toBe(false);
    const partial = loadConfig({ ...creds, WAU_AI_GRADE: "openai-compatible:small" });
    expect(hostedAvailable(partial)).toBe(false);
    expect(
      hostedAvailable(
        loadConfig({
          ...creds,
          WAU_AI_MAP: "openai-compatible:big",
          WAU_AI_BITES: "openai-compatible:small",
          WAU_AI_QUIZ: "openai-compatible:small",
          WAU_AI_GRADE: "openai-compatible:small",
        }),
      ),
    ).toBe(true);
  });
});

describe("OpenAiCompatibleModel", () => {
  const ref = { provider: "openai-compatible" as const, model: "m" };

  it("asks for JSON Schema output and validates the answer", async () => {
    const fetchMock = vi.fn().mockResolvedValue(reply('{"answer":"yes"}'));
    const model = new OpenAiCompatibleModel(ref, "key", "https://llm.test/v1/", fetchMock);
    const result = await model.complete(request);
    expect(result).toEqual({
      data: { answer: "yes" },
      usage: { inputTokens: 12, outputTokens: 3 },
    });
    const [url, init] = fetchMock.mock.calls[0]!;
    expect(url).toBe("https://llm.test/v1/chat/completions");
    expect(JSON.parse(init.body).response_format.type).toBe("json_schema");
    expect(init.headers.authorization).toBe("Bearer key");
  });

  it("falls back to JSON mode when the server rejects JSON Schema, and accepts fenced JSON", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response("{}", { status: 400 }))
      .mockResolvedValueOnce(reply('```json\n{"answer":"ok"}\n```'));
    const model = new OpenAiCompatibleModel(ref, "key", "https://llm.test/v1", fetchMock);
    expect((await model.complete(request)).data).toEqual({ answer: "ok" });
    const second = JSON.parse(fetchMock.mock.calls[1]![1].body);
    expect(second.response_format.type).toBe("json_object");
    expect(second.messages[0].content).toContain("JSON Schema");
  });

  it("gives a readable error after answers keep failing validation", async () => {
    const model = new OpenAiCompatibleModel(
      ref,
      "key",
      "https://llm.test/v1",
      vi.fn().mockImplementation(async () => reply('{"wrong":1}')),
    );
    await expect(model.complete(request)).rejects.toThrow(/expected shape/);
  });

  it("stops reading a compressed reply that never ends", async () => {
    let sent = 0;
    const server = createServer((_req, res) => {
      res.writeHead(200, { "content-encoding": "gzip" });
      const spaces = function* () {
        for (; sent < 200; sent++) yield Buffer.alloc(1024 * 1024, " ");
      };
      pipeline(Readable.from(spaces()), createGzip(), res, () => undefined);
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
    const { port } = server.address() as AddressInfo;
    const model = new OpenAiCompatibleModel(ref, "key", `http://127.0.0.1:${port}`);
    await expect(model.complete(request)).rejects.toThrow(/far too long/);
    server.close();
    expect(sent).toBeLessThan(200);
  });

  it("maps a rejected key to a message the student can act on", async () => {
    const model = new OpenAiCompatibleModel(
      ref,
      "key",
      "https://llm.test/v1",
      vi.fn().mockResolvedValue(new Response("no", { status: 401 })),
    );
    await expect(model.complete(request)).rejects.toThrow(/key was rejected/);
  });
});

describe("bring your own key, any provider", () => {
  afterEach(() => vi.unstubAllGlobals());

  it("routes generation to the student's provider, logs usage and charges no credits", async () => {
    const db = openDatabase(":memory:");
    const deps = makeDeps(db, loadConfig({}), () => new Date("2027-03-01T02:00:00Z"));
    const app = createApp(deps);
    const call = (
      method: string,
      url: string,
      init: { json?: unknown; form?: FormData; cookie?: string } = {},
    ) =>
      Promise.resolve(
        app.request(url, {
          method,
          headers: {
            ...(init.cookie ? { cookie: init.cookie } : {}),
            ...(init.json ? { "content-type": "application/json" } : {}),
          },
          body: init.json ? JSON.stringify(init.json) : init.form,
        }),
      );

    const signup = await call("POST", "/api/auth/signup", {
      json: { email: "b@y.ok", password: "password123", displayName: "B" },
    });
    const cookie = signup.headers.get("set-cookie")!.split(";")[0]!;
    await call("PUT", "/api/me/key", {
      cookie,
      json: {
        provider: "openai-compatible",
        apiKey: "sk-own-0000000000",
        baseUrl: "https://llm.test/v1",
        model: "student-model",
      },
    });

    const map = {
      bigProblem: "Win customers.",
      modules: [
        {
          title: "Pricing",
          summary: "Prices.",
          concepts: [
            {
              title: "Pricing Strategy",
              whyItMatters: "Captures value.",
              hookQuestion: "Why RM 15 coffee?",
              sourceRef: "Pricing Strategy",
              keyTerms: ["skimming"],
            },
          ],
        },
      ],
    };
    const fetchMock = vi.fn().mockImplementation(async () => reply(JSON.stringify(map)));
    vi.stubGlobal("fetch", fetchMock);

    const { course } = (await (
      await call("POST", "/api/courses", {
        cookie,
        json: { title: "Marketing", kind: "conceptual" },
      })
    ).json()) as { course: { id: string } };
    await call("POST", `/api/courses/${course.id}/files`, {
      cookie,
      form: fileForm("notes.md", notes, "notes"),
    });
    const { job } = (await (
      await call("POST", `/api/courses/${course.id}/build`, { cookie })
    ).json()) as { job: { id: string } };
    const { waitForJob } = await import("../src/services/build.js");
    await waitForJob(job.id);

    expect(JSON.parse(fetchMock.mock.calls[0]![1].body).model).toBe("student-model");
    const usage = db.prepare("SELECT job, model, mode, input_tokens FROM ai_usage").all();
    expect(usage).toEqual([
      { job: "map", model: "openai-compatible:student-model", mode: "byok", input_tokens: 12 },
    ]);
    const me = (await (await call("GET", "/api/me", { cookie })).json()) as {
      ai: { mode: string };
      usage: { builds: { used: number } };
    };
    expect(me.ai.mode).toBe("byok");
    expect(me.usage.builds.used).toBe(0);
  });
});
