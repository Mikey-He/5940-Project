import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  DEFAULT_NO_RESPONSE_DAYS,
  DEFAULT_WEIGHTS,
  applyQuestionnaireDefaults,
  weightsValid,
} from "../../src/core/questionnaire.js";
import { QuestionnaireSchema } from "../../src/core/schema.js";
import type { Questionnaire, QuestionnaireInput } from "../../src/types.js";
import { questionnaireArb } from "../arbitraries.js";
import { check } from "../pbt.js";

const base: QuestionnaireInput = {
  roles: ["Data analyst"],
  industries: [],
  locations: ["New York"],
  arrangements: ["hybrid"],
  minPay: 80000,
  mustHaves: [],
  niceToHaves: ["Mentoring"],
};

describe("weightsValid (BR-QST-1)", () => {
  it("accepts weights that add up to 1 within 0.001", () => {
    expect(weightsValid(DEFAULT_WEIGHTS)).toBe(true);
    expect(weightsValid({ skills: 0.1, interest: 0.2, niceToHaves: 0.7 })).toBe(
      true,
    );
    expect(
      weightsValid({ skills: 1 / 3, interest: 1 / 3, niceToHaves: 1 / 3 }),
    ).toBe(true);
    expect(
      weightsValid({ skills: 0.5, interest: 0.3, niceToHaves: 0.2009 }),
    ).toBe(true);
    expect(
      weightsValid({ skills: 0.5, interest: 0.3, niceToHaves: 0.202 }),
    ).toBe(false);
    expect(weightsValid({ skills: 0.5, interest: 0.5, niceToHaves: 0.5 })).toBe(
      false,
    );
    expect(weightsValid({ skills: 0, interest: 0, niceToHaves: 0 })).toBe(
      false,
    );
  });
});

describe("applyQuestionnaireDefaults (BR-QST-2, Q19 A)", () => {
  it("uses the defaults when nothing is stored", () => {
    expect(applyQuestionnaireDefaults(base, undefined)).toEqual({
      ...base,
      weights: { skills: 0.5, interest: 0.3, niceToHaves: 0.2 },
      noResponseDays: 21,
    });
  });

  it("keeps the stored weights and days when the input leaves them out", () => {
    const stored: Questionnaire = {
      ...base,
      companySize: "Small",
      weights: { skills: 0.2, interest: 0.4, niceToHaves: 0.4 },
      noResponseDays: 30,
    };
    const result = applyQuestionnaireDefaults(
      { ...base, minPay: 90000 },
      stored,
    );
    expect(result.weights).toEqual(stored.weights);
    expect(result.noResponseDays).toBe(30);
    expect(result.minPay).toBe(90000);
    expect(result.companySize).toBeUndefined(); // every other field is replaced by the input
  });

  it("uses given weights and days over stored ones", () => {
    const stored = applyQuestionnaireDefaults(base, undefined);
    const weights = { skills: 0.6, interest: 0.2, niceToHaves: 0.2 };
    expect(
      applyQuestionnaireDefaults(
        { ...base, weights, noResponseDays: 7 },
        stored,
      ),
    ).toMatchObject({ weights, noResponseDays: 7 });
  });

  it("does not share the default weights object", () => {
    const result = applyQuestionnaireDefaults(base, undefined);
    expect(result.weights).not.toBe(DEFAULT_WEIGHTS);
    expect(Object.isFrozen(DEFAULT_WEIGHTS)).toBe(true);
    expect(DEFAULT_NO_RESPONSE_DAYS).toBe(21);
  });

  it("P-U2-8: a full questionnaire comes back unchanged, and an input without weights or days gets only the documented defaults", () => {
    check(
      fc.property(questionnaireArb, fc.boolean(), (q, dropOptional) => {
        expect(applyQuestionnaireDefaults(q, undefined)).toEqual(q);
        const input: QuestionnaireInput = { ...q };
        delete input.weights;
        delete input.noResponseDays;
        const filled = applyQuestionnaireDefaults(
          input,
          dropOptional ? undefined : q,
        );
        expect(QuestionnaireSchema.safeParse(filled).success).toBe(true);
        expect(filled).toEqual({
          ...input,
          weights: dropOptional ? DEFAULT_WEIGHTS : q.weights,
          noResponseDays: dropOptional
            ? DEFAULT_NO_RESPONSE_DAYS
            : q.noResponseDays,
        });
      }),
    );
  });
});
