// Sensitive answers in the database (C9, U2): one row per demographic category, replaced when the
// student answers again (BR-SEN-1), and the four immigration facts in one row (BR-IMM-1, U2 change
// request 1). Never logged, never part of the profile (BR-SEN-6, BR-IMM-6).
import type { ImmigrationFacts, SensitiveCategory } from "../types.js";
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

/** BR-IMM-1: saves the four facts together, replacing any earlier ones. */
export function setImmigrationFacts(
  db: Db,
  facts: ImmigrationFacts,
  now: Date,
): void {
  withWrite(db, () => {
    deleteBy(db, "immigration_facts", "id", 1);
    insert(db, "immigration_facts", {
      id: 1,
      status: facts.status,
      authorized_now: facts.authorizedNow,
      sponsorship_now: facts.sponsorshipNow,
      sponsorship_future: facts.sponsorshipFuture,
      saved_at: toTimestamp(now),
    });
  });
}

/** The saved facts with when they were saved, or null when none are saved (no default). */
export function immigrationFacts(
  db: Db,
): (ImmigrationFacts & { savedAt: string }) | null {
  const row = withRead(db, () => getBy(db, "immigration_facts", "id", 1));
  if (row === undefined) return null;
  return {
    status: row.status,
    authorizedNow: row.authorized_now,
    sponsorshipNow: row.sponsorship_now,
    sponsorshipFuture: row.sponsorship_future,
    savedAt: row.saved_at,
  };
}
