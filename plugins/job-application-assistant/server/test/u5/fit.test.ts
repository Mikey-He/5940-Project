// U5 fit core (step 8): evidence (DE 10, BR-EVD), hard constraints and wording (DE 9, DE 12,
// BR-HC), weights and score (DE 11), comparison (DE 13). Properties P-U5-9, P-U5-10, P-U5-11 and
// P-U5-14.
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { violationFlagged } from "../../demo/score/ranking.js";
import {
  comparisonRows,
  DEAL_BREAKER_CAP,
  effectiveWeights,
  evidenceKey,
  evidenceProblem,
  fit,
  hardConstraints,
  latestRankings,
  mustHaveListMatches,
  quoteFound,
  scoreOf,
  thousands,
  type FitQuestionnaire,
  type Judgements,
  type RankingLite,
} from "../../src/core/fit.js";
import { identityKey } from "../../src/core/linkKey.js";
import type {
  Arrangement,
  MustHaveFact,
  PostingFacts,
} from "../../src/types.js";
import { check } from "../pbt.js";
import { messyTextArb, textVariantArb } from "./arbitraries.js";

const Q: FitQuestionnaire = {
  arrangements: ["remote", "hybrid"],
  locations: ["New York, NY", "Boston, MA"],
  minPay: 60_000,
  mustHaves: ["Visa sponsorship", "Mentorship"],
  niceToHaves: ["Healthcare data"],
  weights: { skills: 0.5, interest: 0.3, niceToHaves: 0.2 },
};
const facts = (over: Partial<PostingFacts> = {}): PostingFacts => ({
  location: "New York, NY",
  arrangement: "hybrid",
  payMax: 80_000,
  mustHaves: [
    { item: "Visa sponsorship", answer: "yes", quote: "We sponsor visas" },
    { item: "Mentorship", answer: "yes", quote: "a mentor" },
  ],
  ...over,
});
const J = (s: number, i: number, n: number, ev = ["SQL"]): Judgements => ({
  skills: { score: s, evidence: ev },
  interest: { score: i, evidence: ev },
  niceToHaves: { score: n, evidence: ev },
});

describe("hard constraints and their wording (BR-HC, DE 12)", () => {
  it("passes a posting that meets everything", () => {
    expect(hardConstraints(Q, facts())).toEqual({
      dealBreakers: [],
      unknowns: [],
    });
  });

  it("words each deal-breaker as DE 12, in the order arrangement, location, pay, must-haves", () => {
    expect(
      hardConstraints(
        Q,
        facts({
          arrangement: "onsite",
          location: "Austin, TX",
          payMax: 55_000,
          mustHaves: [
            { item: "Mentorship", answer: "no", quote: "no mentor" },
            { item: "Visa sponsorship", answer: "no", quote: "no visas" },
          ],
        }),
      ).dealBreakers,
    ).toEqual([
      "arrangement: onsite",
      "location: Austin, TX",
      "pay: up to 55,000, below your minimum of 60,000",
      "must-have: Visa sponsorship (the posting says no)",
      "must-have: Mentorship (the posting says no)",
    ]);
  });

  it("words each unknown as DE 12", () => {
    expect(
      hardConstraints(
        Q,
        facts({
          arrangement: null,
          location: null,
          payMax: null,
          mustHaves: [
            { item: "Visa sponsorship", answer: "unknown" },
            { item: "Mentorship", answer: "yes", quote: "q" },
          ],
        }),
      ).unknowns,
    ).toEqual([
      "arrangement",
      "location",
      "pay",
      "must-have: Visa sponsorship",
    ]);
  });

  it("checks location only off remote and with listed locations, part by part, ignoring case and punctuation", () => {
    expect(
      hardConstraints(
        Q,
        facts({ arrangement: "remote", location: "Austin, TX" }),
      ).dealBreakers,
    ).toEqual([]);
    expect(
      hardConstraints(Q, facts({ arrangement: "remote", location: null }))
        .unknowns,
    ).toEqual([]);
    expect(
      hardConstraints(
        { ...Q, locations: [] },
        facts({ location: "Austin, TX" }),
      ).dealBreakers,
    ).toEqual([]);
    expect(
      hardConstraints(Q, facts({ location: "new york ny" })).dealBreakers,
    ).toEqual([]);
    expect(
      hardConstraints(Q, facts({ location: "Austin, TX or Boston, MA" }))
        .dealBreakers,
    ).toEqual([]);
    // Q13 A's known limit: a different spelling is not matched.
    expect(hardConstraints(Q, facts({ location: "NYC" })).dealBreakers).toEqual(
      ["location: NYC"],
    );
  });

  it("checks pay only with a minimum; equal pay passes", () => {
    expect(
      hardConstraints({ ...Q, minPay: null }, facts({ payMax: null })).unknowns,
    ).toEqual([]);
    expect(hardConstraints(Q, facts({ payMax: 60_000 })).dealBreakers).toEqual(
      [],
    );
  });

  it("formats numbers with thousands separators", () => {
    expect(thousands(0)).toBe("0");
    expect(thousands(999)).toBe("999");
    expect(thousands(1000)).toBe("1,000");
    expect(thousands(10_000_000)).toBe("10,000,000");
  });

  it("keeps every text within the 300-character bound with a 200-character item", () => {
    const item = "x".repeat(200);
    const r = hardConstraints(
      { ...Q, mustHaves: [item], minPay: 10_000_000 },
      facts({
        payMax: 0,
        location: "y".repeat(200),
        arrangement: "onsite",
        mustHaves: [{ item, answer: "no", quote: "q" }],
      }),
    );
    for (const t of [...r.dealBreakers, ...r.unknowns])
      expect(t.length).toBeLessThanOrEqual(300);
  });
});

