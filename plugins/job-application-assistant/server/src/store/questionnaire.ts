// The questionnaire in the database (C21, U2): one row (id 1). Sources: U2 business-rules.md
// BR-QST-1 to BR-QST-5, domain-entities.md 9.
import type { Questionnaire, QuestionnaireInput, Result } from "../types.js";
import {
  deleteBy,
  getBy,
  insert,
  withRead,
  withWrite,
  type Db,
} from "../db.js";
import {
  WEIGHTS_INVALID_MESSAGE,
  applyQuestionnaireDefaults,
  weightsValid,
} from "../core/questionnaire.js";
import { toTimestamp } from "../core/schema.js";

/** For U5's `score_job`, the only call that still refuses without a questionnaire (BR-QST-4). */
export const QUESTIONNAIRE_MISSING_MESSAGE =
  "No questionnaire is saved yet. Run the profile setup to answer it.";

/**
 * BR-QST-4 (checkpoint 4 Question 3 A): the stored questionnaire, or null when none is saved;
 * no questionnaire yet is a normal answer on first setup, not a failure.
 */
export function getQuestionnaire(db: Db): Questionnaire | null {
  return withRead(db, () => storedQuestionnaire(db));
}

/** The same, inside the caller's withRead or withWrite (U5 reads it with the tracker or a job). */
export function storedQuestionnaire(db: Db): Questionnaire | null {
  return getBy(db, "questionnaire", "id", 1)?.data ?? null;
}

/** BR-QST-1, BR-QST-2: weights checked, omitted values kept or defaulted, the row replaced. */
export function saveQuestionnaire(
  db: Db,
  input: QuestionnaireInput,
  now: Date,
): Result<Questionnaire> {
  if (input.weights !== undefined && !weightsValid(input.weights)) {
    return {
      ok: false,
      code: "WEIGHTS_INVALID",
      message: WEIGHTS_INVALID_MESSAGE,
    };
  }
  return withWrite(db, () => {
    const stored = getBy(db, "questionnaire", "id", 1)?.data;
    const data = applyQuestionnaireDefaults(input, stored);
    deleteBy(db, "questionnaire", "id", 1);
    insert(db, "questionnaire", { id: 1, data, saved_at: toTimestamp(now) });
    return { ok: true, data };
  });
}
