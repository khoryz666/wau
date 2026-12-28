import { describe, expect, it } from "vitest";
import { OfflineGenerator } from "../src/generator/offline.js";
import { normalizeBite, normalizeCourseMap } from "../src/schemas.js";
import { findExcerpt } from "../src/text.js";
import { gradeLocally } from "../src/grading.js";
import { notes, paper2024 } from "./fixtures.js";

const gen = new OfflineGenerator();
const memory = { misconceptions: [], strengths: [], preferences: [] };

describe("OfflineGenerator", () => {
  it("builds a top-down map from the notes' headings", async () => {
    const map = normalizeCourseMap(
      await gen.buildCourseMap({
        title: "Marketing",
        kind: "conceptual",
        notes: [{ filename: "notes.md", text: notes }],
        pastPapers: [{ filename: "p.md", text: paper2024 }],
      }),
    );
    expect(map.bigProblem).toMatch(/^The aim of marketing/);
    expect(map.modules.map((m) => m.title)).toEqual([
      "Understanding Customers",
      "The Marketing Mix",
    ]);
    expect(map.modules[1]!.concepts.map((c) => c.title)).toContain("Pricing Strategy");
  });

  it("writes a bite whose check can be marked", async () => {
    const concept = {
      title: "Pricing Strategy",
      whyItMatters: "Price captures the value you create.",
      excerpt: findExcerpt(notes, "Pricing Strategy"),
    };
    const bite = normalizeBite(
      await gen.writeBite({
        course: { title: "Marketing", kind: "conceptual", bigProblem: "", notes, memory },
        concept,
        neighbours: ["Brand Equity"],
      }),
    );
    expect(bite.reel.length).toBeGreaterThanOrEqual(4);
    expect(bite.check.options).toContain(bite.check.answer);
    expect(gradeLocally(bite.check, bite.check.answer).score).toBe(1);
  });

  it("writes the requested number and mix of questions", async () => {
    const concepts = ["Brand Equity", "Pricing Strategy"].map((t) => ({
      title: t,
      whyItMatters: "",
      excerpt: findExcerpt(notes, t),
    }));
    const qs = await gen.writeQuestions({
      course: { title: "Marketing", kind: "conceptual", bigProblem: "", notes, memory },
      concepts,
      count: 5,
      types: ["mcq", "short", "cloze"],
      styleSample: "",
    });
    expect(qs).toHaveLength(5);
    expect(qs.map((q) => q.type)).toEqual(["mcq", "short", "cloze", "mcq", "short"]);
    const cloze = qs[2]!;
    expect(cloze.prompt).toContain("_____");
  });
});

describe("OfflineGenerator content quality", () => {
  it("asks something new each time a short course returns to a concept", async () => {
    const concepts = ["Pricing Strategy", "Brand Equity"].map((title) => ({
      title,
      whyItMatters: "",
      excerpt: findExcerpt(notes, title),
    }));
    const qs = await gen.writeQuestions({
      course: { title: "Marketing", kind: "conceptual", bigProblem: "", notes, memory },
      concepts,
      count: 6,
      types: ["cloze"],
      styleSample: "",
    });
    expect(new Set(qs.map((q) => q.prompt)).size).toBe(6);

    const long = await gen.writeQuestions({
      course: { title: "Marketing", kind: "conceptual", bigProblem: "", notes, memory },
      concepts,
      count: 40,
      types: ["mcq", "short"],
      styleSample: "",
    });
    expect(long.length).toBeGreaterThan(1);
    expect(new Set(long.map((q) => q.prompt + q.answer)).size).toBe(long.length);
  });

  it("never glues the section heading onto option text", async () => {
    const concept = {
      title: "Pricing Strategy",
      whyItMatters: "Price captures value.",
      excerpt: findExcerpt(notes, "Pricing Strategy"),
    };
    const [q] = await gen.writeQuestions({
      course: { title: "Marketing", kind: "conceptual", bigProblem: "", notes, memory },
      concepts: [
        concept,
        { title: "Brand Equity", whyItMatters: "", excerpt: findExcerpt(notes, "Brand Equity") },
      ],
      count: 1,
      types: ["mcq"],
      styleSample: "",
    });
    expect(q!.options.some((o) => o.startsWith("Pricing Strategy Pricing"))).toBe(false);
    expect(q!.options.some((o) => o.startsWith("Brand equity is"))).toBe(true);
  });

  it("does not repeat the same sentence across reel scenes", async () => {
    const excerpt = findExcerpt(notes, "Pricing Strategy");
    const bite = normalizeBite(
      await gen.writeBite({
        course: { title: "Marketing", kind: "conceptual", bigProblem: "", notes, memory },
        concept: {
          title: "Pricing Strategy",
          whyItMatters: "Pricing strategy sets prices that match the value customers perceive.",
          excerpt,
        },
        neighbours: ["Brand Equity"],
      }),
    );
    const lines = bite.reel.map((s) => s.line);
    expect(new Set(lines).size).toBe(lines.length);
  });
});
