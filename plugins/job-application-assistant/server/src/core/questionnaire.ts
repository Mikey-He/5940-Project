// Questionnaire (C21, U2): the weight check and the stored values for omitted fields. Pure
// functions; src/store/questionnaire.ts reads and writes the single row. Sources: U2
// domain-entities.md 9, business-rules.md BR-QST-1 to BR-QST-5; requirements FR-10.2.
import type { Questionnaire, QuestionnaireInput, Weights } from "../types.js";

/** FR-10.2 defaults: skills 50%, interest 30%, nice-to-haves 20%. */
export const DEFAULT_WEIGHTS: Readonly<Weights> = Object.freeze({
  skills: 0.5,
  interest: 0.3,
  niceToHaves: 0.2,
});
export const DEFAULT_NO_RESPONSE_DAYS = 21;
export const WEIGHT_SUM_TOLERANCE = 0.001;
export const WEIGHTS_INVALID_MESSAGE = "The three weights must add up to 100%.";

/** BR-QST-1: each weight is 0-1 (the schema checks it) and the three add up to 1 within 0.001. */
export function weightsValid(w: Weights): boolean {
  return (
    Math.abs(w.skills + w.interest + w.niceToHaves - 1) <= WEIGHT_SUM_TOLERANCE
  );
}

/**
 * BR-QST-2 (Q19 A): omitted weights or reminder days keep the stored values, or take the defaults
 * when nothing is stored; every other field is replaced by the input.
 */
export function applyQuestionnaireDefaults(
  input: QuestionnaireInput,
  stored: Questionnaire | undefined,
): Questionnaire {
  const { weights, noResponseDays, ...rest } = input;
  return {
    ...rest,
    weights: { ...(weights ?? stored?.weights ?? DEFAULT_WEIGHTS) },
    noResponseDays:
      noResponseDays ?? stored?.noResponseDays ?? DEFAULT_NO_RESPONSE_DAYS,
  };
}
