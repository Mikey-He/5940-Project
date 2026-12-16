// Labels (U1 plan step 7): P5, P12, P13, the BR-LBL-4 example table and table integrity (BR-LBL-5).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  SECTION_TABLE,
  SYNONYM_TABLE,
  checkTables,
  isTableLabel,
  labelKey,
  matchProfileKey,
  normalizeHeading,
  normalizeLabel,
  resolveSection,
} from "../src/core/labels.js";
import { controlFingerprint } from "../src/core/fingerprint.js";
import type { Section } from "../src/types.js";
import {
  SECTIONS,
  headingOf,
  knownHeadingArb,
  perturbLabel,
  sectionArb,
  sharedLabelArb,
  tableLabelArb,
  textArb,
  unknownHeadingArb,
} from "./arbitraries.js";
import { check } from "./pbt.js";

describe("normalizeLabel (BR-LBL-1, BR-LBL-2)", () => {
  it.each([
    ["School *", "school"],
    ["E-mail (required)", "e mail"],
    ["Phone Number (Optional)", "phone number"],
    ["  First   Name:  ", "first name"],
    ["ＥＭＡＩＬ", "email"],
    ["Field of study*", "field of study"],
    ["Expected graduation *  (required)", "expected graduation"],
    ["", ""],
    ["***", ""],
  ])("%j -> %j", (input, expected) => {
    expect(normalizeLabel(input)).toBe(expected);
  });

  it("P5: is idempotent for any text", () => {
    check(
      fc.property(
        fc.oneof(
          textArb(0, 300),
          fc.string({ unit: "grapheme", maxLength: 40 }),
        ),
        (s) => {
          const once = normalizeLabel(s);
          expect(normalizeLabel(once)).toBe(once);
        },
      ),
    );
  });
});

describe("resolveSection (BR-LBL-3)", () => {
  it.each([
    ["Work Experience 2", "experience"],
    ["EDUCATION", "education"],
    ["Contact Information:", "contact"],
    ["Experience 10", "experience"],
    [undefined, null],
    ["", null],
    ["Dates", null],
    ["Education and Experience", null],
    ["Work Experience 2 3", null],
  ] as [string | undefined, Section | null][])(
    "%j -> %j",
    (heading, expected) => {
      expect(resolveSection(heading)).toBe(expected);
    },
  );

  it("resolves every generated heading of a section to that section", () => {
    check(
      fc.property(
        sectionArb.chain((s) => fc.tuple(fc.constant(s), headingOf(s))),
        ([section, heading]) => {
          expect(resolveSection(heading)).toBe(section);
        },
      ),
    );
  });

  it("never resolves an unknown heading", () => {
    check(
      fc.property(unknownHeadingArb, (heading) => {
        expect(resolveSection(heading)).toBeNull();
      }),
    );
  });
});

describe("matchProfileKey (BR-LBL-4)", () => {
  it.each([
    ["End date", "Work Experience 2", "experience.end_date"],
    ["End date", "Education", "education.graduation_date"],
    ["End date", undefined, null],
    ["End date", "Dates", null],
    ["Title", "Personal information", null],
    ["Title", undefined, null],
    ["University", undefined, "education.school"],
    ["Email", "Work Experience", null],
  ] as [string, string | undefined, string | null][])(
    "example table: %j under %j -> %j",
    (label, section, expected) => {
      expect(matchProfileKey(label, section)).toBe(expected);
    },
  );

  it("isTableLabel tells table labels from others", () => {
    expect(isTableLabel("End date *")).toBe(true);
    expect(isTableLabel("Favorite color")).toBe(false);
  });

  it("returns null for a label not in the table", () => {
    expect(matchProfileKey("Favorite color", "Contact")).toBeNull();
    expect(matchProfileKey("Favorite color", undefined)).toBeNull();
  });

  it("finds every synonym of every key under a heading of the key's section", () => {
    for (const row of SYNONYM_TABLE) {
      const section = row.key.split(".")[0] as Section;
      for (const label of row.labels) {
        expect(matchProfileKey(label, SECTION_TABLE[section][0]), label).toBe(
          row.key,
        );
      }
    }
  });

  it("P12: one label in two different sections never gives the same key", () => {
    const twoSections = fc
      .tuple(sectionArb, sectionArb)
      .filter(([a, b]) => a !== b)
      .chain(([a, b]) =>
        fc.tuple(fc.constant(a), fc.constant(b), headingOf(a), headingOf(b)),
      );
    check(
      fc.property(
        tableLabelArb,
        twoSections,
        fc.constantFrom("text", "date", "select"),
        (label, [a, b, ha, hb], type) => {
          const ka = matchProfileKey(label, ha);
          const kb = matchProfileKey(label, hb);
          if (ka !== null) expect(ka.split(".")[0]).toBe(a);
          if (kb !== null) expect(kb.split(".")[0]).toBe(b);
          if (ka !== null || kb !== null) expect(ka).not.toBe(kb);
          const fa = controlFingerprint({ ref: "x", label, section: ha, type });
          const fb = controlFingerprint({ ref: "x", label, section: hb, type });
          expect(fa).not.toBe(fb);
        },
      ),
    );
  });

  it("P13: a shared or section-needed label with an unclear section gives null", () => {
    expect(new Set(["start date", "end date", "title"])).toEqual(
      new Set(SHARED_FOR_TEST()),
    );
    check(
      fc.property(
        sharedLabelArb.chain(perturbLabel),
        unknownHeadingArb,
        (label, heading) => {
          expect(matchProfileKey(label, heading)).toBeNull();
        },
      ),
    );
  });
});

