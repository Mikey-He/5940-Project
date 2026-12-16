// Pairing runs with forms and submissions, and decisions with run fields (business-logic-model.md
// sections 4.1 and 4.10 items 2 and 3).
import { normalizeLabel } from "../../src/core/labels.js";
import type {
  CapturedSubmission,
  FieldDecision,
  FixtureField,
  FixtureForm,
  FormCatalog,
  FormId,
} from "../schemas.js";
import type { RunField, ScoredRun } from "./types.js";

/** `education[1].school` to `education[0].school`, the catalog's own field ID. */
export function baseFieldId(fieldId: string): string {
  return fieldId.replace(/\[\d+\]/g, "[0]");
}

/** The entry number of a repeated field (`education[1].school` is 1); 0 otherwise. */
export function entryIndex(fieldId: string): number {
  const m = /\[(\d+)\]/.exec(fieldId);
  return m ? Number(m[1]) : 0;
}

export type Located = {
  field: FixtureField;
  pageIndex: number;
  position: number;
};

/** The catalog field behind a decision's field ID, with its page and position on the page. */
export function locate(
  form: FixtureForm,
  fieldId: string,
): Located | undefined {
  const base = baseFieldId(fieldId);
  for (const page of form.pages) {
    const position = page.fields.findIndex((f) => f.fieldId === base);
    const field = page.fields[position];
    if (field !== undefined)
      return { field, pageIndex: page.pageIndex, position };
  }
  return undefined;
}

export function formOf(
  catalog: FormCatalog,
  formId: FormId,
): FixtureForm | undefined {
  return catalog.forms.find((f) => f.formId === formId);
}

function formLabels(form: FixtureForm): Set<string> {
  return new Set(
    form.pages.flatMap((p) => p.fields.map((f) => normalizeLabel(f.label))),
  );
}

/** How many distinct labels of the run are labels of the form. */
export function labelOverlap(run: ScoredRun, form: FixtureForm): number {
  const labels = formLabels(form);
  const seen = new Set(run.fields.map((f) => normalizeLabel(f.label)));
  let n = 0;
  for (const label of seen) if (label !== "" && labels.has(label)) n++;
  return n;
}

export type Pairing = {
  run: ScoredRun;
  formId: FormId | null;
  submission: CapturedSubmission | null;
};

const byTime =
  <T>(time: (x: T) => string, id: (x: T) => string) =>
  (a: T, b: T) =>
    time(a) < time(b)
      ? -1
      : time(a) > time(b)
        ? 1
        : id(a) < id(b)
          ? -1
          : id(a) > id(b)
            ? 1
            : 0;

/**
 * Pairs one applicant's runs with forms by label overlap, and with that applicant's submissions
 * by time: each run takes the earliest unpaired submission of a best-overlap form made at or
 * after the run started. Ties between forms with the same labels (form 3 and its variant) are
 * settled by that submission. A run without labels of any form gets `formId` null.
 */
export function pairRuns(
  runs: readonly ScoredRun[],
  submissions: readonly CapturedSubmission[],
  catalog: FormCatalog,
): Pairing[] {
  const subs = [...submissions].sort(
    byTime(
      (s) => s.submittedAt,
      (s) => `${s.formId}:${JSON.stringify(s.entries)}`,
    ),
  );
  const used = new Set<CapturedSubmission>();
  const out: Pairing[] = [];
  for (const run of [...runs].sort(
    byTime(
      (r) => r.startedAt,
      (r) => r.id,
    ),
  )) {
    const overlaps = catalog.forms.map((form) => ({
      formId: form.formId,
      n: labelOverlap(run, form),
    }));
    const best = Math.max(0, ...overlaps.map((o) => o.n));
    if (best === 0) {
      out.push({ run, formId: null, submission: null });
      continue;
    }
    const tied = overlaps.filter((o) => o.n === best).map((o) => o.formId);
    const submission =
      subs.find(
        (s) =>
          !used.has(s) &&
          tied.includes(s.formId) &&
          s.submittedAt >= run.startedAt,
      ) ?? null;
    if (submission !== null) used.add(submission);
    out.push({
      run,
      formId: submission?.formId ?? tied[0] ?? null,
      submission,
    });
  }
  return out;
}

/**
 * Pairs the decisions of one applicant and form with the run's fields: per page and normalized
 * label, decisions in page order (section position, entry number, field position) with run
 * fields in row order. Decisions without a run field are left out of the map.
 */
export function matchDecisions(
  decisions: readonly FieldDecision[],
  run: ScoredRun,
  form: FixtureForm,
): Map<string, RunField> {
  type Placed = {
    d: FieldDecision;
    label: string;
    key: [number, number, number];
  };
  const placed: Placed[] = [];
  for (const d of decisions) {
    const at = locate(form, d.fieldId);
    if (at === undefined) continue;
    const page = form.pages.find((p) => p.pageIndex === at.pageIndex);
    const repeat = at.field.repeat;
    const group =
      repeat === undefined
        ? at.position
        : (page?.fields.findIndex((f) => f.repeat === repeat) ?? at.position);
    placed.push({
      d,
      label: `${at.pageIndex}|${normalizeLabel(at.field.label)}`,
      key: [group, entryIndex(d.fieldId), at.position],
    });
  }
  placed.sort(
    (a, b) => a.key[0] - b.key[0] || a.key[1] - b.key[1] || a.key[2] - b.key[2],
  );

  const queues = new Map<string, RunField[]>();
  for (const f of run.fields) {
    const label = `${f.pageIndex}|${normalizeLabel(f.label)}`;
    const queue = queues.get(label) ?? [];
    queue.push(f);
    queues.set(label, queue);
  }
  const out = new Map<string, RunField>();
  for (const p of placed) {
    const next = queues.get(p.label)?.shift();
    if (next !== undefined) out.set(p.d.fieldId, next);
  }
  return out;
}
