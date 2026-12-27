import { describe, expect, it } from "vitest";
import { findExcerpt, keywords, overlap, sections, sentences, stem, terms } from "../src/text.js";
import { notes } from "./fixtures.js";

describe("text", () => {
  it("stems common suffixes so related words match", () => {
    expect(stem("pricing")).toBe(stem("prices"));
    expect(stem("markets")).toBe("market");
    expect(stem("strategies")).toBe("strategy");
  });

  it("drops stopwords and short words from terms", () => {
    expect(terms("The price of a product")).toEqual(["pric", "product"]);
  });

  it("handles Japanese and Chinese, which have no spaces", () => {
    expect(terms("助詞")).toEqual(["助詞"]);
    expect(overlap(["助詞"], "問題一：助詞を選びなさい。")).toBe(1);
    expect(sentences("動詞は動作を表します。過去形があります。")).toHaveLength(2);
    expect(keywords("動詞は動作を表す。動詞は変わる。", 1)).toEqual(["動詞"]);
  });

  it("splits before accented capitals", () => {
    expect(sentences("Il pleut. Écoute la pluie.")).toHaveLength(2);
  });

  it("splits sentences on terminal punctuation", () => {
    expect(sentences("One idea. Two ideas! Three?")).toEqual(["One idea.", "Two ideas!", "Three?"]);
  });

  it("finds markdown and numbered headings", () => {
    const secs = sections("# Intro\nhello\n## Part A\nbody text\n2.1 Pricing Strategy\nmore");
    expect(secs.map((s) => [s.heading, s.level])).toEqual([
      ["Intro", 1],
      ["Part A", 2],
      ["Pricing Strategy", 2],
    ]);
  });

  it("does not treat a short sentence ending in a full stop as a heading", () => {
    expect(sections("1. This is a sentence.\nbody")[0]!.heading).toBe("");
  });

  it("measures term overlap", () => {
    expect(overlap(["brand equity"], "Equity of a brand")).toBe(1);
    expect(overlap(["brand equity"], "pricing")).toBe(0);
  });

  it("finds the excerpt for a concept in real notes", () => {
    const excerpt = findExcerpt(notes, "Brand Equity");
    expect(excerpt.startsWith("Brand Equity")).toBe(true);
    expect(excerpt).toContain("price premium");
  });

  it("ranks frequent keywords first", () => {
    expect(keywords("pricing price value value value value cost", 2)).toEqual(["value", "pricing"]);
  });
});
