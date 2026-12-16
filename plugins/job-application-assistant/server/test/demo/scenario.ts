// A scorer scenario built from the committed fixtures: one run and one submission per applicant and
// form the key covers, filled exactly as the key expects (U6 Code Generation step 15). Tests change
// parts of it to reach each criterion's other outcomes.
import { readApplicants, readCatalog } from "../../demo/fixtures.js";
import { deriveKey } from "../../demo/key.js";
import type {
  AnswerKey,
  Applicant,
  ApplicantId,
  CapturedSubmission,
  ChecklistItem,
  FieldDecision,
  FixtureForm,
  FormCatalog,
  FormId,
} from "../../demo/schemas.js";
import {
  draftItemId,
  keyPairs,
  SAFETY_ITEMS,
} from "../../demo/score/filling.js";
import { pairRuns, type Pairing } from "../../demo/score/pairing.js";
import { FINAL_ITEM } from "../../demo/score/ranking.js";
import type { RunField, ScoredRun } from "../../demo/score/types.js";

export const applicants: Applicant[] = readApplicants();
export const catalog: FormCatalog = readCatalog();
export const key: AnswerKey = deriveKey(applicants, catalog);

export const TICKED_BY = "Test Person";
export const TICKED_AT = "2026-12-16T12:00:00Z";

const form = (formId: FormId): FixtureForm => {
  const f = catalog.forms.find((x) => x.formId === formId);
  if (f === undefined) throw new Error(`no ${formId}`);
  return f;
};

/** The decisions of one pair in the order the page shows them (repeated sections entry by entry). */
export function pageOrder(
  decisions: readonly FieldDecision[],
  formId: FormId,
): FieldDecision[] {
  const byId = new Map(decisions.map((d) => [d.fieldId, d]));
  const out: FieldDecision[] = [];
  for (const page of form(formId).pages) {
    const done = new Set<string>();
    for (const field of page.fields) {
      const repeat = field.repeat;
      if (repeat === undefined) {
        const d = byId.get(field.fieldId);
        if (d !== undefined) out.push(d);
        continue;
      }
      if (done.has(repeat)) continue;
      done.add(repeat);
      const group = page.fields.filter((f) => f.repeat === repeat);
      for (let i = 0; i < 10; i++)
        for (const f of group) {
          const d = byId.get(f.fieldId.replace("[0]", `[${i}]`));
          if (d !== undefined) out.push(d);
        }
    }
  }
  return out;
}

const labelOf = (formId: FormId, fieldId: string) => {
  const base = fieldId.replace(/\[\d+\]/g, "[0]");
  for (const p of form(formId).pages) {
    const f = p.fields.find((x) => x.fieldId === base);
    if (f !== undefined)
      return { label: f.label, pageIndex: p.pageIndex, wordLimit: f.wordLimit };
  }
  throw new Error(`no ${fieldId}`);
};

/** A drafted answer within the field's limit. */
export const DRAFT_TEXT = "A short drafted answer that fits.";

/** The value the key expects, as a page would submit it. */
export function expectedValue(d: FieldDecision): string {
  if (d.kind === "draft") return DRAFT_TEXT;
  if (d.kind === "unknown" || d.kind === "blank" || d.kind === "file")
    return "";
  return d.expected ?? "";
}

let clock = Date.parse("2026-12-16T09:00:00Z");
const nextTime = () => {
  clock += 60_000;
  return new Date(clock).toISOString().replace(".000Z", "Z");
};

export type Built = { run: ScoredRun; submission: CapturedSubmission };

/** One run and its submission for one pair, filled as the key expects. */
export function buildPair(
  applicantId: ApplicantId,
  formId: FormId,
  runId: string,
): Built {
  const decisions = pageOrder(
    key.decisions.filter(
      (d) => d.applicantId === applicantId && d.formId === formId,
    ),
    formId,
  );
  const fields: RunField[] = decisions.map((d) => {
    const { label, pageIndex } = labelOf(formId, d.fieldId);
    return {
      pageIndex,
      label,
      ruleId: null,
      outcome: d.kind === "unknown" ? "unknown" : null,
    };
  });
  const values: Record<string, string> = {};
  const files: Record<string, { name: string; size: number }> = {};
  const entries: Record<string, number> = {};
  for (const d of decisions) {
    if (d.kind === "file")
      files[d.fieldId] = { name: d.expected ?? "", size: 1000 };
    else values[d.fieldId] = expectedValue(d);
    const repeat = /^(education|experience)\[(\d+)\]/.exec(d.fieldId);
    if (repeat?.[1] !== undefined)
      entries[repeat[1]] = Math.max(
        entries[repeat[1]] ?? 0,
        Number(repeat[2]) + 1,
      );
  }
  const startedAt = nextTime();
  return {
    run: { id: runId, startedAt, fields },
    submission: {
      formId,
      applicantId,
      values,
      files,
      entries,
      run: 1,
      submittedAt: nextTime(),
    },
  };
}

export type Scenario = {
  submissions: CapturedSubmission[];
  runs: Map<ApplicantId, ScoredRun[]>;
  checklist: ChecklistItem[];
};

/** Every pair of the key, filled as expected; every checklist item ticked. */
export function perfectScenario(): Scenario {
  const submissions: CapturedSubmission[] = [];
  const runs = new Map<ApplicantId, ScoredRun[]>();
  let n = 0;
  for (const { applicantId, formId } of keyPairs(key)) {
    const b = buildPair(
      applicantId,
      formId,
      `run_${String(++n).padStart(4, "0")}`,
    );
    submissions.push(b.submission);
    runs.set(applicantId, [...(runs.get(applicantId) ?? []), b.run]);
  }
  return { submissions, runs, checklist: allTicked() };
}

export function allTicked(): ChecklistItem[] {
  const ids = [
    ...key.decisions.filter((d) => d.kind === "draft").map(draftItemId),
    ...SAFETY_ITEMS.map((i) => i.id),
    FINAL_ITEM.id,
  ];
  return ids.map((id) => ({
    id,
    text: "Item.",
    checked: true,
    by: TICKED_BY,
    at: TICKED_AT,
  }));
}

/** Pairs each applicant's runs with that applicant's submissions. */
export function pairAll(
  s: Pick<Scenario, "runs" | "submissions">,
): Map<ApplicantId, Pairing[]> {
  const out = new Map<ApplicantId, Pairing[]>();
  for (const [applicantId, runs] of s.runs)
    out.set(
      applicantId,
      pairRuns(
        runs,
        s.submissions.filter((x) => x.applicantId === applicantId),
        catalog,
      ),
    );
  return out;
}
