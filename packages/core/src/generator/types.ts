/**
 * The contract every content generator fulfils.
 *
 * Intent: the API never knows whether content comes from an AI model or from the offline rule-based
 * generator. Both implement this interface and both return drafts that are then normalized by
 * schemas.ts. Inputs carry the learner memory explicitly (FR-62) so personalisation cannot be
 * forgotten by a new call site.
 */
import type {
  BiteDraft,
  CourseMapDraft,
  FixResult,
  GradeResult,
  QuestionDraft,
  TeachbackResult,
} from "../schemas.js";
import type { CourseKind, QuestionType } from "../types.js";

export interface SourceDoc {
  filename: string;
  text: string;
}

/** What Wau remembers about this student in this course, already filtered to unresolved items. */
export interface LearnerMemory {
  misconceptions: string[];
  strengths: string[];
  preferences: string[];
}

export interface CourseContext {
  title: string;
  kind: CourseKind;
  bigProblem: string;
  /** Full notes text. Generators may cache it as a stable prompt prefix. */
  notes: string;
  memory: LearnerMemory;
}

export interface ConceptContext {
  title: string;
  whyItMatters: string;
  /** Passage of the notes this concept came from. */
  excerpt: string;
}

export interface BuildMapInput {
  title: string;
  kind: CourseKind;
  notes: SourceDoc[];
  pastPapers: SourceDoc[];
}

export interface WriteBiteInput {
  course: CourseContext;
  concept: ConceptContext;
  /** Other concept titles in the course, useful for contrast scenes and distractors. */
  neighbours: string[];
}

export interface WriteQuestionsInput {
  course: CourseContext;
  concepts: ConceptContext[];
  count: number;
  types: QuestionType[];
  /** A slice of past paper text so questions match the real exam's style. */
  styleSample: string;
}

export interface GradeInput {
  course: CourseContext;
  concept: ConceptContext;
  question: { type: QuestionType; prompt: string; answer: string; rubric: string[] };
  response: string;
}

export interface TeachbackInput {
  course: CourseContext;
  concept: ConceptContext;
  explanation: string;
}

export interface FixInput {
  course: CourseContext;
  concept: ConceptContext;
  misconception: string;
}

export interface Generator {
  /** "offline" or the model family, shown in the UI so students know what made their content. */
  readonly label: string;
  buildCourseMap(input: BuildMapInput): Promise<CourseMapDraft>;
  writeBite(input: WriteBiteInput): Promise<BiteDraft>;
  writeQuestions(input: WriteQuestionsInput): Promise<QuestionDraft[]>;
  gradeAnswer(input: GradeInput): Promise<GradeResult>;
  checkTeachback(input: TeachbackInput): Promise<TeachbackResult>;
  fixMisconception(input: FixInput): Promise<FixResult>;
}
