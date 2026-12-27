/**
 * The sample course for first use (UX-08).
 *
 * Intent: a new student with no files at hand can still reach a real bite in three screens. The
 * sample is the original marketing course in /examples, written for Wau, so it is safe to ship.
 * Its exam date is set three weeks out so Today shows a realistic countdown.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import type { Course } from "@wau/core";
import type { Deps } from "../context.js";
import { addFile, createCourse } from "./courses.js";

// Same depth from src/services and dist/services: four levels up is the repository root.
const here = path.dirname(fileURLToPath(import.meta.url));
const EXAMPLE_DIR =
  process.env.WAU_EXAMPLES_DIR ?? path.resolve(here, "../../../../examples/marketing");

const FILES = [
  { name: "notes.md", kind: "notes" as const },
  { name: "past-paper-2024.md", kind: "past_paper" as const },
  { name: "past-paper-2023.md", kind: "past_paper" as const },
];

export async function createExampleCourse(deps: Deps, userId: string): Promise<Course> {
  const examDate = new Date(deps.now().getTime() + 21 * 86_400_000).toISOString().slice(0, 10);
  const course = createCourse(deps, userId, {
    title: "Principles of Marketing (sample)",
    kind: "conceptual",
    examDate,
  });
  for (const f of FILES) {
    await addFile(
      deps,
      userId,
      course.id,
      f.kind,
      f.name,
      readFileSync(path.join(EXAMPLE_DIR, f.name)),
    );
  }
  return course;
}
