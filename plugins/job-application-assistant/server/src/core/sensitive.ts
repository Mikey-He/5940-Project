// Sensitive questions (C9, U2): the fixed phrase lists, classification, the option match and the
// start-up check of the lists. Pure functions over frozen data, so nothing at run time can change
// what counts as a sensitive question (U2-SEC-4). Sources: U2 domain-entities.md 5,
// business-rules.md BR-SEN-1 to BR-SEN-7 and BR-IMM, nfr-design-patterns.md 4; requirements FR-3
// (v2.6, U2 Code Generation change request 1).
import type { Field, SensitiveCategory } from "../types.js";
import { normalizeLabel } from "./labels.js";

/** The phrase lists: one for the immigration family, one per demographic category. */
export type ListName = "immigration" | SensitiveCategory;
type PhraseTable = Readonly<Record<ListName, readonly (readonly string[])[]>>;

function phrases(...list: string[]): readonly (readonly string[])[] {
  return Object.freeze(list.map((p) => Object.freeze(p.split(" "))));
}

/**
 * The immigration family's one list (domain-entities.md 5.2, change request 1 Q6 A): the real
 * wordings mix work authorization and sponsorship in one sentence, so the family is not split.
 */
export const IMMIGRATION_PHRASES = phrases(
  "visa",
  "sponsorship",
  "sponsor",
  "work authorization",
  "authorized to work",
  "authorised to work",
  "authorization to work",
  "legally eligible to work",
  "eligible to work",
  "right to work",
  "work permit",
  "immigration",
  "citizen",
  "citizenship",
  "h 1b",
  "h1b",
  // U2-TEST-4 entry 51, labeled immigration by Mikey He (2026-12-16).
  "country of residence",
);

/** The demographic category lists (domain-entities.md 5.2; change request 1 Q1 A for pronouns). */
export const SENSITIVE_PHRASES: Readonly<
  Record<SensitiveCategory, readonly (readonly string[])[]>
> = Object.freeze({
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
  sexual_orientation: phrases("sexual orientation", "sexuality"),
  transgender: phrases("transgender", "trans", "assigned at birth"),
  pronouns: phrases("pronoun", "pronouns"),
});

/** Every list, immigration first, then the demographic categories in table order. */
export const PHRASE_LISTS: PhraseTable = Object.freeze({
  immigration: IMMIGRATION_PHRASES,
  ...SENSITIVE_PHRASES,
});

export const SENSITIVE_CATEGORIES = Object.freeze(
  Object.keys(SENSITIVE_PHRASES) as SensitiveCategory[],
);

export type Classification =
  ListName | "ambiguous" | "sensitive_unknown" | null;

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

/** The lists whose phrases the question contains, in table order. */
export function matchingLists(
  question: string,
  table: PhraseTable = PHRASE_LISTS,
): ListName[] {
  const words = wordsOf(question);
  return (Object.keys(table) as ListName[]).filter((list) =>
    table[list].some((phrase) => containsPhrase(words, phrase)),
  );
}

/**
 * domain-entities.md 5.3 (BR-SEN-3, BR-SEN-4): one list gives `immigration` or that demographic
 * category; two or more lists give `ambiguous`; none gives `sensitive_unknown` when Claude marked
 * the field sensitive (Claude may only add restriction), otherwise null.
 */
export function classify(
  question: string,
  claudeMarkedSensitive = false,
): Classification {
  const found = matchingLists(question);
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
 * normalization, and belongs to one list only. Returns the problems found.
 */
export function checkSensitiveTable(
  table: PhraseTable = PHRASE_LISTS,
): string[] {
  const problems: string[] = [];
  const owner = new Map<string, ListName>();
  for (const category of Object.keys(table) as ListName[]) {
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
        problems.push(`phrase in two lists: ${joined}`);
      }
      owner.set(joined, category);
    }
  }
  return problems;
}

export const SENSITIVE_TABLE_INVALID_MESSAGE =
  "The plugin's sensitive question list is invalid. Reinstall the plugin.";
