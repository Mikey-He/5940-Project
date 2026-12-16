// BR-RPL-1: fixtures/rules.json holds applicant a's two taught controls, and each rule passes the
// same checks as propose_rule: shapes and value kinds, eligibility, no sanitizer replacement, and
// the personal-data scan against all three applicants' values (U4 domain-entities.md 9).
import { describe, expect, it } from "vitest";
import { controlFingerprint } from "../../src/core/fingerprint.js";
import { checkSteps } from "../../src/core/rules.js";
import {
  checkEligible,
  checkOptionLabels,
  sanitize,
  scanPersonalData,
  scanTerms,
} from "../../src/core/ruleSafety.js";
import {
  applicants,
  profileOf,
  readExampleRules,
} from "../replay/exampleRules.js";

const file = readExampleRules();
const all = Object.values(applicants);

describe("fixtures/rules.json (BR-RPL-1)", () => {
  it("holds exactly applicant a's two taught controls, with different fingerprints", () => {
    expect(file.rules.map((r) => r.name)).toEqual([
      "school-combobox",
      "degree-dropdown",
    ]);
    expect(applicants.a.taughtControls).toEqual([
      "searchable_school",
      "custom_dropdown",
    ]);
    const fps = new Set(file.rules.map((r) => controlFingerprint(r.field)));
    expect(fps.size).toBe(2);
  });

  it.each(file.rules.map((r) => [r.name, r] as const))(
    "%s passes the shape, eligibility and option checks",
    (_name, rule) => {
      expect(checkSteps(rule.steps)).toEqual({ ok: true, data: undefined });
      expect(checkEligible(rule.field).ok).toBe(true);
      expect(checkOptionLabels(rule.steps, rule.field.options).ok).toBe(true);
    },
  );

  it.each(file.rules.map((r) => [r.name, r] as const))(
    "%s needs no replacement and holds nothing from applicants a, b or c",
    (_name, rule) => {
      for (const applicant of all) {
        const profile = profileOf(applicant);
        expect(sanitize(rule.steps, profile)).toEqual({
          ok: true,
          steps: rule.steps,
          replaced: 0,
        });
        const terms = scanTerms(
          Object.entries(profile),
          applicant.savedAnswers.map((s) => s.answer),
        );
        expect(terms.length).toBeGreaterThan(10);
        expect(
          scanPersonalData(rule.steps, rule.field.label, terms),
          applicant.applicantId,
        ).toEqual({ ok: true, places: [] });
        const text = JSON.stringify(rule).toLowerCase();
        for (const t of terms)
          expect(text, applicant.applicantId).not.toContain(t);
      }
    },
  );
});
