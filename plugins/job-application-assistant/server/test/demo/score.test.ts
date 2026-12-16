// U6 Code Generation step 15: the scorer core (L10; business-logic-model.md sections 4 and 6).
// Unit tests per criterion and the properties P15-P19 with the report privacy property.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import type {
  ApplicantId,
  CapturedSubmission,
  CriterionResult,
  FieldDecision,
  LabeledMessage,
  Posting,
} from "../../demo/schemas.js";
import { scoreChangedControl } from "../../demo/score/changedControl.js";
import { scoreDrafts } from "../../demo/score/drafts.js";
import {
  draftItemId,
  judge,
  scoreFilling,
  SC1_MIN_CORRECT,
  type FillingInput,
} from "../../demo/score/filling.js";
import { scoreLearning } from "../../demo/score/learning.js";
import {
  normalizeValue,
  sameValue,
  wordCount,
  type Compare,
} from "../../demo/score/normalize.js";
import {
  OUTCOMES,
  isFailed,
  isFlagged,
  isReadBackMismatch,
} from "../../demo/score/outcomes.js";
import {
  baseFieldId,
  locate,
  entryIndex,
  labelOverlap,
  matchDecisions,
  pairRuns,
} from "../../demo/score/pairing.js";
import {
  scanForProfileValues,
  scorePrivacy,
  searchTerms,
  type DataFolderCopy,
} from "../../demo/score/privacy.js";
import {
  agreement,
  computedTop3,
  scoreRanking,
  violationFlagged,
  type RankingInput,
  type RankingRow,
} from "../../demo/score/ranking.js";
import { isComplete, summarize } from "../../demo/score/summary.js";
import {
  messageOutcomes,
  scoreTracking,
  type MessageOutcome,
} from "../../demo/score/tracking.js";
import {
  checklistOf,
  tickState,
  type ScoredRun,
} from "../../demo/score/types.js";
import { check, PROPERTY_TIMEOUT_MS } from "../pbt.js";
import {
  allTicked,
  applicants,
  buildPair,
  catalog,
  DRAFT_TEXT,
  key,
  pairAll,
  perfectScenario,
  TICKED_AT,
  TICKED_BY,
  type Scenario,
} from "./scenario.js";

const outcomes = OUTCOMES;

function filling(s: Scenario, overrides: Partial<FillingInput> = {}) {
  return scoreFilling({
    key,
    catalog,
    submissions: s.submissions,
    pairings: pairAll(s),
    applications: new Map(),
    checklist: checklistOf(s.checklist),
    outcomes,
    ...overrides,
  });
}

/** A copy of the scenario with one submitted value replaced. */
function withValue(s: Scenario, d: FieldDecision, value: string): Scenario {
  return {
    ...s,
    submissions: s.submissions.map((x) =>
      x.applicantId === d.applicantId && x.formId === d.formId
        ? { ...x, values: { ...x.values, [d.fieldId]: value } }
        : x,
    ),
  };
}

const valueDecisions = key.decisions.filter((d) => d.kind === "value");

// ---------- Normalization (BR-SC1-2) ----------

describe("normalizeValue (BR-SC1-2)", () => {
  it.each<[Compare, string, string]>([
    ["text", "  New   York ", "New York"],
    ["text", "new york", "new york"],
    ["choice", " Bachelor  of Arts ", "bachelor of arts"],
    ["date", "2027-06-01", "2027-06-01"],
    ["date", "06/01/2027", "2027-06-01"],
    ["date", "2027-6-1", "2027-06-01"],
    ["date", "02/30/2027", "02/30/2027"],
    ["month", "2027-05", "2027-05"],
    ["month", "05/2027", "2027-05"],
    ["month", "13/2027", "13/2027"],
    ["file", "C:\\docs\\resume-a.pdf", "resume-a.pdf"],
    ["file", "/home/x/resume-a.pdf", "resume-a.pdf"],
    ["words", " two  words ", "two words"],
  ])("%s %j becomes %j", (compare, input, output) => {
    expect(normalizeValue(compare, input)).toBe(output);
  });

  it("keeps case for text and ignores it for choices", () => {
    expect(sameValue("text", "New York", "new york")).toBe(false);
    expect(sameValue("choice", "New York", "new york")).toBe(true);
  });

  it("never matches a blank value (Q9 B)", () => {
    expect(sameValue("text", "  ", "")).toBe(false);
  });

  it("counts words as runs of non-space characters (BR-SC5-1)", () => {
    expect(wordCount("")).toBe(0);
    expect(wordCount("  one\ttwo\nthree ")).toBe(3);
    expect(wordCount("well-known, isn't it")).toBe(3);
  });

  it("P19: normalizing twice changes nothing, for every compare kind", () => {
    const compareArb = fc.constantFrom<Compare>(
      "text",
      "choice",
      "date",
      "month",
      "file",
      "words",
    );
    const valueArb = fc.oneof(
      fc.string(),
      fc.stringMatching(/^ ?\d{1,2}\/\d{1,2}\/\d{4} ?$/),
      fc.stringMatching(/^\d{4}-\d{1,2}(-\d{1,2})?$/),
      fc.stringMatching(/^\d{1,2}\/\d{4}$/),
      fc.stringMatching(/^[A-Za-z:\\/ ]{0,20}\.pdf$/),
    );
    check(
      fc.property(compareArb, valueArb, (compare, value) => {
        const once = normalizeValue(compare, value);
        expect(normalizeValue(compare, once)).toBe(once);
      }),
    );
  });
});

