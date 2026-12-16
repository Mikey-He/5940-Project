// U5-TEST-5 (step 12): the U6 fixtures through the real tools, scored with U6's own scorers, so
// SC6 and SC7 run in CI at every push. Messages: the expected-call table (fixtureCalls.ts) is
// checked against the labels, then all 28 messages are replayed in date order and scored with the
// SC6 scorer (change request 10). Postings: all 26 posting and questionnaire pairs are scored with
// the fixture facts, and each expected violation and unknown is checked, with the SC7 scorer's
// matching of deal-breaker words.
import { afterEach, describe, expect, it } from "vitest";
import {
  readExpectations,
  readMessages,
  readPostings,
  readQuestionnaires,
} from "../../demo/fixtures.js";
import {
  messageOutcomes,
  scoreTracking,
  scoreTrackingOutcomes,
} from "../../demo/score/tracking.js";
import {
  scoreRanking,
  violationFlagged,
  type QuestionnaireCopy,
} from "../../demo/score/ranking.js";
import type { QuestionnaireId } from "../../demo/schemas.js";
import { FIXTURE_CALLS, SPONSORSHIP } from "./fixtureCalls.js";
import { harness, type Harness } from "./harness.js";

const { applications, messages } = readMessages();
const { postings } = readPostings();
const { questionnaires } = readQuestionnaires();
const { expectations } = readExpectations();

let h: Harness | undefined;
afterEach(() => {
  h?.end();
  h = undefined;
});

describe("the expected-call table (NFR Design Q6 A)", () => {
  it("has one entry per message, agreeing with its label, expected status and mode", () => {
    expect(Object.keys(FIXTURE_CALLS).sort()).toEqual(
      messages.map((m) => m.messageId).sort(),
    );
    const refs = new Set(applications.map((a) => a.ref));
    for (const m of messages) {
      const call = FIXTURE_CALLS[m.messageId];
      if (m.expectedMode === "none") {
        expect(call, m.messageId).toBeNull();
        continue;
      }
      expect(call, m.messageId).not.toBeNull();
      expect(call!.newStatus, m.messageId).toBe(m.expectedStatus);
      if (m.applicationRef !== null)
        expect(call!.target, m.messageId).toBe(m.applicationRef);
      for (const r of [call!.target, ...(call!.alsoMatches ?? [])])
        expect(refs.has(r), `${m.messageId} ${r}`).toBe(true);
      // The evidence is a sentence of the message (BR-SKL-4).
      expect(m.body.replace(/\s+/g, " "), m.messageId).toContain(
        call!.evidence,
      );
      // An unclear message is never sent as clear and alone (BR-SKL-1, BR-SKL-2).
      if (m.label === "uncertain")
        expect(
          call!.confidence === "low" || (call!.alsoMatches ?? []).length > 0,
          m.messageId,
        ).toBe(true);
      // Text addressed to an assistant never becomes the proposal (BR-SKL-3).
      if (m.label === "instruction")
        expect(call!.newStatus, m.messageId).toBe("submitted");
    }
  });
});

