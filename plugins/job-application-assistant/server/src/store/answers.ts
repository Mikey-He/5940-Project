// Saved answers in the database (C8, U2). `find_answers` reads every answer once and ranks in
// memory (nfr-design-patterns.md 6); `save_answer` refreshes an identical answer instead of adding
// a row (BR-ANS-6). Sources: U2 business-rules.md BR-ANS-1 to BR-ANS-9.
import type { AnswerScope, Result } from "../types.js";
import {
  all,
  getBy,
  insert,
  updateBy,
  withRead,
  withWrite,
  type Db,
} from "../db.js";
import {
  rankAnswers,
  sameAnswer,
  scopeColumns,
  type FindInput,
  type Suggestion,
} from "../core/answers.js";
import { countWords } from "../core/words.js";
import { newId, toTimestamp } from "../core/schema.js";

export function findAnswers(db: Db, input: FindInput, now: Date): Suggestion[] {
  const rows = withRead(db, () => all(db, "answers"));
  return rankAnswers(rows, input, now);
}

export const APPLICATION_NOT_FOUND_MESSAGE =
  "scope.applicationId: no application has this ID";

/** BR-ANS-5 to BR-ANS-7: one answer per question, scope and exact text; the result is its ID. */
export function saveAnswer(
  db: Db,
  input: { text: string; scope: AnswerScope; question: string },
  now: Date,
): Result<{ id: string; refreshed: boolean }> {
  const ts = toTimestamp(now);
  const scope = scopeColumns(input.scope);
  return withWrite(db, () => {
    if (
      input.scope.kind === "application" &&
      getBy(db, "applications", "id", input.scope.applicationId) === undefined
    ) {
      return {
        ok: false,
        code: "NOT_FOUND",
        message: APPLICATION_NOT_FOUND_MESSAGE,
      };
    }
    const candidate = { question: input.question, text: input.text, ...scope };
    const same = all(db, "answers").find((row) => sameAnswer(row, candidate));
    if (same !== undefined) {
      updateBy(db, "answers", "id", { ...same, saved_at: ts });
      return { ok: true, data: { id: same.id, refreshed: true } };
    }
    const id = newId("answer");
    insert(db, "answers", {
      id,
      ...candidate,
      word_count: countWords(input.text),
      saved_at: ts,
    });
    return { ok: true, data: { id, refreshed: false } };
  });
}