describe("must-have list (BR-HC-4)", () => {
  const m = (item: string): MustHaveFact => ({ item, answer: "unknown" });
  it("names each questionnaire must-have exactly once, in any order", () => {
    expect(
      mustHaveListMatches(Q, [m("Mentorship"), m("Visa sponsorship")]),
    ).toBe(true);
    expect(mustHaveListMatches(Q, [m("Mentorship")])).toBe(false);
    expect(
      mustHaveListMatches(Q, [
        m("Mentorship"),
        m("Visa sponsorship"),
        m("Other"),
      ]),
    ).toBe(false);
    expect(mustHaveListMatches(Q, [m("Mentorship"), m("Mentorship")])).toBe(
      false,
    );
    expect(mustHaveListMatches({ mustHaves: [] }, [])).toBe(true);
  });
});

const GRAPHEMES = new Intl.Segmenter("en", { granularity: "grapheme" });

describe("evidence (DE 10, BR-EVD)", () => {
  const POSTING =
    "We sponsor visas for strong candidates.\nEach hire gets a mentor. Based in New York, NY or Boston, MA. Strong “SQL” skills.";
  const ok = (over: Partial<Judgements> = {}) => ({
    ...J(70, 60, 50),
    ...over,
  });

  it("finds quotes ignoring case, spacing and quote marks", () => {
    const key = evidenceKey(POSTING);
    expect(quoteFound(key, "we  SPONSOR visas")).toBe(true);
    expect(quoteFound(key, '"SQL" skills')).toBe(true);
    expect(quoteFound(key, "mentor.  Based")).toBe(true);
    expect(quoteFound(key, "We sponsor all visas")).toBe(false);
    expect(quoteFound(key, "  “  ")).toBe(false);
  });

  it("is null when every quote and the location are found", () => {
    expect(
      evidenceProblem(
        POSTING,
        Q,
        facts({ location: "New York, NY or Boston, MA" }),
        ok(),
      ),
    ).toBeNull();
  });

  it("names the place of the first problem, never the quote", () => {
    const f = facts();
    expect(
      evidenceProblem(
        POSTING,
        Q,
        f,
        ok({ skills: { score: 1, evidence: [] } }),
      ),
    ).toBe("skills.evidence");
    expect(
      evidenceProblem(
        POSTING,
        Q,
        f,
        ok({ interest: { score: 1, evidence: ["SQL", "Rust"] } }),
      ),
    ).toBe("interest.evidence[1]");
    expect(
      evidenceProblem(
        POSTING,
        Q,
        f,
        ok({ niceToHaves: { score: 1, evidence: [] } }),
      ),
    ).toBe("niceToHaves.evidence");
    expect(
      evidenceProblem(
        POSTING,
        Q,
        facts({ mustHaves: [{ item: "Visa sponsorship", answer: "no" }] }),
        ok(),
      ),
    ).toBe("facts.mustHaves[0].quote");
    expect(
      evidenceProblem(
        POSTING,
        Q,
        facts({
          mustHaves: [
            { item: "Mentorship", answer: "unknown" },
            { item: "Visa sponsorship", answer: "yes", quote: "free lunch" },
          ],
        }),
        ok(),
      ),
    ).toBe("facts.mustHaves[1].quote");
    expect(
      evidenceProblem(POSTING, Q, facts({ location: "Austin, TX" }), ok()),
    ).toBe("facts.location");
    expect(
      evidenceProblem(
        POSTING,
        Q,
        facts({ location: "New York, NY or Austin, TX" }),
        ok(),
      ),
    ).toBe("facts.location");
  });

  it("needs no nice-to-have quote without nice-to-haves, and no location quote when remote", () => {
    const noNice = { niceToHaves: [] };
    expect(
      evidenceProblem(
        POSTING,
        noNice,
        facts(),
        ok({ niceToHaves: { score: 0, evidence: [] } }),
      ),
    ).toBeNull();
    expect(
      evidenceProblem(
        POSTING,
        Q,
        facts({ arrangement: "remote", location: "Anywhere" }),
        ok(),
      ),
    ).toBeNull();
  });

  it("P-U5-11: any part of the posting is found after case, spacing, quote marks or NFKC change; an absent word is not", () => {
    check(
      fc.property(
        fc.tuple(messyTextArb, fc.nat(), fc.nat()).chain(([text, a, b]) => {
          // A passage is cut between whole characters (graphemes), as a person copies it.
          const chars = [...GRAPHEMES.segment(text)].map((g) => g.segment);
          const start = a % chars.length;
          const end = start + 1 + (b % (chars.length - start));
          return fc.tuple(
            fc.constant(text),
            textVariantArb(chars.slice(start, end).join("")),
            fc.boolean(),
          );
        }),
        ([text, part, quoted]) => {
          const quote = quoted ? `“${part}”` : part;
          const k = evidenceKey(text);
          if (evidenceKey(quote) !== "")
            expect(quoteFound(k, quote)).toBe(true);
          expect(quoteFound(k, `${quote} qzxqzxqzx`)).toBe(false);
        },
      ),
    );
  });
});

