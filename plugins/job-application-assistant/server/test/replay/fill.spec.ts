// The scripted fill test (U3-TEST-3; SC1, SC2 and SC4 in CI). For applicants a, b and c on forms 1
// to 3 and form-3-changed, without Claude: each page's fields are read with the fixed reader
// (readField, the fill skill's rules plus the entry heading), planned by plan_fill with the
// applicant's confirmed profile, saved sensitive answers and fixtures/rules.json, filled (values
// typed, rule steps run), read back with read-back.js and recorded with record_fill_result. It
// checks every planned value against fixtures/answer-key.json, the outcomes (and the disabled
// rule on form-3-changed), the "Add" sections, and that a second fill adds no entry. Claude's own
// decisions are left blank and must come back flagged. Nothing is ever submitted.
/// <reference lib="dom" />
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { Locator, Page } from "@playwright/test";
import { readAnswerKey, readCatalog } from "../../demo/fixtures.js";
import type { ApplicantId, FieldDecision } from "../../demo/schemas.js";
import { controlFingerprint } from "../../src/core/fingerprint.js";
import { needsFieldValue } from "../../src/core/plan.js";
import { valuesMatch } from "../../src/core/ruleSafety.js";
import { newId, toTimestamp } from "../../src/core/schema.js";
import {
  all,
  close,
  insert,
  migrate,
  open,
  withWrite,
  type Db,
} from "../../src/db.js";
import { closeLog, openLog } from "../../src/log.js";
import { replaceRule } from "../../src/store/rules.js";
import { clearKeptOriginals } from "../../src/store/runs.js";
import { createToolLayer, type ToolLayer } from "../../src/tools/wrapper.js";
import type {
  DecidedBy,
  Field,
  PlannedAction,
  SectionToAdd,
} from "../../src/types.js";
import { expect, test } from "../pages/fixture.js";
import { applicants, readExampleRules } from "./exampleRules.js";
import { executeRule } from "./executor.js";
import { controlOf, readField } from "./readField.js";

const SCRIPT = readFileSync(
  fileURLToPath(
    new URL("../../../skills/fill-application/read-back.js", import.meta.url),
  ),
  "utf8",
);
const catalog = readCatalog();
const decisions = readAnswerKey().decisions;
const rules = readExampleRules().rules;
const NOW = new Date("2026-12-16T12:00:00Z");
const NEEDS_DECISION = new Set([
  "ask_claude",
  "answer",
  "immigration",
  "upload",
]);

type Read = {
  label: string;
  section?: string;
  entryHeading?: string;
  type: string;
  value: string | null;
  long?: true;
};
type Out = {
  ok: boolean;
  code?: string;
  message?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- results are checked field by field
  data?: any;
};

/** `education[1].school` -> `education:1.school`: a ref the schema accepts, one per field box. */
const refOf = (fieldId: string): string => fieldId.replace(/\[(\d+)\]/g, ":$1");

type Env = { db: Db; layer: ToolLayer; lines: string[]; dir: string };
function setUp(applicantId: ApplicantId): Env {
  const dir = mkdtempSync(join(tmpdir(), "jaa-fill-"));
  const lines: string[] = [];
  openLog(join(dir, "jobapp.log"), { writeStderr: (l) => lines.push(l) });
  clearKeptOriginals();
  const db = open(":memory:");
  migrate(db);
  const ts = toTimestamp(NOW);
  const { profile, sensitive } = applicants[applicantId];
  const records: ["contact" | "education" | "experience", object][] = [
    ["contact", profile.contact],
    ...profile.education.map((f) => ["education", f] as ["education", object]),
    ...profile.experience.map(
      (f) => ["experience", f] as ["experience", object],
    ),
  ];
  for (const [section, fields] of records)
    insert(db, "profile_records", {
      id: newId("record"),
      section,
      fields: fields as Record<string, string>,
      confirmed: 1,
      dedupe_key: `${section}:${JSON.stringify(fields)}`,
      created_at: ts,
      updated_at: ts,
    });
  for (const [category, answer] of Object.entries(sensitive))
    insert(db, "sensitive_answers", {
      category: category as "gender",
      id: newId("sensitive"),
      question: category,
      answer: answer as string,
      saved_at: ts,
    });
  for (const rule of rules)
    withWrite(db, () =>
      replaceRule(
        db,
        controlFingerprint(rule.field),
        rule.field,
        rule.steps,
        NOW,
      ),
    );
  const layer = createToolLayer({ db, clearKeptOriginals, now: () => NOW });
  return { db, layer, lines, dir };
}
function tearDown(env: Env): void {
  closeLog();
  close(env.db);
  clearKeptOriginals();
  rmSync(env.dir, { recursive: true, force: true });
}
async function call(env: Env, name: string, args: unknown): Promise<Out> {
  return (await env.layer.callTool(name, args)).structuredContent as Out;
}

