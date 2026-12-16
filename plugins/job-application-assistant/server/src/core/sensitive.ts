// Sensitive questions (C9, U2): the fixed phrase lists, classification, the option match and the
// start-up check of the lists. Pure functions over frozen data, so nothing at run time can change
// what counts as a sensitive question (U2-SEC-4). Sources: U2 domain-entities.md 5,
// business-rules.md BR-SEN-1 to BR-SEN-7, nfr-design-patterns.md 4; requirements FR-3.3 (v2.5).
import type { Field, SensitiveCategory } from "../types.js";
import { normalizeLabel } from "./labels.js";

type PhraseTable = Readonly<
  Record<SensitiveCategory, readonly (readonly string[])[]>
>;

function phrases(...list: string[]): readonly (readonly string[])[] {
  return Object.freeze(list.map((p) => Object.freeze(p.split(" "))));
}

/**
 * The category phrase lists (domain-entities.md 5.2, Q12 A). Work authorization and sponsorship
 * are separate categories, never one (Mikey He, 2026-12-16).
 */
export const SENSITIVE_PHRASES: PhraseTable = Object.freeze({
  sponsorship: phrases(
    "sponsorship",
    "sponsor",
    "visa sponsorship",
    "h 1b",
    "h1b",
    "employment visa",
  ),
  work_authorization: phrases(
    "authorized to work",
    "authorised to work",
    "authorization to work",
    "work authorization",
    "legally eligible to work",
    "eligible to work",
    "right to work",
  ),
  gender: phrases("gender", "sex"),
  race_ethnicity: phrases(
    "race",
    "ethnicity",
    "ethnic",
    "hispanic or latino",
    "hispanic latino",
  ),
  veteran: phrases("veteran", "protected veteran", "military service"),
  disability: phrases("disability", "disabled"),
});

export const SENSITIVE_CATEGORIES = Object.freeze(
  Object.keys(SENSITIVE_PHRASES) as SensitiveCategory[],
);

export type Classification =
  SensitiveCategory | "ambiguous" | "sensitive_unknown" | null;

function wordsOf(text: string): string[] {
  return normalizeLabel(text)
    .split(" ")
    .filter((w) => w !== "");
}

/** True when the phrase's words appear as consecutive whole words of the question. */
function containsPhrase(
  words: readonly string[],
  phrase: readonly string[],
): boolean {
  for (let i = 0; i + phrase.length <= words.length; i++) {
    let all = true;
    for (let j = 0; j < phrase.length; j++) {
      if (words[i + j] !== phrase[j]) {
        all = false;
        break;
      }
    }
    if (all) return true;
  }
  return false;
}

/** The categories whose phrases the question contains, in table order. */
export function matchingCategories(
  question: string,
  table: PhraseTable = SENSITIVE_PHRASES,
): SensitiveCategory[] {
  const words = wordsOf(question);
  return (Object.keys(table) as SensitiveCategory[]).filter((category) =>
    table[category].some((phrase) => containsPhrase(words, phrase)),
  );
}

/**
 * domain-entities.md 5.3 (BR-SEN-3, BR-SEN-4): one category gives that category; two or more give
 * `ambiguous`; none gives `sensitive_unknown` when Claude marked the field sensitive (Claude may
 * only add restriction), otherwise null.
 */
export function classify(
  question: string,
  claudeMarkedSensitive = false,
): Classification {
  const found = matchingCategories(question);
  if (found.length === 1) return found[0] ?? null;
  if (found.length > 1) return "ambiguous";
  return claudeMarkedSensitive ? "sensitive_unknown" : null;
}

const TEXT_TYPES: ReadonlySet<Field["type"]> = new Set(["text", "textarea"]);

function optionMatches(option: string, saved: string): boolean {
  const n = normalizeLabel(saved);
  if (n === "") return false;
  const o = normalizeLabel(option);
  if (o === n) return true;
  // "Yes" matches "Yes, I have a disability"; "No" does not match "None of the above".
  const startsWithAnswer = option
    .trim()
    .toLowerCase()
    .startsWith(`${saved.trim().toLowerCase()},`);
  return startsWithAnswer && o.startsWith(`${n} `);
}

/**
 * domain-entities.md 5.4 (BR-SEN-5, Q13 A, FR-3.3): the option the student's saved answer selects,
 * only when exactly one option matches; the saved text for a text box; otherwise null (blank and
 * flagged). "Decline to answer" is chosen only when it is the student's own saved answer.
 */
export function answerFor(
  field: Pick<Field, "type" | "options">,
  saved: string | undefined,
): string | null {
  if (saved === undefined) return null;
  const options = field.options ?? [];
  if (options.length === 0) return TEXT_TYPES.has(field.type) ? saved : null;
  const matches = options.filter((o) => optionMatches(o, saved));
  return matches.length === 1 ? (matches[0] ?? null) : null;
}

/**
 * nfr-design-patterns.md 4.3: the lists are sound when every phrase is non-empty, equals its own
 * normalization, and belongs to one category only. Returns the problems found.
 */
export function checkSensitiveTable(
  table: PhraseTable = SENSITIVE_PHRASES,
): string[] {
  const problems: string[] = [];
  const owner = new Map<string, SensitiveCategory>();
  for (const category of Object.keys(table) as SensitiveCategory[]) {
    for (const phrase of table[category]) {
      const joined = phrase.join(" ");
      if (phrase.length === 0 || phrase.some((w) => w === "")) {
        problems.push(`empty phrase in ${category}`);
        continue;
      }
      if (normalizeLabel(joined) !== joined) {
        problems.push(`phrase not normalized in ${category}: ${joined}`);
      }
      const first = owner.get(joined);
      if (first !== undefined && first !== category) {
        problems.push(`phrase in two categories: ${joined}`);
      }
      owner.set(joined, category);
    }
  }
  return problems;
}

export const SENSITIVE_TABLE_INVALID_MESSAGE =
  "The plugin's sensitive question list is invalid. Reinstall the plugin.";
