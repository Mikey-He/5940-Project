// The fill planner (C10, core/plan.ts): BR-PLN, BR-ENT, BR-OPT and domain-entities.md 2, 3, 5 and
// 10; properties P-U3-1 to P-U3-5 and P-U3-10's option part (U3 business-rules.md 17).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  REASON_TEXT,
  entryCounts,
  headingNumber,
  indexedKey,
  matchOption,
  needsFieldValue,
  planPage,
  uploadKind,
  withFieldValue,
  type PagePlan,
} from "../../src/core/plan.js";
import { classify } from "../../src/core/sensitive.js";
import { FIELD_VALUE } from "../../src/core/rules.js";
import type { Field, PlannedAction, Profile, Rule } from "../../src/types.js";
import { fieldArb } from "../arbitraries.js";
import { check } from "../pbt.js";
import {
  ENTRY_LABELS,
  generatedPageArb,
  ruleFor,
  rulesFor,
  sensitiveLabelArb,
  valueFor,
} from "./arbitraries.js";

const NO_RULES = new Map<string, Rule>();
const field = (over: Partial<Field> & Pick<Field, "ref" | "label">): Field => ({
  type: "text",
  ...over,
});
const actionOf = (p: PagePlan, ref: string): PlannedAction | undefined =>
  p.plan.find((a) => a.ref === ref);
const one = (
  f: Field,
  profile: Profile = {},
  rules: ReadonlyMap<string, Rule> = NO_RULES,
  saved = {},
) => {
  const p = planPage([f], profile, saved, rules);
  return { action: p.plan[0], plan: p };
};

const PROFILE: Profile = {
  "contact.first_name": "Ada",
  "contact.email": "ada@example.com",
  "contact.state": "NY",
  "education[0].school": "Cornell University",
  "education[0].start_date": "2024-08",
  "experience[0].company": "Acme",
  "experience[0].start_date": "2022-06",
};

describe("filling from the profile (BR-PLN-3)", () => {
  it("fills a contact field and keeps the value it expects", () => {
    const { action, plan } = one(
      field({
        ref: "a",
        label: "First Name *",
        section: "Contact information",
      }),
      PROFILE,
    );
    expect(action).toEqual({
      ref: "a",
      action: "fill",
      value: "Ada",
      source: "profile",
    });
    expect(plan.expected.get("a")).toBe("Ada");
    expect(plan.reasons.size).toBe(0);
  });

  it("chooses the one option a state code names (BR-OPT-1)", () => {
    const { action } = one(
      field({
        ref: "s",
        label: "State",
        type: "select",
        options: ["New Jersey", "New York", "Ohio"],
      }),
      PROFILE,
    );
    expect(action).toMatchObject({ action: "fill", value: "New York" });
  });

  it("asks Claude when the options are worded differently, several match, or are unknown (BR-OPT-2)", () => {
    for (const options of [["Texas"], ["NY", "New York"], undefined]) {
      const { action, plan } = one(
        field({ ref: "s", label: "State", type: "combobox", options }),
        PROFILE,
      );
      expect(action).toEqual({
        ref: "s",
        action: "ask_claude",
        reason: REASON_TEXT.options_differ,
      });
      expect(plan.reasons.get("s")).toBe("options_differ");
      expect(plan.expected.has("s")).toBe(false);
    }
  });

  it("asks Claude for a shared label without its section, and fills it with one", () => {
    expect(
      one(field({ ref: "d", label: "Start date" }), PROFILE).action,
    ).toEqual({
      ref: "d",
      action: "ask_claude",
      reason: REASON_TEXT.needs_section,
    });
    expect(
      one(
        field({ ref: "d", label: "Start date", section: "Education" }),
        PROFILE,
      ).action,
    ).toMatchObject({ action: "fill", value: "2024-08" });
    expect(
      one(
        field({
          ref: "d",
          label: "Start date",
          entryHeading: "Work Experience 1",
        }),
        PROFILE,
      ).action,
    ).toMatchObject({ action: "fill", value: "2022-06" });
  });

  it("gives no_match for a label in another section, an unknown label, an empty label, a missing or long value", () => {
    const cases: Field[] = [
      field({ ref: "x", label: "Company", section: "Education" }),
      field({ ref: "x", label: "Favourite colour" }),
      field({ ref: "x", label: "" }),
      field({ ref: "x", label: "Phone" }),
    ];
    for (const f of cases)
      expect(one(f, PROFILE).action).toEqual({
        ref: "x",
        action: "ask_claude",
        reason: REASON_TEXT.no_match,
      });
    expect(
      one(field({ ref: "x", label: "Phone" }), {
        "contact.phone": "1".repeat(1001),
      }).action,
    ).toMatchObject({ action: "ask_claude", reason: REASON_TEXT.no_match });
    expect(
      one(field({ ref: "x", label: "Phone" }), {
        "contact.phone": "1".repeat(1000),
      }).action,
    ).toMatchObject({ action: "fill" });
  });
});