// ---------- The page ----------

/** The steps of a form: form 2's `.page` elements, or the whole page for a one-step form. */
async function steps(page: Page): Promise<Locator[]> {
  const parts = page.locator(".page");
  const n = await parts.count();
  return n === 0
    ? [page.locator("body")]
    : Array.from({ length: n }, (_, i) => parts.nth(i));
}

/** The fixed reader: every shown field box of a step, as U1's Field with its entry heading. */
async function readStep(step: Locator): Promise<Field[]> {
  const fields: Field[] = [];
  for (const box of await step.locator("[data-field-id]").all()) {
    if (!(await box.isVisible())) continue;
    const id = (await box.getAttribute("data-field-id")) ?? "";
    fields.push(await readField(box, refOf(id), { entryHeading: true }));
  }
  return fields;
}
const boxOf = (page: Page, ref: string): Locator =>
  page.locator(`[data-field-id="${ref.replace(/:(\d+)/g, "[$1]")}"]`);

/** read-back.js, unchanged, with each control matched to a ref by label, section and heading. */
async function readBack(
  page: Page,
  fields: readonly Field[],
): Promise<Map<string, Read>> {
  const reads = (await page.evaluate(SCRIPT)) as Read[];
  const used = new Set<number>();
  const out = new Map<string, Read>();
  for (const f of fields) {
    const i = reads.findIndex(
      (r, j) =>
        !used.has(j) &&
        r.label === f.label &&
        (r.section ?? "") === (f.section ?? "") &&
        (r.entryHeading ?? "") === (f.entryHeading ?? ""),
    );
    const read = reads[i];
    if (read === undefined) continue;
    used.add(i);
    out.set(f.ref, read);
  }
  return out;
}

/** Types a planned value into a field the way Claude in Chrome would. */
async function typeValue(page: Page, field: Field, value: string) {
  const box = boxOf(page, field.ref);
  switch (field.type) {
    case "select": {
      const select = box.locator("select");
      await expect(select).toBeEnabled();
      await select.selectOption({ label: value });
      return;
    }
    case "radio":
      await box.getByLabel(value, { exact: true }).check();
      return;
    case "date": {
      const m = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/.exec(value);
      if (m === null) throw new Error(`${field.ref}: not a date: ${value}`);
      await box.getByLabel("Month").fill(m[2] ?? "");
      if (m[3] !== undefined) await box.getByLabel("Day").fill(m[3]);
      await box.getByLabel("Year").fill(m[1] ?? "");
      return;
    }
    case "combobox": {
      const button = box.locator('[aria-haspopup="listbox"]');
      if ((await button.count()) > 0) {
        await button.click();
        await page
          .getByRole("listbox")
          .getByRole("option", { name: value, exact: true })
          .click();
        return;
      }
      const input = box.getByRole("combobox");
      await input.pressSequentially(value);
      const option = page.getByRole("option", { name: value, exact: true });
      await expect(option).toBeVisible();
      if ((await input.getAttribute("data-select")) === "enter")
        await input.press("Enter");
      else await option.click();
      return;
    }
    case "textarea":
      await box.locator("textarea").fill(value);
      return;
    default:
      await box.locator("input").first().fill(value);
  }
}

// ---------- One page through the four tools ----------

type PageResult = {
  plan: PlannedAction[];
  fields: Field[];
  firstSections: SectionToAdd[];
  alreadyFilled: string[];
  review: Out["data"];
  outcomes: Map<string, string | null>;
};

const typedBy = (a: PlannedAction): DecidedBy | null =>
  a.action === "fill"
    ? "profile"
    : a.action === "rule" && !needsFieldValue(a.steps)
      ? "rule"
      : a.action === "sensitive" && a.value !== null
        ? "sensitive"
        : null;

