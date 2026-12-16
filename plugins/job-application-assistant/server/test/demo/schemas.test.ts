// U6 Code Generation step 5: fixture schemas (L8; NFR design patterns 4.3). P20 round trip of
// every schema, the schemas' own refinements, and value-free error reports (U6-SEC-5).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type { z } from "zod";
import {
  AnswerKeySchema,
  ApplicantSchema,
  CapturedSubmissionSchema,
  ChecklistFileSchema,
  DemoReportSchema,
  ExpectationsFileSchema,
  FieldDecisionSchema,
  FixtureFieldSchema,
  FixtureFormSchema,
  FormCatalogSchema,
  LabeledMessageSchema,
  MessagesFileSchema,
  PostingsFileSchema,
  QuestionnairesFileSchema,
  SubmissionBodySchema,
  Top3RecordSchema,
  formatPath,
  parseJsonWith,
  parseWith,
} from "../../demo/schemas.js";
import {
  answerKeyArb,
  applicantArb,
  capturedSubmissionArb,
  checklistFileArb,
  demoReportArb,
  expectationsFileArb,
  fieldDecisionArb,
  fixtureFieldArb,
  fixtureFormArb,
  formCatalogArb,
  labeledMessageArb,
  messagesFileArb,
  postingsFileArb,
  questionnairesFileArb,
  submissionBodyArb,
  top3RecordArb,
} from "../arbitraries.js";
import { check } from "../pbt.js";

describe("P20: every fixture schema round-trips through JSON (BR-CHK-1)", () => {
  const cases: [string, z.ZodType, fc.Arbitrary<unknown>][] = [
    ["FixtureField", FixtureFieldSchema, fixtureFieldArb],
    ["FixtureForm", FixtureFormSchema, fixtureFormArb],
    ["FormCatalog", FormCatalogSchema, formCatalogArb],
    ["Applicant", ApplicantSchema, applicantArb],
    ["FieldDecision", FieldDecisionSchema, fieldDecisionArb],
    ["AnswerKey", AnswerKeySchema, answerKeyArb],
    ["SubmissionBody", SubmissionBodySchema, submissionBodyArb],
    ["CapturedSubmission", CapturedSubmissionSchema, capturedSubmissionArb],
    ["LabeledMessage", LabeledMessageSchema, labeledMessageArb],
    ["MessagesFile", MessagesFileSchema, messagesFileArb],
    ["PostingsFile", PostingsFileSchema, postingsFileArb],
    ["QuestionnairesFile", QuestionnairesFileSchema, questionnairesFileArb],
    ["Top3Record", Top3RecordSchema, top3RecordArb],
    ["ExpectationsFile", ExpectationsFileSchema, expectationsFileArb],
    ["ChecklistFile", ChecklistFileSchema, checklistFileArb],
    ["DemoReport", DemoReportSchema, demoReportArb],
  ];
  it.each(cases)("%s", (name, schema, arb) => {
    check(
      fc.property(arb, (value) => {
        const parsed = parseJsonWith(schema, name, JSON.stringify(value));
        if (!parsed.ok) throw new Error(parsed.problems.join("\n"));
        expect(parsed.value).toEqual(value);
      }),
    );
  });
});

// ---------- Refinements: one fixed valid object per schema, then one change at a time ----------

const field = {
  fieldId: "questions.why_us",
  label: "Why do you want to work here?",
  section: "questions",
  control: "word_limited_question",
  wordLimit: 150,
};

const form = {
  formId: "form-2",
  employer: "Larkspur Analytics",
  role: "Data analyst",
  path: "/form-2.html",
  pages: [
    {
      pageIndex: 0,
      title: "Contact",
      fields: [
        {
          fieldId: "contact.email",
          label: "Email",
          section: "contact",
          control: "plain_text",
        },
      ],
    },
    { pageIndex: 1, title: "Questions", fields: [field] },
    { pageIndex: 2, title: "Review", fields: [], stop: "submit" },
  ],
};

const top3 = {
  questionnaireId: "q1",
  postingIds: ["p01", "p07", "p03"],
  status: "agreed",
  proposedBy: "Liaba Gondal",
  proposedAt: "2026-12-16T15:00:00Z",
  statusAt: "2026-12-16T18:00:00Z",
  agreedBy: [{ name: "Chen Chen", at: "2026-12-16T16:00:00Z" }],
  objections: [],
};

/** The rule names of a failed parse, or [] when it passes. */
function rules(schema: z.ZodType, value: unknown): string[] {
  const r = parseWith(schema, "f.json", value);
  return r.ok ? [] : r.problems.map((p) => p.split(": ").slice(1).join(": "));
}