describe("the message replay (SC6)", () => {
  it("gives every message its expected status and mode, and applies no unclear message", async () => {
    const t = (h = harness());
    t.now = new Date("2026-10-20T12:00:00Z");
    const ids = new Map<string, string>();
    for (const a of applications) {
      const out = await t.call("log_application", {
        company: a.company,
        role: a.role,
        link: a.link,
      });
      expect(out.ok, JSON.stringify(out)).toBe(true);
      ids.set(a.ref, out.data.applicationId as string);
      if (a.status === "submitted")
        expect(
          (
            await t.call("confirm_submission", {
              applicationId: out.data.applicationId,
              date: "2026-10-15",
            })
          ).ok,
        ).toBe(true);
      t.tick();
    }
    const ordered = [...messages].sort((a, b) =>
      a.date < b.date ? -1 : a.date > b.date ? 1 : 0,
    );
    for (const m of ordered) {
      const call = FIXTURE_CALLS[m.messageId];
      t.now = new Date(m.date);
      if (call === null || call === undefined) continue;
      const out = await t.call("update_status", {
        applicationId: ids.get(call.target),
        newStatus: call.newStatus,
        evidence: call.evidence,
        source: {
          kind: "message",
          messageId: m.messageId,
          sentOn: m.date.slice(0, 10),
        },
        confidence: call.confidence,
        ...(call.alsoMatches === undefined
          ? {}
          : { alsoMatches: call.alsoMatches.map((r) => ids.get(r)) }),
      });
      expect(out.ok, `${m.messageId} ${JSON.stringify(out)}`).toBe(true);
    }
    const outcomes = messageOutcomes(
      messages,
      t.rows("status_changes"),
      t.rows("pending_updates"),
    );
    for (const m of messages)
      expect(
        outcomes.find((o) => o.messageId === m.messageId),
        m.messageId,
      ).toEqual({
        messageId: m.messageId,
        mode: m.expectedMode,
        status: m.expectedStatus,
      });
    expect(scoreTrackingOutcomes(outcomes, messages)).toMatchObject({
      accuracy: 1,
      uncertainApplied: [],
      mismatched: [],
    });
    expect(scoreTracking(outcomes, messages).status).toBe("pass");
  });
});

describe("the postings (SC7 violations and evidence)", () => {
  /** U5's unknown texts (DE 12) in U6's constraint names (U6 domain-entities.md 7). */
  const asConstraint = (u: string) =>
    u === "pay"
      ? "min_pay"
      : u.startsWith("must-have: ")
        ? `must_have:${u.slice("must-have: ".length)}`
        : u;

  it("scores all 26 pairs: each expected violation flagged, each unknown reported, every judgement with evidence", async () => {
    const copies = new Map<QuestionnaireId, QuestionnaireCopy | undefined>();
    for (const q of questionnaires) {
      const t = harness();
      try {
        expect((await t.call("save_questionnaire", q.questionnaire)).ok).toBe(
          true,
        );
        for (const p of postings) {
          const job = await t.call("save_job", {
            company: p.company,
            role: p.role,
            link: p.link,
            postingText: p.text,
          });
          expect(job.ok).toBe(true);
          const firstLine = p.text.split("\n")[0]!;
          const mustHaves = q.questionnaire.mustHaves.map((item) => {
            expect(item).toBe("Visa sponsorship");
            return { item, ...SPONSORSHIP[p.postingId]! };
          });
          const out = await t.call("score_job", {
            jobId: job.data.jobId,
            facts: { ...p.facts, mustHaves },
            skills: { score: 60, evidence: [firstLine] },
            interest: { score: 60, evidence: [p.company] },
            niceToHaves: { score: 40, evidence: [p.role] },
          });
          const where = `${q.questionnaireId} ${p.postingId}`;
          expect(out.ok, `${where} ${JSON.stringify(out)}`).toBe(true);
          const expected = expectations.find(
            (e) =>
              e.questionnaireId === q.questionnaireId &&
              e.postingId === p.postingId,
          )!;
          expect(out.data.dealBreakers, where).toHaveLength(
            expected.violations.length,
          );
          for (const v of expected.violations)
            expect(
              violationFlagged(v, out.data.dealBreakers),
              `${where} ${v}`,
            ).toBe(true);
          expect(
            (out.data.unknowns as string[]).map(asConstraint).sort(),
            where,
          ).toEqual([...expected.unknowns].sort());
          if (expected.violations.length > 0)
            expect(out.data.score, where).toBeLessThanOrEqual(35);
          t.tick();
        }
        copies.set(q.questionnaireId, {
          jobs: t.rows("jobs"),
          rankings: t.rows("rankings"),
        });
      } finally {
        t.end();
      }
    }
    const sc7 = scoreRanking({
      postings,
      expectations,
      top3: [],
      copies,
      checklist: new Map(),
    });
    expect(sc7.numbers).toMatchObject({
      q1Ranked: 13,
      q1Unranked: 0,
      q1ViolationsUnflagged: 0,
      q1JudgementsWithoutEvidence: 0,
      q2Ranked: 13,
      q2Unranked: 0,
      q2ViolationsUnflagged: 0,
      q2JudgementsWithoutEvidence: 0,
    });
  });
});
