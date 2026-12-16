import { describe, expect, it } from "vitest";
import fc from "fast-check";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  SENSITIVE_CATEGORIES,
  SENSITIVE_PHRASES,
  SENSITIVE_TABLE_INVALID_MESSAGE,
  answerFor,
  checkSensitiveTable,
  classify,
  matchingCategories,
} from "../../src/core/sensitive.js";
import { STARTUP_SENTENCES } from "../../src/lifecycle.js";
import { fixturesDir } from "../../demo/paths.js";
import type { SensitiveCategory } from "../../src/types.js";
import { check } from "../pbt.js";

type CatalogField = { label: string; sensitive?: SensitiveCategory };
type Catalog = {
  forms: { formId: string; pages: { fields: CatalogField[] }[] }[];
};

const catalog = JSON.parse(
  readFileSync(join(fixturesDir(), "forms.json"), "utf8"),
) as Catalog;
const fixtureQuestions = catalog.forms.flatMap((f) =>
  f.pages.flatMap((p) => p.fields.filter((x) => x.sensitive !== undefined)),
);

// The fixture pages' option lists (fixtures/forms/form-1.html).
const OPTIONS = {
  yesNo: ["Select…", "Yes", "No"],
  gender: ["Select…", "Woman", "Man", "Non-binary", "Decline to answer"],
  veteran: [
    "Select…",
    "I am a protected veteran",
    "I am not a protected veteran",
    "Decline to answer",
  ],
  disability: [
    "Select…",
    "Yes, I have a disability",
    "No, I do not have a disability",
    "Decline to answer",
  ],
};

describe("classify (BR-SEN-3, BR-SEN-4, BR-SEN-7)", () => {
  it("puts every fixture form's sensitive question into its intended category", () => {
    expect(fixtureQuestions.length).toBeGreaterThanOrEqual(10);
    for (const field of fixtureQuestions) {
      expect(classify(field.label), field.label).toBe(field.sensitive);
    }
  });

  it("keeps work authorization and sponsorship apart, and a question asking both is ambiguous", () => {
    expect(
      classify("Are you legally authorized to work in the United States?"),
    ).toBe("work_authorization");
    expect(
      classify("Will you now or in the future require visa sponsorship?"),
    ).toBe("sponsorship");
    expect(classify("Do you need H-1B sponsorship?")).toBe("sponsorship");
    expect(
      classify(
        "Are you authorized to work in the United States without sponsorship?",
      ),
    ).toBe("ambiguous");
    expect(
      classify("Are you a protected veteran or do you have a disability?"),
    ).toBe("ambiguous");
  });

  it("matches whole words only", () => {
    expect(classify("How do you embrace change?")).toBeNull();
    expect(classify("Have you sponsored a student club?")).toBeNull();
    expect(classify("Are you disabled?")).toBe("disability");
    expect(classify("Sex")).toBe("gender");
    expect(classify("Hispanic/Latino")).toBe("race_ethnicity");
    expect(classify("Race / Ethnicity")).toBe("race_ethnicity");
    expect(classify("Do you have the right to work in the UK?")).toBe(
      "work_authorization",
    );
  });

  it("lets Claude only add restriction (sensitive_unknown)", () => {
    expect(classify("Pronouns", true)).toBe("sensitive_unknown");
    expect(classify("Pronouns")).toBeNull();
    expect(classify("Gender", false)).toBe("gender");
    expect(classify("Gender", true)).toBe("gender");
  });

  it("P-U2-10: never one category for a question holding phrases of two", () => {
    const phraseOf = (c: SensitiveCategory) =>
      fc.constantFrom(...SENSITIVE_PHRASES[c].map((p) => p.join(" ")));
    const two = fc
      .uniqueArray(fc.constantFrom(...SENSITIVE_CATEGORIES), {
        minLength: 2,
        maxLength: 2,
      })
      .chain(([a, b]) =>
        fc.tuple(
          phraseOf(a as SensitiveCategory),
          phraseOf(b as SensitiveCategory),
        ),
      );
    const filler = fc.constantFrom(
      "are you",
      "please tell us",
      "in the united states",
      "and",
      "",
      "now or in the future",
    );
    check(
      fc.property(two, filler, filler, filler, ([p, q], f1, f2, f3) => {
        const question = `${f1} ${p} ${f2} ${q} ${f3}?`;
        expect(matchingCategories(question).length).toBeGreaterThanOrEqual(2);
        expect(classify(question)).toBe("ambiguous");
        expect(classify(question, true)).toBe("ambiguous");
      }),
    );
  });
});