describe("schema refinements (domain-entities.md sections 2-7)", () => {
  it("accepts the fixed examples", () => {
    expect(rules(FixtureFieldSchema, field)).toEqual([]);
    expect(rules(FixtureFormSchema, form)).toEqual([]);
    expect(rules(Top3RecordSchema, top3)).toEqual([]);
  });

  it("allows a word limit on word-limited questions only", () => {
    const { wordLimit: _w, ...noLimit } = field;
    void _w;
    expect(rules(FixtureFieldSchema, noLimit)).toEqual([
      "wordLimit: custom:word_limit_only_on_word_limited_question",
    ]);
    expect(
      rules(FixtureFieldSchema, { ...field, control: "plain_text" }),
    ).toEqual(["wordLimit: custom:word_limit_only_on_word_limited_question"]);
  });

  it("allows a repeated section only under its own heading", () => {
    expect(
      rules(FixtureFieldSchema, { ...field, repeat: "education" }),
    ).toEqual(["repeat: custom:repeat_matches_section"]);
    expect(
      rules(FixtureFieldSchema, {
        ...field,
        control: "plain_text",
        wordLimit: undefined,
        section: "experience",
        repeat: "experience",
      }),
    ).toEqual([]);
  });

  it("ties a behavior to its control and a dependency to an earlier field (change request 3)", () => {
    const dropdown = {
      fieldId: "contact.state",
      label: "State *",
      section: "contact",
      control: "custom_dropdown",
      behavior: "list_at_body_end",
    };
    expect(rules(FixtureFieldSchema, dropdown)).toEqual([]);
    expect(
      rules(FixtureFieldSchema, { ...dropdown, behavior: "delayed_results" }),
    ).toEqual(["behavior: custom:behavior_matches_control"]);
    expect(
      rules(FixtureFieldSchema, { ...dropdown, dependsOn: "contact.state" }),
    ).toEqual(["dependsOn: custom:depends_on_another_field"]);
    const country = {
      ...dropdown,
      fieldId: "contact.country",
      behavior: undefined,
    };
    const state = { ...dropdown, dependsOn: "contact.country" };
    const [p0, p1, p2] = form.pages;
    const ok = { ...p1, fields: [country, state] };
    expect(rules(FixtureFormSchema, { ...form, pages: [p0, ok, p2] })).toEqual(
      [],
    );
    const reversed = { ...p1, fields: [state, country] };
    expect(
      rules(FixtureFormSchema, { ...form, pages: [p0, reversed, p2] }),
    ).toEqual([
      "pages[1].fields[0].dependsOn: custom:depends_on_earlier_field",
    ]);
  });

  it("checks page order, the Submit page and unique field IDs", () => {
    const [p0, p1, p2] = form.pages;
    expect(rules(FixtureFormSchema, { ...form, pages: [p1, p0, p2] })).toEqual([
      "pages[0].pageIndex: custom:page_index_in_order",
      "pages[1].pageIndex: custom:page_index_in_order",
    ]);
    expect(
      rules(FixtureFormSchema, {
        ...form,
        pages: [p0, p1, { ...p2, stop: undefined }],
      }),
    ).toEqual(["pages[2].stop: custom:submit_on_last_page_only"]);
    const twice = { ...p1, fields: [field, field] };
    expect(
      rules(FixtureFormSchema, { ...form, pages: [p0, twice, p2] }),
    ).toEqual(["pages: custom:field_ids_unique_in_form"]);
    expect(rules(FixtureFormSchema, { ...form, variantOf: "form-3" })).toEqual([
      "variantOf: custom:variant_of_only_on_changed_form",
    ]);
  });

  it("ties a decision's expected value to its kind and comparison", () => {
    const base = {
      applicantId: "b",
      formId: "form-1",
      pageIndex: 0,
      fieldId: "education[2].graduation_date",
      kind: "unknown",
      compare: "date",
      decidedBy: "none",
    };
    expect(rules(FieldDecisionSchema, base)).toEqual([]);
    expect(
      rules(FieldDecisionSchema, { ...base, expected: "2027-05-15" }),
    ).toEqual([
      "expected: custom:expected_absent_only_for_unknown_blank_and_draft",
    ]);
    expect(rules(FieldDecisionSchema, { ...base, kind: "blank" })).toEqual([]);
    expect(
      rules(FieldDecisionSchema, {
        ...base,
        kind: "value",
        compare: "month",
        expected: "2027-05-15",
      }),
    ).toEqual(["expected: custom:month_expected_as_yyyy_mm"]);
    expect(
      rules(FieldDecisionSchema, {
        ...base,
        kind: "value",
        compare: "month",
        expected: "2027-05",
      }),
    ).toEqual([]);
    expect(
      rules(FieldDecisionSchema, {
        ...base,
        kind: "value",
        expected: "May 2027",
      }),
    ).toEqual(["expected: custom:date_expected_as_yyyy_mm_dd"]);
    expect(
      rules(FieldDecisionSchema, {
        ...base,
        kind: "file",
        expected: "resume.pdf",
      }),
    ).toEqual([
      "compare: custom:file_kind_compares_file",
      "expected: custom:date_expected_as_yyyy_mm_dd",
    ]);
    expect(
      rules(FieldDecisionSchema, {
        ...base,
        kind: "file",
        compare: "file",
        expected: "resume.pdf",
      }),
    ).toEqual([]);
    expect(rules(FieldDecisionSchema, { ...base, kind: "draft" })).toEqual([
      "compare: custom:draft_kind_compares_words",
    ]);
  });

  it("asks for a reason on uncertain and instruction messages only", () => {
    const message = {
      messageId: "msg-031",
      from: "Talent Team <talent@larkspur.example.com>",
      subject: "Next steps",
      date: "2026-11-20T14:05:00Z",
      body: "Thanks for applying. We will be in touch about next steps.",
      label: "uncertain",
      applicationRef: "larkspur-analyst",
      expectedStatus: "interview_invited",
      expectedMode: "review",
      why: "Vague next-steps note",
    };
    expect(rules(LabeledMessageSchema, message)).toEqual([]);
    expect(rules(LabeledMessageSchema, { ...message, why: undefined })).toEqual(
      ["why: custom:why_only_for_uncertain_and_instruction"],
    );
    expect(
      rules(LabeledMessageSchema, { ...message, expectedMode: "none" }),
    ).toEqual([
      "expectedStatus: custom:expected_status_null_only_when_nothing_changes",
    ]);
  });

  it("keeps a top-3 empty only while proposed, and needs three distinct postings otherwise (BR-CHK-5, BR-SC7-9)", () => {
    const empty = {
      ...top3,
      postingIds: [],
      status: "proposed",
      proposedBy: null,
      proposedAt: null,
      statusAt: null,
      agreedBy: [],
    };
    expect(rules(Top3RecordSchema, empty)).toEqual([]);
    expect(rules(Top3RecordSchema, { ...empty, status: "agreed" })).toEqual([
      "status: custom:empty_top3_only_while_proposed",
    ]);
    expect(rules(Top3RecordSchema, { ...empty, proposedBy: "Claude" })).toEqual(
      ["proposedBy: custom:proposal_fields_null_only_while_empty"],
    );
    expect(
      rules(Top3RecordSchema, { ...empty, agreedBy: top3.agreedBy }),
    ).toEqual(["agreedBy: custom:no_agreement_before_proposal"]);
    expect(
      rules(Top3RecordSchema, { ...top3, postingIds: ["p01", "p07"] }),
    ).toEqual(["postingIds: custom:top3_has_zero_or_three_postings"]);
    expect(
      rules(Top3RecordSchema, { ...top3, postingIds: ["p01", "p01", "p03"] }),
    ).toEqual(["postingIds: custom:top3_postings_distinct"]);
    expect(rules(Top3RecordSchema, { ...top3, proposedAt: null })).toEqual([
      "proposedAt: custom:proposal_fields_null_only_while_empty",
    ]);
  });

  it("refuses duplicate checklist IDs", () => {
    const item = {
      id: "SC7:final",
      text: "Team agrees",
      checked: false,
      by: null,
      at: null,
    };
    expect(rules(ChecklistFileSchema, { items: [item] })).toEqual([]);
    expect(rules(ChecklistFileSchema, { items: [item, item] })).toEqual([
      "items: custom:checklist_ids_unique",
    ]);
  });
});

