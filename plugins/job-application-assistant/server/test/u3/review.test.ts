// The review core (core/review.ts): phase `filled` checks, kept values, `alreadyFilled`
// (BR-REF-1), outcomes (domain-entities.md 8), the rules that ran (BR-RB-5), the review list
// (domain-entities.md 9, BR-APR-9, BR-TOF-1) and the fill sheet; properties P-U3-6 and P-U3-7.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { OUTCOMES, isFlagged } from "../../demo/score/outcomes.js";
import { REASON_TEXT, planPage } from "../../src/core/plan.js";
import {
  LABEL_LIMIT,
  OUTCOME_TEXT,
  alreadyFilled,
  checkFilled,
  keptValues,
  outcomes,
  reviewList,
  ruleChecks,
  sheetOutcomes,
  type KeptFill,
  type KeptPlan,
} from "../../src/core/review.js";
import { FIELD_VALUE } from "../../src/core/rules.js";
import { valuesMatch } from "../../src/core/ruleSafety.js";
import type {
  ApprovedValue,
  Field,
  NotTypedReason,
  PlannedAction,
  ReadBack,
} from "../../src/types.js";
import { check } from "../pbt.js";

const f = (ref: string, label: string, over: Partial<Field> = {}): Field => ({
  ref,
  label,
  type: "text",
  ...over,
});

/** A page with one field of every kind of action. */
const FIELDS: Field[] = [
  f("fill", "Email"),
  f("rule", "School", { type: "combobox" }),
  f("ruleFv", "Honors"),
  f("sens", "Gender", { type: "select", options: ["Female", "Male"] }),
  f("sensNull", "Race"),
  f("imm", "Visa sponsorship?", { type: "radio", options: ["Yes", "No"] }),
  f("up", "Resume", { type: "file" }),
  f("ans", "Why us?", { type: "textarea" }),
  f("ask", "Middle name"),
  f("skip", "School", { entryHeading: "School 3" }),
];
const PLAN: PlannedAction[] = [
  { ref: "fill", action: "fill", value: "ada@example.com", source: "profile" },
  {
    ref: "rule",
    action: "rule",
    ruleId: "rule_a",
    steps: [
      { type: "click", target: "control" },
      { type: "click", target: "option", value: "Cornell University" },
      { type: "read_back", target: "control" },
    ],
  },
  {
    ref: "ruleFv",
    action: "rule",
    ruleId: "rule_b",
    steps: [
      { type: "type", target: "control", value: FIELD_VALUE },
      { type: "read_back", target: "control" },
    ],
  },
  { ref: "sens", action: "sensitive", value: "Female" },
  { ref: "sensNull", action: "sensitive", value: null },
  { ref: "imm", action: "immigration" },
  { ref: "up", action: "upload", kind: "resume" },
  { ref: "ans", action: "answer", question: "Why us?" },
  { ref: "ask", action: "ask_claude", reason: REASON_TEXT.no_match },
  { ref: "skip", action: "skip", reason: REASON_TEXT.no_entry },
];
const PAGE: KeptPlan = {
  fields: FIELDS,
  plan: PLAN,
  expected: new Map([
    ["fill", "ada@example.com"],
    ["rule", "Cornell University"],
    ["sens", "Female"],
  ]),
  reasons: new Map([
    ["sensNull", "no_saved_answer"],
    ["ask", "no_match"],
    ["skip", "no_entry"],
  ]),
};
const APPROVED: ApprovedValue[] = [
  { ref: "ruleFv", value: "Dean's list", decidedBy: "claude" },
  { ref: "imm", value: "No", decidedBy: "student" },
  { ref: "up", value: "resume.pdf", decidedBy: "upload" },
  { ref: "ans", value: "Because.", decidedBy: "answer" },
  { ref: "ask", value: "Q", decidedBy: "claude" },
];
const fillOf = (
  approved: readonly ApprovedValue[] = APPROVED,
  notTyped: [string, NotTypedReason][] = [],
  already: string[] = [],
): KeptFill => ({
  approved: new Map(approved.map((a) => [a.ref, a])),
  notTyped: new Map(notTyped),
  alreadyFilled: already,
});
const read = (
  ref: string,
  value: string | null,
  over: Partial<ReadBack> = {},
) => ({ ref, value, decidedBy: "claude", ...over }) as ReadBack;
/** Every planned field read back as the value it should show. */
const goodReads = (): ReadBack[] => [
  read("fill", "ADA@example.com ", { decidedBy: "profile" }),
  read("rule", "Cornell University", { decidedBy: "rule" }),
  read("ruleFv", "Dean's list", { decidedBy: "rule" }),
  read("sens", "Female", { decidedBy: "sensitive" }),
  read("sensNull", null, { decidedBy: "none" }),
  read("imm", "No", { decidedBy: "student" }),
  read("up", "resume.pdf", { decidedBy: "upload" }),
  read("ans", "Because.", { decidedBy: "answer" }),
  read("ask", "Q"),
  read("skip", null, { decidedBy: "none" }),
];

