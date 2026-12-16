// Saved answers (C8, U2): company keys, content words, answer age and the in-memory ranking of
// `find_answers`. Pure functions; src/store/answers.ts reads the rows. Sources: U2
// domain-entities.md 4 and 7, business-rules.md BR-ANS-1 to BR-ANS-8, nfr-design-patterns.md 6.
import type { AnswerScope } from "../types.js";
import { normalizeLabel } from "./labels.js";
import { normalizeKeyText } from "./profile.js";
import { countWords } from "./words.js";

/** Company suffixes dropped from the end of a company name (domain-entities.md 4.2). */
export const COMPANY_SUFFIXES: ReadonlySet<string> = Object.freeze(
  new Set([
    "inc",
    "incorporated",
    "llc",
    "ltd",
    "limited",
    "corp",
    "corporation",
    "co",
    "company",
    "plc",
    "gmbh",
  ]),
);

/** Stop words left out of a question's content words (domain-entities.md 4.4). */
export const STOP_WORDS: ReadonlySet<string> = Object.freeze(
  new Set([
    "a",
    "an",
    "the",
    "and",
    "or",
    "of",
    "to",
    "in",
    "on",
    "at",
    "for",
    "with",
    "about",
    "from",
    "by",
    "as",
    "is",
    "are",
    "was",
    "were",
    "be",
    "been",
    "do",
    "does",
    "did",
    "you",
    "your",
    "yours",
    "we",
    "our",
    "us",
    "i",
    "me",
    "my",
    "it",
    "its",
    "this",
    "that",
    "these",
    "those",
    "what",
    "why",
    "how",
    "which",
    "who",
    "when",
    "where",
    "please",
    "would",
    "will",
    "can",
    "could",
    "should",
  ]),
);

/**
 * `normalizeKeyText(name)` with company suffixes removed from the end, unless that would leave
 * nothing ("The Company" keeps "company"). Idempotent (P-U2-1).
 */
export function companyKey(name: string): string {
  const words = normalizeKeyText(name)
    .split(" ")
    .filter((w) => w !== "");
  while (
    words.length > 1 &&
    COMPANY_SUFFIXES.has(words[words.length - 1] ?? "")
  ) {
    words.pop();
  }
  return words.join(" ");
}

/** The set of words of the normalized question, minus stop words (domain-entities.md 4.4). */
export function contentWords(question: string): Set<string> {
  return new Set(
    normalizeLabel(question)
      .split(" ")
      .filter((w) => w !== "" && !STOP_WORDS.has(w)),
  );
}

function daysInMonth(year: number, monthIndex: number): number {
  return new Date(Date.UTC(year, monthIndex + 1, 0)).getUTCDate();
}

/**
 * `now` minus 6 calendar months in UTC; a day that does not exist in the earlier month becomes
 * that month's last day (31 August -> 28 or 29 February) (domain-entities.md 7).
 */
export function sixMonthsBefore(now: Date): Date {
  const total = now.getUTCFullYear() * 12 + now.getUTCMonth() - 6;
  const year = Math.floor(total / 12);
  const month = total - year * 12;
  const day = Math.min(now.getUTCDate(), daysInMonth(year, month));
  return new Date(
    Date.UTC(
      year,
      month,
      day,
      now.getUTCHours(),
      now.getUTCMinutes(),
      now.getUTCSeconds(),
      now.getUTCMilliseconds(),
    ),
  );
}

/** True when the answer was saved more than 6 calendar months before `now` (BR-ANS-3, Q16 A). */
export function isOld(savedAt: Date, now: Date): boolean {
  return savedAt.getTime() < sixMonthsBefore(now).getTime();
}

/** A stored answer as the ranking needs it (`answers` row, U1 5.2). */
export type AnswerRow = {
  id: string;
  question: string;
  text: string;
  scope_kind: "application" | "company" | "general";
  scope_value: string | null;
  word_count: number;
  saved_at: string;
};

export type FindInput = {
  question: string;
  company?: string;
  applicationId?: string;
  wordLimit?: number;
};

export type Suggestion = {
  id: string;
  text: string;
  scope: AnswerScope;
  question: string;
  wordCount: number;
  savedAt: string;
  old: boolean;
  overlap: number;
};

