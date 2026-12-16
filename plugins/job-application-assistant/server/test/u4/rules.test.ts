// Rule core (C12, core/rules.ts): step shapes, value kinds, references, resolving and the limit
// constants; properties P-U4-1, P-U4-2 and P-U4-6 (U4 business-rules.md section 11).
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  FIELD_VALUE,
  LIST_SETTLE_MS,
  RULE_LIMIT_MS,
  STEP_LIMIT_MS,
  checkSteps,
  entryIndexOf,
  expectedReadBack,
  isAllowedShape,
  parseReference,
  profileKey,
  resolveSteps,
  valueKind,
} from "../../src/core/rules.js";
import { sanitize } from "../../src/core/ruleSafety.js";
import { RuleSchema } from "../../src/core/schema.js";
import type { RuleStep, StepTarget, StepType } from "../../src/types.js";
import { ruleArb } from "../arbitraries.js";
import { check } from "../pbt.js";
import {
  anyStepArb,
  keyArb,
  literalArb,
  profileFor,
  sectionArb,
  validStepsArb,
} from "./arbitraries.js";

const READ: RuleStep = { type: "read_back", target: "control" };
const SCHOOL = "{{profile.education.school}}";

describe("time limits (U4-PERF-2, NFR Design Q4 A)", () => {
  it("defines 5 s per step, 20 s per rule and a 250 ms second look, and the skill states them", () => {
    expect([STEP_LIMIT_MS, RULE_LIMIT_MS, LIST_SETTLE_MS]).toEqual([
      5000, 20000, 250,
    ]);
    const skill = readFileSync(
      new URL("../../../skills/teach-a-fix/SKILL.md", import.meta.url),
      "utf8",
    );
    if (skill.includes("not built yet")) return; // the skill is written in step 14
    expect(skill).toContain("5 seconds");
    expect(skill).toContain("20 seconds");
    expect(skill).toContain("look again");
  });
});

describe("references and value kinds (domain-entities.md 1 and 2, BR-STV-1)", () => {
  it("parses a whole reference only", () => {
    expect(parseReference(SCHOOL)).toEqual({
      section: "education",
      key: "school",
    });
    for (const bad of [
      "{{profile.education[0].school}}",
      "{{profile.skills.name}}",
      "{{profile.contact.Email}}",
      " {{profile.contact.email}}",
      "{{profile.contact.email}} ",
      "{{profile.contact.}}",
      `{{profile.contact.${"a".repeat(65)}}}`,
    ])
      expect(parseReference(bad), bad).toBeNull();
  });

  it("tells references, {{field.value}} and literals apart and refuses anything mixed", () => {
    expect(valueKind(SCHOOL)).toBe("reference");
    expect(valueKind(FIELD_VALUE)).toBe("field_value");
    expect(valueKind("Bachelor's Degree")).toBe("literal");
    for (const bad of [
      `${SCHOOL} (main campus)`,
      `${SCHOOL}${SCHOOL}`,
      "{{field.value | upper}}",
      "{{ profile.contact.email }}",
      "close }} brace",
    ])
      expect(valueKind(bad), bad).toBeNull();
  });

  it("maps a reference to the field's entry; contact keys ignore the entry", () => {
    expect(profileKey({ section: "education", key: "school" }, 2)).toBe(
      "education[2].school",
    );
    expect(profileKey({ section: "contact", key: "email" }, 2)).toBe(
      "contact.email",
    );
    expect(entryIndexOf("education[1].school")).toBe(1);
    expect(entryIndexOf("experience[12].title")).toBe(12);
    expect(entryIndexOf("contact.email")).toBe(0);
  });
});

describe("step shapes (domain-entities.md 4, BR-RSH-1 to BR-RSH-3)", () => {
  const allowed: [StepType, StepTarget, boolean][] = [
    ["type", "control", true],
    ["click", "control", false],
    ["click", "option", true],
    ["select_option", "control", true],
    ["select_option", "list", true],
    ["wait_for", "list", false],
    ["wait_for", "option", true],
    ["read_back", "control", false],
  ];

  it("accepts exactly the eight shapes of the table, with a value exactly when needed", () => {
    for (const type of [
      "type",
      "click",
      "select_option",
      "wait_for",
      "read_back",
    ] as StepType[])
      for (const target of ["control", "list", "option"] as StepTarget[])
        for (const withValue of [true, false]) {
          const step: RuleStep = withValue
            ? { type, target, value: "x" }
            : { type, target };
          const expected = allowed.some(
            ([t, g, v]) => t === type && g === target && v === withValue,
          );
          expect(isAllowedShape(step), `${type} ${target} ${withValue}`).toBe(
            expected,
          );
        }
  });

  it("accepts the two example rules", () => {
    expect(
      checkSteps([
        { type: "type", target: "control", value: SCHOOL },
        { type: "wait_for", target: "option", value: SCHOOL },
        { type: "click", target: "option", value: SCHOOL },
        READ,
      ]).ok,
    ).toBe(true);
    expect(
      checkSteps([
        { type: "click", target: "control" },
        { type: "wait_for", target: "list" },
        { type: "click", target: "option", value: FIELD_VALUE },
        READ,
      ]).ok,
    ).toBe(true);
  });

  it("refuses a bad shape, a mixed value, no setter, and a read-back that is missing, doubled or not last, naming places only", () => {
    const cases: [RuleStep[], string][] = [
      [[{ type: "type", target: "list", value: "a" }, READ], "steps[0]: "],
      [[{ type: "click", target: "control", value: "a" }, READ], "steps[0]: "],
      [
        [{ type: "type", target: "control", value: `${SCHOOL}!` }, READ],
        "steps[0].value: ",
      ],
      [[{ type: "click", target: "control" }, READ], "steps: a fix needs"],
      [[{ type: "type", target: "control", value: "a" }], "steps: a fix ends"],
      [
        [READ, { type: "type", target: "control", value: "a" }],
        "steps: a fix ends",
      ],
      [
        [{ type: "type", target: "control", value: "a" }, READ, READ],
        "steps: a fix ends",
      ],
    ];
    for (const [steps, start] of cases) {
      const r = checkSteps(steps);
      expect(r.ok).toBe(false);
      if (r.ok) continue;
      expect(r.code).toBe("RULE_SCHEMA_INVALID");
      expect(r.message.startsWith(start), r.message).toBe(true);
      expect(r.message).not.toContain(SCHOOL);
    }
  });

  it("generated valid step lists always pass", () => {
    check(
      fc.property(validStepsArb(), (steps) => {
        expect(checkSteps(steps).ok).toBe(true);
      }),
    );
  });
});

