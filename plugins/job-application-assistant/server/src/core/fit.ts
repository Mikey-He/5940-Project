// U5 fit core (C23): evidence (DE 10, BR-EVD), hard constraints and their wording (DE 9, DE 12,
// BR-HC), effective weights and the score (DE 11, BR-SCR-2), and the comparison (DE 13, BR-CMP).
// Pure: the questionnaire, facts, judgements and posting text are passed in.
import type {
  ComparisonRow,
  FitResult,
  Judgement,
  MustHaveFact,
  PostingFacts,
  Questionnaire,
  Weights,
} from "../types.js";
import { identityKey, normalizeText } from "./linkKey.js";

/** BR-HC-5: a score with any deal-breaker is at most this. */
export const DEAL_BREAKER_CAP = 35;

export type FitQuestionnaire = Pick<
  Questionnaire,
  | "arrangements"
  | "locations"
  | "minPay"
  | "mustHaves"
  | "niceToHaves"
  | "weights"
>;
export type Judgements = {
  skills: Judgement;
  interest: Judgement;
  niceToHaves: Judgement;
};

// ---------- Evidence (DE 10, BR-EVD) ----------

/** Quote marks removed by evidenceKey: straight, typographic, low and prime forms. */
const QUOTE_MARKS = /["'‘’‚‛“”„‟′″]/gu;

/** DE 10: normalized, without quote marks, single spaces, trimmed. */
export function evidenceKey(text: string): string {
  return normalizeText(text)
    .replace(QUOTE_MARKS, "")
    .replace(/\s+/gu, " ")
    .trim();
}

/** DE 10: a quote is found when its key is a non-empty part of the posting's key. */
export function quoteFound(postingKey: string, quote: string): boolean {
  const k = evidenceKey(quote);
  return k !== "" && postingKey.includes(k);
}

/** DE 9: several locations are joined with " or ". */
export const locationParts = (location: string): string[] =>
  location.split(" or ").filter((p) => p.trim() !== "");

/** BR-HC-4: the must-have list names each questionnaire must-have exactly once. */
export function mustHaveListMatches(
  q: Pick<Questionnaire, "mustHaves">,
  mustHaves: readonly MustHaveFact[],
): boolean {
  const given = new Set(mustHaves.map((m) => m.item));
  const wanted = new Set(q.mustHaves);
  return (
    given.size === mustHaves.length &&
    given.size === wanted.size &&
    [...wanted].every((i) => given.has(i))
  );
}

/**
 * BR-EVD-1 to BR-EVD-4: the place of the first missing or unfound quote, or null when every
 * quote is found. The place never holds the quote (BR-EVD-5, BR-TPV-3).
 */
export function evidenceProblem(
  postingText: string,
  q: Pick<Questionnaire, "niceToHaves">,
  facts: PostingFacts,
  judgements: Judgements,
): string | null {
  const posting = evidenceKey(postingText);
  for (const name of ["skills", "interest", "niceToHaves"] as const) {
    const evidence = judgements[name].evidence;
    const optional = name === "niceToHaves" && q.niceToHaves.length === 0;
    if (evidence.length === 0 && !optional) return `${name}.evidence`;
    const i = evidence.findIndex((e) => !quoteFound(posting, e));
    if (i >= 0) return `${name}.evidence[${i}]`;
  }
  for (const [i, m] of facts.mustHaves.entries()) {
    if (m.answer === "unknown") continue;
    if (m.quote === undefined || !quoteFound(posting, m.quote))
      return `facts.mustHaves[${i}].quote`;
  }
  if (facts.arrangement !== "remote" && facts.location !== null) {
    if (!locationParts(facts.location).every((p) => quoteFound(posting, p)))
      return "facts.location";
  }
  return null;
}

// ---------- Hard constraints (DE 9, DE 12, BR-HC) ----------

/** Whole numbers with thousands separators, independent of the computer's language setting. */
export const thousands = (n: number): string =>
  String(Math.trunc(n)).replace(/\B(?=(\d{3})+(?!\d))/g, ",");

/** BR-HC-1 to BR-HC-4 with the wording and order of DE 12. */
export function hardConstraints(
  q: FitQuestionnaire,
  facts: PostingFacts,
): Pick<FitResult, "dealBreakers" | "unknowns"> {
  const dealBreakers: string[] = [];
  const unknowns: string[] = [];
  if (facts.arrangement === null) unknowns.push("arrangement");
  else if (!q.arrangements.includes(facts.arrangement))
    dealBreakers.push(`arrangement: ${facts.arrangement}`);
  if (facts.arrangement !== "remote" && q.locations.length > 0) {
    if (facts.location === null) unknowns.push("location");
    else {
      const accepted = new Set(q.locations.map(identityKey));
      const ok = locationParts(facts.location).some((p) =>
        accepted.has(identityKey(p)),
      );
      if (!ok) dealBreakers.push(`location: ${facts.location}`);
    }
  }
  if (q.minPay !== null) {
    if (facts.payMax === null) unknowns.push("pay");
    else if (facts.payMax < q.minPay)
      dealBreakers.push(
        `pay: up to ${thousands(facts.payMax)}, below your minimum of ${thousands(q.minPay)}`,
      );
  }
  const byItem = new Map(facts.mustHaves.map((m) => [m.item, m]));
  for (const item of q.mustHaves) {
    const m = byItem.get(item);
    if (m?.answer === "no")
      dealBreakers.push(`must-have: ${item} (the posting says no)`);
    else if (m?.answer === "unknown") unknowns.push(`must-have: ${item}`);
  }
  return { dealBreakers, unknowns };
}

// ---------- Score (DE 11) ----------

/** DE 11: the weights used, with the nice-to-have weight shared out when there are none. */
export function effectiveWeights(
  q: Pick<Questionnaire, "niceToHaves" | "weights">,
): Weights {
  const { skills, interest, niceToHaves } = q.weights;
  if (q.niceToHaves.length > 0) return { skills, interest, niceToHaves };
  const sum = skills + interest;
  if (sum > 0)
    return { skills: skills / sum, interest: interest / sum, niceToHaves: 0 };
  return { skills: 0.5, interest: 0.5, niceToHaves: 0 };
}

/** DE 11: weighted sum, rounded half up (1e-9 tolerance), capped at 35 with a deal-breaker. */
export function scoreOf(
  weights: Weights,
  judgements: Judgements,
  hasDealBreaker: boolean,
): number {
  const raw =
    judgements.skills.score * weights.skills +
    judgements.interest.score * weights.interest +
    judgements.niceToHaves.score * weights.niceToHaves;
  const rounded = Math.min(100, Math.max(0, Math.floor(raw + 0.5 + 1e-9)));
  return hasDealBreaker ? Math.min(rounded, DEAL_BREAKER_CAP) : rounded;
}

/** The whole result of one score_job, with the effective weights stored in the ranking. */
export function fit(
  q: FitQuestionnaire,
  facts: PostingFacts,
  judgements: Judgements,
): FitResult & { weights: Weights } {
  const hc = hardConstraints(q, facts);
  const weights = effectiveWeights(q);
  return {
    score: scoreOf(weights, judgements, hc.dealBreakers.length > 0),
    ...hc,
    weights,
  };
}

// ---------- Comparison (DE 13) ----------

export type RankingLite = {
  id: string;
  jobId: string;
  score: number;
  dealBreakers: string[];
  unknowns: string[];
  judgements: Judgements;
  rankedAt: string;
};
export type JobLite = {
  id: string;
  company: string;
  role: string;
  link: string | null;
};

/** DE 13: the latest ranking of each job: latest rankedAt, ties by the larger ID. */
export function latestRankings(
  rankings: readonly RankingLite[],
): Map<string, RankingLite> {
  const out = new Map<string, RankingLite>();
  for (const r of rankings) {
    const cur = out.get(r.jobId);
    if (
      cur === undefined ||
      r.rankedAt > cur.rankedAt ||
      (r.rankedAt === cur.rankedAt && r.id > cur.id)
    )
      out.set(r.jobId, r);
  }
  return out;
}

const reason = (j: Judgement) => ({
  score: j.score,
  quote: j.evidence[0] ?? null,
});

/** DE 13: ranked jobs by score, newest ranking, job ID; then unranked jobs in the order given. */
export function comparisonRows(
  jobs: readonly JobLite[],
  latest: ReadonlyMap<string, RankingLite>,
): ComparisonRow[] {
  const rows = jobs.map((j): ComparisonRow => {
    const r = latest.get(j.id);
    return {
      jobId: j.id,
      company: j.company,
      role: j.role,
      link: j.link,
      score: r?.score ?? null,
      rankedAt: r?.rankedAt ?? null,
      dealBreakers: r?.dealBreakers ?? [],
      unknowns: r?.unknowns ?? [],
      reasons:
        r === undefined
          ? null
          : {
              skills: reason(r.judgements.skills),
              interest: reason(r.judgements.interest),
              niceToHaves: reason(r.judgements.niceToHaves),
            },
    };
  });
  const ranked = rows
    .filter((r) => r.score !== null)
    .sort(
      (a, b) =>
        b.score! - a.score! ||
        (a.rankedAt! < b.rankedAt! ? 1 : a.rankedAt! > b.rankedAt! ? -1 : 0) ||
        (a.jobId < b.jobId ? -1 : a.jobId > b.jobId ? 1 : 0),
    );
  return [...ranked, ...rows.filter((r) => r.score === null)];
}
