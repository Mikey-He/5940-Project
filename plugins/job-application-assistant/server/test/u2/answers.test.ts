import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  MAX_SUGGESTIONS,
  STOP_WORDS,
  checkAnswer,
  companyKey,
  contentWords,
  isOld,
  rankAnswers,
  sameAnswer,
  scopeColumns,
  scopeOf,
  sixMonthsBefore,
  type AnswerRow,
  type FindInput,
} from "../../src/core/answers.js";
import { newId } from "../../src/core/schema.js";
import { countWords } from "../../src/core/words.js";
import { check } from "../pbt.js";

const APP = newId("application");
const OTHER_APP = newId("application");

let n = 0;
function row(
  question: string,
  text: string,
  scope: Pick<AnswerRow, "scope_kind" | "scope_value">,
  savedAt = "2026-12-01T00:00:00Z",
): AnswerRow {
  n += 1;
  return {
    id: `ans_${String(n).padStart(8, "0")}-0000-4000-8000-000000000000`,
    question,
    text,
    ...scope,
    word_count: countWords(text),
    saved_at: savedAt,
  };
}
const general = { scope_kind: "general", scope_value: null } as const;
const company = (c: string) =>
  ({ scope_kind: "company", scope_value: c }) as const;
const application = (a: string) =>
  ({ scope_kind: "application", scope_value: a }) as const;
const NOW = new Date("2026-12-16T12:00:00Z");

describe("companyKey (domain-entities.md 4.2)", () => {
  it("drops company suffixes at the end, but never every word", () => {
    expect(companyKey("Acme, Inc.")).toBe("acme");
    expect(companyKey("ACME Corp")).toBe("acme");
    expect(companyKey("Northwind Analytics LLC")).toBe("northwind analytics");
    expect(companyKey("Société Générale")).toBe("societe generale");
    expect(companyKey("Widget Co Ltd")).toBe("widget");
    expect(companyKey("The Company")).toBe("the");
    expect(companyKey("Company")).toBe("company");
    expect(companyKey("Inc Holdings")).toBe("inc holdings");
  });

  it("P-U2-1: is idempotent", () => {
    const suffixy = fc
      .array(
        fc.constantFrom(
          "Acme",
          "co",
          "Inc.",
          "LLC",
          "Grüne",
          "company",
          "ltd",
          " ",
        ),
        { maxLength: 6 },
      )
      .map((w) => w.join(" "));
    check(
      fc.property(fc.oneof(fc.string({ unit: "grapheme" }), suffixy), (s) => {
        const once = companyKey(s);
        expect(companyKey(once)).toBe(once);
      }),
    );
  });
});

describe("contentWords (domain-entities.md 4.4)", () => {
  it("keeps the words that carry meaning", () => {
    expect([...contentWords("Why do you want to work at Acme?")]).toEqual([
      "want",
      "work",
      "acme",
    ]);
    expect([...contentWords("What is your greatest strength?")]).toEqual([
      "greatest",
      "strength",
    ]);
    expect(contentWords("Why? What? How?").size).toBe(0);
  });

  it("has a frozen stop-word list of the documented size", () => {
    expect(STOP_WORDS.size).toBe(53); // the list of domain-entities.md 4.4
    expect(Object.isFrozen(STOP_WORDS)).toBe(true);
  });
});

