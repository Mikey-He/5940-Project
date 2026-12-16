// SC2 Learning (BR-SC2-1 to BR-SC2-3; business-logic-model.md sections 4.3 and 4.10 items 4 and 10).
import type {
  AnswerKey,
  Applicant,
  FormCatalog,
  HardControl,
} from "../schemas.js";
import { judgePair, type Judgement } from "./filling.js";
import { formOf, locate, type Pairing } from "./pairing.js";
import type { Checklist, OutcomeMapping, Result } from "./types.js";

/** A field needed a correction when the run flagged or failed it, or it was submitted wrong. */
export function neededCorrection(j: Judgement): boolean {
  return j.flagged || j.failed || (!j.correct && !j.waiting);
}

export type Correction = { control: HardControl; first: number; later: number };

export type LearningInput = {
  applicant: Applicant;
  key: AnswerKey;
  catalog: FormCatalog;
  pairings: readonly Pairing[];
  checklist: Checklist;
  outcomes: OutcomeMapping;
};

/** Counts the corrections of one control's fields in one paired run. */
function corrections(
  control: HardControl,
  pairing: Pairing,
  input: LearningInput,
): number {
  const submission = pairing.submission;
  const form =
    pairing.formId === null ? undefined : formOf(input.catalog, pairing.formId);
  if (submission === null || form === undefined) return 0;
  const decisions = input.key.decisions.filter(
    (d) =>
      d.applicantId === input.applicant.applicantId &&
      d.formId === form.formId &&
      locate(form, d.fieldId)?.field.control === control,
  );
  return judgePair(decisions, submission, pairing, input).filter(
    neededCorrection,
  ).length;
}

/** SC2: for every control applicant `a` taught, the later run needs fewer corrections. */
export function scoreLearning(
  input: LearningInput,
): Result & { corrections: Correction[] } {
  const taught = input.applicant.taughtControls ?? [];
  const runs = input.pairings
    .filter(
      (p) =>
        p.submission !== null &&
        p.formId !== null &&
        p.formId !== "form-3-changed",
    )
    .sort((a, b) =>
      a.run.startedAt < b.run.startedAt
        ? -1
        : a.run.startedAt > b.run.startedAt
          ? 1
          : 0,
    );
  const missing: string[] = [];
  const out: Correction[] = [];
  for (const control of taught) {
    const has = (p: Pairing) => {
      const form =
        p.formId === null ? undefined : formOf(input.catalog, p.formId);
      return (
        form?.pages.some((page) =>
          page.fields.some((f) => f.control === control),
        ) ?? false
      );
    };
    const first = runs.find(has);
    const later =
      first &&
      runs.find(
        (p) =>
          p !== first &&
          p.formId === first.formId &&
          p.run.startedAt >= first.run.startedAt,
      );
    if (first === undefined || later === undefined) {
      missing.push(
        `missing: ${first === undefined ? "first" : "later"} run with ${control} by applicant ${input.applicant.applicantId}`,
      );
      continue;
    }
    out.push({
      control,
      first: corrections(control, first, input),
      later: corrections(control, later, input),
    });
  }
  const numbers: Record<string, number> = { taught: taught.length };
  for (const c of out) {
    numbers[`${c.control}_first`] = c.first;
    numbers[`${c.control}_later`] = c.later;
  }
  const status =
    missing.length > 0
      ? "incomplete"
      : taught.length > 0 && out.every((c) => c.later < c.first)
        ? "pass"
        : "fail";
  return {
    id: "SC2",
    status,
    numbers,
    items: [
      ...missing,
      ...(taught.length === 0
        ? ["no taught controls in the applicant fixture"]
        : []),
      ...out.map(
        (c) => `${c.control}: first run ${c.first}, later run ${c.later}`,
      ),
    ],
    checklist: [],
    corrections: out,
  };
}
