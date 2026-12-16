// Sensitive answers in the database (C9, U2): one row per category, replaced when the student
// answers again (BR-SEN-1). Never logged, never part of the profile (BR-SEN-6).
import type { SensitiveCategory } from "../types.js";
import {
  all,
  deleteBy,
  getBy,
  insert,
  withRead,
  withWrite,
  type Db,
} from "../db.js";
import { newId, toTimestamp } from "../core/schema.js";

export function setSensitiveAnswer(
  db: Db,
  input: { category: SensitiveCategory; question: string; answer: string },
  now: Date,
): { id: string } {
  return withWrite(db, () => {
    const earlier = getBy(db, "sensitive_answers", "category", input.category);
    const id = earlier?.id ?? newId("sensitive");
    deleteBy(db, "sensitive_answers", "category", input.category);
    insert(db, "sensitive_answers", {
      ...input,
      id,
      saved_at: toTimestamp(now),
    });
    return { id };
  });
}

/** The student's fixed answers by category; a category never set is absent (BR-SEN-2). */
export function sensitiveAnswers(
  db: Db,
): Partial<Record<SensitiveCategory, string>> {
  const rows = withRead(db, () => all(db, "sensitive_answers"));
  return Object.fromEntries(rows.map((r) => [r.category, r.answer]));
}
