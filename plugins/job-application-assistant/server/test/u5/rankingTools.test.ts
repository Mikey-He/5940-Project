// U5 step 11: the ranking tools through U1's tool layer: save_job (BR-IDN-3), score_job (BR-SCR,
// BR-HC, BR-EVD, DE 11 to 13) and compare_jobs (BR-CMP, DE 13).
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { newId } from "../../src/core/schema.js";
import { u5Messages } from "../../src/tools/u5.js";
import { QUESTIONNAIRE_MISSING_MESSAGE } from "../../src/store/questionnaire.js";
import { countsOf, harness, QUESTIONNAIRE, type Harness } from "./harness.js";

let h: Harness;
beforeEach(() => {
  h = harness();
});
afterEach(() => h.end());

const POSTING =
  "Northwind is hiring a Data Analyst in New York, NY (hybrid). The salary range is $60,000 to " +
  "$85,000. You will write SQL and Python every day on our “healthcare data” platform. " +
  "We sponsor visas for this role. Each new hire gets a mentor.";
const LINK = "https://jobs.example.com/northwind/42";

async function saveJob(extra: Record<string, unknown> = {}): Promise<string> {
  const out = await h.call("save_job", {
    company: "Northwind",
    role: "Data Analyst",
    link: LINK,
    postingText: POSTING,
    ...extra,
  });
  expect(out.ok, JSON.stringify(out)).toBe(true);
  h.tick();
  return out.data.jobId as string;
}
async function questionnaire(over: Record<string, unknown> = {}) {
  expect(
    (await h.call("save_questionnaire", { ...QUESTIONNAIRE, ...over })).ok,
  ).toBe(true);
}
const scoreInput = (jobId: string, over: Record<string, unknown> = {}) => ({
  jobId,
  facts: {
    location: "New York, NY",
    arrangement: "hybrid",
    payMax: 85000,
    mustHaves: [
      {
        item: "Visa sponsorship",
        answer: "yes",
        quote: "We sponsor visas for this role.",
      },
    ],
  },
  skills: { score: 80, evidence: ["You will write SQL and Python every day"] },
  interest: { score: 70, evidence: ['"healthcare data" platform'] },
  niceToHaves: { score: 60, evidence: ["Each new hire gets a mentor."] },
  ...over,
});

describe("save_job (BR-IDN-3)", () => {
  it("creates a job, then reuses it for the same link key, updating its text", async () => {
    const id = await saveJob();
    expect(countsOf(h, "save_job")).toEqual({ created: 1 });
    const out = await h.call("save_job", {
      company: "Northwind Inc",
      role: "Data Analyst",
      link: "https://www.jobs.example.com/northwind/42/?ref=board",
      postingText: "Updated text.",
    });
    expect(out).toEqual({ ok: true, data: { jobId: id, created: false } });
    expect(h.rows("jobs")).toEqual([
      expect.objectContaining({
        id,
        company: "Northwind Inc",
        posting_text: "Updated text.",
        link_key: "jobs.example.com/northwind/42",
      }),
    ]);
    expect(countsOf(h, "save_job")).toEqual({ created: 0 });
  });

  it("matches a job without a link by company and role, and never with one that has a link", async () => {
    const a = await saveJob({ link: undefined });
    const out = await h.call("save_job", {
      company: "northwind",
      role: "DATA ANALYST",
      postingText: "Again.",
    });
    expect(out.data).toEqual({ jobId: a, created: false });
    expect(await saveJob()).not.toBe(a);
  });
});

