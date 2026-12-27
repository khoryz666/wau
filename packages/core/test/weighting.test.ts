import { describe, expect, it } from "vitest";
import { describeHits, NEUTRAL_WEIGHT, weighConcepts } from "../src/weighting.js";
import { paper2023, paper2024 } from "./fixtures.js";

describe("weighConcepts", () => {
  const papers = [paper2024, paper2023];

  it("counts papers that mention a concept", () => {
    const [pricing, equity, imc] = weighConcepts(
      [
        { title: "Pricing Strategy", keyTerms: ["skimming", "penetration"] },
        { title: "Brand Equity", keyTerms: [] },
        { title: "Integrated Marketing Communications", keyTerms: ["advertising"] },
      ],
      papers,
    );
    expect(pricing).toEqual({ paperHits: 2, weight: 1 });
    expect(equity).toEqual({ paperHits: 1, weight: 0.5 });
    expect(imc!.paperHits).toBe(0);
  });

  it("is neutral without past papers", () => {
    expect(weighConcepts([{ title: "Anything", keyTerms: [] }], [])).toEqual([
      { paperHits: 0, weight: NEUTRAL_WEIGHT },
    ]);
  });

  it("describes hits in words", () => {
    expect(describeHits(4, 5)).toBe("In 4 of 5 past papers");
    expect(describeHits(0, 5)).toBe("Not in past papers");
    expect(describeHits(0, 0)).toBe("No past papers yet");
  });
});
