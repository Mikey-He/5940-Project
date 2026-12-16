// Jobs and rankings in the database (C23, U5). Every function runs inside the caller's withWrite
// or withRead (U1 nfr-design-patterns.md 1.1); the Ranked entry is made through store/tracker.ts
// in the same transaction as the ranking (BR-SCR-3). Sources: U5 domain-entities.md 2, 13;
// business-rules.md BR-IDN-3, BR-SCR.
import {
  getBy,
  insert,
  jobsWithoutLink,
  rankingCount,
  rankingsOf,
  updateBy,
  type Db,
} from "../db.js";
import { identityKey } from "../core/linkKey.js";
import type { Judgements, RankingLite } from "../core/fit.js";
import { newId, toTimestamp, type Row } from "../core/schema.js";
import type { PostingFacts, Weights } from "../types.js";
import {
  applicationOfJob,
  createApplication,
  findApplication,
  keyOf,
  saveDetails,
} from "./tracker.js";

export type JobRow = Row<"jobs">;

export function getJob(db: Db, id: string): JobRow | undefined {
  return getBy(db, "jobs", "id", id);
}

/** BR-IDN-3: the same `link_key`, or without a link the same company and role. */
function findJob(
  db: Db,
  key: string | null,
  company: string,
  role: string,
): JobRow | undefined {
  if (key !== null) return getBy(db, "jobs", "link_key", key);
  const c = identityKey(company);
  const r = identityKey(role);
  return jobsWithoutLink(db).find(
    (j) => identityKey(j.company) === c && identityKey(j.role) === r,
  );
}

/** BR-IDN-3: reuses (updating company, role and posting text) or creates the job. */
export function saveJob(
  db: Db,
  input: { company: string; role: string; link?: string; postingText: string },
  now: Date,
): { jobId: string; created: boolean } {
  const key = keyOf(input.link);
  const found = findJob(db, key, input.company, input.role);
  const at = toTimestamp(now);
  if (found !== undefined) {
    updateBy(db, "jobs", "id", {
      ...found,
      company: input.company,
      role: input.role,
      link: input.link ?? found.link,
      posting_text: input.postingText,
      saved_at: at,
    });
    return { jobId: found.id, created: false };
  }
  const id = newId("job");
  insert(db, "jobs", {
    id,
    company: input.company,
    role: input.role,
    link: input.link ?? null,
    link_key: key,
    posting_text: input.postingText,
    saved_at: at,
  });
  return { jobId: id, created: true };
}

/**
 * DE 13: on a job's first ranking, links the same entry when it has no job, or makes a Ranked
 * application. An entry already linked to another job is left as it is. Returns what was done.
 */
export function rankedEntry(
  db: Db,
  job: JobRow,
  now: Date,
): "none" | "linked" | "created" {
  if (applicationOfJob(db, job.id) !== undefined) return "none";
  const same = findApplication(db, job.link_key, job.company, job.role);
  if (same !== undefined) {
    if (same.job_id !== null) return "none";
    saveDetails(db, { ...same, job_id: job.id }, now);
    return "linked";
  }
  createApplication(
    db,
    {
      company: job.company,
      role: job.role,
      link: job.link,
      jobId: job.id,
      status: "ranked",
    },
    now,
  );
  return "created";
}

/** BR-SCR-3: adds the ranking and, on the first, the Ranked entry; returns the ranking ID. */
export function addRanking(
  db: Db,
  job: JobRow,
  ranking: {
    score: number;
    dealBreakers: string[];
    unknowns: string[];
    facts: PostingFacts;
    judgements: Judgements;
    weights: Weights;
  },
  now: Date,
): string {
  const first = rankingCount(db, job.id) === 0;
  const id = newId("ranking");
  insert(db, "rankings", {
    id,
    job_id: job.id,
    score: ranking.score,
    deal_breakers: ranking.dealBreakers,
    unknowns: ranking.unknowns,
    facts: ranking.facts,
    judgements: ranking.judgements,
    weights: ranking.weights,
    ranked_at: toTimestamp(now),
  });
  if (first) rankedEntry(db, job, now);
  return id;
}

/** DE 13: every ranking of a job in the fit core's shape. */
export function rankingsOfJob(db: Db, jobId: string): RankingLite[] {
  return rankingsOf(db, jobId).map((r) => ({
    id: r.id,
    jobId: r.job_id,
    score: r.score,
    dealBreakers: r.deal_breakers,
    unknowns: r.unknowns,
    judgements: r.judgements,
    rankedAt: r.ranked_at,
  }));
}
