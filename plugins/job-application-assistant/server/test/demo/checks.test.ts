// U6 Code Generation step 11: the pure checks behind the fixture checks (BR-CHK-2, BR-CHK-5,
// BR-CHK-6), run on small inputs that break one rule each, so the fixture checks cannot pass by
// checking nothing.
import { describe, expect, it } from "vitest";
import {
  catalogProblems,
  factConstraints,
  htmlFields,
  isReservedDomain,
  pageText,
  syntheticDataProblems,
  top3Problems,
  unescapeHtml,
} from "../../demo/checks.js";
import type {
  FixtureForm,
  QuestionnaireFixture,
  Top3Record,
} from "../../demo/schemas.js";

const PAGE = `
<section class="page" data-page-index="0">
  <div class="field" data-field-id="contact.email" data-control="plain_text" data-required="true">
    <label for="e" data-label-for="contact.email">Email &amp; contact *</label>
    <input id="e" data-react="true">
  </div>
</section>
<section class="page" data-page-index="1" hidden>
  <div class="field" data-field-id="questions.why" data-control="word_limited_question">
    <label for="w" data-label-for="questions.why">Why us?</label>
    <textarea id="w"></textarea>
  </div>
</section>`;

const FORM: FixtureForm = {
  formId: "form-2",
  employer: "Example Employer",
  role: "Intern",
  path: "/form-2.html",
  pages: [
    {
      pageIndex: 0,
      title: "One",
      fields: [
        {
          fieldId: "contact.email",
          label: "Email & contact *",
          section: "contact",
          control: "plain_text",
          react: true,
        },
      ],
    },
    {
      pageIndex: 1,
      title: "Two",
      fields: [
        {
          fieldId: "questions.why",
          label: "Why us?",
          section: "questions",
          control: "word_limited_question",
          wordLimit: 50,
        },
      ],
      stop: "submit",
    },
  ],
};

describe("htmlFields and catalogProblems (BR-CHK-2)", () => {
  it("reads fields, labels, pages, React-style and required marks", () => {
    expect(htmlFields(PAGE)).toEqual([
      {
        fieldId: "contact.email",
        control: "plain_text",
        label: "Email & contact *",
        pageIndex: 0,
        react: true,
        required: true,
      },
      {
        fieldId: "questions.why",
        control: "word_limited_question",
        label: "Why us?",
        pageIndex: 1,
        react: false,
        required: false,
      },
    ]);
    expect(catalogProblems("p.html", FORM, PAGE)).toEqual([]);
  });

  it("names each difference by field and rule", () => {
    const broken = PAGE.replace("Email &amp; contact *", "E-mail *")
      .replace(
        'data-control="word_limited_question"',
        'data-control="plain_text"',
      )
      .replace(' data-react="true"', "")
      .replace(' data-required="true"', "")
      .replace('data-page-index="1"', 'data-page-index="0"');
    expect(catalogProblems("p.html", FORM, broken).sort()).toEqual(
      [
        "p.html: contact.email: label_differs",
        "p.html: contact.email: react_differs",
        "p.html: contact.email: required_mark_differs",
        "p.html: questions.why: control_differs",
        "p.html: questions.why: page_differs",
      ].sort(),
    );
    const extra = `${PAGE}<div data-field-id="x.y" data-control="plain_text"></div>`;
    expect(catalogProblems("p.html", FORM, extra)).toEqual([
      "p.html: x.y: not_in_catalog",
    ]);
    expect(catalogProblems("p.html", FORM, "")).toEqual([
      "p.html: contact.email: not_on_page",
      "p.html: questions.why: not_on_page",
    ]);
  });

  it("compares behaviors and dependencies with the catalog (change request 3)", () => {
    const withBehavior = PAGE.replace(
      'data-control="plain_text" data-required="true"',
      'data-control="plain_text" data-required="true" data-behavior="delayed_results" data-depends-on="x.y"',
    );
    const [email] = htmlFields(withBehavior);
    expect(email?.behavior).toBe("delayed_results");
    expect(email?.dependsOn).toBe("x.y");
    expect(email?.required).toBe(true);
    expect(catalogProblems("p.html", FORM, withBehavior)).toEqual([
      "p.html: contact.email: behavior_differs",
      "p.html: contact.email: depends_on_differs",
    ]);
  });

  it("undoes HTML escapes", () => {
    expect(unescapeHtml("a &amp; b &lt;c&gt; &quot;d&quot; &#x27;e&#39;")).toBe(
      `a & b <c> "d" 'e'`,
    );
  });
});

describe("factConstraints (BR-SC7-2)", () => {
  const q: QuestionnaireFixture["questionnaire"] = {
    roles: ["Data Analyst"],
    industries: [],
    locations: ["New York, NY"],
    arrangements: ["hybrid", "remote"],
    minPay: 60000,
    startDate: "2027-06-01",
    mustHaves: [],
    niceToHaves: [],
  };

  it("finds no problem in a posting that meets every constraint", () => {
    expect(
      factConstraints(q, {
        location: "New York, NY",
        arrangement: "hybrid",
        payMax: 70000,
      }),
    ).toEqual({ violations: [], unknowns: [] });
  });

  it("flags each broken constraint and each missing fact", () => {
    expect(
      factConstraints(q, {
        location: "Chicago, IL",
        arrangement: "onsite",
        payMax: 50000,
      }),
    ).toEqual({
      violations: ["arrangement", "location", "min_pay"],
      unknowns: [],
    });
    expect(
      factConstraints(q, { location: null, arrangement: null, payMax: null }),
    ).toEqual({
      violations: [],
      unknowns: ["arrangement", "location", "min_pay"],
    });
  });

  it("does not check the location of a remote posting, nor pay without a floor", () => {
    expect(
      factConstraints(
        { ...q, minPay: null },
        { location: "Chicago, IL", arrangement: "remote", payMax: null },
      ),
    ).toEqual({ violations: [], unknowns: [] });
  });
});