describe("weights and score (DE 11)", () => {
  it("shares out the nice-to-have weight when there are none", () => {
    expect(effectiveWeights(Q)).toEqual(Q.weights);
    expect(
      effectiveWeights({
        niceToHaves: [],
        weights: { skills: 0.6, interest: 0.2, niceToHaves: 0.2 },
      }),
    ).toMatchObject({
      skills: expect.closeTo(0.75, 12),
      interest: expect.closeTo(0.25, 12),
      niceToHaves: 0,
    });
    expect(
      effectiveWeights({
        niceToHaves: [],
        weights: { skills: 0, interest: 0, niceToHaves: 1 },
      }),
    ).toEqual({
      skills: 0.5,
      interest: 0.5,
      niceToHaves: 0,
    });
  });

  it("rounds halves up and caps at 35 with a deal-breaker", () => {
    expect(
      scoreOf(
        { skills: 0.5, interest: 0.5, niceToHaves: 0 },
        J(72, 73, 0),
        false,
      ),
    ).toBe(73);
    expect(
      scoreOf(
        { skills: 0.1, interest: 0.2, niceToHaves: 0.7 },
        J(75, 75, 70),
        false,
      ),
    ).toBe(72);
    expect(
      scoreOf(
        { skills: 0.5, interest: 0.5, niceToHaves: 0 },
        J(90, 90, 0),
        true,
      ),
    ).toBe(DEAL_BREAKER_CAP);
    expect(
      scoreOf(
        { skills: 0.5, interest: 0.5, niceToHaves: 0 },
        J(20, 20, 0),
        true,
      ),
    ).toBe(20);
  });

  it("returns the score, constraints and effective weights together", () => {
    const r = fit(Q, facts({ arrangement: "onsite" }), J(80, 80, 80));
    expect(r).toEqual({
      score: 35,
      dealBreakers: ["arrangement: onsite"],
      unknowns: [],
      weights: Q.weights,
    });
  });

  const weightsArb = fc
    .tuple(fc.nat(100), fc.nat(100))
    .filter(([a, b]) => a + b <= 100)
    .map(([a, b]) => ({
      skills: a / 100,
      interest: b / 100,
      niceToHaves: (100 - a - b) / 100,
    }));
  const judgementsArb = fc
    .tuple(fc.nat(100), fc.nat(100), fc.nat(100))
    .map(([s, i, n]) => J(s, i, n));

  it("P-U5-9: always 0-100, at most 35 with a deal-breaker, monotone in each judgement", () => {
    check(
      fc.property(
        weightsArb,
        judgementsArb,
        fc.boolean(),
        fc.constantFrom(
          "skills" as const,
          "interest" as const,
          "niceToHaves" as const,
        ),
        fc.nat(100),
        (w, j, db, which, rise) => {
          const s = scoreOf(w, j, db);
          expect(s).toBeGreaterThanOrEqual(0);
          expect(s).toBeLessThanOrEqual(db ? 35 : 100);
          const higher = {
            ...j,
            [which]: {
              ...j[which],
              score: Math.min(100, j[which].score + rise),
            },
          };
          expect(scoreOf(w, higher, db)).toBeGreaterThanOrEqual(s);
        },
      ),
    );
  });

  it("P-U5-9: adding unknowns never changes the score", () => {
    check(
      fc.property(judgementsArb, (j) => {
        const known = fit(Q, facts(), j);
        const unknown = fit(
          Q,
          facts({
            arrangement: null,
            location: null,
            payMax: null,
            mustHaves: [
              { item: "Visa sponsorship", answer: "unknown" },
              { item: "Mentorship", answer: "unknown" },
            ],
          }),
          j,
        );
        expect(unknown.unknowns.length).toBeGreaterThan(0);
        expect(unknown.score).toBe(known.score);
      }),
    );
  });
});