describe("phase filled checks (business-logic-model.md 3.2, BR-RUN-3)", () => {
  it("accepts a complete decision list", () => {
    expect(checkFilled(PAGE, [], APPROVED, []).ok).toBe(true);
    const undecided = APPROVED.map((a) => ({
      ref: a.ref,
      reason: "claude_undecided" as const,
    }));
    expect(checkFilled(PAGE, [], [], undecided).ok).toBe(true);
  });

  it("refuses a ref outside the plan, a skip ref, and a field without a decision", () => {
    const cases = [
      checkFilled(PAGE, [{ ref: "nope", value: "" }], APPROVED, []),
      checkFilled(PAGE, [{ ref: "skip", value: "" }], APPROVED, []),
      checkFilled(PAGE, [], APPROVED, [
        { ref: "skip", reason: "student_skipped" },
      ]),
      checkFilled(PAGE, [], APPROVED.slice(1), []),
      checkFilled(
        PAGE,
        [],
        APPROVED.filter((a) => a.ref !== "up"),
        [],
      ),
    ];
    const messages = cases.map((c) => (c.ok ? "" : c.message));
    expect(messages[0]).toBe(
      'originalValues: ref "nope" is not a field of this page\'s plan.',
    );
    expect(messages[1]).toContain('originalValues: ref "skip" is planned');
    expect(messages[2]).toContain('notTyped: ref "skip"');
    expect(messages[3]).toBe(
      'approvedValues: ref "ruleFv" needs an approved value or a notTyped entry.',
    );
    expect(messages[4]).toContain('ref "up"');
    for (const c of cases) expect(c.ok ? "" : c.code).toBe("INVALID_INPUT");
  });

  it("refuses a rule's {{field.value}} that is not an option of its choice field", () => {
    const page: KeptPlan = {
      ...PAGE,
      fields: [f("s", "State", { type: "select", options: ["New York"] })],
      plan: [
        {
          ref: "s",
          action: "rule",
          ruleId: "rule_s",
          steps: [
            { type: "select_option", target: "control", value: FIELD_VALUE },
          ],
        },
      ],
    };
    const bad = checkFilled(
      page,
      [],
      [{ ref: "s", value: "Texas", decidedBy: "claude" }],
      [],
    );
    expect(bad.ok ? "" : bad.message).toBe(
      'approvedValues: ref "s" is a choice field, and its value must be one of its options.',
    );
    expect(
      checkFilled(
        page,
        [],
        [{ ref: "s", value: "new york", decidedBy: "claude" }],
        [],
      ).ok,
    ).toBe(true);
  });
});

describe("kept values and already filled (BR-REF-1)", () => {
  it("compares with the expected read-back of a rule once Claude's value is put in", () => {
    const kept = keptValues(PAGE, fillOf().approved);
    expect(kept.get("ruleFv")).toBe("Dean's list");
    expect(kept.get("rule")).toBe("Cornell University");
    expect(kept.get("imm")).toBe("No");
    expect(kept.has("sensNull")).toBe(false);
    expect(kept.has("skip")).toBe(false);
  });

  it("lets a value the student changed replace the computed one", () => {
    const kept = keptValues(
      PAGE,
      new Map([
        [
          "fill",
          { ref: "fill", value: "ada@cornell.edu", decidedBy: "student" },
        ],
      ]),
    );
    expect(kept.get("fill")).toBe("ada@cornell.edu");
  });

  it("lists the refs whose original already matches", () => {
    const kept = keptValues(PAGE, fillOf().approved);
    expect(
      alreadyFilled(
        [
          { ref: "fill", value: "ada@example.com" },
          { ref: "sens", value: "" },
          { ref: "imm", value: " no" },
          { ref: "sensNull", value: "x" },
        ],
        kept,
      ),
    ).toEqual(["fill", "imm"]);
  });

  it("P-U3-7: alreadyFilled holds exactly the refs whose original matches the kept value", () => {
    const valueArb = fc.constantFrom("a", "A ", "b", "", "2024-05", "May 2024");
    check(
      fc.property(
        fc.uniqueArray(
          fc.record({
            ref: fc.constantFrom("r1", "r2", "r3", "r4"),
            kept: fc.option(valueArb, { nil: undefined }),
            original: valueArb,
          }),
          { selector: (x) => x.ref },
        ),
        (rows) => {
          const kept = new Map(
            rows.flatMap((r) =>
              r.kept === undefined ? [] : [[r.ref, r.kept] as const],
            ),
          );
          const got = alreadyFilled(
            rows.map((r) => ({ ref: r.ref, value: r.original })),
            kept,
          );
          const want = rows
            .filter(
              (r) => r.kept !== undefined && valuesMatch(r.kept, r.original),
            )
            .map((r) => r.ref);
          expect(got).toEqual(want);
        },
      ),
    );
  });
});

