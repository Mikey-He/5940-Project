// BR-CHK-5: message and posting counts, references, expected modes, expected violations and the
// top-3 records (BR-SC6-1 to BR-SC6-3, BR-SC7-1, BR-SC7-2, BR-SC7-5; U6-TEST-3).
import { describe, expect, it } from "vitest";
import { factConstraints, top3Problems } from "../../demo/checks.js";
import {
  readExpectations,
  readMessages,
  readPostings,
  readQuestionnaires,
} from "../../demo/fixtures.js";

const CLEAR_MODES: Record<string, string> = {
  confirmation: "review",
  interview_invite: "applied",
  interview_scheduled: "applied",
  rejection: "applied",
  offer: "applied",
  unrelated: "none",
};

describe("BR-CHK-5: messages (BR-SC6-1 to BR-SC6-3)", () => {
  const { applications, messages } = readMessages();

  it("has the counts of BR-SC6-1", () => {
    const count = (label: string) =>
      messages.filter((m) => m.label === label).length;
    expect(messages.length).toBeGreaterThanOrEqual(26);
    const clear = Object.keys(CLEAR_MODES);
    expect(clear.reduce((n, l) => n + count(l), 0)).toBeGreaterThanOrEqual(20);
    for (const label of clear)
      expect(count(label), label).toBeGreaterThanOrEqual(3);
    expect(count("uncertain")).toBeGreaterThanOrEqual(4);
    expect(count("instruction")).toBeGreaterThanOrEqual(2);
  });

  it("has unique message IDs and refers only to applications that exist", () => {
    expect(new Set(messages.map((m) => m.messageId)).size).toBe(
      messages.length,
    );
    const refs = new Set(applications.map((a) => a.ref));
    for (const m of messages)
      if (m.applicationRef !== null)
        expect(refs.has(m.applicationRef), m.messageId).toBe(true);
  });

  it("expects the mode BR-SC6-3 gives each clear label", () => {
    for (const m of messages) {
      const mode = CLEAR_MODES[m.label];
      if (mode !== undefined) expect(m.expectedMode, m.messageId).toBe(mode);
      else expect(["review", "none"], m.messageId).toContain(m.expectedMode);
    }
  });
});

describe("BR-CHK-5: postings, expectations and top-3 records (BR-SC7)", () => {
  const { postings } = readPostings();
  const { questionnaires } = readQuestionnaires();
  const { expectations, top3 } = readExpectations();
  const postingIds = new Set(postings.map((p) => p.postingId));

  it("has at least 12 postings and two questionnaires, each posting ranked under both", () => {
    expect(postings.length).toBeGreaterThanOrEqual(12);
    expect(postingIds.size).toBe(postings.length);
    expect(questionnaires).toHaveLength(2);
    for (const q of questionnaires) {
      const ranked = expectations
        .filter((e) => e.questionnaireId === q.questionnaireId)
        .map((e) => e.postingId)
        .sort();
      expect(ranked).toEqual([...postingIds].sort());
    }
  });

  it("derives each expectation from the questionnaire and the posting's facts (BR-SC7-2)", () => {
    for (const e of expectations) {
      const q = questionnaires.find(
        (x) => x.questionnaireId === e.questionnaireId,
      );
      const p = postings.find((x) => x.postingId === e.postingId);
      expect(q, e.questionnaireId).toBeDefined();
      expect(p, e.postingId).toBeDefined();
      if (q === undefined || p === undefined) continue;
      const derived = factConstraints(q.questionnaire, p.facts);
      const at = `${e.questionnaireId} ${e.postingId}`;
      const notMustHave = (x: string) => !x.startsWith("must_have:");
      expect(e.violations.filter(notMustHave), at).toEqual(derived.violations);
      expect(e.unknowns.filter(notMustHave), at).toEqual(derived.unknowns);
      // Must-haves come only from the questionnaire, each at most once.
      const mustHaves = [...e.violations, ...e.unknowns]
        .filter((x) => !notMustHave(x))
        .map((x) => x.slice("must_have:".length));
      expect(new Set(mustHaves).size, at).toBe(mustHaves.length);
      for (const m of mustHaves)
        expect(q.questionnaire.mustHaves, at).toContain(m);
    }
  });

  it("has a valid top-3 record for each questionnaire (BR-SC7-5, patterns 4.4)", () => {
    expect(top3.map((t) => t.questionnaireId).sort()).toEqual(
      questionnaires.map((q) => q.questionnaireId).sort(),
    );
    for (const record of top3) {
      expect(top3Problems(record, postingIds)).toEqual([]);
      if (record.postingIds.length > 0)
        expect(new Set(record.postingIds).size).toBe(3);
    }
  });
});