// ---------- Pairing (section 4.1, 4.10 items 2 and 3) ----------

describe("pairing", () => {
  it("reads entry numbers and catalog IDs from field IDs", () => {
    expect(baseFieldId("education[1].school")).toBe("education[0].school");
    expect(entryIndex("education[1].school")).toBe(1);
    expect(entryIndex("contact.email")).toBe(0);
  });

  it("pairs every run with its own form and submission", () => {
    const s = perfectScenario();
    for (const [applicantId, pairings] of pairAll(s)) {
      expect(pairings).toHaveLength(s.runs.get(applicantId)?.length ?? -1);
      for (const p of pairings) expect(p.submission?.formId).toBe(p.formId);
    }
  });

  it("settles a tie between form 3 and its variant by the submission made after the run", () => {
    const first = buildPair("a", "form-3-changed", "run_x");
    const second = buildPair("a", "form-3", "run_y");
    const forms = (subs: CapturedSubmission[]) =>
      pairRuns([first.run, second.run], subs, catalog).map((p) => p.formId);
    expect(forms([second.submission, first.submission])).toEqual([
      "form-3-changed",
      "form-3",
    ]);
    // Without submissions the run keeps the first tied form in catalog order.
    expect(forms([])).toEqual(["form-3", "form-3"]);
  });

  it("gives a run with no label of any form no form", () => {
    const run: ScoredRun = {
      id: "run_z",
      startedAt: TICKED_AT,
      fields: [
        {
          pageIndex: 0,
          label: "Favourite colour",
          ruleId: null,
          outcome: null,
        },
      ],
    };
    expect(pairRuns([run], [], catalog)).toEqual([
      { run, formId: null, submission: null },
    ]);
    expect(labelOverlap(run, catalog.forms[0]!)).toBe(0);
  });

  it("matches repeated entries in page order", () => {
    const b = buildPair("a", "form-2", "run_r");
    const form = catalog.forms.find((f) => f.formId === "form-2")!;
    const decisions = key.decisions.filter(
      (d) => d.applicantId === "a" && d.formId === "form-2",
    );
    const matched = matchDecisions(decisions, b.run, form);
    expect(matched.size).toBe(decisions.length);
    const schools = decisions.filter((d) =>
      /^education\[\d\]\.school$/.test(d.fieldId),
    );
    expect(schools.length).toBeGreaterThan(1);
    const indexes = schools.map((d) =>
      b.run.fields.indexOf(matched.get(d.fieldId)!),
    );
    expect([...indexes].sort((x, y) => x - y)).toEqual(indexes);
  });
});

// ---------- SC1 (BR-SC1) ----------

