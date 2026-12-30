import { describe, it, expect } from "vitest";
import { clampSelections, factorLevels, validateSelections } from "./band-factors";
import { FACTOR_IDS } from "./factors";
import { gradeJob } from "./engine";

const all = (v: unknown) => Object.fromEntries(FACTOR_IDS.map((id) => [id, v]));

describe("validateSelections", () => {
  it("accepts levels that exist in the band", () => {
    const { selections, invalid } = validateSelections("3IC", all(2));
    expect(invalid).toEqual([]);
    expect(selections).toEqual(all(2));
  });

  it("reports out-of-range levels instead of dropping them silently", () => {
    // 3IC leadership has 4 levels (0..3); every other factor has 3 (0..2).
    const { invalid } = validateSelections("3IC", all(3));
    expect(invalid).toEqual(FACTOR_IDS.filter((id) => id !== "leadership"));
  });

  it("reports missing and non-integer values", () => {
    expect(validateSelections("3IC", undefined).invalid).toEqual(FACTOR_IDS);
    expect(validateSelections("3IC", all("1")).invalid).toEqual(FACTOR_IDS);
    expect(validateSelections("3IC", all(1.5)).invalid).toEqual(FACTOR_IDS);
  });

  it("checks the CEO band against the general ladder", () => {
    expect(validateSelections("ceo", all(4)).invalid).toEqual([]);
    expect(validateSelections("ceo", all(6)).invalid).toEqual(FACTOR_IDS);
  });

  it("never lets CEO factor levels change the grade", () => {
    const grade = (v: number) =>
      gradeJob({ selections: all(v), band: "ceo", careerPath: "M", scopedRange: { lo: 1, hi: 20 }, companyGrade: 20 }).finalGrade;
    expect([grade(0), grade(4)]).toEqual([20, 20]);
  });
});

describe("clampSelections", () => {
  it("keeps selections within a newly chosen band", () => {
    const out = clampSelections("1", all(3));
    for (const id of FACTOR_IDS) expect(out[id]).toBe(factorLevels("1", id).length - 1);
  });
});
