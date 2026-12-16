// U4 handlers through U1's tool layer (wrapper validation, envelope, log): propose_rule and
// list_rules, the store's read-back note, the all-or-nothing write (TEMP trigger, NFR Design Q3 A),
// and properties P-U4-3, P-U4-5 and P-U4-8 (U4 business-rules.md 11).
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import fc from "fast-check";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  close,
  count,
  migrate,
  open,
  withWrite,
  type Db,
} from "../../src/db.js";
import { closeLog, openLog } from "../../src/log.js";
import { createToolLayer, type ToolLayer } from "../../src/tools/wrapper.js";
import { controlFingerprint } from "../../src/core/fingerprint.js";
import { NOT_ELIGIBLE_MESSAGE } from "../../src/core/ruleSafety.js";
import { enabledFor, noteReadBack } from "../../src/store/rules.js";
import type { Field, RuleStep } from "../../src/types.js";
import { PBT_SEED, PBT_RUNS, PROPERTY_TIMEOUT_MS, checkAsync } from "../pbt.js";

let dir: string;
let db: Db;
let lines: string[];
let layer: ToolLayer;
let now = new Date("2026-12-16T12:00:00Z");

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "jobapp u4 tools "));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
function fresh(): void {
  db = open(":memory:");
  migrate(db);
  lines = [];
  layer = createToolLayer({
    db,
    clearKeptOriginals: () => undefined,
    now: () => now,
  });
}
beforeEach(() => {
  openLog(join(dir, "jobapp.log"), { writeStderr: (l) => lines.push(l) });
  fresh();
});
afterEach(() => {
  closeLog();
  close(db);
  now = new Date("2026-12-16T12:00:00Z");
});

type Out = {
  ok: boolean;
  code?: string;
  message?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- results are checked field by field
  data?: any;
};
async function call(name: string, args: unknown): Promise<Out> {
  return (await layer.callTool(name, args)).structuredContent as Out;
}

const SCHOOL_FIELD: Field = {
  ref: "f_school_0",
  label: "School or University *",
  section: "Education",
  type: "combobox",
  structure: { role: "combobox", tag: "input", parts: 1 },
};
const DEGREE_FIELD: Field = {
  ref: "f_degree_0",
  label: "Degree *",
  section: "Education",
  type: "combobox",
  options: ["Bachelor's Degree", "Master's Degree"],
  structure: { role: "combobox", tag: "button", parts: 1 },
};
const READ: RuleStep = { type: "read_back", target: "control" };
const SCHOOL_REF = "{{profile.education.school}}";

async function seedProfile(): Promise<void> {
  await call("save_profile_records", {
    records: [
      {
        section: "contact",
        fields: { first_name: "Maya", last_name: "Lee", city: "Ithaca" },
      },
      {
        section: "education",
        fields: { school: "Calloway Institute of Technology", degree: "BS" },
      },
      { section: "experience", fields: { company: "Northwind Labs" } },
    ],
  });
  for (const section of ["contact", "education"])
    await call("confirm_profile_section", { section });
}

const schoolSteps = (value: string): RuleStep[] => [
  { type: "type", target: "control", value },
  { type: "wait_for", target: "option", value },
  { type: "click", target: "option", value },
  READ,
];

