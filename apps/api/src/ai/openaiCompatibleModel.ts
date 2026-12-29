/**
 * Any provider that speaks the common chat completions format: hosted vendors, routers and local
 * servers alike. This is what keeps Wau open to every model.
 *
 * Intent: ask for JSON that matches the schema using `response_format: json_schema`. Some servers
 * only support plain JSON mode, so on a 400 the request is retried once with `json_object` and the
 * schema written into the prompt. Whatever comes back is parsed and validated with Zod; an answer
 * that does not validate is retried once, then reported as a readable error. The server's own
 * error text is never shown to students.
 */
import { z } from "zod";
import { HttpError } from "../lib/errors.js";
import type { ModelRef, StructuredModel, StructuredRequest, StructuredResult } from "./models.js";

type Fetch = typeof fetch;

/** A course map can take minutes; anything longer means the server has hung. */
const TIMEOUT_MS = 10 * 60_000;
/** Far above any real answer, after decompression. A student's own server could send without end. */
const MAX_REPLY_BYTES = 5 * 1024 * 1024;

interface ChatResponse {
  choices?: { message?: { content?: string | null }; finish_reason?: string }[];
  usage?: { prompt_tokens?: number; completion_tokens?: number };
}

export class OpenAiCompatibleModel implements StructuredModel {
  constructor(
    readonly ref: ModelRef,
    private readonly apiKey: string,
    private readonly baseUrl: string,
    private readonly fetchImpl: Fetch = fetch,
  ) {}

  async complete<S extends z.ZodType>(
    req: StructuredRequest<S>,
  ): Promise<StructuredResult<z.infer<S>>> {
    const jsonSchema = z.toJSONSchema(req.schema);
    const user = [req.cachedPrefix, req.prompt].filter(Boolean).join("\n\n");
    let mode: "schema" | "json" = "schema";

    for (let attempt = 1; attempt <= 3; attempt++) {
      const body = {
        model: this.ref.model,
        messages: [
          {
            role: "system",
            content:
              mode === "schema"
                ? req.system
                : `${req.system}\n\nReply with only a JSON object that matches this JSON Schema:\n${JSON.stringify(jsonSchema)}`,
          },
          { role: "user", content: user },
        ],
        response_format:
          mode === "schema"
            ? { type: "json_schema", json_schema: { name: req.schemaName, schema: jsonSchema } }
            : { type: "json_object" },
      };

      let res: Response;
      try {
        res = await this.fetchImpl(`${this.baseUrl.replace(/\/+$/, "")}/chat/completions`, {
          method: "POST",
          headers: { "content-type": "application/json", authorization: `Bearer ${this.apiKey}` },
          body: JSON.stringify(body),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });
      } catch {
        throw new HttpError(
          502,
          "Could not reach the AI service. Check the connection.",
          "ai_unreachable",
        );
      }

      if (!res.ok) console.error(`ai provider answered ${res.status} for ${this.ref.model}`);
      if (res.status === 400 && mode === "schema") {
        mode = "json"; // The server may not support JSON Schema output; fall back to JSON mode.
        continue;
      }
      if (res.status === 401 || res.status === 403)
        throw new HttpError(
          502,
          "The AI key was rejected. Check the key on your profile.",
          "ai_auth",
        );
      if (res.status === 429)
        throw new HttpError(
          429,
          "The AI is busy right now. Try again in a minute.",
          "ai_rate_limited",
        );
      if (!res.ok)
        throw new HttpError(502, "The AI service had a problem. Try again shortly.", "ai_error");

      const data = await readReply(res);
      const text = data?.choices?.[0]?.message?.content ?? "";
      const parsed = req.schema.safeParse(parseJson(text));
      if (parsed.success) {
        return {
          data: parsed.data,
          usage: {
            inputTokens: data?.usage?.prompt_tokens ?? 0,
            outputTokens: data?.usage?.completion_tokens ?? 0,
          },
        };
      }
    }
    throw new HttpError(
      502,
      "The AI answer did not have the expected shape. Please try again.",
      "invalid_output",
    );
  }
}

/** The reply, or null when it breaks off or is not JSON. Stops reading at MAX_REPLY_BYTES. */
async function readReply(res: Response): Promise<ChatResponse | null> {
  const chunks: Uint8Array[] = [];
  let size = 0;
  try {
    for await (const chunk of res.body ?? []) {
      size += chunk.byteLength;
      if (size > MAX_REPLY_BYTES)
        throw new HttpError(502, "The AI answer was far too long. Please try again.", "too_long");
      chunks.push(chunk);
    }
    return JSON.parse(Buffer.concat(chunks).toString("utf8")) as ChatResponse;
  } catch (error) {
    if (error instanceof HttpError) throw error;
    return null;
  }
}

/** Parse JSON, tolerating a fenced code block around it, which some models add. */
function parseJson(text: string): unknown {
  const trimmed = text
    .trim()
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/```$/, "")
    .trim();
  try {
    return JSON.parse(trimmed);
  } catch {
    return undefined;
  }
}