describe("outcomes (domain-entities.md 8)", () => {
  const byRef = (fill: KeptFill, reads: ReadBack[]) =>
    new Map(outcomes(PAGE, fill, reads).map((r) => [r.ref, r]));

  it("gives ok to matching read-backs and flags the planned blanks", () => {
    const r = byRef(fillOf(), goodReads());
    for (const ref of [
      "fill",
      "rule",
      "ruleFv",
      "sens",
      "imm",
      "up",
      "ans",
      "ask",
    ])
      expect(r.get(ref)?.outcome).toBe("ok");
    expect(r.get("sensNull")).toEqual({
      ref: "sensNull",
      outcome: "flagged",
      decidedBy: "none",
      reason: REASON_TEXT.no_saved_answer,
    });
    expect(r.get("skip")?.reason).toBe(REASON_TEXT.no_entry);
    expect(r.get("rule")?.decidedBy).toBe("rule");
    expect(r.get("fill")?.decidedBy).toBe("profile");
  });

  it("tells a failed fill, an unread value, a missing read-back and a mismatch apart", () => {
    const reads = goodReads().map((x) =>
      x.ref === "fill"
        ? read("fill", null, { failed: true })
        : x.ref === "sens"
          ? read("sens", null, { long: true })
          : x.ref === "rule"
            ? read("rule", "Ithaca College")
            : x,
    );
    const r = byRef(
      fillOf(),
      reads.filter((x) => x.ref !== "up"),
    );
    expect(r.get("fill")).toMatchObject({
      outcome: "failed",
      reason: OUTCOME_TEXT.failed,
    });
    expect(r.get("sens")).toMatchObject({ outcome: "not_checked" });
    expect(r.get("up")).toMatchObject({
      outcome: "not_checked",
      decidedBy: "none",
    });
    expect(r.get("rule")).toMatchObject({
      outcome: "readback_mismatch",
      reason: OUTCOME_TEXT.readback_mismatch,
    });
  });

  it("gives the untyped fields skipped or flagged whatever they read back", () => {
    const fill = fillOf(
      APPROVED.filter((a) => !["ask", "ans", "ruleFv"].includes(a.ref)),
      [
        ["ask", "student_skipped"],
        ["ans", "claude_undecided"],
        ["ruleFv", "long_value"],
      ],
    );
    const r = byRef(fill, goodReads());
    expect(r.get("ask")).toEqual({
      ref: "ask",
      outcome: "skipped",
      decidedBy: "none",
    });
    expect(r.get("ans")).toMatchObject({
      outcome: "flagged",
      reason: OUTCOME_TEXT.undecided,
    });
    expect(r.get("ruleFv")).toMatchObject({
      outcome: "flagged",
      reason: REASON_TEXT.long_value,
    });
  });

  it("P-U3-6: one code per field, a null read-back is never ok, a match is ok, and every code but ok is flagged", () => {
    const choiceArb = fc.constantFrom<NotTypedReason | "typed">(
      "typed",
      "typed",
      "student_skipped",
      "claude_undecided",
      "long_value",
    );
    const readArb = fc.oneof(
      fc.constant<"match" | "null" | "failed" | "other" | "none">("match"),
      fc.constantFrom("null", "failed", "other", "none"),
    );
    check(
      fc.property(
        fc.array(fc.tuple(choiceArb, readArb), {
          minLength: PLAN.length,
          maxLength: PLAN.length,
        }),
        (choices) => {
          const notTyped: [string, NotTypedReason][] = [];
          const reads: ReadBack[] = [];
          const kept = keptValues(PAGE, fillOf().approved);
          PLAN.forEach((a, i) => {
            const [choice, how] = choices[i] as [
              NotTypedReason | "typed",
              string,
            ];
            if (choice !== "typed" && a.action !== "skip")
              notTyped.push([a.ref, choice]);
            const value = kept.get(a.ref);
            if (how === "none") return;
            if (how === "failed")
              reads.push(read(a.ref, null, { failed: true }));
            else if (how === "null" || value === undefined)
              reads.push(read(a.ref, null));
            else
              reads.push(read(a.ref, how === "match" ? value : `${value} x`));
          });
          const untyped = new Set(notTyped.map(([r]) => r));
          const fill = fillOf(
            APPROVED.filter((x) => !untyped.has(x.ref)),
            notTyped,
          );
          const results = outcomes(PAGE, fill, reads);
          expect(results.map((r) => r.ref)).toEqual(PLAN.map((a) => a.ref));
          const readOf = new Map(reads.map((x) => [x.ref, x]));
          for (const r of results) {
            const x = readOf.get(r.ref);
            if (x === undefined || x.value === null)
              expect(r.outcome).not.toBe("ok");
            const value = kept.get(r.ref);
            if (
              !untyped.has(r.ref) &&
              x?.value != null &&
              value !== undefined &&
              valuesMatch(value, x.value) &&
              !["skip", "sensitive"].includes(
                PLAN.find((a) => a.ref === r.ref)?.action ?? "",
              )
            )
              expect(r.outcome).toBe("ok");
            expect(isFlagged(r.outcome, OUTCOMES)).toBe(r.outcome !== "ok");
          }
        },
      ),
    );
  });
});