describe("isOld and sixMonthsBefore (domain-entities.md 7, Q16 A)", () => {
  it("moves back six calendar months and clamps the day", () => {
    const iso = (d: Date) => d.toISOString();
    expect(iso(sixMonthsBefore(new Date("2026-08-31T10:00:00Z")))).toBe(
      "2026-02-28T10:00:00.000Z",
    );
    expect(iso(sixMonthsBefore(new Date("2028-08-31T10:00:00Z")))).toBe(
      "2028-02-29T10:00:00.000Z",
    );
    expect(iso(sixMonthsBefore(new Date("2027-03-15T00:00:00Z")))).toBe(
      "2026-09-15T00:00:00.000Z",
    );
    expect(iso(sixMonthsBefore(new Date("2026-12-31T23:59:59Z")))).toBe(
      "2026-06-30T23:59:59.000Z",
    );
  });

  it("is old only when saved before that moment", () => {
    expect(isOld(new Date("2026-06-16T12:00:00Z"), NOW)).toBe(false);
    expect(isOld(new Date("2026-06-16T11:59:59Z"), NOW)).toBe(true);
    expect(isOld(new Date("2026-12-01T00:00:00Z"), NOW)).toBe(false);
  });

  it("P-U2-7: once old, an answer stays old at every later time", () => {
    const date = fc.date({
      min: new Date("2000-01-01"),
      max: new Date("2100-01-01"),
      noInvalidDate: true,
    });
    check(
      fc.property(
        date,
        date,
        fc.nat({ max: 4_000 * 86_400_000 }),
        (saved, now, later) => {
          if (isOld(saved, now)) {
            expect(isOld(saved, new Date(now.getTime() + later))).toBe(true);
          }
        },
      ),
    );
  });
});

describe("rankAnswers (BR-ANS-1 to BR-ANS-3, Q14 A, Q15 A)", () => {
  it("orders by scope, overlap, newer date and ID, and returns at most 5", () => {
    const rows = [
      row(
        "Why do you want to work here?",
        "General.",
        general,
        "2026-12-10T00:00:00Z",
      ),
      row(
        "Why do you want this job?",
        "Acme.",
        company("ACME Inc."),
        "2026-01-01T00:00:00Z",
      ),
      row("Why do you want to work at Acme?", "Application.", application(APP)),
      row(
        "Why do you want to work for us?",
        "Other company.",
        company("Northwind"),
      ),
      row(
        "Why do you want to work here?",
        "Other application.",
        application(OTHER_APP),
      ),
      row("Describe a challenge.", "No overlap.", general),
      row(
        "Why do you want to work here?",
        "Older general.",
        general,
        "2025-01-01T00:00:00Z",
      ),
    ];
    const result = rankAnswers(
      rows,
      {
        question: "Why do you want to work at Acme?",
        company: "Acme",
        applicationId: APP,
      },
      NOW,
    );
    expect(result.map((s) => s.text)).toEqual([
      "Application.",
      "Acme.",
      "General.",
      "Older general.",
    ]);
    expect(result.map((s) => s.overlap)).toEqual([3, 1, 2, 2]);
    expect(result[1]?.scope).toEqual({ kind: "company", company: "ACME Inc." });
    expect(result[1]?.old).toBe(true);
    expect(result[3]?.old).toBe(true);
    expect(result[2]?.old).toBe(false);
  });

  it("leaves out company and application answers when the request names neither", () => {
    const rows = [
      row("Why this role?", "Acme.", company("Acme")),
      row("Why this role?", "App.", application(APP)),
      row("Why this role?", "General.", general),
    ];
    expect(
      rankAnswers(rows, { question: "Why this role?" }, NOW).map((s) => s.text),
    ).toEqual(["General."]);
    expect(
      rankAnswers(rows, { question: "Why this role at Acme?" }, NOW).map(
        (s) => s.text,
      ),
    ).toEqual(["General."]);
  });

  it("leaves out answers longer than the word limit (US-4.1)", () => {
    const rows = [row("Tell us about yourself", "one two three four", general)];
    expect(
      rankAnswers(
        rows,
        { question: "Tell us about yourself", wordLimit: 3 },
        NOW,
      ),
    ).toEqual([]);
    expect(
      rankAnswers(
        rows,
        { question: "Tell us about yourself", wordLimit: 4 },
        NOW,
      ),
    ).toHaveLength(1);
  });

  it("P-U2-6: never another company or application, never over the limit, at most 5, sorted", () => {
    const questions = [
      "Why do you want to work here?",
      "Describe a project you led",
      "Why Acme?",
      "What motivates you at work?",
    ];
    const companies = ["Acme", "ACME Inc.", "Northwind", "Contoso LLC"];
    const apps = [APP, OTHER_APP];
    const rowArb = fc
      .record({
        question: fc.constantFrom(...questions),
        words: fc.integer({ min: 1, max: 30 }),
        scope: fc.oneof(
          fc.constant(general),
          fc.constantFrom(...companies).map(company),
          fc.constantFrom(...apps).map(application),
        ),
        saved: fc.date({
          min: new Date("2024-01-01"),
          max: new Date("2026-12-16"),
          noInvalidDate: true,
        }),
      })
      .map((r) =>
        row(
          r.question,
          Array(r.words).fill("w").join(" "),
          r.scope,
          r.saved.toISOString().replace(/\.\d{3}Z$/, "Z"),
        ),
      );
    const inputArb: fc.Arbitrary<FindInput> = fc.record(
      {
        question: fc.constantFrom(...questions),
        company: fc.constantFrom(...companies),
        applicationId: fc.constantFrom(...apps),
        wordLimit: fc.integer({ min: 1, max: 30 }),
      },
      { requiredKeys: ["question"] },
    );
    check(
      fc.property(
        fc.array(rowArb, { maxLength: 30 }),
        inputArb,
        (rows, input) => {
          const result = rankAnswers(rows, input, NOW);
          expect(result.length).toBeLessThanOrEqual(MAX_SUGGESTIONS);
          const rank = (s: (typeof result)[number]) =>
            s.scope.kind === "application"
              ? 1
              : s.scope.kind === "company"
                ? 2
                : 3;
          for (const s of result) {
            if (s.scope.kind === "application")
              expect(s.scope.applicationId).toBe(input.applicationId);
            if (s.scope.kind === "company") {
              expect(input.company).toBeDefined();
              expect(companyKey(s.scope.company)).toBe(
                companyKey(input.company ?? ""),
              );
            }
            if (input.wordLimit !== undefined)
              expect(s.wordCount).toBeLessThanOrEqual(input.wordLimit);
            expect(s.overlap).toBeGreaterThan(0);
          }
          for (let i = 1; i < result.length; i++) {
            const a = result[i - 1];
            const b = result[i];
            if (a === undefined || b === undefined) continue;
            const order =
              rank(a) - rank(b) ||
              b.overlap - a.overlap ||
              (a.savedAt < b.savedAt ? 1 : a.savedAt > b.savedAt ? -1 : 0) ||
              (a.id < b.id ? -1 : 1);
            expect(order).toBeLessThan(0);
          }
        },
      ),
    );
  });
});