async function fillStep(
  env: Env,
  page: Page,
  step: Locator,
  runId: string | undefined,
  type: boolean,
): Promise<PageResult & { runId: string }> {
  let fields = await readStep(step);
  let planned = await call(env, "plan_fill", {
    ...(runId === undefined ? {} : { runId }),
    pageUrl: page.url(),
    fields,
  });
  expect(planned.ok, planned.message).toBe(true);
  const firstSections = planned.data.sectionsToAdd as SectionToAdd[];
  // BR-ENT: click "Add" for each entry the page lacks, then read and plan the page again.
  if (firstSections.length > 0) {
    let added = false;
    for (const { section, count } of firstSections) {
      const add = step.locator(`.add-entry[data-repeat="${section}"]`);
      if ((await add.count()) === 0) continue;
      for (let i = 0; i < count; i += 1) await add.click();
      added = true;
    }
    if (added) {
      fields = await readStep(step);
      planned = await call(env, "plan_fill", {
        runId: planned.data.runId,
        pageUrl: page.url(),
        fields,
      });
      expect(planned.ok, planned.message).toBe(true);
    }
  }
  const id = planned.data.runId as string;
  const plan = planned.data.plan as PlannedAction[];
  const byRef = new Map(fields.map((f) => [f.ref, f]));

  const before = await readBack(page, fields);
  const originalValues: { ref: string; value: string }[] = [];
  const notTyped: { ref: string; reason: string }[] = [];
  for (const action of plan) {
    if (action.action === "skip") continue;
    const by = typedBy(action);
    if (by === null) {
      notTyped.push({
        ref: action.ref,
        reason:
          action.action === "sensitive"
            ? "student_skipped"
            : "claude_undecided",
      });
      continue;
    }
    originalValues.push({
      ref: action.ref,
      value: before.get(action.ref)?.value ?? "",
    });
  }
  // Type every planned value, as Claude's batch does (BR-BAT-1), unless this is the second fill.
  if (type)
    for (const action of plan) {
      const field = byRef.get(action.ref);
      if (field === undefined) continue;
      if (action.action === "fill" || action.action === "sensitive") {
        if (action.value !== null) await typeValue(page, field, action.value);
      } else if (action.action === "rule" && !needsFieldValue(action.steps))
        await executeRule(
          page,
          await controlOf(boxOf(page, action.ref)),
          action.steps,
          undefined,
        );
    }
  const filled = await call(env, "record_fill_result", {
    runId: id,
    phase: "filled",
    originalValues,
    approvedValues: [],
    notTyped,
  });
  expect(filled.ok, filled.message).toBe(true);

  const after = await readBack(page, fields);
  const readBacks = plan
    .filter((a) => a.action !== "skip")
    .map((a) => ({
      ref: a.ref,
      value: after.get(a.ref)?.value ?? null,
      decidedBy: typedBy(a) ?? "none",
    }));
  const verified = await call(env, "record_fill_result", {
    runId: id,
    phase: "verified",
    readBacks,
  });
  expect(verified.ok, verified.message).toBe(true);
  const pageIndex = planned.data.pageIndex as number;
  const outcomes = new Map(
    all(env.db, "run_fields")
      .filter((r) => r.run_id === id && r.page_index === pageIndex)
      .map((r) => [r.ref, r.outcome] as const),
  );
  return {
    runId: id,
    plan,
    fields,
    firstSections,
    alreadyFilled: filled.data.alreadyFilled as string[],
    review: verified.data.review,
    outcomes,
  };
}

/** Fills every step of a form in one run; closes each step with next_page and the last with done. */
async function fillForm(
  env: Env,
  page: Page,
  type: boolean,
): Promise<PageResult[]> {
  const results: PageResult[] = [];
  let runId: string | undefined;
  const all_ = await steps(page);
  const withFields: Locator[] = [];
  for (const step of all_)
    if ((await readStep(step)).length > 0) withFields.push(step);
  for (const [i, step] of withFields.entries()) {
    const r = await fillStep(env, page, step, runId, type);
    runId = r.runId;
    results.push(r);
    const last = i === withFields.length - 1;
    const closed = await call(env, "close_run", {
      runId,
      reason: !type ? "abandoned" : last ? "done" : "next_page",
    });
    expect(closed.ok, closed.message).toBe(true);
    if (!type) break;
  }
  return results;
}

// ---------- The checks ----------

function entriesOf(mine: readonly FieldDecision[], section: string): number {
  return new Set(
    mine.flatMap((d) => {
      const m = new RegExp(`^${section}\\[(\\d+)\\]\\.`).exec(d.fieldId);
      return m === null ? [] : [Number(m[1])];
    }),
  ).size;
}

