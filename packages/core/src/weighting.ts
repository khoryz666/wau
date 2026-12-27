/**
 * Exam weighting from past year papers (FR-22).
 *
 * Intent: students trust "this came out in 4 of 5 papers" more than an opaque score, so the
 * weight is a plain count of papers that mention a concept, divided by the number of papers.
 * A paper "mentions" a concept when it contains most of the concept's distinctive terms.
 * Deterministic and explainable on purpose; the AI is not asked to guess importance.
 */
import { terms } from "./text.js";

export interface WeightInput {
  title: string;
  keyTerms: string[];
}

export interface Weight {
  paperHits: number;
  weight: number;
}

/** Weight used when a course has no past papers: neutral, so map order decides. */
export const NEUTRAL_WEIGHT = 0.5;

export function weighConcepts(concepts: WeightInput[], pastPapers: string[]): Weight[] {
  if (pastPapers.length === 0) {
    return concepts.map(() => ({ paperHits: 0, weight: NEUTRAL_WEIGHT }));
  }
  const paperTerms = pastPapers.map((p) => new Set(terms(p)));
  return concepts.map((c) => {
    const titleTerms = [...new Set(terms(c.title))];
    const extraTerms = [...new Set(c.keyTerms.flatMap(terms))].filter(
      (t) => !titleTerms.includes(t),
    );
    const hits = paperTerms.filter((paper) => mentions(paper, titleTerms, extraTerms)).length;
    return { paperHits: hits, weight: round2(hits / pastPapers.length) };
  });
}

/**
 * A paper mentions a concept when at least 60% of the title terms appear (all of them for one- or
 * two-word titles), or when the title matches partly and two or more key terms appear.
 */
function mentions(paper: Set<string>, titleTerms: string[], extraTerms: string[]): boolean {
  if (titleTerms.length === 0) return false;
  const titleFound = titleTerms.filter((t) => paper.has(t)).length;
  const needed = titleTerms.length <= 2 ? titleTerms.length : Math.ceil(titleTerms.length * 0.6);
  if (titleFound >= needed) return true;
  const extraFound = extraTerms.filter((t) => paper.has(t)).length;
  return titleFound > 0 && extraFound >= 2;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/** "In 4 of 5 past papers", or a neutral phrase when there is nothing to count. */
export function describeHits(paperHits: number, paperCount: number): string {
  if (paperCount === 0) return "No past papers yet";
  if (paperHits === 0) return "Not in past papers";
  return `In ${paperHits} of ${paperCount} past papers`;
}