describe("propose_rule (BR-RSH, BR-SAN, BR-LIFE-1, BR-LIFE-2)", () => {
  it("replaces a typed profile value with its reference, stores the rule enabled, and logs counts only", async () => {
    await seedProfile();
    const out = await call("propose_rule", {
      field: SCHOOL_FIELD,
      steps: schoolSteps("Calloway Institute of Technology"),
    });
    expect(out).toMatchObject({
      ok: true,
      data: { created: true, replaced: 3 },
    });
    expect(out.data.disabledRuleId).toBeUndefined();
    const rule = enabledFor(db, controlFingerprint(SCHOOL_FIELD));
    expect(rule).toMatchObject({
      id: out.data.ruleId,
      label: SCHOOL_FIELD.label,
      fieldType: "combobox",
      steps: schoolSteps(SCHOOL_REF),
      enabled: true,
    });
    const proposed = lines
      .map((l) => JSON.parse(l) as { event: string; counts?: object })
      .find((l) => l.event === "rule_proposed");
    expect(proposed?.counts).toEqual({
      steps: 4,
      replaced: 3,
      created: 1,
      disabled: 0,
    });
  });

  it("keeps an identical enabled rule (created false), and a different one replaces and disables it", async () => {
    await seedProfile();
    const first = await call("propose_rule", {
      field: SCHOOL_FIELD,
      steps: schoolSteps(SCHOOL_REF),
    });
    const same = await call("propose_rule", {
      field: SCHOOL_FIELD,
      steps: schoolSteps("calloway institute of technology"),
    });
    expect(same.data).toEqual({
      ruleId: first.data.ruleId,
      created: false,
      replaced: 3,
    });
    now = new Date("2026-12-16T12:05:00Z");
    const other = await call("propose_rule", {
      field: SCHOOL_FIELD,
      steps: [{ type: "type", target: "control", value: SCHOOL_REF }, READ],
    });
    expect(other.data).toMatchObject({
      created: true,
      disabledRuleId: first.data.ruleId,
    });
    const listed = await call("list_rules", {});
    expect(listed.data.rules).toEqual([
      {
        id: other.data.ruleId,
        label: SCHOOL_FIELD.label,
        fieldType: "combobox",
        stepCount: 2,
        enabled: true,
        createdAt: "2026-12-16T12:05:00Z",
        disabledAt: null,
        failures: 0,
      },
      {
        id: first.data.ruleId,
        label: SCHOOL_FIELD.label,
        fieldType: "combobox",
        stepCount: 4,
        enabled: false,
        createdAt: "2026-12-16T12:00:00Z",
        disabledAt: "2026-12-16T12:05:00Z",
        failures: 0,
      },
    ]);
  });

  it("accepts an option label and {{field.value}}, and refuses other fixed text", async () => {
    const ok = await call("propose_rule", {
      field: DEGREE_FIELD,
      steps: [
        { type: "click", target: "control" },
        { type: "wait_for", target: "list" },
        { type: "click", target: "option", value: "Bachelor's Degree" },
        READ,
      ],
    });
    expect(ok.ok).toBe(true);
    const fv = await call("propose_rule", {
      field: DEGREE_FIELD,
      steps: [
        { type: "click", target: "control" },
        { type: "click", target: "option", value: "{{field.value}}" },
        READ,
      ],
    });
    expect(fv.ok).toBe(true);
    const bad = await call("propose_rule", {
      field: DEGREE_FIELD,
      steps: [{ type: "click", target: "option", value: "PhD" }, READ],
    });
    expect(bad).toMatchObject({ ok: false, code: "RULE_SCHEMA_INVALID" });
    expect(bad.message).toMatch(/^steps\[0\]\.value: /);
  });

  it("refuses a field that may not have a rule, before anything is read or written", async () => {
    for (const field of [
      { ...SCHOOL_FIELD, type: "file" },
      { ...SCHOOL_FIELD, type: "textarea" },
      { ...SCHOOL_FIELD, wordLimit: 150 },
      {
        ...SCHOOL_FIELD,
        label: "Will you now or in the future require sponsorship?",
      },
      { ...SCHOOL_FIELD, label: "What is your gender?" },
    ]) {
      const out = await call("propose_rule", {
        field,
        steps: schoolSteps(SCHOOL_REF),
      });
      expect(out).toEqual({
        ok: false,
        code: "RULE_SCHEMA_INVALID",
        message: NOT_ELIGIBLE_MESSAGE,
      });
    }
    expect(count(db, "rules")).toBe(0);
  });

  it("refuses bad shapes and mixed values with RULE_SCHEMA_INVALID", async () => {
    for (const steps of [
      [{ type: "type", target: "list", value: SCHOOL_REF }, READ],
      [{ type: "type", target: "control", value: `${SCHOOL_REF} x` }, READ],
      [{ type: "type", target: "control", value: SCHOOL_REF }],
    ])
      expect(
        (await call("propose_rule", { field: SCHOOL_FIELD, steps })).code,
      ).toBe("RULE_SCHEMA_INVALID");
    expect(
      (
        await call("propose_rule", {
          field: SCHOOL_FIELD,
          steps: [{ type: "type", target: "nowhere", value: "x" }, READ],
        })
      ).code,
    ).toBe("INVALID_INPUT");
  });

  it("refuses personal data in a label or literal, naming the place, including unconfirmed records and saved answers (BR-SCN)", async () => {
    await seedProfile();
    await call("save_answer", {
      text: "Recycled hardware tinkering",
      scope: { kind: "general" },
      question: "Hobbies?",
    });
    const cases: [Field, RuleStep[], string][] = [
      [
        { ...DEGREE_FIELD, label: "Degree at Northwind Labs" },
        [{ type: "type", target: "control", value: SCHOOL_REF }, READ],
        "field.label: ",
      ],
      [
        { ...DEGREE_FIELD, options: ["Northwind Labs alumni"] },
        [
          { type: "click", target: "option", value: "Northwind Labs alumni" },
          READ,
        ],
        "steps[0].value: ",
      ],
      [
        { ...DEGREE_FIELD, options: ["recycled hardware tinkering"] },
        [
          { type: "click", target: "control" },
          {
            type: "click",
            target: "option",
            value: "recycled hardware tinkering",
          },
          READ,
        ],
        "steps[1].value: ",
      ],
    ];
    for (const [field, steps, place] of cases) {
      const out = await call("propose_rule", { field, steps });
      expect(out.code).toBe("PERSONAL_DATA_FOUND");
      expect(out.message?.startsWith(place), out.message).toBe(true);
      expect(out.message).not.toMatch(/northwind|recycled/i);
    }
    expect(count(db, "rules")).toBe(0);
  });

  it("refuses a value that matches two different profile keys (BR-SAN-2)", async () => {
    await call("save_profile_records", {
      records: [
        { section: "contact", fields: { city: "Springfield" } },
        { section: "education", fields: { school: "Springfield" } },
      ],
    });
    for (const section of ["contact", "education"])
      await call("confirm_profile_section", { section });
    const out = await call("propose_rule", {
      field: SCHOOL_FIELD,
      steps: [{ type: "type", target: "control", value: "Springfield" }, READ],
    });
    expect(out).toMatchObject({ ok: false, code: "PERSONAL_DATA_FOUND" });
    expect(out.message).toMatch(/^steps\[0\]\.value matches more than one/);
  });

  it("writes nothing when storing the new rule fails: the old rule stays enabled (U4-REL-1)", async () => {
    await seedProfile();
    const first = await call("propose_rule", {
      field: SCHOOL_FIELD,
      steps: schoolSteps(SCHOOL_REF),
    });
    db.raw.exec(
      "CREATE TEMP TRIGGER fail_rule_insert BEFORE INSERT ON rules BEGIN SELECT RAISE(ABORT, 'test'); END",
    );
    const out = await call("propose_rule", {
      field: SCHOOL_FIELD,
      steps: [{ type: "type", target: "control", value: SCHOOL_REF }, READ],
    });
    expect(out).toMatchObject({ ok: false, code: "INTERNAL_ERROR" });
    db.raw.exec("DROP TRIGGER fail_rule_insert");
    expect(enabledFor(db, controlFingerprint(SCHOOL_FIELD))?.id).toBe(
      first.data.ruleId,
    );
    expect(count(db, "rules")).toBe(1);
  });
});

