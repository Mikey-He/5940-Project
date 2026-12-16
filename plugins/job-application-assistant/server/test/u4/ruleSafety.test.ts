// Rule safety (C12, core/ruleSafety.ts): eligibility, read-back comparison, sanitizer, option
// labels, scan terms and the scan; properties P-U4-4 and P-U4-7 (U4 business-rules.md 11).
import { readFileSync } from "node:fs";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  NOT_ELIGIBLE_MESSAGE,
  checkEligible,
  checkOptionLabels,
  normalizeShown,
  sanitize,
  scanPersonalData,
  scanTerms,
  termsFor,
  valuesMatch,
} from "../../src/core/ruleSafety.js";
import { FIELD_VALUE } from "../../src/core/rules.js";
import type { RuleStep } from "../../src/types.js";
import { check } from "../pbt.js";
import { valueArb } from "./arbitraries.js";

const READ: RuleStep = { type: "read_back", target: "control" };
const SCHOOL = "{{profile.education.school}}";

describe("which fields may have a rule (BR-ELG, U4-SEC-4)", () => {
  it("allows an ordinary combobox, select or text field", () => {
    for (const type of ["combobox", "select", "text", "date"] as const)
      expect(checkEligible({ type, label: "School or University *" }).ok).toBe(
        true,
      );
  });

  it("refuses uploads, written answers and word-limited questions with the fixed message", () => {
    for (const field of [
      { type: "file" as const, label: "Resume" },
      { type: "textarea" as const, label: "Anything else?" },
      { type: "text" as const, label: "Why us?", wordLimit: 100 },
    ])
      expect(checkEligible(field)).toEqual({
        ok: false,
        code: "RULE_SCHEMA_INVALID",
        message: NOT_ELIGIBLE_MESSAGE,
      });
  });

  it("refuses every immigration, demographic and ambiguous wording of U2's labeled list, and none of its ordinary questions", () => {
    const list = JSON.parse(
      readFileSync(
        new URL("../fixtures/sensitive-wordings.json", import.meta.url),
        "utf8",
      ),
    ) as { entries: { wording: string; expected: string }[] };
    expect(list.entries.length).toBeGreaterThanOrEqual(40);
    for (const e of list.entries) {
      const r = checkEligible({ type: "select", label: e.wording });
      expect(r.ok, e.wording).toBe(e.expected === "not_sensitive");
      if (!r.ok) expect(r.message).not.toContain(e.wording);
    }
  });
});

describe("read-back comparison (domain-entities.md 7)", () => {
  it("ignores case and spacing, including no-break spaces", () => {
    expect(valuesMatch("Bachelor's Degree", "  bachelor's  DEGREE ")).toBe(
      true,
    );
    expect(normalizeShown(" A\t\nB ")).toBe("a b");
    expect(valuesMatch("Bachelor's Degree", "Bachelors Degree")).toBe(false);
    expect(valuesMatch("x", null)).toBe(false);
  });

  it("matches a month date written five ways, and nothing else", () => {
    for (const shown of [
      "2027-05",
      "05/2027",
      "5/2027",
      "May 2027",
      "may 2027",
      "MAY 2027",
    ])
      expect(valuesMatch("2027-05", shown), shown).toBe(true);
    expect(valuesMatch("2027-09", "Sep 2027")).toBe(true);
    expect(valuesMatch("2027-09", "September 2027")).toBe(true);
    for (const shown of [
      "2027-06",
      "06/2027",
      "13/2027",
      "0/2027",
      "June 2027",
      "Sept 2027",
      "Mayo 2027",
      "May 2026",
      "2027",
      "",
    ])
      expect(valuesMatch("2027-05", shown), shown).toBe(false);
    expect(valuesMatch("2027-13", "2027-13")).toBe(true);
  });

  it("P-U4-7: null never matches, case and spacing never matter, and non-dates compare both ways", () => {
    const text = fc.string({ maxLength: 30 });
    check(
      fc.property(text, text, fc.array(fc.boolean()), (a, b, flips) => {
        expect(valuesMatch(a, null)).toBe(false);
        const changed = [...a]
          .map((c, i) => (flips[i] ? c.toUpperCase() : c.toLowerCase()))
          .join("");
        // Case changes that keep the text's length (some letters grow when upper-cased).
        if (
          changed.length === a.length &&
          normalizeShown(changed) === normalizeShown(a)
        )
          expect(valuesMatch(a, `  ${changed.replace(/ /g, "  ")} `)).toBe(
            true,
          );
        const isDate = (s: string) =>
          /^\d{4}-(0[1-9]|1[0-2])$/.test(normalizeShown(s));
        if (!isDate(a) && !isDate(b))
          expect(valuesMatch(a, b)).toBe(valuesMatch(b, a));
      }),
    );
  });
});

