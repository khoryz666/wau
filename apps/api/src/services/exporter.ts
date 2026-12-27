/**
 * Export everything for a course as a ZIP of Markdown and JSON (FR-90).
 *
 * Intent: students own what Wau generates. The export is readable without Wau (Markdown) and
 * complete enough to re-import later (JSON). It works on every plan and never costs credits.
 */
import { strToU8, zipSync } from "fflate";
import type { Deps } from "../context.js";
import { toAttempt, toBite, toQuestion } from "../db/rows.js";
import { courseDetail } from "./courses.js";

export function exportCourse(
  deps: Deps,
  userId: string,
  courseId: string,
): { filename: string; zip: Uint8Array } {
  const detail = courseDetail(deps, userId, courseId);
  const { course } = detail;
  const conceptIds = detail.modules.flatMap((m) => m.concepts.map((c) => c.id));
  const placeholders = conceptIds.map(() => "?").join(",") || "''";
  const bites = (
    deps.db
      .prepare(`SELECT * FROM bites WHERE concept_id IN (${placeholders})`)
      .all(...conceptIds) as Record<string, unknown>[]
  ).map(toBite);
  const questions = (
    deps.db.prepare("SELECT * FROM questions WHERE course_id = ?").all(courseId) as Record<
      string,
      unknown
    >[]
  ).map(toQuestion);
  const attempts = (
    deps.db
      .prepare(
        "SELECT a.* FROM attempts a JOIN questions q ON q.id = a.question_id WHERE q.course_id = ? AND a.user_id = ? ORDER BY a.created_at",
      )
      .all(courseId, userId) as Record<string, unknown>[]
  ).map(toAttempt);
  const memory = deps.db
    .prepare(
      "SELECT kind, text, created_at, resolved_at FROM memory_entries WHERE course_id = ? AND user_id = ?",
    )
    .all(courseId, userId);

  const files: Record<string, Uint8Array> = {};
  const lines = [`# ${course.title}`, "", `**The big problem:** ${course.bigProblem ?? ""}`, ""];
  detail.modules.forEach((m, i) => {
    lines.push(`## ${i + 1}. ${m.title}`, "", m.summary, "");
    for (const c of m.concepts) {
      lines.push(
        `### ${c.title}`,
        "",
        `Why it matters: ${c.whyItMatters}`,
        "",
        `Hook: ${c.hookQuestion}`,
        "",
        `${c.hitsLabel}. Mastery ${Math.round(c.mastery * 100)}%.`,
        "",
      );
    }
  });
  files["course-map.md"] = strToU8(lines.join("\n"));

  for (const bite of bites) {
    const concept = detail.modules.flatMap((m) => m.concepts).find((c) => c.id === bite.conceptId);
    const slug = (concept?.title ?? bite.id)
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "");
    const md = [
      `# ${concept?.title ?? "Bite"}`,
      "",
      ...bite.reel.map((s, i) => `${i + 1}. **${s.headline}** ${s.line}`),
      "",
      bite.text,
      "",
      `Key terms: ${bite.keyTerms.join(", ")}`,
    ];
    files[`bites/${slug}.md`] = strToU8(md.join("\n"));
  }

  files["data.json"] = strToU8(
    JSON.stringify(
      {
        exportedAt: deps.now().toISOString(),
        course,
        modules: detail.modules,
        bites,
        questions,
        attempts,
        memory,
      },
      null,
      2,
    ),
  );
  const safeTitle =
    course.title
      .replace(/[^\w-]+/g, "-")
      .replace(/-+/g, "-")
      .slice(0, 60) || "course";
  return { filename: `wau-${safeTitle}.zip`, zip: zipSync(files) };
}