export const MAX_SUGGESTIONS = 5;

/** The answer's scope as the contract type (U1 3.2). */
export function scopeOf(
  row: Pick<AnswerRow, "scope_kind" | "scope_value">,
): AnswerScope {
  if (row.scope_kind === "application") {
    return { kind: "application", applicationId: row.scope_value ?? "" };
  }
  if (row.scope_kind === "company") {
    return { kind: "company", company: row.scope_value ?? "" };
  }
  return { kind: "general" };
}

/** The stored columns of a scope. */
export function scopeColumns(
  scope: AnswerScope,
): Pick<AnswerRow, "scope_kind" | "scope_value"> {
  if (scope.kind === "application") {
    return { scope_kind: "application", scope_value: scope.applicationId };
  }
  if (scope.kind === "company")
    return { scope_kind: "company", scope_value: scope.company };
  return { scope_kind: "general", scope_value: null };
}

/** The scope order of a row for this request (1, 2, 3), or null when the scope does not match. */
function scopeRank(
  row: AnswerRow,
  input: FindInput,
  askedCompany: string | null,
): number | null {
  if (row.scope_kind === "application") {
    return input.applicationId !== undefined &&
      row.scope_value === input.applicationId
      ? 1
      : null;
  }
  if (row.scope_kind === "company") {
    return askedCompany !== null &&
      companyKey(row.scope_value ?? "") === askedCompany
      ? 2
      : null;
  }
  return 3;
}

/**
 * BR-ANS-1 to BR-ANS-3 (Q14 A, Q15 A): matching scope, within the word limit, at least one shared
 * content word; ordered by scope, overlap (more first), saved date (newer first) and ID; at most 5.
 */
export function rankAnswers(
  rows: readonly AnswerRow[],
  input: FindInput,
  now: Date,
): Suggestion[] {
  const asked = contentWords(input.question);
  const askedCompany =
    input.company === undefined ? null : companyKey(input.company);
  const candidates: { rank: number; row: AnswerRow; overlap: number }[] = [];
  for (const row of rows) {
    const rank = scopeRank(row, input, askedCompany);
    if (rank === null) continue;
    if (input.wordLimit !== undefined && row.word_count > input.wordLimit)
      continue;
    let overlap = 0;
    for (const w of contentWords(row.question)) if (asked.has(w)) overlap += 1;
    if (overlap === 0) continue;
    candidates.push({ rank, row, overlap });
  }
  candidates.sort(
    (a, b) =>
      a.rank - b.rank ||
      b.overlap - a.overlap ||
      (a.row.saved_at < b.row.saved_at
        ? 1
        : a.row.saved_at > b.row.saved_at
          ? -1
          : 0) ||
      (a.row.id < b.row.id ? -1 : a.row.id > b.row.id ? 1 : 0),
  );
  return candidates.slice(0, MAX_SUGGESTIONS).map(({ row, overlap }) => ({
    id: row.id,
    text: row.text,
    scope: scopeOf(row),
    question: row.question,
    wordCount: row.word_count,
    savedAt: row.saved_at,
    old: isOld(new Date(row.saved_at), now),
    overlap,
  }));
}

/** BR-ANS-8: `check_answer`'s result (domain-entities.md 4.5). */
export function checkAnswer(
  text: string,
  wordLimit?: number,
): { wordCount: number; wordLimit?: number; fits: boolean } {
  const wordCount = countWords(text);
  return wordLimit === undefined
    ? { wordCount, fits: true }
    : { wordCount, wordLimit, fits: wordCount <= wordLimit };
}

/**
 * BR-ANS-6 (Q18 A): a saved answer is the same when its normalized question, its scope (kind and
 * value as stored) and its exact text are equal.
 */
export function sameAnswer(
  row: Pick<AnswerRow, "question" | "text" | "scope_kind" | "scope_value">,
  candidate: Pick<
    AnswerRow,
    "question" | "text" | "scope_kind" | "scope_value"
  >,
): boolean {
  return (
    row.text === candidate.text &&
    row.scope_kind === candidate.scope_kind &&
    row.scope_value === candidate.scope_value &&
    normalizeLabel(row.question) === normalizeLabel(candidate.question)
  );
}