describe("the rules that ran (BR-RB-5)", () => {
  it("reports each rule that ran, and none that was untyped or already filled", () => {
    const reads = goodReads().map((x) =>
      x.ref === "rule" ? read("rule", "Elsewhere") : x,
    );
    const fill = fillOf();
    expect(ruleChecks(PAGE, fill, outcomes(PAGE, fill, reads))).toEqual([
      { ruleId: "rule_a", success: false },
      { ruleId: "rule_b", success: true },
    ]);
    const untyped = fillOf(
      APPROVED.filter((a) => a.ref !== "ruleFv"),
      [["ruleFv", "student_skipped"]],
      ["rule"],
    );
    expect(ruleChecks(PAGE, untyped, outcomes(PAGE, untyped, reads))).toEqual(
      [],
    );
  });
});

/** PAGE with the ask_claude field planned for another reason. */
const withAsk = (reason: string): KeptPlan => ({
  ...PAGE,
  plan: PAGE.plan.map((x) =>
    x.ref === "ask" ? { ref: "ask", action: "ask_claude", reason } : x,
  ),
});

describe("the review list (domain-entities.md 9)", () => {
  it("groups the fields by how their value was decided, with no values", () => {
    const fill = fillOf(APPROVED, [], ["fill"]);
    const review = reviewList(
      PAGE,
      fill,
      outcomes(PAGE, fill, goodReads()),
      [],
    );
    expect(review).toEqual({
      groups: {
        profile: { labels: ["Email", "Gender"], total: 2 },
        rule: { labels: ["School", "Honors"], total: 2 },
        claude: ["Middle name"],
        approvedByYou: ["Visa sponsorship?"],
        answers: ["Why us?"],
        uploads: ["Resume"],
        flagged: [
          { label: "Race", reason: REASON_TEXT.no_saved_answer },
          { label: "School", reason: REASON_TEXT.no_entry },
        ],
        skipped: [],
      },
      alreadyFilled: 1,
      disabledRules: [],
      teachOffer: [],
      ready: false,
    });
    const text = JSON.stringify(review);
    for (const a of APPROVED) expect(text).not.toContain(a.value);
    expect(text).not.toContain("ada@example.com");
  });

  it("lists an ask_claude field filled with a saved answer under the student's answers (FR-2.3, version 2.13)", () => {
    const approved = APPROVED.map((a) =>
      a.ref === "ask" ? { ...a, decidedBy: "answer" as const } : a,
    );
    const fill = fillOf(approved, [], ["fill"]);
    const reads = goodReads().map((x) =>
      x.ref === "ask" ? { ...x, decidedBy: "answer" as const } : x,
    );
    const results = outcomes(PAGE, fill, reads);
    expect(results.find((r) => r.ref === "ask")).toMatchObject({
      outcome: "ok",
      decidedBy: "answer",
    });
    const review = reviewList(PAGE, fill, results, []);
    expect(review.groups.answers).toEqual(["Why us?", "Middle name"]);
    expect(review.groups.claude).toEqual([]);
  });

  it("says a turned-off fix stopped working, offers to teach eligible fields, and lists what was skipped", () => {
    const fill = fillOf(
      APPROVED.filter((a) => a.ref !== "ask"),
      [["ask", "student_skipped"]],
    );
    const reads = goodReads().map((x) =>
      x.ref === "rule"
        ? read("rule", "Elsewhere")
        : x.ref === "fill"
          ? read("fill", null, { failed: true })
          : x.ref === "ans"
            ? read("ans", "Other")
            : x,
    );
    const review = reviewList(PAGE, fill, outcomes(PAGE, fill, reads), [
      "rule_a",
      "rule_a",
    ]);
    expect(review.groups.flagged).toContainEqual({
      label: "School",
      reason: OUTCOME_TEXT.ruleOff,
    });
    expect(review.groups.skipped).toEqual(["Middle name"]);
    expect(review.disabledRules).toEqual(["rule_a"]);
    expect(review.teachOffer).toEqual(["Email", "School"]);
  });

  it("offers to teach an ask_claude field left blank only when its control could not take the profile value (BR-TOF-1)", () => {
    const fill = fillOf(
      APPROVED.filter((a) => a.ref !== "ask"),
      [["ask", "claude_undecided"]],
    );
    // "no profile fact for this label": a fix cannot supply a missing fact (walkthrough finding 8).
    const missing = reviewList(
      PAGE,
      fill,
      outcomes(PAGE, fill, goodReads()),
      [],
    );
    expect(missing.teachOffer).toEqual([]);
    expect(missing.groups.flagged).toContainEqual({
      label: "Middle name",
      reason: REASON_TEXT.no_match,
    });
    for (const code of ["needs_section", "no_match"] as const) {
      const page = withAsk(REASON_TEXT[code]);
      expect(
        reviewList(page, fill, outcomes(page, fill, goodReads()), [])
          .teachOffer,
      ).toEqual([]);
    }
    // "the options are worded differently": the control could not take the value.
    const differ = withAsk(REASON_TEXT.options_differ);
    expect(
      reviewList(differ, fill, outcomes(differ, fill, goodReads()), [])
        .teachOffer,
    ).toEqual(["Middle name"]);
  });

  it("is ready when every field is ok or skipped", () => {
    const page: KeptPlan = {
      ...PAGE,
      plan: PLAN.slice(0, 4),
      fields: FIELDS.slice(0, 4),
    };
    const fill = fillOf(APPROVED.filter((a) => a.ref === "ruleFv"));
    expect(
      reviewList(page, fill, outcomes(page, fill, goodReads()), []).ready,
    ).toBe(true);
  });

  it("shows the first 25 labels of a labels-only group and counts them all (BR-APR-9)", () => {
    const fields = Array.from({ length: 30 }, (_, i) =>
      f(`p${i}`, i % 2 === 0 ? "Email" : "First name"),
    );
    const p = planPage(
      fields,
      { "contact.email": "e@x.org", "contact.first_name": "Ada" },
      {},
      new Map(),
    );
    const page: KeptPlan = { fields, ...p };
    const fill = fillOf([]);
    const reads = fields.map((x) =>
      read(x.ref, x.label === "Email" ? "e@x.org" : "Ada", {
        decidedBy: "profile",
      }),
    );
    const review = reviewList(page, fill, outcomes(page, fill, reads), []);
    expect(review.groups.profile.total).toBe(30);
    expect(review.groups.profile.labels).toHaveLength(LABEL_LIMIT);
  });
});

describe("the fill sheet (US-9.4)", () => {
  it("gives not_checked to planned values and flagged to the rest", () => {
    const r = new Map(sheetOutcomes(PAGE).map((x) => [x.ref, x]));
    expect(r.get("fill")).toMatchObject({
      outcome: "not_checked",
      decidedBy: "profile",
    });
    expect(r.get("rule")).toMatchObject({
      outcome: "not_checked",
      decidedBy: "rule",
    });
    expect(r.get("sens")).toMatchObject({
      outcome: "not_checked",
      decidedBy: "sensitive",
    });
    expect(r.get("ask")).toMatchObject({
      outcome: "flagged",
      decidedBy: "none",
      reason: REASON_TEXT.no_match,
    });
    expect(r.get("ans")).toMatchObject({
      outcome: "flagged",
      reason: OUTCOME_TEXT.undecided,
    });
  });
});