function SHARED_FOR_TEST(): string[] {
  // The shared labels must stay exactly these three unless the tables change by review.
  return ["start date", "end date", "title"];
}

describe("labelKey (BR-LBL-6)", () => {
  it.each([
    [{ label: "School *", section: "Education" }, "education.school"],
    [{ label: "University", section: undefined }, "education.school"],
    [
      { label: "End date", section: "Work Experience 2" },
      "experience.end_date",
    ],
    [{ label: "End date", section: undefined }, "label:end date@"],
    [{ label: "End date", section: "Dates 2" }, "label:end date@dates"],
    [{ label: "Favorite color", section: "Contact" }, "label:favorite color"],
  ])("%j -> %j", (field, expected) => {
    expect(labelKey(field)).toBe(expected);
  });

  it("never contains a section index", () => {
    check(
      fc.property(tableLabelArb, knownHeadingArb, (label, heading) => {
        expect(labelKey({ label, section: heading })).not.toMatch(/\.\d+\./);
      }),
    );
  });

  it("P5: case, spaces, punctuation and required markers on a label or heading, or a trailing number on a heading, do not change the label key", () => {
    const labels = fc.oneof(
      tableLabelArb,
      fc.constantFrom("favorite color", "how did you hear about us"),
    );
    const headings = fc.oneof(
      sectionArb.map((s) => SECTION_TABLE[s][0] as string),
      fc.constantFrom("dates", "additional information"),
    );
    check(
      fc.property(
        labels.chain((l) => fc.tuple(fc.constant(l), perturbLabel(l))),
        // The number comes before any required marker, as in "Work Experience 2 *".
        headings.chain((h) =>
          fc
            .option(fc.integer({ min: 1, max: 9 }), { nil: undefined })
            .chain((n) =>
              fc.tuple(
                fc.constant(h),
                perturbLabel(n === undefined ? h : `${h} ${n}`),
              ),
            ),
        ),
        ([label, labelVariant], [heading, variantHeading]) => {
          expect(normalizeHeading(variantHeading)).toBe(
            normalizeHeading(heading),
          );
          expect(
            labelKey({ label: labelVariant, section: variantHeading }),
          ).toBe(labelKey({ label, section: heading }));
        },
      ),
    );
  });
});

describe("table integrity (BR-LBL-5)", () => {
  it("the shipped tables are sound", () => {
    expect(checkTables()).toEqual([]);
  });

  it("every section has headings and every key's section exists", () => {
    for (const s of SECTIONS)
      expect(SECTION_TABLE[s].length).toBeGreaterThan(0);
    for (const row of SYNONYM_TABLE)
      expect(SECTIONS).toContain(row.key.split(".")[0]);
  });

  it("finds a heading listed in two sections", () => {
    expect(
      checkTables({
        ...SECTION_TABLE,
        contact: [...SECTION_TABLE.contact, "education"],
      }),
    ).toContain("heading in two sections: education");
  });

  it("finds a label mapped to two keys in one section", () => {
    const broken = [
      ...SYNONYM_TABLE,
      { key: "education.degree", labels: ["school"] },
    ];
    expect(checkTables(SECTION_TABLE, broken)).toContain(
      "label mapped twice in education: school",
    );
  });

  it("finds entries that are not normalized, unknown sections and unlisted section-needed labels", () => {
    const broken = [
      { key: "skills.language", labels: ["Language *"] },
      { key: "contact.email", labels: ["email"], sectionNeeded: ["mail"] },
    ];
    expect(checkTables({ contact: ["Contact Info"] }, broken)).toEqual(
      expect.arrayContaining([
        "heading not normalized: Contact Info",
        "unknown section in key: skills.language",
        "label not normalized: Language *",
        "section-needed label not listed: mail",
      ]),
    );
  });
});