describe("resolving (domain-entities.md 5, BR-USE-2, BR-USE-3)", () => {
  const profile = {
    "contact.email": "maya@example.com",
    "education[0].school": "First School",
    "education[1].school": "Second School",
  };

  it("fills each reference with the entry's value and keeps {{field.value}} and literals", () => {
    const r = resolveSteps(
      [
        { type: "type", target: "control", value: SCHOOL },
        { type: "click", target: "option", value: FIELD_VALUE },
        { type: "select_option", target: "list", value: "Opt" },
        READ,
      ],
      profile,
      1,
    );
    expect(r).toEqual({
      ok: true,
      steps: [
        { type: "type", target: "control", value: "Second School" },
        { type: "click", target: "option", value: FIELD_VALUE },
        { type: "select_option", target: "list", value: "Opt" },
        READ,
      ],
    });
    if (r.ok) expect(expectedReadBack(r.steps)).toBe("Opt");
  });

  it("reports unresolved positions only, never a value", () => {
    const r = resolveSteps(
      [
        { type: "type", target: "control", value: SCHOOL },
        {
          type: "wait_for",
          target: "option",
          value: "{{profile.contact.phone}}",
        },
        READ,
      ],
      profile,
      2,
    );
    expect(r).toEqual({ ok: false, unresolved: [0, 1] });
  });

  it("has no expected read-back without a setter", () => {
    expect(expectedReadBack([READ])).toBeUndefined();
  });
});

describe("properties", () => {
  it("P-U4-1: a rule round-trips through JSON and RuleSchema", () => {
    check(
      fc.property(ruleArb, (rule) => {
        expect(RuleSchema.parse(JSON.parse(JSON.stringify(rule)))).toEqual(
          rule,
        );
      }),
    );
  });

  it("P-U4-2: sanitizing a rule's resolved steps gives back the rule's steps", () => {
    const refArb = fc.record({ section: sectionArb, key: keyArb });
    const value = fc.oneof(
      refArb.map((r) => `{{profile.${r.section}.${r.key}}}`),
      literalArb,
      fc.constant(FIELD_VALUE),
    );
    check(
      fc.property(validStepsArb(value), fc.nat({ max: 5 }), (steps, i) => {
        const refs = steps.flatMap((s) => {
          const r = s.value === undefined ? null : parseReference(s.value);
          return r === null ? [] : [r];
        });
        const profile = profileFor(refs, i);
        const resolved = resolveSteps(steps, profile, i);
        expect(resolved.ok).toBe(true);
        if (!resolved.ok) return;
        const again = sanitize(resolved.steps as RuleStep[], profile);
        expect(again).toMatchObject({ ok: true, steps });
      }),
    );
  });

  it("P-U4-6: resolving keeps count, types and targets, leaves no reference, and fails exactly on a missing key", () => {
    const profileArb = fc.dictionary(
      fc.oneof(
        keyArb.map((k) => `contact.${k}`),
        fc
          .tuple(
            fc.constantFrom("education", "experience"),
            fc.nat({ max: 2 }),
            keyArb,
          )
          .map(([s, n, k]) => `${s}[${n}].${k}`),
      ),
      fc.string({ minLength: 1, maxLength: 20 }),
      { maxKeys: 15 },
    );
    check(
      fc.property(
        fc.array(anyStepArb, { minLength: 1, maxLength: 20 }),
        profileArb,
        fc.nat({ max: 2 }),
        (steps, profile, i) => {
          const r = resolveSteps(steps, profile, i);
          const missing = steps.flatMap((s, at) => {
            const ref = s.value === undefined ? null : parseReference(s.value);
            return ref !== null && profile[profileKey(ref, i)] === undefined
              ? [at]
              : [];
          });
          if (missing.length > 0) {
            expect(r).toEqual({ ok: false, unresolved: missing });
            return;
          }
          expect(r.ok).toBe(true);
          if (!r.ok) return;
          expect(r.steps.map((s) => [s.type, s.target])).toEqual(
            steps.map((s) => [s.type, s.target]),
          );
          steps.forEach((s, at) => {
            const ref = s.value === undefined ? null : parseReference(s.value);
            const out = r.steps[at]?.value;
            if (ref !== null) expect(out).toBe(profile[profileKey(ref, i)]);
            else expect(out).toBe(s.value);
          });
          if (!Object.values(profile).some((v) => v.includes("{{profile.")))
            for (const s of r.steps)
              expect(s.value ?? "").not.toContain("{{profile.");
        },
      ),
    );
  });
});