describe("read-back note (BR-LIFE-3, BR-LIFE-4)", () => {
  it("disables a rule on its first failure only, counts failures, and never re-enables it", async () => {
    const first = await call("propose_rule", {
      field: DEGREE_FIELD,
      steps: [
        { type: "click", target: "option", value: "Master's Degree" },
        READ,
      ],
    });
    const id = first.data.ruleId as string;
    const at = new Date("2026-12-16T13:00:00Z");
    expect(withWrite(db, () => noteReadBack(db, id, true, at))).toEqual({
      disabled: false,
    });
    expect(withWrite(db, () => noteReadBack(db, id, false, at))).toEqual({
      disabled: true,
    });
    expect(withWrite(db, () => noteReadBack(db, id, false, now))).toEqual({
      disabled: false,
    });
    expect(withWrite(db, () => noteReadBack(db, "rule_x", false, at))).toEqual({
      disabled: false,
    });
    const [view] = (await call("list_rules", {})).data.rules;
    expect(view).toMatchObject({
      enabled: false,
      failures: 2,
      disabledAt: "2026-12-16T13:00:00Z",
    });
    expect(enabledFor(db, controlFingerprint(DEGREE_FIELD))).toBeNull();
  });
});

describe("properties", () => {
  const labels = ["School", "Degree", "Major", "Country", "State"];
  const fieldArb = fc
    .record({
      label: fc.constantFrom(...labels),
      type: fc.constantFrom("combobox" as const, "select" as const),
    })
    .map((f): Field => ({
      ref: "f_x",
      label: f.label,
      type: f.type,
      options: ["Yes", "No", "Northwind Labs", "Maya Lee", "Other"],
    }));
  const stepsArb = fc
    .array(
      fc.oneof(
        fc.constant<RuleStep>({ type: "click", target: "control" }),
        fc
          .constantFrom(
            "Yes",
            "No",
            "Northwind Labs",
            "Maya Lee",
            "Other",
            SCHOOL_REF,
            "{{field.value}}",
            "Ithaca",
          )
          .map((value): RuleStep => ({
            type: "click",
            target: "option",
            value,
          })),
      ),
      { minLength: 1, maxLength: 5 },
    )
    .map((s) => [
      ...s,
      { type: "type", target: "control", value: SCHOOL_REF } as RuleStep,
      READ,
    ]);

  it(
    "P-U4-3 and P-U4-8: an accepted rule holds no scan term, and no log line holds an input label or value",
    async () => {
      await seedProfile();
      const terms = [
        "maya",
        "maya lee",
        "ithaca",
        "northwind labs",
        "calloway institute of technology",
      ];
      await checkAsync(
        fc.asyncProperty(fieldArb, stepsArb, async (field, steps) => {
          lines = [];
          const out = await call("propose_rule", { field, steps });
          if (out.ok) {
            const rule = enabledFor(db, controlFingerprint(field));
            for (const s of rule?.steps ?? [])
              if (s.value !== undefined && !s.value.startsWith("{{"))
                for (const t of terms)
                  expect(s.value.toLowerCase()).not.toContain(t);
          }
          const logged = lines.join("\n").toLowerCase();
          for (const s of steps)
            if (s.value !== undefined && s.value.length >= 4)
              expect(logged).not.toContain(s.value.toLowerCase());
          expect(logged).not.toContain(field.label.toLowerCase());
        }),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  it(
    "P-U4-5: after any proposals and read-backs, one enabled rule per control at most, and a disabled rule stays disabled",
    async () => {
      const fields = [
        SCHOOL_FIELD,
        DEGREE_FIELD,
        { ...DEGREE_FIELD, label: "Major *" },
      ];
      const op = fc.oneof(
        fc.record({
          kind: fc.constant("propose" as const),
          field: fc.nat({ max: 2 }),
          option: fc.constantFrom("Bachelor's Degree", "Master's Degree"),
        }),
        fc.record({
          kind: fc.constant("readBack" as const),
          pick: fc.nat(),
          success: fc.boolean(),
        }),
      );
      await fc.assert(
        fc.asyncProperty(fc.array(op, { maxLength: 15 }), async (ops) => {
          close(db);
          fresh();
          const disabled = new Set<string>();
          for (const o of ops) {
            if (o.kind === "propose") {
              const field = fields[o.field] as Field;
              await call("propose_rule", {
                field: {
                  ...field,
                  options: ["Bachelor's Degree", "Master's Degree"],
                },
                steps: [
                  { type: "click", target: "option", value: o.option },
                  READ,
                ],
              });
            } else {
              const ids = db.raw
                .prepare("SELECT id FROM rules ORDER BY rowid")
                .all() as { id: string }[];
              const id = ids[o.pick % Math.max(ids.length, 1)]?.id;
              if (id !== undefined)
                withWrite(db, () => noteReadBack(db, id, o.success, now));
            }
            const rows = db.raw
              .prepare("SELECT id, control_fingerprint, enabled FROM rules")
              .all() as {
              id: string;
              control_fingerprint: string;
              enabled: number;
            }[];
            const perControl = new Map<string, number>();
            for (const r of rows) {
              if (r.enabled === 1) {
                expect(disabled.has(r.id)).toBe(false);
                perControl.set(
                  r.control_fingerprint,
                  (perControl.get(r.control_fingerprint) ?? 0) + 1,
                );
              } else disabled.add(r.id);
            }
            for (const n of perControl.values()) expect(n).toBe(1);
          }
        }),
        { seed: PBT_SEED, numRuns: PBT_RUNS },
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});
