// SC7 Ranking (BR-SC7-3 to BR-SC7-9; business-logic-model.md sections 4.8 and 4.10 item 8).
import type { Row } from "../../src/core/schema.js";
import type {
  Posting,
  PostingExpectation,
  QuestionnaireId,
  Top3Record,
} from "../schemas.js";
import {
  tickState,
  type Checklist,
  type NeededItem,
  type Result,
} from "./types.js";

export const FINAL_ITEM: NeededItem = {
  id: "SC7:final",
  text: "The team's final answer on the ranking: ticked means yes, the computed and agreed top-3 lists were reviewed and accepted for both questionnaires.",
};

export type JobRow = Pick<Row<"jobs">, "id" | "company" | "role">;
export type RankingRow = Pick<
  Row<"rankings">,
  "id" | "job_id" | "score" | "deal_breakers" | "judgements" | "ranked_at"
>;

/**
 * The words a deal-breaker must mention for an expected violation to count as flagged. Confirmed
 * by U5 Functional Design Q17 A (Mikey He, 2026-12-16): U5's deal-breakers (U5 domain-entities.md
 * 12) contain these words. Property P-U5-10 and test/u5/fixtures.test.ts check it.
 */
export function constraintWords(constraint: string): string[] {
  if (constraint === "location") return ["location"];
  if (constraint === "arrangement")
    return ["arrangement", "remote", "hybrid", "on-site", "onsite"];
  if (constraint === "min_pay") return ["pay", "salary"];
  return [constraint.slice("must_have:".length)];
}

export function violationFlagged(
  constraint: string,
  dealBreakers: readonly string[],
): boolean {
  const words = constraintWords(constraint).map((w) => w.toLowerCase());
  return dealBreakers.some((d) =>
    words.some((w) => d.toLowerCase().includes(w)),
  );
}

const key = (company: string, role: string) =>
  `${company.trim().toLowerCase()}|${role.trim().toLowerCase()}`;

/** For each posting, the latest ranking of the job with the same company and role. */
export function rankingsByPosting(
  postings: readonly Posting[],
  jobs: readonly JobRow[],
  rankings: readonly RankingRow[],
): Map<string, RankingRow> {
  const jobByKey = new Map<string, string[]>();
  for (const j of jobs)
    jobByKey.set(key(j.company, j.role), [
      ...(jobByKey.get(key(j.company, j.role)) ?? []),
      j.id,
    ]);
  const out = new Map<string, RankingRow>();
  for (const p of postings) {
    const ids = new Set(jobByKey.get(key(p.company, p.role)) ?? []);
    let latest: RankingRow | undefined;
    for (const r of rankings)
      if (
        ids.has(r.job_id) &&
        (latest === undefined ||
          r.ranked_at > latest.ranked_at ||
          (r.ranked_at === latest.ranked_at && r.id > latest.id))
      )
        latest = r;
    if (latest !== undefined) out.set(p.postingId, latest);
  }
  return out;
}

/** The computed top three by score, ties broken by posting ID. */
export function computedTop3(
  byPosting: ReadonlyMap<string, RankingRow>,
): string[] {
  return [...byPosting.entries()]
    .sort(
      ([a, ra], [b, rb]) => rb.score - ra.score || (a < b ? -1 : a > b ? 1 : 0),
    )
    .slice(0, 3)
    .map(([id]) => id);
}

export type Agreement = "agree" | "partial" | "disagree";

export function agreement(
  computed: readonly string[],
  agreed: readonly string[],
): Agreement {
  if (computed.length !== 3 || agreed.length !== 3) return "disagree";
  if (computed.every((id, i) => agreed[i] === id)) return "agree";
  const a = new Set(agreed);
  return computed.every((id) => a.has(id)) ? "partial" : "disagree";
}

export type QuestionnaireCopy = {
  jobs: readonly JobRow[];
  rankings: readonly RankingRow[];
};

export type RankingInput = {
  postings: readonly Posting[];
  expectations: readonly PostingExpectation[];
  top3: readonly Top3Record[];
  copies: ReadonlyMap<QuestionnaireId, QuestionnaireCopy | undefined>;
  checklist: Checklist;
};

const QUESTIONNAIRES: readonly QuestionnaireId[] = ["q1", "q2"];

/** SC7: violations flagged, evidence on every judgement, agreed top-3 lists and the team's yes. */
export function scoreRanking(input: RankingInput): Result {
  const items: string[] = [];
  const missing: string[] = [];
  const numbers: Record<string, number> = {};
  let ok = true;
  for (const q of QUESTIONNAIRES) {
    const copy = input.copies.get(q);
    if (copy === undefined) {
      missing.push(`missing: ${q}.db`);
      continue;
    }
    const byPosting = rankingsByPosting(
      input.postings,
      copy.jobs,
      copy.rankings,
    );
    let unflagged = 0;
    let noEvidence = 0;
    let unranked = 0;
    for (const p of [...input.postings].sort((a, b) =>
      a.postingId.localeCompare(b.postingId),
    )) {
      const r = byPosting.get(p.postingId);
      if (r === undefined) {
        unranked++;
        items.push(`${q} not ranked: ${p.postingId}`);
        continue;
      }
      const expected = input.expectations.find(
        (e) => e.questionnaireId === q && e.postingId === p.postingId,
      );
      for (const v of expected?.violations ?? [])
        if (!violationFlagged(v, r.deal_breakers)) {
          unflagged++;
          items.push(
            `${q} violation not flagged: ${p.postingId} ${v.startsWith("must_have:") ? "must_have" : v}`,
          );
        }
      for (const [name, j] of Object.entries(r.judgements))
        if (j.evidence.length === 0) {
          noEvidence++;
          items.push(`${q} no evidence: ${p.postingId} ${name}`);
        }
    }
    const record = input.top3.find((t) => t.questionnaireId === q);
    const computed = computedTop3(byPosting);
    numbers[`${q}Ranked`] = byPosting.size;
    numbers[`${q}Unranked`] = unranked;
    numbers[`${q}ViolationsUnflagged`] = unflagged;
    numbers[`${q}JudgementsWithoutEvidence`] = noEvidence;
    if (
      record === undefined ||
      record.status !== "agreed" ||
      record.postingIds.length !== 3
    ) {
      items.push(`${q} no agreed top-3`);
      ok = false;
    } else {
      const a = agreement(computed, record.postingIds);
      numbers[`${q}Agreement`] = a === "agree" ? 2 : a === "partial" ? 1 : 0;
      items.push(
        `${q} top-3 ${a}: computed ${computed.join(", ")}; agreed ${record.postingIds.join(", ")}`,
      );
    }
    if (unflagged > 0 || noEvidence > 0 || unranked > 0) ok = false;
  }
  const final = input.checklist.get(FINAL_ITEM.id);
  const state = tickState(final);
  if (!state.ticked) items.push(`team's final answer open (${state.reason})`);
  const status =
    missing.length > 0
      ? "incomplete"
      : !ok
        ? "fail"
        : state.ticked
          ? "pass"
          : "manual";
  return {
    id: "SC7",
    status,
    numbers,
    items: [...missing, ...items],
    checklist: [final ?? { ...FINAL_ITEM, checked: false, by: null, at: null }],
    needed: [FINAL_ITEM],
  };
}