describe("P-U5-10: hard constraints equal a reference derivation, and U6's scorer finds each", () => {
  const arrangementArb = fc.constantFrom<Arrangement>(
    "remote",
    "hybrid",
    "onsite",
  );
  const places = ["New York, NY", "Boston, MA", "Austin, TX", "Remote (US)"];
  const items = ["Visa sponsorship", "Mentorship", "Health insurance"];
  const qArb = fc.record({
    arrangements: fc.uniqueArray(arrangementArb, {
      minLength: 1,
      maxLength: 3,
    }),
    locations: fc.subarray(places),
    minPay: fc.option(fc.integer({ min: 0, max: 200_000 }), { nil: null }),
    mustHaves: fc.subarray(items),
    niceToHaves: fc.constant([] as string[]),
    weights: fc.constant({ skills: 0.5, interest: 0.5, niceToHaves: 0 }),
  });
  const factsArb = (mustHaves: string[]) =>
    fc.record({
      location: fc.option(
        fc.subarray(places, { minLength: 1 }).map((p) => p.join(" or ")),
        { nil: null },
      ),
      arrangement: fc.option(arrangementArb, { nil: null }),
      payMax: fc.option(fc.integer({ min: 0, max: 200_000 }), { nil: null }),
      mustHaves: fc.tuple(
        ...mustHaves.map((item) =>
          fc.constantFrom<MustHaveFact>(
            { item, answer: "yes", quote: "q" },
            { item, answer: "no", quote: "q" },
            { item, answer: "unknown" },
          ),
        ),
      ),
    });

  /** U6 domain-entities.md 7 (constraint names), with U5's location rule (BR-HC-2). */
  function reference(q: FitQuestionnaire, f: PostingFacts) {
    const violations: string[] = [];
    const unknowns: string[] = [];
    if (f.arrangement === null) unknowns.push("arrangement");
    else if (!q.arrangements.includes(f.arrangement))
      violations.push("arrangement");
    if (f.arrangement !== "remote" && q.locations.length > 0) {
      if (f.location === null) unknowns.push("location");
      else if (
        !f.location
          .split(" or ")
          .some((p) => q.locations.map(identityKey).includes(identityKey(p)))
      )
        violations.push("location");
    }
    if (q.minPay !== null) {
      if (f.payMax === null) unknowns.push("min_pay");
      else if (f.payMax < q.minPay) violations.push("min_pay");
    }
    for (const item of q.mustHaves) {
      const m = f.mustHaves.find((x) => x.item === item);
      if (m?.answer === "no") violations.push(`must_have:${item}`);
      if (m?.answer === "unknown") unknowns.push(`must_have:${item}`);
    }
    return { violations, unknowns };
  }

  it("matches the reference and every deal-breaker carries the word SC7 looks for", () => {
    check(
      fc.property(
        qArb.chain((q) => fc.tuple(fc.constant(q), factsArb(q.mustHaves))),
        ([q, f]) => {
          const r = hardConstraints(q, f);
          const ref = reference(q, f);
          expect(r.dealBreakers).toHaveLength(ref.violations.length);
          expect(r.unknowns).toHaveLength(ref.unknowns.length);
          for (const v of ref.violations)
            expect(violationFlagged(v, r.dealBreakers)).toBe(true);
          // Each deal-breaker flags exactly its own constraint among the kinds present.
          ref.violations.forEach((v, i) => {
            expect(violationFlagged(v, [r.dealBreakers[i]!])).toBe(true);
          });
        },
      ),
    );
  });
});