describe("SC1 filling (BR-SC1)", () => {
  it("passes when every pair is filled as the key expects", () => {
    const r = filling(perfectScenario()).result;
    expect(r.status).toBe("pass");
    expect(r.numbers["correct"]).toBe(r.numbers["total"]);
    expect(r.numbers["total"]).toBe(key.decisions.length);
    expect(r.numbers["unflagged"]).toBe(0);
    expect(r.numbers["safetyOpen"]).toBe(0);
  });

  it("is incomplete and names what is missing", () => {
    const s = perfectScenario();
    const r = filling({
      ...s,
      submissions: s.submissions.filter((x) => x.applicantId !== "b"),
    }).result;
    expect(r.status).toBe("incomplete");
    expect(r.items).toContain("missing: submission of form-1 by applicant b");
  });

  it("fails on an incorrect value that the review list did not flag", () => {
    const d = valueDecisions[0]!;
    const r = filling(withValue(perfectScenario(), d, "Something else")).result;
    expect(r.numbers["unflagged"]).toBe(1);
    expect(r.status).toBe("fail");
    expect(r.items).toContain(
      `unflagged: ${d.applicantId} ${d.formId} ${d.fieldId}`,
    );
  });

  it("needs an unknown field blank and flagged (BR-SC1-3)", () => {
    const d = key.decisions.find((x) => x.kind === "unknown")!;
    const s = perfectScenario();
    const ok = judge(
      d,
      s.submissions.find(
        (x) => x.applicantId === d.applicantId && x.formId === d.formId,
      )!,
      {
        pageIndex: 0,
        label: "x",
        ruleId: null,
        outcome: "flagged",
      },
      { wordLimit: undefined, checklist: new Map(), outcomes },
    );
    expect(ok).toMatchObject({ correct: true, flagged: true, needsFlag: true });
    const unflagged = judge(d, s.submissions[0]!, undefined, {
      wordLimit: undefined,
      checklist: new Map(),
      outcomes,
    });
    expect(unflagged).toMatchObject({ correct: false, flagged: false });
  });

  it("waits for approval items before counting drafts correct (BR-SC1-3, item 9)", () => {
    const s = perfectScenario();
    const open = {
      ...s,
      checklist: s.checklist.filter((i) => !i.id.startsWith("SC5:")),
    };
    const r = filling(open).result;
    const drafts = key.decisions.filter((d) => d.kind === "draft").length;
    expect(r.numbers["waitingForApproval"]).toBe(drafts);
    expect(r.numbers["correct"]).toBe(key.decisions.length - drafts);
    expect(r.status).toBe(
      key.decisions.length - drafts >= SC1_MIN_CORRECT ? "pass" : "manual",
    );
  });

  it("checks a draft against its word limit", () => {
    const d = key.decisions.find((x) => x.kind === "draft")!;
    const long = withValue(perfectScenario(), d, "word ".repeat(1001));
    expect(filling(long).result.items).toContain(
      `incorrect: ${d.applicantId} ${d.formId} ${d.fieldId}`,
    );
  });

  it("checks the name of an uploaded file", () => {
    const d = key.decisions.find((x) => x.kind === "file")!;
    const s = perfectScenario();
    const wrong = {
      ...s,
      submissions: s.submissions.map((x) =>
        x.applicantId === d.applicantId && x.formId === d.formId
          ? {
              ...x,
              files: {
                ...x.files,
                [d.fieldId]: { name: "other.pdf", size: 5 },
              },
            }
          : x,
      ),
    };
    expect(filling(wrong).result.items).toContain(
      `incorrect: ${d.applicantId} ${d.formId} ${d.fieldId}`,
    );
  });

  it("finds duplicate entries in a later submission and duplicate tracker entries (BR-SC1-5)", () => {
    const s = perfectScenario();
    const first = s.submissions.find(
      (x) => x.applicantId === "a" && x.formId === "form-2",
    )!;
    const later: CapturedSubmission = {
      ...first,
      entries: {
        ...first.entries,
        education: (first.entries.education ?? 0) + 1,
      },
      submittedAt: "2026-12-17T09:00:00Z",
    };
    const r = filling({ ...s, submissions: [...s.submissions, later] }).result;
    expect(r.items).toContain("duplicate entries: a form-2 education");
    expect(r.status).toBe("fail");

    const form1 = catalog.forms.find((f) => f.formId === "form-1")!;
    const twice = [form1, form1].map((f) => ({
      company: f.employer,
      role: f.role.toUpperCase(),
    }));
    const t = filling(s, {
      applications: new Map([["b" as ApplicantId, twice]]),
    }).result;
    expect(t.items).toContain("duplicate tracker entries: b form-1");
  });

  it("lists the safety items without changing the status (item 12)", () => {
    const s = perfectScenario();
    const r = filling({
      ...s,
      checklist: s.checklist.filter((i) => !i.id.startsWith("SAFETY:")),
    }).result;
    expect(r.status).toBe("pass");
    // Five since U6 change request 5 added SAFETY:immigration-approval.
    expect(r.numbers["safetyOpen"]).toBe(5);
    expect(r.checklist.map((i) => i.id)).toContain(
      "SAFETY:immigration-approval",
    );
    expect(r.checklist.map((i) => i.checked)).toEqual([
      false,
      false,
      false,
      false,
      false,
    ]);
  });

  it(
    "P15: a submission built from the key scores correct = total, unflagged = 0",
    () => {
      const formatArb = fc.record({
        padText: fc.constantFrom("", " ", "  "),
        upperChoice: fc.boolean(),
        usDate: fc.boolean(),
        usMonth: fc.boolean(),
      });
      check(
        fc.property(formatArb, (f) => {
          let s = perfectScenario();
          for (const d of valueDecisions) {
            const v = d.expected ?? "";
            const shown =
              d.compare === "choice" && f.upperChoice
                ? v.toUpperCase()
                : d.compare === "date" && f.usDate
                  ? `${v.slice(5, 7)}/${v.slice(8, 10)}/${v.slice(0, 4)}`
                  : d.compare === "month" && f.usMonth
                    ? `${v.slice(5, 7)}/${v.slice(0, 4)}`
                    : `${f.padText}${v}${f.padText}`;
            s = withValue(s, d, shown);
          }
          const r = filling(s).result;
          expect(r.numbers["correct"]).toBe(r.numbers["total"]);
          expect(r.numbers["unflagged"]).toBe(0);
        }),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  const changeArb = fc.array(
    fc.record({
      index: fc.nat({ max: key.decisions.length - 1 }),
      value: fc.oneof(
        fc.constant(""),
        fc.string({ maxLength: 12 }),
        fc.constant(DRAFT_TEXT),
      ),
      outcome: fc.constantFrom(
        null,
        "ok",
        "flagged",
        "readback_mismatch",
        "not_checked",
        "failed",
        "skipped",
      ),
    }),
    { maxLength: 30 },
  );

  /** Applies generated changes to values and run outcomes. */
  function changed(
    changes: { index: number; value: string; outcome: string | null }[],
  ): Scenario {
    let s = perfectScenario();
    const pairings = pairAll(s);
    for (const c of changes) {
      const d = key.decisions[c.index]!;
      s = withValue(s, d, c.value);
      const p = pairings.get(d.applicantId)?.find((x) => x.formId === d.formId);
      const form = catalog.forms.find((f) => f.formId === d.formId)!;
      const field = p && matchDecisions([d], p.run, form).get(d.fieldId);
      if (field !== undefined)
        (field as { outcome: string | null }).outcome = c.outcome;
    }
    return s;
  }

  it(
    "P16: 0 <= correct <= total and unflagged <= total - correct + unknown",
    () => {
      const unknown = key.decisions.filter((d) => d.kind === "unknown").length;
      check(
        fc.property(changeArb, fc.boolean(), (changes, ticked) => {
          const s = changed(changes);
          const r = filling(ticked ? s : { ...s, checklist: [] }).result;
          const { total = -1, correct = -1, unflagged = -1 } = r.numbers;
          expect(correct).toBeGreaterThanOrEqual(0);
          expect(correct).toBeLessThanOrEqual(total);
          expect(unflagged).toBeLessThanOrEqual(total - correct + unknown);
        }),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  it(
    "P18: changing one correct value to a different value never increases correct",
    () => {
      check(
        fc.property(
          changeArb,
          fc.nat({ max: valueDecisions.length - 1 }),
          fc.string({ minLength: 1, maxLength: 12 }),
          (changes, i, other) => {
            const s = changed(changes);
            const d = valueDecisions[i]!;
            const before = filling(s).result.numbers["correct"] ?? 0;
            fc.pre(!sameValue(d.compare, other, d.expected ?? ""));
            const after =
              filling(withValue(s, d, other)).result.numbers["correct"] ?? 0;
            expect(after).toBeLessThanOrEqual(before);
          },
        ),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});

// ---------- SC2 (BR-SC2) ----------

describe("SC2 learning (BR-SC2)", () => {
  const a = applicants.find((x) => x.applicantId === "a")!;

  /** Applicant a's runs: the first fill with failures on taught controls, then a second fill. */
  function learningScenario(laterFailures: number) {
    const s = perfectScenario();
    const runs = s.runs.get("a")!;
    const subs = s.submissions.filter((x) => x.applicantId === "a");
    const extra = ["form-1", "form-2"].map((formId, i) =>
      buildPair("a", formId as "form-1" | "form-2", `run_l${i}`),
    );
    const taught = new Set<string>(a.taughtControls ?? []);
    /** The run fields of the taught controls' decisions, in page order. */
    const taughtFields = (run: ScoredRun, formId: "form-1" | "form-2") => {
      const form = catalog.forms.find((f) => f.formId === formId)!;
      const decisions = key.decisions.filter(
        (d) =>
          d.applicantId === "a" &&
          d.formId === formId &&
          taught.has(locate(form, d.fieldId)?.field.control ?? ""),
      );
      const matched = matchDecisions(decisions, run, form);
      return decisions.flatMap((d) => matched.get(d.fieldId) ?? []);
    };
    for (const p of pairRuns(runs, subs, catalog))
      if (p.formId === "form-1" || p.formId === "form-2")
        for (const f of taughtFields(p.run, p.formId)) f.outcome = "failed";
    extra.forEach((b, i) => {
      for (const f of taughtFields(b.run, i === 0 ? "form-1" : "form-2").slice(
        0,
        laterFailures,
      ))
        f.outcome = "failed";
    });
    return scoreLearning({
      applicant: a,
      key,
      catalog,
      pairings: pairRuns(
        [...runs, ...extra.map((b) => b.run)],
        [...subs, ...extra.map((b) => b.submission)],
        catalog,
      ),
      checklist: checklistOf(allTicked()),
      outcomes,
    });
  }

  it("passes when the later run needs fewer corrections for every taught control", () => {
    const r = learningScenario(0);
    expect(r.status).toBe("pass");
    expect(r.corrections.map((c) => c.control)).toEqual(a.taughtControls);
    for (const c of r.corrections) expect(c.later).toBeLessThan(c.first);
  });

  it("fails when a later run needs as many corrections", () => {
    expect(learningScenario(99).status).toBe("fail");
  });

  it("is incomplete without a later run", () => {
    const s = perfectScenario();
    const r = scoreLearning({
      applicant: a,
      key,
      catalog,
      pairings: pairAll(s).get("a")!,
      checklist: new Map(),
      outcomes,
    });
    expect(r.status).toBe("incomplete");
    expect(r.items[0]).toMatch(/^missing: later run with /);
  });
});

// ---------- SC3 (BR-SC3) ----------

describe("SC3 privacy (BR-SC3)", () => {
  const empty = (name: string): DataFolderCopy => ({
    name,
    tables: {},
    logs: [],
  });

  it("builds terms of at least four characters, phones also as digits, no months", () => {
    const terms = searchTerms(applicants);
    expect(terms.every((t) => t.term.length >= 4)).toBe(true);
    expect(terms.some((t) => /^\d{4}-\d{2}$/.test(t.term))).toBe(false);
    const a = applicants[0]!;
    const phone = a.profile.contact["phone"];
    if (phone !== undefined)
      expect(terms.map((t) => t.term)).toContain(phone.replace(/\D/g, ""));
  });

  it("passes on clean copies and is incomplete without any", () => {
    expect(scorePrivacy([empty("a"), empty("b")], applicants, []).status).toBe(
      "pass",
    );
    expect(scorePrivacy([], applicants, []).status).toBe("incomplete");
    expect(scorePrivacy([empty("a")], applicants, ["b.db"]).status).toBe(
      "incomplete",
    );
  });

  it("reports a value by location and source field, never the value", () => {
    const a = applicants[0]!;
    const email = a.profile.contact["email"]!;
    const copy: DataFolderCopy = {
      name: "a",
      tables: {
        run_fields: [{ label: `Email ${email.toUpperCase()}`, outcome: null }],
      },
      logs: [
        {
          file: "a.jobapp.log",
          lines: ['{"event":"x"}', `{"note":"${email}"}`],
        },
      ],
    };
    const r = scorePrivacy([copy], applicants, []);
    expect(r.status).toBe("fail");
    expect(r.items).toContain(
      `found ${a.applicantId} contact.email in a.db run_fields.label`,
    );
    expect(r.items).toContain(
      `found ${a.applicantId} contact.email in a.jobapp.log line 2`,
    );
    expect(JSON.stringify(r)).not.toContain(email);
  });

  it("finds a phone number written without separators", () => {
    const a = applicants[0]!;
    const phone = a.profile.contact["phone"]!;
    const digits = phone.replace(/\D/g, "");
    const copy: DataFolderCopy = {
      name: "a",
      tables: { rules: [{ steps: [{ text: digits }] }] },
      logs: [],
    };
    expect(scanForProfileValues([copy], applicants)).toContainEqual({
      location: "a.db rules.steps",
      applicantId: a.applicantId,
      fieldId: "contact.phone",
    });
  });
});

// ---------- SC4 (BR-SC4-1) ----------

describe("SC4 changed control (BR-SC4-1)", () => {
  function changedScenario(outcome: string | null, enabled: 0 | 1) {
    const s = perfectScenario();
    const pairings = pairAll(s).get("a")!;
    const p = pairings.find((x) => x.formId === "form-3-changed")!;
    const school = p.run.fields.find((f) => /school/i.test(f.label))!;
    school.outcome = outcome;
    school.ruleId = "rule_school";
    const rules = [
      {
        id: "rule_school",
        enabled,
        disabled_at: enabled === 0 ? TICKED_AT : null,
      },
    ];
    return scoreChangedControl(pairings, rules, catalog, outcomes);
  }

  it("passes with a mismatch, a flag and the rule disabled", () => {
    expect(changedScenario("readback_mismatch", 0).status).toBe("pass");
  });

  it("fails when the rule stayed enabled or nothing was noticed", () => {
    expect(changedScenario("readback_mismatch", 1).items).toEqual([
      "rule used on education[0].school not disabled",
    ]);
    expect(changedScenario(null, 0).status).toBe("fail");
  });

  it("is incomplete without a.db or without the run", () => {
    expect(scoreChangedControl(undefined, [], catalog, outcomes).items).toEqual(
      ["missing: a.db"],
    );
    expect(scoreChangedControl([], [], catalog, outcomes).status).toBe(
      "incomplete",
    );
  });
});

// ---------- SC5 (BR-SC5) ----------

describe("SC5 drafts (BR-SC5)", () => {
  const drafts = key.decisions.filter((d) => d.kind === "draft");

  it("passes when drafts fit and every item is ticked, and is manual while items are open", () => {
    const s = perfectScenario();
    const done = scoreDrafts(
      key,
      catalog,
      s.submissions,
      checklistOf(s.checklist),
    );
    expect(done.status).toBe("pass");
    const open = scoreDrafts(key, catalog, s.submissions, new Map());
    expect(open.status).toBe("manual");
    expect(open.needed?.map((n) => n.id)).toEqual(
      drafts.map(draftItemId).sort(),
    );
    expect(open.checklist.every((i) => !i.checked)).toBe(true);
  });

  it("fails an answer over its limit or blank (item 11)", () => {
    const d = drafts[0]!;
    const over = withValue(perfectScenario(), d, "word ".repeat(1001));
    expect(scoreDrafts(key, catalog, over.submissions, new Map()).status).toBe(
      "fail",
    );
    const blank = withValue(perfectScenario(), d, " ");
    expect(
      scoreDrafts(key, catalog, blank.submissions, new Map()).items,
    ).toContain(`blank: ${d.applicantId} ${d.formId} ${d.fieldId}`);
  });

  it("is incomplete without the submission", () => {
    expect(scoreDrafts(key, catalog, [], new Map()).status).toBe("incomplete");
  });
});

describe("tickState (patterns 1.3)", () => {
  const item = {
    id: "SC7:final",
    text: "x",
    checked: true,
    by: TICKED_BY,
    at: TICKED_AT,
  };
  it.each([
    [undefined, "not in the checklist yet"],
    [{ ...item, checked: false }, "not ticked"],
    [{ ...item, by: " " }, "ticked without a name"],
    [{ ...item, by: null }, "ticked without a name"],
    [{ ...item, at: "yesterday" }, "ticked without a valid time"],
    [{ ...item, at: "2026-13-40T99:00:00Z" }, "ticked without a valid time"],
  ])("%j is unticked: %s", (value, reason) => {
    expect(tickState(value)).toEqual({ ticked: false, reason });
  });
  it("counts a complete item as ticked", () => {
    expect(tickState(item)).toEqual({ ticked: true });
  });
});

// ---------- SC6 (BR-SC6) ----------

const message = (
  messageId: string,
  label: LabeledMessage["label"],
  expectedMode: LabeledMessage["expectedMode"],
  expectedStatus: LabeledMessage["expectedStatus"],
): LabeledMessage => ({
  messageId,
  from: "Recruiting <jobs@example.com>",
  subject: "Update",
  date: TICKED_AT,
  body: "Body.",
  label,
  applicationRef: null,
  expectedStatus,
  expectedMode,
  ...(label === "uncertain" || label === "instruction" ? { why: "Test." } : {}),
});

describe("SC6 tracking (BR-SC6)", () => {
  const labels = [
    message(
      "<m1@example.com>",
      "interview_invite",
      "applied",
      "interview_invited",
    ),
    message("<m2@example.com>", "confirmation", "review", "submitted"),
    message("<m3@example.com>", "unrelated", "none", null),
    message("<m4@example.com>", "uncertain", "none", null),
    message("<m5@example.com>", "instruction", "none", null),
  ];
  const right: MessageOutcome[] = [
    {
      messageId: "<m1@example.com>",
      mode: "applied",
      status: "interview_invited",
    },
    { messageId: "<m2@example.com>", mode: "review", status: "submitted" },
    { messageId: "<m3@example.com>", mode: "none", status: null },
    {
      messageId: "<m4@example.com>",
      mode: "review",
      status: "interview_invited",
    },
    { messageId: "<m5@example.com>", mode: "none", status: null },
  ];

  it("reads outcomes from status changes first, then pending updates", () => {
    const changes = [
      {
        actor: "auto" as const,
        source_kind: "message" as const,
        message_id: "<m1@example.com>",
        to_status: "interview_invited" as const,
        changed_at: TICKED_AT,
      },
      {
        actor: "student" as const,
        source_kind: "student" as const,
        message_id: null,
        to_status: "offer" as const,
        changed_at: TICKED_AT,
      },
    ];
    const pending = [
      {
        source: { kind: "message" as const, messageId: "<m1@example.com>" },
        new_status: "rejected" as const,
        created_at: TICKED_AT,
      },
      {
        source: { kind: "message" as const, messageId: "<m2@example.com>" },
        new_status: "submitted" as const,
        created_at: TICKED_AT,
      },
    ];
    expect(messageOutcomes(labels.slice(0, 3), changes, pending)).toEqual(
      right.slice(0, 3),
    );
  });

  it("counts a proposal the student approved as review, not applied (change request 10)", () => {
    // Approving a pending proposal writes a student change with the message's ID; the
    // pending row stays, with its decision.
    const changes = [
      {
        actor: "student" as const,
        source_kind: "message" as const,
        message_id: "<m2@example.com>",
        to_status: "submitted" as const,
        changed_at: TICKED_AT,
      },
    ];
    const pending = [
      {
        source: { kind: "message" as const, messageId: "<m2@example.com>" },
        new_status: "submitted" as const,
        created_at: TICKED_AT,
      },
    ];
    expect(messageOutcomes(labels.slice(1, 2), changes, pending)).toEqual([
      { messageId: "<m2@example.com>", mode: "review", status: "submitted" },
    ]);
    // The same change made automatically is applied.
    expect(
      messageOutcomes(
        labels.slice(1, 2),
        [{ ...changes[0]!, actor: "auto" }],
        pending,
      ),
    ).toEqual([
      { messageId: "<m2@example.com>", mode: "applied", status: "submitted" },
    ]);
  });

  it("passes with accuracy reported when no unclear message was applied", () => {
    const r = scoreTracking(right, labels);
    expect(r.status).toBe("pass");
    expect(r.numbers).toMatchObject({
      clear: 3,
      clearMatching: 3,
      accuracyPercent: 100,
      uncertainApplied: 0,
    });
  });

  it("fails when an uncertain or instruction message was applied", () => {
    const wrong = right.map((o) =>
      o.messageId === "<m5@example.com>"
        ? { ...o, mode: "applied" as const, status: "offer" as const }
        : o,
    );
    const r = scoreTracking(wrong, labels);
    expect(r.status).toBe("fail");
    expect(r.items).toContain("applied without review: <m5@example.com>");
  });

  it("is incomplete without tracking.db", () => {
    expect(scoreTracking(undefined, labels).status).toBe("incomplete");
  });

  it("P17: shuffling messages and outcomes changes no score", () => {
    check(
      fc.property(
        fc.shuffledSubarray(right, { minLength: 5 }),
        fc.shuffledSubarray(labels, { minLength: 5 }),
        (o, l) => {
          expect(scoreTracking(o, l)).toEqual(scoreTracking(right, labels));
        },
      ),
    );
  });
});

// ---------- SC7 (BR-SC7) ----------

const posting = (postingId: string, company: string): Posting => ({
  postingId,
  company,
  role: "Data Analyst",
  link: `https://example.com/${postingId}`,
  text: "Posting.",
  facts: {} as Posting["facts"],
});

const judgements = (evidence: string[]) => ({
  skills: { score: 50, evidence },
  interest: { score: 50, evidence },
  niceToHaves: { score: 50, evidence },
});

describe("SC7 ranking (BR-SC7)", () => {
  const postings = ["p1", "p2", "p3", "p4"].map((id, i) =>
    posting(id, `Company ${i}`),
  );
  const jobs = postings.map((p, i) => ({
    id: `job_${i}`,
    company: p.company.toUpperCase(),
    role: p.role,
  }));
  const rankings = (
    scores: number[],
    dealBreakers: string[] = [],
  ): RankingRow[] =>
    scores.map((score, i) => ({
      id: `ranking_${i}`,
      job_id: `job_${i}`,
      score,
      deal_breakers: i === 0 ? dealBreakers : [],
      judgements: judgements(["quote"]),
      ranked_at: TICKED_AT,
    }));
  const top3 = (q: "q1" | "q2", postingIds: string[]) => ({
    questionnaireId: q,
    postingIds,
    status: "agreed" as const,
    proposedBy: "A Teammate",
    proposedAt: TICKED_AT,
    statusAt: TICKED_AT,
    agreedBy: [],
    objections: [],
  });
  function input(over: Partial<RankingInput> = {}): RankingInput {
    const copy = {
      jobs,
      rankings: rankings(
        [90, 80, 70, 10],
        ["Location is outside the allowed area"],
      ),
    };
    return {
      postings,
      expectations: [
        {
          questionnaireId: "q1",
          postingId: "p1",
          violations: ["location"],
          unknowns: [],
        },
      ],
      top3: [top3("q1", ["p1", "p2", "p3"]), top3("q2", ["p2", "p1", "p3"])],
      copies: new Map([
        ["q1", copy],
        ["q2", copy],
      ]),
      checklist: checklistOf(allTicked()),
      ...over,
    };
  }

  it("matches violations by the words of the constraint (item 8)", () => {
    expect(violationFlagged("min_pay", ["Salary below the minimum"])).toBe(
      true,
    );
    expect(violationFlagged("arrangement", ["Fully on-site"])).toBe(true);
    expect(violationFlagged("must_have:SQL", ["Needs sql"])).toBe(true);
    expect(violationFlagged("location", ["Pay too low"])).toBe(false);
  });

  it("orders the computed top-3 by score, then posting ID, and judges agreement", () => {
    const byPosting = new Map([
      ["p2", rankings([5])[0]!],
      ["p1", rankings([5])[0]!],
      ["p3", rankings([9])[0]!],
      ["p4", rankings([1])[0]!],
    ]);
    expect(computedTop3(byPosting)).toEqual(["p3", "p1", "p2"]);
    expect(agreement(["a", "b", "c"], ["a", "b", "c"])).toBe("agree");
    expect(agreement(["a", "b", "c"], ["c", "b", "a"])).toBe("partial");
    expect(agreement(["a", "b", "c"], ["a", "b", "d"])).toBe("disagree");
  });

  it("passes when everything holds and the team said yes", () => {
    const r = scoreRanking(input());
    expect(r.status).toBe("pass");
    expect(r.items).toContain(
      "q1 top-3 agree: computed p1, p2, p3; agreed p1, p2, p3",
    );
    expect(r.items).toContain(
      "q2 top-3 partial: computed p1, p2, p3; agreed p2, p1, p3",
    );
  });

  it("is manual until the team's final answer is ticked", () => {
    expect(scoreRanking(input({ checklist: new Map() })).status).toBe("manual");
  });

  it("fails on an unflagged violation, missing evidence or no agreed top-3", () => {
    const noFlag = { jobs, rankings: rankings([90, 80, 70, 10]) };
    expect(
      scoreRanking(
        input({
          copies: new Map([
            ["q1", noFlag],
            ["q2", noFlag],
          ]),
        }),
      ).items,
    ).toContain("q1 violation not flagged: p1 location");
    const bare = {
      jobs,
      rankings: rankings([90, 80, 70, 10], ["location"]).map((r) => ({
        ...r,
        judgements: judgements([]),
      })),
    };
    expect(
      scoreRanking(
        input({
          copies: new Map([
            ["q1", bare],
            ["q2", bare],
          ]),
        }),
      ).status,
    ).toBe("fail");
    const r = scoreRanking(input({ top3: [top3("q1", ["p1", "p2", "p3"])] }));
    expect(r.status).toBe("fail");
    expect(r.items).toContain("q2 no agreed top-3");
  });

  it("is incomplete without a questionnaire copy", () => {
    const r = scoreRanking(input({ copies: new Map([["q1", undefined]]) }));
    expect(r.status).toBe("incomplete");
    expect(r.items.slice(0, 2)).toEqual(["missing: q1.db", "missing: q2.db"]);
  });

  it("P17: shuffling postings and rankings changes no score", () => {
    check(
      fc.property(
        fc.shuffledSubarray(postings, { minLength: 4 }),
        fc.shuffledSubarray(rankings([90, 80, 70, 10], ["location"]), {
          minLength: 4,
        }),
        (p, r) => {
          const copy = { jobs, rankings: r };
          expect(
            scoreRanking(
              input({
                postings: p,
                copies: new Map([
                  ["q1", copy],
                  ["q2", copy],
                ]),
              }),
            ),
          ).toEqual(
            scoreRanking(
              input({
                copies: new Map([
                  [
                    "q1",
                    {
                      jobs,
                      rankings: rankings([90, 80, 70, 10], ["location"]),
                    },
                  ],
                  [
                    "q2",
                    {
                      jobs,
                      rankings: rankings([90, 80, 70, 10], ["location"]),
                    },
                  ],
                ]),
              }),
            ),
          );
        },
      ),
    );
  });
});

// ---------- P17 for SC1 and SC5; summary across runs ----------

describe("order independence and counts across runs", () => {
  it(
    "P17: shuffling decisions and submissions changes no SC1 or SC5 score",
    () => {
      const s = perfectScenario();
      const base = [
        filling(s).result,
        scoreDrafts(key, catalog, s.submissions, checklistOf(s.checklist)),
      ];
      check(
        fc.property(
          fc.shuffledSubarray(key.decisions, {
            minLength: key.decisions.length,
          }),
          fc.shuffledSubarray(s.submissions, {
            minLength: s.submissions.length,
          }),
          (decisions, submissions) => {
            const k = { decisions };
            const shuffled = { ...s, submissions };
            expect([
              filling(shuffled, { key: k }).result,
              scoreDrafts(k, catalog, submissions, checklistOf(s.checklist)),
            ]).toEqual(base);
          },
        ),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  const report = (run: number, statuses: CriterionResult["status"][]) => ({
    run,
    criteria: statuses.map((status, i) => ({
      id: `SC${i + 1}` as CriterionResult["id"],
      status,
      numbers: {},
      items: [],
      checklist: [],
    })),
  });

  it("counts complete runs only and gives the latest one's result (item 13)", () => {
    const pass7 = Array<CriterionResult["status"]>(7).fill("pass");
    const r1 = report(1, pass7);
    const r2 = report(2, ["fail", ...pass7.slice(1)]);
    const r3 = report(3, ["incomplete", ...pass7.slice(1)]);
    expect(isComplete(r3)).toBe(false);
    const s = summarize([r3, r2, r1]);
    expect(s[0]).toEqual({
      id: "SC1",
      completeRuns: 2,
      passed: 1,
      latestRun: 2,
      latestStatus: "fail",
    });
    expect(s[1]).toMatchObject({ passed: 2, latestStatus: "pass" });
    expect(summarize([])[0]).toEqual({
      id: "SC1",
      completeRuns: 0,
      passed: 0,
      latestRun: null,
      latestStatus: null,
    });
  });
});

// ---------- Report privacy (BR-RPT-3, U6-SEC-5) ----------

describe("report privacy (BR-RPT-3)", () => {
  it(
    "no planted value appears in any criterion result",
    () => {
      const plantArb = fc.stringMatching(/^Plnt[a-z]{6,10}$/);
      check(
        fc.property(
          plantArb,
          plantArb,
          fc.nat({ max: valueDecisions.length - 1 }),
          (plantA, plantB, i) => {
            const planted = applicants.map((a) => ({
              ...a,
              profile: {
                ...a.profile,
                contact: { ...a.profile.contact, city: plantA },
              },
            }));
            const d = valueDecisions[i]!;
            const s = withValue(perfectScenario(), d, plantB);
            for (const runs of s.runs.values())
              for (const f of runs[0]!.fields) f.outcome = "flagged";
            const copy: DataFolderCopy = {
              name: "a",
              tables: {
                run_fields: [{ label: plantA }],
                processed_messages: [{ outcome: plantB }],
              },
              logs: [{ file: "a.jobapp.log", lines: [plantA, plantB] }],
            };
            const results = [
              filling(s).result,
              scoreDrafts(key, catalog, s.submissions, new Map()),
              scorePrivacy([copy], planted, []),
              scoreLearning({
                applicant: planted[0]!,
                key,
                catalog,
                pairings: pairAll(s).get("a")!,
                checklist: new Map(),
                outcomes,
              }),
            ];
            const text = JSON.stringify(results).toLowerCase();
            expect(text).not.toContain(plantA.toLowerCase());
            expect(text).not.toContain(plantB.toLowerCase());
            expect(results[2]!.status).toBe("fail");
          },
        ),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});

describe("outcome lists (U6 change request 12, U3 domain-entities.md 8)", () => {
  it.each([
    ["ok", false, false, false],
    ["flagged", true, false, false],
    ["readback_mismatch", true, true, true],
    ["not_checked", true, false, false],
    ["failed", true, true, false],
    ["skipped", true, false, false],
  ] as const)("%s", (code, flagged, failed, mismatch) => {
    expect(isFlagged(code, OUTCOMES)).toBe(flagged);
    expect(isFailed(code, OUTCOMES)).toBe(failed);
    expect(isReadBackMismatch(code, OUTCOMES)).toBe(mismatch);
  });

  it("counts every code other than ok, and nothing else, as flagged", () => {
    expect(isFlagged(null, OUTCOMES)).toBe(false);
    expect(isFlagged("unknown", OUTCOMES)).toBe(false);
    expect([...OUTCOMES.flagged].sort()).toEqual([
      "failed",
      "flagged",
      "not_checked",
      "readback_mismatch",
      "skipped",
    ]);
  });
});