describe("answerFor (BR-SEN-5, Q13 A, FR-3.3)", () => {
  const select = (options: string[]) => ({ type: "select" as const, options });

  it("fills the fixture applicants' saved answers on the fixture options", () => {
    expect(answerFor(select(OPTIONS.yesNo), "No")).toBe("No");
    expect(answerFor(select(OPTIONS.gender), "Woman")).toBe("Woman");
    expect(
      answerFor(select(OPTIONS.veteran), "I am not a protected veteran"),
    ).toBe("I am not a protected veteran");
    expect(
      answerFor(select(OPTIONS.disability), "No, I do not have a disability"),
    ).toBe("No, I do not have a disability");
    expect(answerFor(select(OPTIONS.disability), "Decline to answer")).toBe(
      "Decline to answer",
    );
  });

  it("matches a short answer to the option that starts with it and a comma", () => {
    expect(answerFor(select(OPTIONS.disability), "Yes")).toBe(
      "Yes, I have a disability",
    );
    expect(answerFor(select(OPTIONS.disability), "no")).toBe(
      "No, I do not have a disability",
    );
    expect(answerFor(select(["None of the above", "Other"]), "No")).toBeNull();
    expect(answerFor(select(["No thanks", "Yes"]), "No")).toBeNull();
  });

  it("leaves the field blank when no option or two options match", () => {
    expect(answerFor(select(OPTIONS.gender), "Female")).toBeNull();
    expect(answerFor(select(["Yes", "yes", "No"]), "Yes")).toBeNull();
    expect(
      answerFor(select(["Yes, now", "Yes, later", "No"]), "Yes"),
    ).toBeNull();
  });

  it("never chooses Decline to answer unless it is the saved answer", () => {
    expect(answerFor(select(OPTIONS.gender), undefined)).toBeNull();
    expect(answerFor(select(OPTIONS.gender), "Decline")).toBeNull();
  });

  it("types the saved text into a text box, and fills nothing into a choice without options", () => {
    expect(answerFor({ type: "text" }, "Not a veteran")).toBe("Not a veteran");
    expect(answerFor({ type: "textarea", options: [] }, "x")).toBe("x");
    expect(answerFor({ type: "radio", options: [] }, "Yes")).toBeNull();
    expect(answerFor({ type: "combobox" }, "Yes")).toBeNull();
    expect(answerFor({ type: "text" }, undefined)).toBeNull();
  });

  it("P-U2-9: returns null or exactly one of the field's own options", () => {
    const word = fc.constantFrom(
      "Yes",
      "No",
      "yes",
      "I",
      "am",
      "not",
      "a",
      "veteran",
      "Decline",
      "to",
      "answer",
      ",",
      "None",
    );
    const phrase = fc
      .array(word, { minLength: 1, maxLength: 5 })
      .map((w) => w.join(" ").replace(/ ,/g, ","));
    check(
      fc.property(
        fc.array(phrase, { minLength: 1, maxLength: 6 }),
        phrase,
        (options, saved) => {
          const result = answerFor(select(options), saved);
          if (result !== null) {
            expect(options).toContain(result);
            expect(options.filter((o) => o === result)).toHaveLength(1);
          }
        },
      ),
    );
  });
});

describe("checkSensitiveTable (nfr-design-patterns.md 4.3)", () => {
  const frozen = (t: Record<string, string[][]>) =>
    t as unknown as typeof SENSITIVE_PHRASES;

  it("finds no problem in the shipped lists, which are frozen", () => {
    expect(checkSensitiveTable()).toEqual([]);
    expect(Object.isFrozen(SENSITIVE_PHRASES)).toBe(true);
    expect(Object.isFrozen(SENSITIVE_PHRASES.sponsorship)).toBe(true);
    expect(Object.isFrozen(SENSITIVE_PHRASES.sponsorship[0])).toBe(true);
    expect(SENSITIVE_CATEGORIES).toEqual([
      "sponsorship",
      "work_authorization",
      "gender",
      "race_ethnicity",
      "veteran",
      "disability",
    ]);
  });

  it("reports an empty phrase, a phrase not normalized and a phrase in two categories", () => {
    const base = {
      gender: [["gender"]],
      race_ethnicity: [["race"]],
      veteran: [["veteran"]],
      disability: [["disability"]],
    };
    expect(
      checkSensitiveTable(
        frozen({
          ...base,
          sponsorship: [[]],
          work_authorization: [["Work", "Permit"]],
        }),
      ),
    ).toEqual([
      "empty phrase in sponsorship",
      "phrase not normalized in work_authorization: Work Permit",
    ]);
    expect(
      checkSensitiveTable(
        frozen({
          ...base,
          sponsorship: [["visa"]],
          work_authorization: [["visa"]],
        }),
      ),
    ).toEqual(["phrase in two categories: visa"]);
    expect(
      checkSensitiveTable(
        frozen({
          ...base,
          sponsorship: [["a", ""]],
          work_authorization: [["x"]],
        }),
      ),
    ).toEqual(["empty phrase in sponsorship"]);
  });

  it("stops the server with the plain sentence when the lists are broken", () => {
    expect(STARTUP_SENTENCES.sensitive).toBe(SENSITIVE_TABLE_INVALID_MESSAGE);
    expect(SENSITIVE_TABLE_INVALID_MESSAGE).toBe(
      "The plugin's sensitive question list is invalid. Reinstall the plugin.",
    );
  });
});