describe("score_job (BR-SCR-1 to BR-SCR-4)", () => {
  it("checks in order: questionnaire, job, must-have list, evidence; nothing is saved on a refusal", async () => {
    const job = await saveJob();
    expect(await h.call("score_job", scoreInput(job))).toEqual({
      ok: false,
      code: "QUESTIONNAIRE_MISSING",
      message: QUESTIONNAIRE_MISSING_MESSAGE,
    });
    await questionnaire();
    expect(
      await h.call(
        "score_job",
        scoreInput(newId("job"), { skills: { score: 1, evidence: [] } }),
      ),
    ).toEqual({
      ok: false,
      code: "NOT_FOUND",
      message: u5Messages.noJob("jobId"),
    });
    const input = scoreInput(job);
    expect(
      await h.call("score_job", {
        ...input,
        facts: { ...input.facts, mustHaves: [] },
        skills: { score: 1, evidence: ["absent"] },
      }),
    ).toEqual({
      ok: false,
      code: "INVALID_INPUT",
      message: u5Messages.mustHaves,
    });
    expect(
      await h.call("score_job", {
        ...input,
        interest: { score: 70, evidence: ["healthcare data", "a free lunch"] },
      }),
    ).toEqual({
      ok: false,
      code: "EVIDENCE_MISSING",
      message: u5Messages.evidence("interest.evidence[1]"),
    });
    expect(
      await h.call("score_job", {
        ...input,
        facts: {
          ...input.facts,
          mustHaves: [{ item: "Visa sponsorship", answer: "no" }],
        },
      }),
    ).toMatchObject({ code: "EVIDENCE_MISSING" });
    expect(
      await h.call("score_job", {
        ...input,
        facts: { ...input.facts, location: "Austin, TX" },
      }),
    ).toEqual({
      ok: false,
      code: "EVIDENCE_MISSING",
      message: u5Messages.evidence("facts.location"),
    });
    expect(
      await h.call("score_job", {
        ...input,
        facts: {
          ...input.facts,
          mustHaves: [
            { item: "Visa sponsorship", answer: "unknown", quote: "x" },
          ],
        },
      }),
    ).toMatchObject({ code: "INVALID_INPUT" });
    expect(h.rows("rankings")).toEqual([]);
    expect(h.rows("applications")).toEqual([]);
  });

  it("scores with the effective weights, stores the ranking and makes the Ranked entry once", async () => {
    await questionnaire();
    const job = await saveJob();
    const out = await h.call("score_job", scoreInput(job));
    // 80 * 0.5 + 70 * 0.3 + 60 * 0.2 = 73
    expect(out).toEqual({
      ok: true,
      data: { score: 73, dealBreakers: [], unknowns: [] },
    });
    expect(h.rows("rankings")).toEqual([
      expect.objectContaining({
        job_id: job,
        score: 73,
        weights: QUESTIONNAIRE.weights,
        facts: scoreInput(job).facts,
      }),
    ]);
    expect(h.rows("applications")).toEqual([
      expect.objectContaining({
        job_id: job,
        status: "ranked",
        company: "Northwind",
        link_key: "jobs.example.com/northwind/42",
      }),
    ]);
    expect(h.rows("status_changes")).toEqual([
      expect.objectContaining({
        from_status: null,
        to_status: "ranked",
        actor: "student",
      }),
    ]);
    expect(countsOf(h, "score_job")).toEqual({ deal_breakers: 0, unknowns: 0 });
    h.tick();
    await h.call("score_job", scoreInput(job));
    expect(h.rows("rankings")).toHaveLength(2);
    expect(h.rows("applications")).toHaveLength(1);
  });

  it("links an application already in the tracker and keeps its status (BR-SCR-4)", async () => {
    await questionnaire();
    const app = (
      await h.call("log_application", {
        company: "Northwind",
        role: "Data Analyst",
        link: LINK,
      })
    ).data.applicationId as string;
    await h.call("confirm_submission", {
      applicationId: app,
      date: "2026-12-10",
    });
    const job = await saveJob();
    await h.call("score_job", scoreInput(job));
    expect(h.rows("applications")).toEqual([
      expect.objectContaining({ id: app, job_id: job, status: "submitted" }),
    ]);
  });

  it("makes no entry when the same entry is already linked to another job", async () => {
    await questionnaire();
    const j1 = await saveJob({ link: undefined });
    const app = (
      await h.call("log_application", {
        company: "Northwind",
        role: "Data Analyst",
        link: LINK,
        jobId: j1,
      })
    ).data.applicationId as string;
    const j2 = await saveJob();
    expect((await h.call("score_job", scoreInput(j2))).ok).toBe(true);
    expect(h.rows("applications")).toEqual([
      expect.objectContaining({ id: app, job_id: j1 }),
    ]);
  });

  it("caps a score with a deal-breaker at 35 and reports unknowns without changing the score", async () => {
    await questionnaire();
    const job = await saveJob();
    const input = scoreInput(job);
    const capped = await h.call("score_job", {
      ...input,
      facts: { ...input.facts, arrangement: "onsite", payMax: 65000 },
    });
    expect(capped.data).toEqual({
      score: 35,
      dealBreakers: [
        "arrangement: onsite",
        "pay: up to 65,000, below your minimum of 70,000",
      ],
      unknowns: [],
    });
    const unknown = await h.call("score_job", {
      ...input,
      facts: {
        location: null,
        arrangement: null,
        payMax: null,
        mustHaves: [{ item: "Visa sponsorship", answer: "unknown" }],
      },
    });
    expect(unknown.data).toEqual({
      score: 73,
      dealBreakers: [],
      unknowns: [
        "arrangement",
        "location",
        "pay",
        "must-have: Visa sponsorship",
      ],
    });
    expect(countsOf(h, "score_job")).toEqual({ deal_breakers: 0, unknowns: 4 });
  });

  it("allows no nice-to-have quote and shares its weight when the questionnaire has none", async () => {
    await questionnaire({ niceToHaves: [] });
    const job = await saveJob();
    const out = await h.call(
      "score_job",
      scoreInput(job, { niceToHaves: { score: 0, evidence: [] } }),
    );
    // 80 * 0.625 + 70 * 0.375 = 76.25
    expect(out.data.score).toBe(76);
    expect(h.rows("rankings")[0]?.weights).toMatchObject({
      skills: expect.closeTo(0.625, 12),
      interest: expect.closeTo(0.375, 12),
      niceToHaves: 0,
    });
  });
});

