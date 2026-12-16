// The rule replay (C17; U4 business-rules.md BR-RPL-2 to BR-RPL-6; nfr-design-patterns.md 6).
// For applicants a, b and c on every fixture form except form-3-changed, each catalog field is
// read from the page as U1's Field; a field whose fingerprint matches an example rule is filled by
// that rule and must read back the answer key's value. On form-3-changed the school rule must
// fail, and C11 on a temporary database must disable it (SC4 in CI). Nothing is ever submitted.
// The report (test-results/replay-report.jsonl) names rule, applicant, form and field, never a value.
import { appendFileSync, mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { Page } from "@playwright/test";
import { readAnswerKey, readCatalog } from "../../demo/fixtures.js";
import type { ApplicantId, FieldDecision } from "../../demo/schemas.js";
import { controlFingerprint } from "../../src/core/fingerprint.js";
import { entryIndexOf, resolveSteps } from "../../src/core/rules.js";
import { valuesMatch } from "../../src/core/ruleSafety.js";
import { close, migrate, open, withWrite } from "../../src/db.js";
import {
  enabledFor,
  noteReadBack,
  replaceRule,
} from "../../src/store/rules.js";
import { expect, test } from "../pages/fixture.js";
import {
  applicants,
  profileOf,
  readExampleRules,
  type ExampleRule,
} from "./exampleRules.js";
import { executeRule, type Executed } from "./executor.js";
import { controlOf, readField } from "./readField.js";

const rules = readExampleRules().rules;
const byFingerprint = new Map(
  rules.map((r) => [controlFingerprint(r.field), r] as const),
);
const catalog = readCatalog();
const decisions = readAnswerKey().decisions;
const REPORT = join("test-results", "replay-report.jsonl");

type Line = {
  rule: string;
  applicantId: ApplicantId;
  formId: string;
  fieldId: string;
  outcome: "passed" | "failed" | "skipped";
  reason?: string;
  stoppedAt?: number;
  durationMs?: number;
};
function report(line: Line): void {
  mkdirSync("test-results", { recursive: true });
  appendFileSync(REPORT, `${JSON.stringify(line)}\n`);
}

/** Opens a form as the applicant, with every step shown and one entry per answer-key entry. */
async function openForm(
  page: Page,
  formId: string,
  applicantId: ApplicantId,
): Promise<FieldDecision[]> {
  const form = catalog.forms.find((f) => f.formId === formId);
  if (form === undefined) throw new Error(`no form ${formId}`);
  await page.goto(`${form.path}?applicant=${applicantId}`);
  await page.evaluate(() => {
    document
      .querySelectorAll(".page")
      .forEach((step) => step.removeAttribute("hidden"));
  });
  const mine = decisions.filter(
    (d) => d.applicantId === applicantId && d.formId === formId,
  );
  for (const repeat of ["education", "experience"]) {
    const entries = new Set(
      mine.flatMap((d) => {
        const m = new RegExp(`^${repeat}\\[(\\d+)\\]\\.`).exec(d.fieldId);
        return m === null ? [] : [Number(m[1])];
      }),
    );
    const add = page.locator(`.add-entry[data-repeat="${repeat}"]`);
    for (let i = 1; i < entries.size; i += 1) await add.click();
  }
  return mine;
}

/** Runs the rule matching a field, if any; returns the rule and its outcome. */
async function replayField(
  page: Page,
  applicantId: ApplicantId,
  formId: string,
  decision: FieldDecision,
): Promise<{ rule: ExampleRule; run: Executed | null } | null> {
  const box = page.locator(`[data-field-id="${decision.fieldId}"]`);
  if ((await box.count()) === 0) return null;
  const field = await readField(box);
  const rule = byFingerprint.get(controlFingerprint(field));
  if (rule === undefined) return null;
  const base = {
    rule: rule.name,
    applicantId,
    formId,
    fieldId: decision.fieldId,
  };
  // BR-RPL-3: planning would skip an unknown or blank decision or an unresolved reference.
  if (decision.kind !== "value") {
    report({ ...base, outcome: "skipped", reason: decision.kind });
    return { rule, run: null };
  }
  const resolved = resolveSteps(
    rule.steps,
    profileOf(applicants[applicantId]),
    entryIndexOf(decision.fieldId),
  );
  if (!resolved.ok) {
    report({ ...base, outcome: "skipped", reason: "unresolved" });
    return { rule, run: null };
  }
  const run = await executeRule(
    page,
    await controlOf(box),
    resolved.steps,
    decision.expected,
  );
  const passed =
    decision.expected !== undefined &&
    valuesMatch(decision.expected, run.readBack);
  report({
    ...base,
    outcome: passed ? "passed" : "failed",
    ...(run.reason === undefined ? {} : { reason: run.reason }),
    ...(run.stoppedAt === undefined ? {} : { stoppedAt: run.stoppedAt }),
    durationMs: run.durationMs,
  });
  return { rule, run };
}

test("the fields in fixtures/rules.json are what readField reads on the taught pages (Question 1 A)", async ({
  page,
}) => {
  for (const rule of rules) {
    await openForm(page, rule.taughtOn.formId, rule.taughtBy);
    const box = page.locator(`[data-field-id="${rule.taughtOn.fieldId}"]`);
    expect(await readField(box, rule.field.ref), rule.name).toEqual(rule.field);
  }
});

for (const applicantId of ["a", "b", "c"] as const)
  test(`applicant ${applicantId}: every rule-filled field on forms 1 to 3 reads back the expected value (BR-RPL-2 to BR-RPL-4)`, async ({
    page,
    site,
  }) => {
    const used = new Set<string>();
    const failures: string[] = [];
    for (const formId of ["form-1", "form-2", "form-3"]) {
      for (const decision of await openForm(page, formId, applicantId)) {
        const out = await replayField(page, applicantId, formId, decision);
        if (out === null || out.run === null) continue;
        used.add(out.rule.name);
        const expected = decision.kind === "value" ? decision.expected : "";
        if (!valuesMatch(expected ?? "", out.run.readBack))
          failures.push(
            `${out.rule.name} on ${formId} ${decision.fieldId}: ${out.run.reason ?? "read-back mismatch"}`,
          );
      }
    }
    expect(failures).toEqual([]);
    // BR-RPL-4: each example rule fills at least one field for every applicant.
    expect([...used].sort()).toEqual(rules.map((r) => r.name).sort());
    expect(site.submissions(), "nothing is submitted").toEqual([]);
  });

test("form-3-changed: the school rule fails its read-back, and C11 disables it (BR-RPL-5, SC4)", async ({
  page,
  site,
}) => {
  const school = rules.find((r) => r.name === "school-combobox");
  if (school === undefined) throw new Error("no school rule");
  const mine = await openForm(page, "form-3-changed", "a");
  const decision = mine.find((d) => d.fieldId === "education[0].school");
  if (decision === undefined) throw new Error("no school decision");
  const box = page.locator('[data-field-id="education[0].school"]');
  expect(controlFingerprint(await readField(box))).toBe(
    controlFingerprint(school.field),
  );
  const out = await replayField(page, "a", "form-3-changed", decision);
  expect(out?.rule.name).toBe("school-combobox");
  const readBack = out?.run?.readBack ?? null;
  const success = valuesMatch(decision.expected ?? "", readBack);
  expect(success).toBe(false);

  const dir = mkdtempSync(join(tmpdir(), "jaa-replay-"));
  const db = open(join(dir, "jobapp.db"));
  try {
    migrate(db);
    const now = new Date("2026-12-16T12:00:00Z");
    const fp = controlFingerprint(school.field);
    const stored = withWrite(db, () =>
      replaceRule(db, fp, school.field, school.steps, now),
    );
    expect(
      withWrite(db, () => noteReadBack(db, stored.ruleId, success, now)),
    ).toEqual({ disabled: true });
    expect(enabledFor(db, fp)).toBeNull();
  } finally {
    close(db);
    rmSync(dir, { recursive: true, force: true });
  }
  expect(site.submissions(), "nothing is submitted").toEqual([]);
});
