/**
 * The AI generator: Wau's pedagogy (prompts in @wau/core) on top of any structured model.
 *
 * Intent: this class knows what to ask and which schema to expect; it does not know which vendor
 * answers. Each job type has its own model so cost tiers can be set independently, and each call
 * reports its token usage so real cost per plan can be checked against the break-even rule.
 */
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
import type { z } from "zod";
import {
  formatModelRef,
  type AiJob,
  type Effort,
  type StructuredModel,
  type Usage,
} from "./models.js";

/** Past paper text sent with a map request, capped to keep the request size predictable. */
const MAX_PAPER_CHARS = 30_000;

export type UsageSink = (job: AiJob, model: string, usage: Usage) => void;

export class AiGenerator implements Generator {
  readonly label = "ai";

  constructor(
    private readonly models: Record<AiJob, StructuredModel>,
    private readonly onUsage: UsageSink = () => undefined,
  ) {}

  async buildCourseMap(input: BuildMapInput): Promise<CourseMapDraft> {
    const notes = input.notes.map((n) => `## File: ${n.filename}\n${n.text}`).join("\n\n");
    const papers = input.pastPapers
      .map((p) => `## Paper: ${p.filename}\n${p.text}`)
      .join("\n\n")
      .slice(0, MAX_PAPER_CHARS);
    return this.run(
      "map",
      "high",
      notes,
      courseMapPrompt(input.title, input.kind, papers),
      CourseMapDraft,
      "course_map",
    );
  }

  writeBite(input: WriteBiteInput): Promise<BiteDraft> {
    return this.run(
      "bites",
      "medium",
      input.course.notes,
      bitePrompt(input.course, input.concept, input.neighbours),
      BiteDraft,
      "bite",
    );
  }

  async writeQuestions(input: WriteQuestionsInput): Promise<QuestionDraft[]> {
    const prompt = questionsPrompt(
      input.course,
      input.concepts,
      input.count,
      input.types,
      input.styleSample,
    );
    const result = await this.run(
      "quiz",
      "medium",
      input.course.notes,
      prompt,
      QuestionSetDraft,
      "question_set",
    );
    return result.questions;
  }

  gradeAnswer(input: GradeInput): Promise<GradeResult> {
    // Marking needs only the concept excerpt, not the whole course, so no notes prefix.
    return this.run(
      "grade",
      "low",
      null,
      gradePrompt(input.concept, input.question, input.response),
      GradeResult,
      "grade",
    );
  }

  checkTeachback(input: TeachbackInput): Promise<TeachbackResult> {
    return this.run(
      "grade",
      "low",
      null,
      teachbackPrompt(input.concept, input.explanation),
      TeachbackResult,
      "teachback",
    );
  }

  fixMisconception(input: FixInput): Promise<FixResult> {
    return this.run(
      "bites",
      "medium",
      input.course.notes,
      fixPrompt(input.course, input.concept, input.misconception),
      FixResult,
      "fix",
    );
  }

  private async run<S extends z.ZodType>(
    job: AiJob,
    effort: Effort,
    notes: string | null,
    prompt: string,
    schema: S,
    schemaName: string,
  ): Promise<z.infer<S>> {
    const model = this.models[job];
    const { data, usage } = await model.complete({
      system: SYSTEM_PROMPT,
      cachedPrefix: notes ? notesBlock(notes) : null,
      prompt,
      schema,
      schemaName,
      effort,
    });
    this.onUsage(job, formatModelRef(model.ref), usage);
    return data;
  }
}
