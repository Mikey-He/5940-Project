// Shared types of the scorer core (U6 logical component L10; business-logic-model.md section 4).
// The core is pure: it gets parsed inputs and returns results; the shell (demo/score.ts) reads
// the files and database copies. Results refer to applicants, forms, field IDs, message IDs and
// posting IDs only, never to a value (BR-RPT-3).
import type { ChecklistItem, CriterionResult } from "../schemas.js";

/** One `run_fields` row as the scorer needs it (labels and outcomes, never values). */
export type RunField = {
  pageIndex: number;
  label: string;
  ruleId: string | null;
  outcome: string | null;
};

/** One fill run from a database copy, with its field rows in row order. */
export type ScoredRun = {
  id: string;
  startedAt: string;
  fields: readonly RunField[];
};

/** Which `run_fields.outcome` codes mean what (business-logic-model.md section 4.10 item 1). */
export type OutcomeMapping = {
  flagged: readonly string[];
  failed: readonly string[];
  readBackMismatch: readonly string[];
};

export type Checklist = ReadonlyMap<string, ChecklistItem>;

/** A checklist item the scorer needs, created unticked when the file does not have it yet. */
export type NeededItem = { id: string; text: string };

export type Result = CriterionResult & { needed?: NeededItem[] };

export type TickState = { ticked: true } | { ticked: false; reason: string };

const ISO_TIME =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d{1,3})?)?(Z|[+-]\d{2}:\d{2})$/;

/**
 * An item counts as ticked only when `checked` is true, `by` names someone and `at` is a valid
 * date and time (nfr-design-patterns.md section 1.3); otherwise the reason is given.
 */
export function tickState(item: ChecklistItem | undefined): TickState {
  if (item === undefined)
    return { ticked: false, reason: "not in the checklist yet" };
  if (!item.checked) return { ticked: false, reason: "not ticked" };
  if (item.by === null || item.by.trim() === "")
    return { ticked: false, reason: "ticked without a name" };
  if (
    item.at === null ||
    !ISO_TIME.test(item.at) ||
    Number.isNaN(Date.parse(item.at))
  )
    return { ticked: false, reason: "ticked without a valid time" };
  return { ticked: true };
}

export function checklistOf(items: readonly ChecklistItem[]): Checklist {
  return new Map(items.map((item) => [item.id, item]));
}