describe("sanitizer (BR-SAN)", () => {
  const profile = {
    "contact.email": "maya@example.com",
    "contact.state": "New York",
    "education[0].school": "Calloway Institute of Technology",
    "education[1].school": "calloway institute of technology",
    "education[0].degree": "Bachelor of Science",
    "experience[0].company": "Bachelor of Science",
  };

  it("replaces a literal profile value with its index-free reference and counts it", () => {
    const r = sanitize(
      [
        {
          type: "type",
          target: "control",
          value: "Calloway  Institute of Technology",
        },
        { type: "click", target: "option", value: "New York" },
        { type: "click", target: "option", value: "Opt" },
        { type: "click", target: "option", value: FIELD_VALUE },
        { type: "click", target: "option", value: SCHOOL },
        { type: "click", target: "option", value: " " },
        READ,
      ],
      profile,
    );
    expect(r).toEqual({
      ok: true,
      replaced: 2,
      steps: [
        { type: "type", target: "control", value: SCHOOL },
        { type: "click", target: "option", value: "{{profile.contact.state}}" },
        { type: "click", target: "option", value: "Opt" },
        { type: "click", target: "option", value: FIELD_VALUE },
        { type: "click", target: "option", value: SCHOOL },
        { type: "click", target: "option", value: " " },
        READ,
      ],
    });
  });

  it("refuses a literal that matches two different references, by position (BR-SAN-2)", () => {
    expect(
      sanitize(
        [
          { type: "type", target: "control", value: "bachelor of science" },
          READ,
        ],
        profile,
      ),
    ).toEqual({ ok: false, position: 0 });
  });

  it("P-U4-4: sanitizing twice is the same as once", () => {
    const profileArb = fc.dictionary(
      fc.constantFrom(
        "contact.email",
        "contact.city",
        "education[0].school",
        "education[1].school",
        "experience[0].title",
      ),
      fc.constantFrom("opt a", "opt b", "Val c", "val C", "2027-05"),
    );
    const step = fc.record(
      {
        type: fc.constant("type" as const),
        target: fc.constant("control" as const),
        value: fc.oneof(
          valueArb,
          fc.constantFrom("opt a", "VAL C", "May 2027"),
        ),
      },
      { requiredKeys: ["type", "target"] },
    );
    check(
      fc.property(fc.array(step, { maxLength: 8 }), profileArb, (steps, p) => {
        const once = sanitize(steps, p);
        if (!once.ok) return;
        expect(sanitize(once.steps, p)).toEqual({
          ok: true,
          steps: once.steps,
          replaced: 0,
        });
      }),
    );
  });
});

describe("option labels (BR-STV-3)", () => {
  it("accepts a literal only when it is one of the field's options", () => {
    const steps: RuleStep[] = [
      { type: "click", target: "option", value: "bachelor's degree" },
      { type: "click", target: "option", value: SCHOOL },
      READ,
    ];
    expect(checkOptionLabels(steps, ["Bachelor's Degree"]).ok).toBe(true);
    const r = checkOptionLabels(steps, ["Master's Degree"]);
    expect(r).toMatchObject({ ok: false, code: "RULE_SCHEMA_INVALID" });
    if (!r.ok) expect(r.message.startsWith("steps[0].value: ")).toBe(true);
    expect(checkOptionLabels(steps, undefined).ok).toBe(false);
    expect(checkOptionLabels(steps.slice(1), undefined).ok).toBe(true);
  });
});

describe("personal-data scan (BR-SCN)", () => {
  it("uses SC3's terms: four characters or more, phone digits, no month dates", () => {
    expect(termsFor("contact.email", "  Maya@Example.com ")).toEqual([
      "maya@example.com",
    ]);
    expect(termsFor("contact.state", "NY")).toEqual([]);
    expect(termsFor("contact.phone", "(555) 010-2030")).toEqual([
      "(555) 010-2030",
      "5550102030",
    ]);
    expect(termsFor("contact.phone", "5550102030")).toEqual(["5550102030"]);
    expect(termsFor("education[0].start", "2023-01")).toEqual([]);
    expect(
      scanTerms(
        [
          ["contact.city", "Ithaca"],
          ["contact.home_city", "ithaca"],
        ],
        ["I like data.", "ok"],
      ),
    ).toEqual(["ithaca", "i like data."]);
  });

  it("checks literal values and the label, never references, and names places only", () => {
    const terms = ["ithaca", "5550102030"];
    const steps: RuleStep[] = [
      { type: "type", target: "control", value: "{{profile.contact.city}}" },
      { type: "click", target: "option", value: "Ithaca College" },
      { type: "click", target: "option", value: FIELD_VALUE },
      READ,
    ];
    expect(scanPersonalData(steps, "City (Ithaca campus)", terms)).toEqual({
      ok: false,
      places: ["field.label", "steps[1].value"],
    });
    expect(scanPersonalData(steps.slice(0, 1), "City", terms)).toEqual({
      ok: true,
      places: [],
    });
  });
});