describe("sensitive and immigration questions come first (BR-PLN-2)", () => {
  const gender = field({
    ref: "g",
    label: "Gender",
    type: "select",
    options: ["Female", "Male", "Decline to answer"],
  });

  it("fills a saved demographic answer through answerFor", () => {
    const { action, plan } = one(gender, PROFILE, NO_RULES, {
      gender: "female",
    });
    expect(action).toEqual({ ref: "g", action: "sensitive", value: "Female" });
    expect(plan.expected.get("g")).toBe("Female");
  });

  it("leaves it blank with a reason when there is no saved answer, more than one topic, or only Claude's mark", () => {
    const cases: [Field, string][] = [
      [gender, "no_saved_answer"],
      [field({ ref: "g", label: "Gender and race" }), "ambiguous"],
      [
        field({ ref: "g", label: "Your story", markedSensitive: true }),
        "sensitive_unknown",
      ],
    ];
    for (const [f, reason] of cases) {
      const { action, plan } = one(f, PROFILE);
      expect(action).toEqual({ ref: "g", action: "sensitive", value: null });
      expect(plan.reasons.get("g")).toBe(reason);
      expect(plan.expected.has("g")).toBe(false);
    }
  });

  it("plans an immigration question with no value, even when a rule matches", () => {
    const f = field({
      ref: "i",
      label: "Will you require visa sponsorship?",
      type: "radio",
      options: ["Yes", "No"],
    });
    expect(one(f, PROFILE, rulesFor([f])).action).toEqual({
      ref: "i",
      action: "immigration",
    });
  });
});

describe("uploads and open questions (BR-PLN-4, BR-PLN-5)", () => {
  it("names the document kind from the label", () => {
    expect(uploadKind("Resume/CV *")).toBe("resume");
    expect(uploadKind("Résumé")).toBe("resume");
    expect(uploadKind("Cover Letter")).toBe("cover_letter");
    expect(uploadKind("Resume or cover letter")).toBeNull();
    expect(uploadKind("Portfolio")).toBeNull();
    expect(
      one(field({ ref: "u", label: "Resume/CV", type: "file" })).action,
    ).toEqual({ ref: "u", action: "upload", kind: "resume" });
  });

  it("skips a file field of no known kind before anything else", () => {
    const { action, plan } = one(
      field({ ref: "u", label: "Disability documentation", type: "file" }),
    );
    expect(action).toEqual({
      ref: "u",
      action: "skip",
      reason: REASON_TEXT.not_fillable,
    });
    expect(plan.reasons.get("u")).toBe("not_fillable");
  });

  it("plans an answer for a textarea or word-limited field with no profile key", () => {
    expect(
      one(field({ ref: "q", label: "Why us?", type: "textarea" })).action,
    ).toEqual({ ref: "q", action: "answer", question: "Why us?" });
    expect(
      one(field({ ref: "q", label: "Why us?", wordLimit: 150 })).action,
    ).toEqual({
      ref: "q",
      action: "answer",
      question: "Why us?",
      wordLimit: 150,
    });
    expect(
      one(field({ ref: "q", label: "Email", type: "textarea" }), PROFILE)
        .action,
    ).toMatchObject({ action: "fill", value: "ada@example.com" });
    expect(
      one(field({ ref: "q", label: " * ", type: "textarea" })).action,
    ).toMatchObject({ action: "ask_claude" });
  });
});