for (const applicantId of ["a", "b", "c"] as const)
  for (const formId of ["form-1", "form-2", "form-3", "form-3-changed"])
    test(`applicant ${applicantId}, ${formId}: planned values, outcomes, "Add" sections and a second fill (U3-TEST-3)`, async ({
      page,
      site,
    }) => {
      test.setTimeout(120_000);
      const form = catalog.forms.find((f) => f.formId === formId);
      if (form === undefined) throw new Error(`no form ${formId}`);
      const mine = decisions.filter(
        (d) => d.applicantId === applicantId && d.formId === formId,
      );
      const env = setUp(applicantId);
      try {
        await page.goto(`${form.path}?applicant=${applicantId}`);
        await page.evaluate(() => {
          document
            .querySelectorAll(".page")
            .forEach((s) => s.removeAttribute("hidden"));
        });
        const pages = await fillForm(env, page, true);
        const failures: string[] = [];
        const school = rules.find((r) => r.name === "school-combobox");

        for (const result of pages) {
          const actions = new Map(result.plan.map((a) => [a.ref, a]));
          for (const d of mine) {
            const ref = refOf(d.fieldId);
            const action = actions.get(ref);
            if (action === undefined) continue;
            const outcome = result.outcomes.get(ref);
            const where = `${d.fieldId} (${action.action})`;
            // SC1: every profile value is planned by the server, by a fill or a rule.
            if (
              d.kind === "value" &&
              d.decidedBy === "profile" &&
              action.action !== "fill" &&
              action.action !== "rule"
            )
              failures.push(`${where}: a profile value is not planned`);
            // Every planned value matches the answer key.
            if (
              (action.action === "fill" || action.action === "sensitive") &&
              action.value !== null &&
              !valuesMatch(d.expected ?? "", action.value)
            )
              failures.push(`${where}: planned value differs from the key`);
            if (d.kind === "blank" && typedBy(action) !== null)
              failures.push(`${where}: a blank field is planned to be typed`);
            // The outcomes: typed fields read back ok, except the changed school control.
            const changedSchool =
              formId === "form-3-changed" &&
              action.action === "rule" &&
              school !== undefined &&
              action.ruleId !== undefined &&
              d.fieldId.endsWith(".school");
            if (typedBy(action) !== null) {
              const want = changedSchool ? "readback_mismatch" : "ok";
              if (outcome !== want)
                failures.push(`${where}: outcome ${outcome}, expected ${want}`);
            }
            // Claude's own decisions are left blank and flagged.
            if (NEEDS_DECISION.has(action.action) && outcome !== "flagged")
              failures.push(`${where}: Claude's decision is not flagged`);
          }
        }
        expect(failures).toEqual([]);

        // SC4: on form-3-changed the school rule fails and is turned off in the same call.
        const disabled = pages.flatMap(
          (p) => p.review.disabledRules as string[],
        );
        const ruleRows = all(env.db, "rules");
        if (formId === "form-3-changed") {
          expect(disabled).toHaveLength(1);
          expect(ruleRows.find((r) => r.id === disabled[0])?.enabled).toBe(0);
        } else expect(disabled).toEqual([]);

        // The "Add" sections: a page short of entries asks for them; after adding, none is left.
        const firstSections = pages.flatMap((p) => p.firstSections);
        for (const section of ["education", "experience"] as const) {
          const want = entriesOf(mine, section);
          const asked = firstSections.find((s) => s.section === section);
          const add = page.locator(`.add-entry[data-repeat="${section}"]`);
          if ((await add.count()) > 0 && want > 1) {
            expect(asked?.count, `${section} entries to add`).toBe(want - 1);
            expect(
              await page
                .locator(
                  `[data-field-id^="${section}["][data-field-id$="].school"], [data-field-id^="${section}["][data-field-id$="].title"]`,
                )
                .count(),
              `${section} entries on the page`,
            ).toBe(want);
          }
        }

        // A second fill of the same page adds nothing and finds the typed values already there.
        const boxes = await page.locator("[data-field-id]").count();
        const again = await fillForm(env, page, false);
        const first = again[0];
        if (first === undefined) throw new Error("no page");
        // A section still asked for is one the page has no "Add" button for (form 1).
        for (const { section } of first.firstSections)
          expect(
            await page.locator(`.add-entry[data-repeat="${section}"]`).count(),
            `${section} is asked for again`,
          ).toBe(0);
        expect(await page.locator("[data-field-id]").count()).toBe(boxes);
        const okFills = first.plan
          .filter(
            (a) =>
              a.action === "fill" && pages[0]?.outcomes.get(a.ref) === "ok",
          )
          .map((a) => a.ref);
        expect(okFills.length).toBeGreaterThan(0);
        for (const ref of okFills)
          expect(first.alreadyFilled, ref).toContain(ref);

        // P-U3-9 on real pages: no profile value reaches a log line.
        // Each line's own timestamp is left out ("2026-12" is also a graduation month).
        const log = env.lines
          .map((l) => {
            const line = JSON.parse(l) as Record<string, unknown>;
            delete line["ts"];
            return JSON.stringify(line);
          })
          .join("\n");
        for (const d of mine)
          if (d.kind === "value" && d.decidedBy === "profile" && d.expected)
            expect(log).not.toContain(d.expected);
        expect(site.submissions(), "nothing is submitted").toEqual([]);
      } finally {
        tearDown(env);
      }
    });