describe("compare_jobs (BR-CMP-1, BR-CMP-2, DE 13)", () => {
  it("orders by the latest score, then newest ranking, unranked last in the order given", async () => {
    await questionnaire();
    const a = await saveJob({ link: "https://jobs.example.com/a" });
    const b = await saveJob({ link: "https://jobs.example.com/b" });
    const c = await saveJob({ link: "https://jobs.example.com/c" });
    const d = await saveJob({ link: "https://jobs.example.com/d" });
    await h.call("score_job", scoreInput(a));
    h.tick();
    await h.call(
      "score_job",
      scoreInput(b, { skills: { score: 20, evidence: ["SQL"] } }),
    );
    h.tick();
    await h.call("score_job", scoreInput(b)); // b's latest is now 73, newer than a's
    const out = await h.call("compare_jobs", { jobIds: [d, a, c, b] });
    expect(out.data.jobs.map((r: { jobId: string }) => r.jobId)).toEqual([
      b,
      a,
      d,
      c,
    ]);
    expect(out.data.jobs[0]).toEqual({
      jobId: b,
      company: "Northwind",
      role: "Data Analyst",
      link: "https://jobs.example.com/b",
      score: 73,
      rankedAt: expect.any(String),
      dealBreakers: [],
      unknowns: [],
      reasons: {
        skills: { score: 80, quote: "You will write SQL and Python every day" },
        interest: { score: 70, quote: '"healthcare data" platform' },
        niceToHaves: { score: 60, quote: "Each new hire gets a mentor." },
      },
    });
    expect(out.data.jobs[2]).toMatchObject({
      jobId: d,
      score: null,
      reasons: null,
    });
    expect(countsOf(h, "compare_jobs")).toEqual({ returned: 4 });
  });

  it("refuses a repeated or unknown job", async () => {
    const a = await saveJob();
    expect(await h.call("compare_jobs", { jobIds: [a, a] })).toEqual({
      ok: false,
      code: "INVALID_INPUT",
      message: u5Messages.repeatedJob,
    });
    expect(await h.call("compare_jobs", { jobIds: [a, newId("job")] })).toEqual(
      { ok: false, code: "NOT_FOUND", message: u5Messages.noJob("jobIds[1]") },
    );
  });
});