describe("saved fixes (BR-PLN-1 (5), U4 BR-USE-2 and BR-USE-3)", () => {
  const school = field({ ref: "r", label: "School", section: "Education" });
  const rule = (steps: Rule["steps"], over: Partial<Rule> = {}): Rule => ({
    ...ruleFor(school),
    steps,
    ...over,
  });
  const rulesOf = (r: Rule) => new Map([[r.controlFingerprint, r]]);

  it("resolves the references for the entry and expects the last value set", () => {
    const r = rule([
      { type: "click", target: "control" },
      {
        type: "type",
        target: "control",
        value: "{{profile.education.school}}",
      },
      { type: "read_back", target: "control" },
    ]);
    const { action, plan } = one(school, PROFILE, rulesOf(r));
    expect(action).toEqual({
      ref: "r",
      action: "rule",
      ruleId: r.id,
      steps: [
        { type: "click", target: "control" },
        { type: "type", target: "control", value: "Cornell University" },
        { type: "read_back", target: "control" },
      ],
    });
    expect(plan.expected.get("r")).toBe("Cornell University");
  });

  it("plans as without the rule when a reference does not resolve, or the rule is disabled", () => {
    const missing = rule([
      { type: "type", target: "control", value: "{{profile.education.gpa}}" },
      { type: "read_back", target: "control" },
    ]);
    expect(one(school, PROFILE, rulesOf(missing)).action).toMatchObject({
      action: "fill",
      value: "Cornell University",
    });
    const off = { ...ruleFor(school), enabled: false };
    expect(one(school, PROFILE, rulesOf(off)).action).toMatchObject({
      action: "fill",
    });
  });

  it("puts the profile value into {{field.value}}, and leaves it for Claude without one", () => {
    const steps: Rule["steps"] = [
      { type: "type", target: "control", value: FIELD_VALUE },
      { type: "read_back", target: "control" },
    ];
    const { action, plan } = one(school, PROFILE, rulesOf(rule(steps)));
    expect(action).toMatchObject({
      action: "rule",
      steps: [{ value: "Cornell University" }, { type: "read_back" }],
    });
    expect(plan.expected.get("r")).toBe("Cornell University");

    const honors = field({ ref: "r", label: "Honors", section: "Education" });
    const honorsRule = { ...ruleFor(honors), steps };
    const left = one(honors, PROFILE, rulesOf(honorsRule));
    expect(left.action).toMatchObject({
      action: "rule",
      steps: [{ value: FIELD_VALUE }, { type: "read_back" }],
    });
    expect(left.plan.expected.has("r")).toBe(false);
  });

  it("puts the matching option into {{field.value}} on a choice field, or leaves it when none matches", () => {
    const steps: Rule["steps"] = [
      { type: "click", target: "control" },
      { type: "click", target: "option", value: FIELD_VALUE },
      { type: "read_back", target: "control" },
    ];
    const state = (options: string[]) =>
      field({ ref: "s", label: "State", type: "combobox", options });
    const matched = state(["New York", "Ohio"]);
    expect(
      one(
        matched,
        PROFILE,
        rulesOf({ ...ruleFor(matched), steps }),
      ).plan.expected.get("s"),
    ).toBe("New York");
    const unmatched = state(["Ohio"]);
    const left = one(
      unmatched,
      PROFILE,
      rulesOf({ ...ruleFor(unmatched), steps }),
    );
    expect(left.action).toMatchObject({ action: "rule" });
    expect(left.plan.expected.has("s")).toBe(false);
  });

  it("helps the record step put an approved value into the steps", () => {
    const steps = [
      { type: "type" as const, target: "control" as const, value: FIELD_VALUE },
      { type: "read_back" as const, target: "control" as const },
    ];
    expect(needsFieldValue(steps)).toBe(true);
    const filled = withFieldValue(steps, "Dean's list");
    expect(filled[0]?.value).toBe("Dean's list");
    expect(needsFieldValue(filled)).toBe(false);
  });
});