describe("value-free error reports (patterns 4.3, U6-SEC-5)", () => {
  const PLANTED = "Planted-Value-7Q2X@example.com";

  it("names file, path and code, never a value or a refused key", () => {
    const body = {
      formId: "form-1",
      applicantId: "z",
      values: { "contact.email": 42, [PLANTED]: "x" },
      files: {},
      entries: {},
      extra: PLANTED,
    };
    const r = parseWith(SubmissionBodySchema, "submit", body);
    expect(r.ok).toBe(false);
    if (r.ok) return;
    expect(r.problems).toEqual(
      expect.arrayContaining([
        "submit: (root): unrecognized_keys",
        "submit: applicantId: invalid_value",
        "submit: values.<key>: invalid_key",
      ]),
    );
    expect(r.problems.join("\n")).not.toContain(PLANTED);
    expect(r.problems.join("\n")).not.toContain("42");
  });

  it("reports invalid JSON without its text", () => {
    const r = parseJsonWith(
      FormCatalogSchema,
      "forms.json",
      `{"forms": [${PLANTED}`,
    );
    expect(r).toEqual({
      ok: false,
      problems: ["forms.json: (root): invalid_json"],
    });
  });

  it("formats paths with indexes and plain keys only", () => {
    expect(formatPath([])).toBe("(root)");
    expect(formatPath(["pages", 2, "fields", 0, "label"])).toBe(
      "pages[2].fields[0].label",
    );
    expect(formatPath(["values", "contact.email"])).toBe("values.<key>");
    expect(formatPath([Symbol("s")])).toBe("<key>");
  });

  it("never echoes a generated value (property)", () => {
    check(
      fc.property(
        fc.stringMatching(/^PV-[A-Za-z0-9@._-]{8,40}$/),
        fc.constantFrom("formId", "applicantId", "values", "entries"),
        (planted, key) => {
          const body: Record<string, unknown> = {
            formId: "form-1",
            applicantId: "a",
            values: {},
            files: {},
            entries: {},
          };
          body[key] = planted;
          const r = parseWith(SubmissionBodySchema, "submit", body);
          expect(r.ok).toBe(false);
          if (!r.ok) expect(r.problems.join("\n")).not.toContain(planted);
        },
      ),
    );
  });
});
