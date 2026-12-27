/**
 * Generator backed by Claude through the Anthropic SDK.
 *
 * Intent:
 * - Structured outputs with Zod so every response is schema-checked before it reaches the app
 *   (NFR-04). Drafts are then normalized by @wau/core like any other generator's.
 * - The model and effort are chosen per job type (NFR-08), because cost differs by orders of
 *   magnitude between a course map and marking one answer (docs/business-model.md).
 * - The system prompt and the course notes are sent first with cache_control, so repeated calls
 *   for the same course read the notes from the prompt cache instead of paying for them again.
 * - Server-side fallbacks are on, so a request a safety classifier declines is retried on a
 *   fallback model inside the same call instead of failing the student's action.
 */
import Anthropic from "@anthropic-ai/sdk";
import { betaZodOutputFormat } from "@anthropic-ai/sdk/helpers/beta/zod";
import type { z } from "zod";
import {
  BiteDraft,
  CourseMapDraft,
  FixResult,
  GradeResult,
  QuestionSetDraft,
  SYSTEM_PROMPT,
  TeachbackResult,
  bitePrompt,
  courseMapPrompt,
  fixPrompt,
  gradePrompt,
  notesBlock,
  questionsPrompt,
  teachbackPrompt,
  type BuildMapInput,
  type FixInput,
  type Generator,
  type GradeInput,
  type QuestionDraft,
  type TeachbackInput,
  type WriteBiteInput,
  type WriteQuestionsInput,
} from "@wau/core";
import type { ModelConfig } from "../config.js";
import { HttpError } from "../lib/errors.js";

type Effort = "low" | "medium" | "high";

/** Past paper text sent with a map request, capped to keep the request size predictable. */
const MAX_PAPER_CHARS = 30_000;

export class AnthropicGenerator implements Generator {
  readonly label = "claude";
  private readonly client: Anthropic;

  constructor(
    apiKey: string,
    private readonly models: ModelConfig,
  ) {
    this.client = new Anthropic({ apiKey });
  }

  async buildCourseMap(input: BuildMapInput): Promise<CourseMapDraft> {
    const notes = input.notes.map((n) => `## File: ${n.filename}\n${n.text}`).join("\n\n");
    const papers = input.pastPapers
      .map((p) => `## Paper: ${p.filename}\n${p.text}`)
      .join("\n\n")
      .slice(0, MAX_PAPER_CHARS);
    return this.call(
      this.models.map,
      "high",
      notes,
      courseMapPrompt(input.title, input.kind, papers),
      CourseMapDraft,
    );
  }

  async writeBite(input: WriteBiteInput): Promise<BiteDraft> {
    return this.call(
      this.models.bites,
      "medium",
      input.course.notes,
      bitePrompt(input.course, input.concept, input.neighbours),
      BiteDraft,
    );
  }

  async writeQuestions(input: WriteQuestionsInput): Promise<QuestionDraft[]> {
    const result = await this.call(
      this.models.quiz,
      "medium",
      input.course.notes,
      questionsPrompt(input.course, input.concepts, input.count, input.types, input.styleSample),
      QuestionSetDraft,
    );
    return result.questions;
  }

  async gradeAnswer(input: GradeInput): Promise<GradeResult> {
    // Marking does not need the whole course, only the concept excerpt, so no notes prefix.
    return this.call(
      this.models.grade,
      "low",
      null,
      gradePrompt(input.concept, input.question, input.response),
      GradeResult,
    );
  }

  async checkTeachback(input: TeachbackInput): Promise<TeachbackResult> {
    return this.call(
      this.models.grade,
      "low",
      null,
      teachbackPrompt(input.concept, input.explanation),
      TeachbackResult,
    );
  }

  async fixMisconception(input: FixInput): Promise<FixResult> {
    return this.call(
      this.models.bites,
      "medium",
      input.course.notes,
      fixPrompt(input.course, input.concept, input.misconception),
      FixResult,
    );
  }

  /**
   * One structured call. `notes`, when given, goes first as its own cached block so every call for
   * the same course shares the cached prefix (system prompt, then notes).
   */
  private async call<S extends z.ZodType>(
    model: string,
    effort: Effort,
    notes: string | null,
    prompt: string,
    schema: S,
    attempt = 1,
  ): Promise<z.infer<S>> {
    const content: Anthropic.Beta.BetaContentBlockParam[] = [];
    if (notes) {
      content.push({ type: "text", text: notesBlock(notes), cache_control: { type: "ephemeral" } });
    }
    content.push({ type: "text", text: prompt });

    let response;
    try {
      response = await this.client.beta.messages.parse({
        model,
        max_tokens: 16000,
        betas: ["server-side-fallback-2026-07-01"],
        fallbacks: "default",
        system: [{ type: "text", text: SYSTEM_PROMPT, cache_control: { type: "ephemeral" } }],
        messages: [{ role: "user", content }],
        output_config: { effort, format: betaZodOutputFormat(schema) },
      });
    } catch (error) {
      throw toHttpError(error);
    }

    if (response.stop_reason === "schema_enforcement_failed" && attempt < 2) {
      return this.call(model, effort, notes, prompt, schema, attempt + 1);
    }
    if (response.stop_reason === "refusal") {
      throw new HttpError(
        502,
        "Wau could not write this one. Try a different file or concept.",
        "refused",
      );
    }
    if (response.stop_reason !== "end_turn" || !response.parsed_output) {
      throw new HttpError(502, "The AI answer was incomplete. Please try again.", "incomplete");
    }
    return response.parsed_output as z.infer<S>;
  }
}

/** Map SDK errors to messages a student can act on (UX-07). Most specific first. */
function toHttpError(error: unknown): HttpError {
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
  // APIConnectionError extends APIError, so it must be checked first.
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