describe("checkAnswer, scopes and sameAnswer", () => {
  it("counts words and compares with the limit (domain-entities.md 4.5)", () => {
    expect(checkAnswer("one two three")).toEqual({ wordCount: 3, fits: true });
    expect(checkAnswer("one two three", 3)).toEqual({
      wordCount: 3,
      wordLimit: 3,
      fits: true,
    });
    expect(checkAnswer("one two three", 2)).toEqual({
      wordCount: 3,
      wordLimit: 2,
      fits: false,
    });
  });

  it("converts scopes both ways", () => {
    for (const scope of [
      { kind: "general" },
      { kind: "company", company: "Acme" },
      { kind: "application", applicationId: APP },
    ] as const) {
      expect(scopeOf(scopeColumns(scope))).toEqual(scope);
    }
  });

  it("is the same answer only with the same normalized question, scope and exact text (Q18 A)", () => {
    const a = row("Why Acme?", "Because.", company("Acme"));
    expect(sameAnswer(a, { ...a, question: "  why ACME  " })).toBe(true);
    expect(sameAnswer(a, { ...a, text: "Because" })).toBe(false);
    expect(sameAnswer(a, { ...a, scope_value: "Acme Inc." })).toBe(false);
    expect(sameAnswer(a, { ...a, ...general })).toBe(false);
  });
});