describe("top3Problems (BR-SC7-5, patterns 4.4)", () => {
  const ids = new Set(["posting-01", "posting-02", "posting-03"]);
  const agreed: Top3Record = {
    questionnaireId: "q1",
    postingIds: ["posting-01", "posting-02", "posting-03"],
    status: "agreed",
    proposedBy: "Alex Teammate",
    proposedAt: "2027-01-10T15:00:00Z",
    statusAt: "2027-01-11T15:00:00Z",
    agreedBy: [
      { name: "Alex Teammate", at: "2027-01-10T15:00:00Z" },
      { name: "Sam Teammate", at: "2027-01-10T16:00:00Z" },
      { name: "Jo Teammate", at: "2027-01-11T09:00:00Z" },
    ],
    objections: [
      {
        name: "Sam Teammate",
        at: "2027-01-10T15:30:00Z",
        reason: "Swap the second posting",
        resolvedAt: "2027-01-10T16:00:00Z",
      },
    ],
  };

  it("accepts an empty proposed record and a properly agreed one", () => {
    expect(
      top3Problems(
        {
          ...agreed,
          postingIds: [],
          status: "proposed",
          proposedBy: null,
          proposedAt: null,
          statusAt: null,
          agreedBy: [],
          objections: [],
        },
        ids,
      ),
    ).toEqual([]);
    expect(top3Problems(agreed, ids)).toEqual([]);
  });

  it("refuses unknown postings and Claude as proposer or agreeing party", () => {
    expect(
      top3Problems(
        {
          ...agreed,
          postingIds: ["posting-01", "posting-02", "posting-99"],
          proposedBy: "Claude",
          agreedBy: [
            ...agreed.agreedBy,
            { name: "claude", at: "2027-01-11T10:00:00Z" },
          ],
        },
        ids,
      ),
    ).toEqual([
      "top3 q1: posting-99: unknown_posting",
      "top3 q1: proposedBy: proposed_by_a_teammate_only",
      "top3 q1: agreedBy: agreed_by_teammates_only",
    ]);
  });

  it("needs three different names between the proposal and the status", () => {
    const tooFew: Top3Record = {
      ...agreed,
      agreedBy: [
        { name: "Alex Teammate", at: "2027-01-10T15:00:00Z" },
        { name: "alex teammate ", at: "2027-01-10T16:00:00Z" },
        { name: "Jo Teammate", at: "2027-01-12T09:00:00Z" },
      ],
    };
    expect(top3Problems(tooFew, ids)).toEqual([
      "top3 q1: agreedBy: three_teammates_before_agreed",
    ]);
  });

  it("refuses an unresolved objection or one raised after agreement", () => {
    const [objection] = agreed.objections;
    if (objection === undefined) throw new Error("fixture");
    expect(
      top3Problems(
        { ...agreed, objections: [{ ...objection, resolvedAt: null }] },
        ids,
      ),
    ).toEqual(["top3 q1: objections: objection_resolved_before_agreed"]);
    expect(
      top3Problems(
        {
          ...agreed,
          objections: [{ ...objection, at: "2027-01-12T09:00:00Z" }],
        },
        ids,
      ),
    ).toEqual(["top3 q1: objections: reopened_after_objection"]);
  });
});

describe("synthetic data (BR-DATA-2, 3, 5)", () => {
  it("knows the reserved domains", () => {
    for (const host of [
      "example.com",
      "jobs.example.org",
      "a.example.net",
      "careers.test",
    ])
      expect(isReservedDomain(host), host).toBe(true);
    for (const host of ["example.co", "gmail.com", "notexample.com", "test"])
      expect(isReservedDomain(host), host).toBe(false);
  });

  it("names the file and the rule, never the value", () => {
    const text =
      "write to person@gmail.com or ok@example.com; see https://real-site.com/x and " +
      "https://jobs.example.org/1; call 607-555-0150 or 607-555-0200 or 607-123-4567";
    const problems = syntheticDataProblems("f.json", text);
    expect(problems).toEqual([
      "f.json: email_reserved_domain",
      "f.json: link_reserved_domain",
      "f.json: phone_reserved_range",
      "f.json: phone_reserved_range",
    ]);
    expect(problems.join(" ")).not.toMatch(/gmail|real-site|4567/);
  });

  it("reads page text without option lists or markup", () => {
    const html =
      "<p>Pick &amp; choose</p><select><option>Hidden Option</option></select>" +
      '<div role="option" aria-selected="false">Also Hidden</div>';
    const text = pageText(html);
    expect(text).toContain("Pick & choose");
    expect(text).not.toContain("Hidden");
  });
});