describe("comparison (DE 13, BR-CMP)", () => {
  const job = (id: string) => ({
    id,
    company: `C${id}`,
    role: "R",
    link: null,
  });
  const ranking = (
    id: string,
    jobId: string,
    score: number,
    rankedAt: string,
  ): RankingLite => ({
    id,
    jobId,
    score,
    dealBreakers: score < 36 ? ["arrangement: onsite"] : [],
    unknowns: [],
    judgements: {
      skills: { score: 70, evidence: ["SQL", "Python"] },
      interest: { score: 60, evidence: ["Health"] },
      niceToHaves: { score: 0, evidence: [] },
    },
    rankedAt,
  });

  it("takes each job's latest ranking, ties by the larger ID", () => {
    const latest = latestRankings([
      ranking("r1", "j1", 50, "2026-12-01T00:00:00Z"),
      ranking("r3", "j1", 70, "2026-12-02T00:00:00Z"),
      ranking("r2", "j1", 60, "2026-12-02T00:00:00Z"),
    ]);
    expect(latest.get("j1")?.id).toBe("r3");
  });

  it("orders ranked jobs by score, newest ranking, job ID; unranked jobs last in the order given", () => {
    const latest = latestRankings([
      ranking("r1", "j1", 70, "2026-12-01T00:00:00Z"),
      ranking("r2", "j2", 80, "2026-12-01T00:00:00Z"),
      ranking("r3", "j3", 70, "2026-12-03T00:00:00Z"),
      ranking("r4", "j4", 70, "2026-12-03T00:00:00Z"),
    ]);
    const rows = comparisonRows(
      ["j9", "j1", "j4", "j8", "j2", "j3"].map(job),
      latest,
    );
    expect(rows.map((r) => r.jobId)).toEqual([
      "j2",
      "j3",
      "j4",
      "j1",
      "j9",
      "j8",
    ]);
    expect(rows[0]!.reasons).toEqual({
      skills: { score: 70, quote: "SQL" },
      interest: { score: 60, quote: "Health" },
      niceToHaves: { score: 0, quote: null },
    });
    expect(rows[4]).toEqual({
      jobId: "j9",
      company: "Cj9",
      role: "R",
      link: null,
      score: null,
      rankedAt: null,
      dealBreakers: [],
      unknowns: [],
      reasons: null,
    });
  });

  it("P-U5-14: scores never increase down the list; unranked jobs come last", () => {
    check(
      fc.property(
        fc.array(
          fc.record({
            score: fc.option(fc.nat(100), { nil: null }),
            day: fc.integer({ min: 1, max: 9 }),
          }),
          {
            maxLength: 20,
          },
        ),
        (spec) => {
          const jobs = spec.map((_, i) => job(`j${i}`));
          const rankings = spec.flatMap((s, i) =>
            s.score === null
              ? []
              : [
                  ranking(
                    `r${i}`,
                    `j${i}`,
                    s.score,
                    `2026-12-0${s.day}T00:00:00Z`,
                  ),
                ],
          );
          const rows = comparisonRows(jobs, latestRankings(rankings));
          expect(rows).toHaveLength(jobs.length);
          const firstUnranked = rows.findIndex((r) => r.score === null);
          if (firstUnranked >= 0)
            expect(
              rows.slice(firstUnranked).every((r) => r.score === null),
            ).toBe(true);
          const scores = rows
            .filter((r) => r.score !== null)
            .map((r) => r.score!);
          scores.forEach(
            (s, i) => i > 0 && expect(s).toBeLessThanOrEqual(scores[i - 1]!),
          );
        },
      ),
    );
  });
});
