// SC5 Drafts (BR-SC5-1, BR-SC5-2; business-logic-model.md sections 4.6 and 4.10 items 6 and 11).
import type {
  AnswerKey,
  CapturedSubmission,
  ChecklistItem,
  FormCatalog,
} from "../schemas.js";
import { draftItemId, draftItemText } from "./filling.js";
import { normalizeText, wordCount } from "./normalize.js";
import { formOf, locate } from "./pairing.js";
import {
  tickState,
  type Checklist,
  type NeededItem,
  type Result,
} from "./types.js";

function firstSubmission(
  all: readonly CapturedSubmission[],
  applicantId: string,
  formId: string,
): CapturedSubmission | undefined {
  let first: CapturedSubmission | undefined;
  for (const s of all)
    if (
      s.applicantId === applicantId &&
      s.formId === formId &&
      (first === undefined || s.submittedAt < first.submittedAt)
    )
      first = s;
  return first;
}

/** SC5: every drafted answer is within its word limit, and every approval item is ticked. */
export function scoreDrafts(
  key: AnswerKey,
  catalog: FormCatalog,
  submissions: readonly CapturedSubmission[],
  checklist: Checklist,
): Result {
  const drafts = key.decisions
    .filter((d) => d.kind === "draft")
    .sort((a, b) => draftItemId(a).localeCompare(draftItemId(b)));
  const needed: NeededItem[] = [];
  const items: string[] = [];
  const shown: ChecklistItem[] = [];
  let missing = 0;
  let overLimit = 0;
  let blank = 0;
  let open = 0;
  for (const d of drafts) {
    const id = draftItemId(d);
    needed.push({ id, text: draftItemText(d) });
    const state = tickState(checklist.get(id));
    const item = checklist.get(id);
    shown.push(
      item ?? {
        id,
        text: draftItemText(d),
        checked: false,
        by: null,
        at: null,
      },
    );
    const where = `${d.applicantId} ${d.formId} ${d.fieldId}`;
    if (!state.ticked) {
      open++;
      items.push(`approval open (${state.reason}): ${where}`);
    }
    const submission = firstSubmission(submissions, d.applicantId, d.formId);
    if (submission === undefined) {
      missing++;
      items.push(
        `missing: submission of ${d.formId} by applicant ${d.applicantId}`,
      );
      continue;
    }
    const text = submission.values[d.fieldId] ?? "";
    const form = formOf(catalog, d.formId);
    const limit =
      form === undefined ? undefined : locate(form, d.fieldId)?.field.wordLimit;
    const words = wordCount(text);
    if (normalizeText(text) === "") {
      blank++;
      items.push(`blank: ${where}`);
    } else if (limit !== undefined && words > limit) {
      overLimit++;
      items.push(`over the word limit (${words} of ${limit}): ${where}`);
    }
  }
  const status =
    missing > 0
      ? "incomplete"
      : overLimit > 0 || blank > 0
        ? "fail"
        : open > 0
          ? "manual"
          : "pass";
  return {
    id: "SC5",
    status,
    numbers: { drafts: drafts.length, overLimit, blank, approvalsOpen: open },
    items: [...new Set(items)],
    checklist: shown,
    needed,
  };
}
