/**
 * Text helpers used by weighting, offline generation and offline marking.
 *
 * Intent: small, predictable, language-agnostic heuristics. Nothing here tries to be clever NLP;
 * it only needs to find the part of the notes a concept came from, and spot which terms matter.
 * Keep these deterministic so tests and offline mode give the same answer every run.
 */

const STOPWORDS = new Set(
  (
    "a an and are as at be been being but by can could did do does for from had has have how i if in " +
    "into is it its may might more most must not of on or our should so such than that the their them " +
    "then there these they this those to was we were what when where which while who why will with " +
    "would you your also each other some any all one two use used using about between within without " +
    "very much many over under after before during per via etc e.g i.e"
  ).split(" "),
);

/** Chinese and Japanese write words without spaces, so they need their own splitting. */
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}]/u;

/** Lowercase word tokens with light stemming, stopwords removed. Unspaced scripts become character pairs. */
export function terms(text: string): string[] {
  return (text.toLowerCase().match(/[\p{L}\p{N}]+/gu) ?? []).flatMap((w) => {
    if (CJK.test(w)) return pairs(w);
    return w.length > 2 && !STOPWORDS.has(w) ? [stem(w)] : [];
  });
}

function pairs(run: string): string[] {
  const chars = [...run];
  return chars.length < 2 ? chars : chars.slice(1).map((c, i) => chars[i]! + c);
}

/** Dictionary words of an unspaced run, for keywords a student reads. */
function cjkWords(run: string): string[] {
  return [...new Intl.Segmenter("ja", { granularity: "word" }).segment(run)]
    .map((s) => s.segment)
    .filter((w) => w.length >= 2 && /[\p{Script=Han}\p{Script=Katakana}]/u.test(w));
}

/** Very light English stemmer: enough to match "pricing" with "price" and "markets" with "market". */
export function stem(word: string): string {
  if (word.length <= 4) return word;
  for (const suffix of ["ations", "ation", "ings", "ing", "ies", "ed", "es", "s", "e"]) {
    if (word.endsWith(suffix) && word.length - suffix.length >= 3) {
      return suffix === "ies" ? `${word.slice(0, -3)}y` : word.slice(0, -suffix.length);
    }
  }
  return word;
}

export function sentences(text: string): string[] {
  return text
    .replace(/\s+/g, " ")
    .split(/(?<=[.!?])\s+(?=[\p{Lu}\p{N}"'(])|(?<=[。！？])/u)
    .map((s) => s.trim())
    .filter((s) => s.length > 0);
}

export function paragraphs(text: string): string[] {
  return text
    .split(/\n\s*\n/)
    .map((p) => p.replace(/\s+/g, " ").trim())
    .filter((p) => p.length > 0);
}

export function wordCount(text: string): number {
  // Unspaced scripts average about two characters per word.
  if (CJK.test(text)) return Math.ceil([...text].length / 2);
  return text.trim().split(/\s+/).filter(Boolean).length;
}

/** Most frequent informative terms, original casing preserved from first occurrence. */
export function keywords(text: string, limit = 8): string[] {
  const counts = new Map<string, { count: number; display: string }>();
  const words = (text.match(/[\p{L}\p{N}][\p{L}\p{N}-]*/gu) ?? []).flatMap((w) =>
    CJK.test(w) ? cjkWords(w) : [w],
  );
  for (const raw of words) {
    const lower = raw.toLowerCase();
    if (!CJK.test(raw) && (lower.length <= 3 || STOPWORDS.has(lower))) continue;
    const key = stem(lower);
    const entry = counts.get(key);
    if (entry) entry.count++;
    else counts.set(key, { count: 1, display: raw });
  }
  return [...counts.values()]
    .sort((a, b) => b.count - a.count || a.display.localeCompare(b.display))
    .slice(0, limit)
    .map((e) => e.display);
}

/** Share of `needles` terms that appear in `haystack` (0..1). */
export function overlap(needles: string[], haystack: string): number {
  const wanted = [...new Set(needles.flatMap(terms))];
  if (wanted.length === 0) return 0;
  const have = new Set(terms(haystack));
  return wanted.filter((t) => have.has(t)).length / wanted.length;
}

export interface Section {
  heading: string;
  level: number;
  body: string;
}

/**
 * Split notes into sections by headings. Recognised headings: Markdown `#`, numbered lines
 * ("2.", "2.1"), "Chapter/Topic/Lecture/Unit N", and short lines in Title Case or ALL CAPS.
 */
export function sections(text: string): Section[] {
  const lines = text.replace(/\r/g, "").split("\n");
  const out: Section[] = [];
  let current: Section = { heading: "", level: 1, body: "" };
  for (const rawLine of lines) {
    const line = rawLine.trim();
    const heading = headingOf(line);
    if (heading) {
      if (current.heading || current.body.trim()) out.push(current);
      current = { heading: heading.text, level: heading.level, body: "" };
    } else {
      current.body += `${line}\n`;
    }
  }
  if (current.heading || current.body.trim()) out.push(current);
  return out.map((s) => ({ ...s, body: s.body.trim() }));
}

function headingOf(line: string): { text: string; level: number } | null {
  if (!line || line.length > 90) return null;
  const md = /^(#{1,6})\s+(.+)$/.exec(line);
  if (md) return { text: md[2]!.trim(), level: md[1]!.length };
  const numbered = /^(\d+(?:\.\d+)*)[.)]?\s+([A-Z\p{Lu}].{2,80})$/u.exec(line);
  if (numbered && !/[.;:,]$/.test(line) && numbered[2]!.split(" ").length <= 10) {
    return { text: numbered[2]!.trim(), level: numbered[1]!.split(".").filter(Boolean).length };
  }
  const named = /^(chapter|topic|lecture|unit|week|part)\s+\d+[:.\-\s]+(.{3,80})$/i.exec(line);
  if (named) return { text: named[2]!.trim(), level: 1 };
  const words = line.split(/\s+/);
  const isCaps = line === line.toUpperCase() && /[A-Z]/.test(line) && words.length <= 8;
  if (isCaps && !/[.;:,]$/.test(line)) return { text: titleCase(line), level: 1 };
  return null;
}

function titleCase(s: string): string {
  return s.toLowerCase().replace(/\b\p{L}/gu, (c) => c.toUpperCase());
}

/**
 * Find the passage of `text` most related to `query`. Used to attach a source excerpt to each
 * concept so bites, marking and fixes are grounded in the student's own notes.
 */
export function findExcerpt(text: string, query: string, maxChars = 2000): string {
  const secs = sections(text).filter((s) => s.body.length > 0);
  const queryTerms = terms(query);
  let best: { score: number; text: string } = { score: -1, text: "" };
  for (const s of secs) {
    const headingScore = overlap(queryTerms, s.heading) * 2;
    const bodyScore = overlap(queryTerms, s.body);
    const score = headingScore + bodyScore;
    if (score > best.score) best = { score, text: `${s.heading}\n${s.body}`.trim() };
  }
  if (best.score <= 0) {
    // Fall back to the best single paragraph.
    for (const p of paragraphs(text)) {
      const score = overlap(queryTerms, p);
      if (score > best.score) best = { score, text: p };
    }
  }
  return best.text.slice(0, maxChars);
}