describe("sections and entries (BR-ENT)", () => {
  it("reads the entry number from a heading's trailing number", () => {
    expect(headingNumber("School 1")).toBe(1);
    expect(headingNumber("Education 12")).toBe(12);
    expect(headingNumber("Education")).toBeNull();
    expect(headingNumber("School 0")).toBeNull();
    expect(headingNumber(undefined)).toBeNull();
  });

  it("counts entries in the profile and writes U2's bracket keys", () => {
    expect(entryCounts(PROFILE)).toEqual({ education: 1, experience: 1 });
    expect(entryCounts({ "education[2].school": "x" })).toEqual({
      education: 3,
      experience: 0,
    });
    expect(indexedKey("education.school", 1)).toBe("education[1].school");
    expect(indexedKey("contact.email", 4)).toBe("contact.email");
  });

  it("skips a field of an entry the profile does not have, before any rule", () => {
    const f = field({
      ref: "s2",
      label: "School",
      section: "Education",
      entryHeading: "School 2",
    });
    const { action, plan } = one(f, PROFILE, rulesFor([f]));
    expect(action).toEqual({
      ref: "s2",
      action: "skip",
      reason: REASON_TEXT.no_entry,
    });
    expect(plan.reasons.get("s2")).toBe("no_entry");
  });

  it("starts the next entry when a key repeats without numbered headings", () => {
    const profile: Profile = {
      ...PROFILE,
      "education[1].school": "Ithaca College",
    };
    const p = planPage(
      [
        field({ ref: "a", label: "School", section: "Education" }),
        field({ ref: "h", label: "Honors", section: "Education" }),
        field({ ref: "b", label: "School", section: "Education" }),
      ],
      profile,
      {},
      NO_RULES,
    );
    expect(actionOf(p, "a")).toMatchObject({ value: "Cornell University" });
    expect(actionOf(p, "b")).toMatchObject({ value: "Ithaca College" });
    expect(p.sectionsToAdd).toEqual([]);
  });

  it("counts sections to add only for a kind the page shows", () => {
    const profile: Profile = {
      ...PROFILE,
      "education[1].school": "b",
      "education[2].school": "c",
    };
    const school = field({ ref: "a", label: "School", section: "Education" });
    expect(planPage([school], profile, {}, NO_RULES).sectionsToAdd).toEqual([
      { section: "education", count: 2 },
    ]);
    const email = field({ ref: "e", label: "Email" });
    expect(planPage([email], profile, {}, NO_RULES).sectionsToAdd).toEqual([]);
  });

  it("P-U3-5: entry numbers and sections to add for numbered and unnumbered sections", () => {
    check(
      fc.property(generatedPageArb, (g) => {
        const p = planPage(g.fields, g.profile, {}, NO_RULES);
        for (const [ref, entry] of g.entryOf) {
          const a = actionOf(p, ref);
          const kind = ref.startsWith("education") ? "education" : "experience";
          if (entry >= g.profileEntries[kind])
            expect(a).toMatchObject({
              action: "skip",
              reason: REASON_TEXT.no_entry,
            });
          else
            expect(a).toMatchObject({
              action: "fill",
              value: valueFor(g.keyOf.get(ref) as string),
            });
        }
        for (const kind of ["education", "experience"] as const) {
          const want =
            g.pageEntries[kind] === 0
              ? 0
              : Math.max(0, g.profileEntries[kind] - g.pageEntries[kind]);
          const got =
            p.sectionsToAdd.find((s) => s.section === kind)?.count ?? 0;
          expect(got).toBe(want);
        }
      }),
    );
  });
});

