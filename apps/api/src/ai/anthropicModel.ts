/**
 * Anthropic provider, through the official SDK.
 *
 * Intent: structured outputs validated by Zod, the system prompt and course notes sent first with
 * cache_control so repeated calls for one course hit the prompt cache, server-side fallbacks so a
 * declined request is retried inside the same call, and typed SDK errors mapped to messages a
 * student can act on.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import { HttpError } from "../lib/errors.js";
import type { ModelRef, StructuredModel, StructuredRequest, StructuredResult } from "./models.js";

export class AnthropicModel implements StructuredModel {
  private readonly client: Anthropic;

  constructor(
    readonly ref: ModelRef,
    apiKey: string,
  ) {
    this.client = new Anthropic({ apiKey });
  }

  async complete<S extends z.ZodType>(
    req: StructuredRequest<S>,
    attempt = 1,
  ): Promise<StructuredResult<z.infer<S>>> {
    const content: Anthropic.Beta.BetaContentBlockParam[] = [];
    if (req.cachedPrefix) {
      content.push({ type: "text", text: req.cachedPrefix, cache_control: { type: "ephemeral" } });
    }
    content.push({ type: "text", text: req.prompt });

    let response;
    try {
      response = await this.client.beta.messages.parse({
        model: this.ref.model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: [{ type: "text", text: req.system, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content }],
        output_config: { effort: req.effort, format: betaZodOutputFormat(req.schema) },
      });
    } catch (error) {
      throw toHttpError(error);
    }

    if (response.stop_reason === "schema_enforcement_failed" && attempt < 2)
      return this.complete(req, attempt + 1);
    if (response.stop_reason === "refusal") {
      throw new HttpError(
        502,
        "The AI could not write this one. Try a different file or concept.",
        "refused",
      );
    }
    if (response.stop_reason !== "end_turn" || !response.parsed_output) {
      throw new HttpError(502, "The AI answer was incomplete. Please try again.", "incomplete");
    }
    const u = response.usage;
    return {
      data: response.parsed_output as z.infer<S>,
      usage: {
        inputTokens:
          u.input_tokens + (u.cache_read_input_tokens ?? 0) + (u.cache_creation_input_tokens ?? 0),
        outputTokens: u.output_tokens,
      },
    };
  }
}

/** Most specific first. APIConnectionError extends APIError, so it is checked before it. */
function toHttpError(error: unknown): HttpError {
  // Students get a short message; the provider's own reason goes to the server log.
  if (error instanceof Error) console.error(`anthropic call failed: ${error.message}`);
  if (error instanceof Anthropic.AuthenticationError) {
    return new HttpError(502, "The AI key was rejected. Check the key on your profile.", "ai_auth");
  }
  if (error instanceof Anthropic.RateLimitError) {
    return new HttpError(
      429,
      "The AI is busy right now. Try again in a minute.",
      "ai_rate_limited",
    );
  }
  if (error instanceof Anthropic.BadRequestError) {
    return new HttpError(502, "The AI could not process this request.", "ai_bad_request");
  }
  if (error instanceof Anthropic.APIConnectionError) {
    return new HttpError(
      502,
      "Could not reach the AI service. Check the connection.",
      "ai_unreachable",
    );
  }
  if (error instanceof Anthropic.APIError) {
    return new HttpError(502, "The AI service had a problem. Try again shortly.", "ai_error");
  }
  if (error instanceof HttpError) return error;
  return new HttpError(502, "Something went wrong while writing your content.", "ai_unknown");
}