const uniqueFieldsArb = fc.uniqueArray(fieldArb, {
  minLength: 1,
  maxLength: 12,
  selector: (f) => f.ref,
});

describe("properties (U3 business-rules.md 17)", () => {
  it("P-U3-1: one action per field, the page's refs each once and in order", () => {
    check(
      fc.property(uniqueFieldsArb, fc.boolean(), (fields, withRules) => {
        const p = planPage(
          fields,
          PROFILE,
          { gender: "Female" },
          withRules ? rulesFor(fields) : NO_RULES,
        );
        expect(p.plan.map((a) => a.ref)).toEqual(fields.map((f) => f.ref));
        for (const a of p.plan)
          if (a.action === "ask_claude" || a.action === "skip")
            expect(p.reasons.has(a.ref)).toBe(true);
      }),
    );
  });

  it("P-U3-2: a sensitive or immigration field gets that action whatever rules and profile exist", () => {
    const sensitiveFieldArb = fc
      .tuple(fieldArb, sensitiveLabelArb, fc.boolean())
      .map(([f, label, marked]) => {
        const out: Field = {
          ...f,
          label,
          type: f.type === "file" ? "text" : f.type,
        };
        if (marked) out.markedSensitive = true;
        else delete out.markedSensitive;
        return out;
      });
    check(
      fc.property(sensitiveFieldArb, (f) => {
        const want =
          classify(f.label) === "immigration" ? "immigration" : "sensitive";
        const plain = one(f, PROFILE, rulesFor([f]), { gender: "Female" });
        expect(plain.action?.action).toBe(want);
        const marked = one(
          { ...f, markedSensitive: true },
          PROFILE,
          rulesFor([f]),
        );
        expect(marked.action?.action).toBe(want);
      }),
    );
  });

  it("P-U3-3: the same input gives the same plan (BR-PLN-7)", () => {
    check(
      fc.property(uniqueFieldsArb, (fields) => {
        const rules = rulesFor(fields);
        const a = planPage(fields, PROFILE, {}, rules);
        const b = planPage(
          structuredClone(fields),
          { ...PROFILE },
          {},
          new Map(rules),
        );
        expect(b.plan).toEqual(a.plan);
        expect([...b.expected]).toEqual([...a.expected]);
        expect([...b.reasons]).toEqual([...a.reasons]);
        expect(b.sectionsToAdd).toEqual(a.sectionsToAdd);
      }),
    );
  });

  it("P-U3-4: a fill value is a profile value of the field's entry, or one of its options", () => {
    check(
      fc.property(uniqueFieldsArb, (fields) => {
        const p = planPage(fields, PROFILE, {}, NO_RULES);
        const values = new Set(Object.values(PROFILE));
        p.plan.forEach((a, i) => {
          if (a.action !== "fill") return;
          const f = fields[i] as Field;
          if (
            f.type === "select" ||
            f.type === "radio" ||
            f.type === "combobox"
          )
            expect(f.options).toContain(a.value);
          else expect(values.has(a.value)).toBe(true);
          expect(p.expected.get(a.ref)).toBe(a.value);
        });
      }),
    );
  });

  it("P-U3-10: a value matching two options is never filled", () => {
    const variants = (v: string) => [v, v.toUpperCase(), ` ${v}  `];
    check(
      fc.property(
        fc.constantFrom(...ENTRY_LABELS.education.map(([l]) => l)),
        fc.stringMatching(/^[a-z][a-z ]{0,10}[a-z]$/),
        fc.integer({ min: 0, max: 2 }),
        (label, value, second) => {
          const options = ["Other", value, variants(value)[second] as string];
          const f = field({
            ref: "o",
            label,
            section: "Education",
            type: "select",
            options,
          });
          const key = ENTRY_LABELS.education.find(([l]) => l === label)?.[1];
          const p = planPage(
            [f],
            { [`education[0].${key}`]: value },
            {},
            NO_RULES,
          );
          expect(p.plan[0]?.action).not.toBe("fill");
          expect(matchOption(options, value)).toBeNull();
        },
      ),
    );
  });
});
