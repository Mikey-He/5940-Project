// Rule safety (C12, U4; pure, no I/O): which fields may have a rule, the sanitizer, the option
// check, the personal-data scan and the read-back comparison shared with U3. Kept in its own file so
// its 90% branch threshold applies to exactly these checks (U4-TEST-1; nfr-design-patterns.md 7.6).
// Sources: U4 business-rules.md BR-ELG, BR-SAN, BR-SCN, BR-STV-3; domain-entities.md 7.
import type { Field, Profile, Result, RuleStep } from "../types.js";
import { classify } from "./sensitive.js";
import { referenceFor, valueKind, type ReferenceSection } from "./rules.js";

// ---------- Which fields may have a rule (BR-ELG) ----------

export const NOT_ELIGIBLE_MESSAGE =
  "A saved fix can't be used for an upload, a written answer, or a question you answer yourself each time.";

/**
 * BR-ELG-1, BR-ELG-2: no rule for an upload, an open question (textarea or word limit), or a label
 * U2's classifier finds sensitive, immigration-related or ambiguous. The message names the kind,
 * never the label (BR-ELG-3).
 */
export function checkEligible(
  field: Pick<Field, "type" | "label" | "wordLimit">,
): Result<void> {
  const refused =
    field.type === "file" ||
    field.type === "textarea" ||
    field.wordLimit !== undefined ||
    classify(field.label) !== null;
  return refused
    ? { ok: false, code: "RULE_SCHEMA_INVALID", message: NOT_ELIGIBLE_MESSAGE }
    : { ok: true, data: undefined };
}

// ---------- Read-back comparison (domain-entities.md 7) ----------

/** Trim, one space for every run of white space (no-break spaces included), lower case. */
export function normalizeShown(text: string): string {
  return text.replace(/\s+/gu, " ").trim().toLowerCase();
}

const MONTH_DATE = /^(\d{4})-(0[1-9]|1[0-2])$/;
const MONTHS = [
  "january",
  "february",
  "march",
  "april",
  "may",
  "june",
  "july",
  "august",
  "september",
  "october",
  "november",
  "december",
];

/** The month (1-12) and year a shown text writes, in the forms of domain-entities.md 7, or null. */
function monthOf(shown: string): { month: number; year: string } | null {
  const iso = MONTH_DATE.exec(shown);
  if (iso !== null) return { month: Number(iso[2]), year: iso[1] as string };
  const slash = /^(\d{1,2})\/(\d{4})$/.exec(shown);
  if (slash !== null) {
    const month = Number(slash[1]);
    return month >= 1 && month <= 12
      ? { month, year: slash[2] as string }
      : null;
  }
  const named = /^([a-z]+) (\d{4})$/.exec(shown);
  if (named === null) return null;
  const word = named[1] as string;
  const index = MONTHS.findIndex(
    (m) => m === word || (word.length === 3 && m.startsWith(word)),
  );
  return index === -1 ? null : { month: index + 1, year: named[2] as string };
}

/**
 * domain-entities.md 7: `null` never matches; otherwise both sides are normalized, a month date
 * `YYYY-MM` matches the same month written another way, and any other text must be equal.
 */
export function valuesMatch(expected: string, shown: string | null): boolean {
  if (shown === null) return false;
  const e = normalizeShown(expected);
  const s = normalizeShown(shown);
  const date = MONTH_DATE.exec(e);
  if (date === null) return e === s;
  const m = monthOf(s);
  return m !== null && m.month === Number(date[2]) && m.year === date[1];
}

// ---------- Sanitizer (BR-SAN) ----------

/** `education[1].school` -> `{{profile.education.school}}`; `contact.email` -> its reference. */
function indexFreeReference(flatKey: string): string | null {
  const m =
    /^(contact|education|experience)(?:\[\d+\])?\.([a-z0-9_]{1,64})$/.exec(
      flatKey,
    );
  if (m === null) return null;
  return referenceFor(m[1] as ReferenceSection, m[2] as string);
}

export type Sanitized =
  | { ok: true; steps: RuleStep[]; replaced: number }
  | { ok: false; position: number };

/**
 * BR-SAN-1, BR-SAN-2: a literal value that matches a confirmed profile value becomes that value's
 * index-free reference; a literal matching values of two different references is refused (its
 * position only). References and `{{field.value}}` are kept, so sanitizing twice changes nothing.
 */
export function sanitize(
  steps: readonly RuleStep[],
  profile: Profile,
): Sanitized {
  let replaced = 0;
  const out: RuleStep[] = [];
  for (const [i, step] of steps.entries()) {
    const v = step.value;
    if (v === undefined || v.trim() === "" || valueKind(v) !== "literal") {
      out.push(step);
      continue;
    }
    const refs = new Set<string>();
    for (const [key, value] of Object.entries(profile)) {
      if (!valuesMatch(value, v)) continue;
      const ref = indexFreeReference(key);
      if (ref !== null) refs.add(ref);
    }
    if (refs.size > 1) return { ok: false, position: i };
    const [ref] = refs;
    if (ref === undefined) out.push(step);
    else {
      out.push({ ...step, value: ref });
      replaced += 1;
    }
  }
  return { ok: true, steps: out, replaced };
}

export const AMBIGUOUS_VALUE_MESSAGE = (position: number): string =>
  `steps[${position}].value matches more than one part of your profile. Write it as a profile reference instead.`;

// ---------- Option labels (BR-STV-3) ----------

/** BR-STV-3: a literal must be one of the field's options; a field without options has none. */
export function checkOptionLabels(
  steps: readonly RuleStep[],
  options: readonly string[] | undefined,
): Result<void> {
  for (const [i, step] of steps.entries()) {
    const v = step.value;
    if (v === undefined || valueKind(v) !== "literal") continue;
    if (!(options ?? []).some((o) => valuesMatch(o, v)))
      return {
        ok: false,
        code: "RULE_SCHEMA_INVALID",
        message: `steps[${i}].value: a fixed value must be the text of one of the field's options. Use a profile reference or {{field.value}} otherwise.`,
      };
  }
  return { ok: true, data: undefined };
}

// ---------- Personal-data scan (BR-SCN) ----------

export const MIN_TERM_LENGTH = 4;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * BR-SCN-1, the same terms as SC3 (U6 BR-SC3-2, BR-DATA-7; demo/score/privacy.ts uses this
 * function): the trimmed value in lower case if it has at least 4 characters; for a phone field
 * also its digits; nothing for a month date.
 */
export function termsFor(source: string, value: string): string[] {
  const v = value.trim();
  if (MONTH.test(v)) return [];
  const out: string[] = [];
  if (v.length >= MIN_TERM_LENGTH) out.push(v.toLowerCase());
  if (/phone/i.test(source)) {
    const digits = v.replace(/\D/g, "");
    if (digits.length >= MIN_TERM_LENGTH && digits !== v) out.push(digits);
  }
  return out;
}

/** Every term of every profile value (confirmed or not) and saved answer, without repeats. */
export function scanTerms(
  profileValues: readonly (readonly [source: string, value: string])[],
  answers: readonly string[],
): string[] {
  const terms = new Set<string>();
  for (const [source, value] of profileValues)
    for (const t of termsFor(source, value)) terms.add(t);
  for (const [i, text] of answers.entries())
    for (const t of termsFor(`savedAnswers[${i}]`, text)) terms.add(t);
  return [...terms];
}

/**
 * BR-SCN-2, BR-SCN-3: every literal step value and the label are searched for every term (case
 * ignored). The result names places only (`steps[1].value`, `field.label`), never a term or text.
 */
export function scanPersonalData(
  steps: readonly RuleStep[],
  label: string,
  terms: readonly string[],
): { ok: boolean; places: string[] } {
  const checked: [string, string][] = [["field.label", label]];
  for (const [i, step] of steps.entries())
    if (step.value !== undefined && valueKind(step.value) === "literal")
      checked.push([`steps[${i}].value`, step.value]);
  const places = checked
    .filter(([, text]) => {
      const t = text.toLowerCase();
      return terms.some((term) => t.includes(term));
    })
    .map(([place]) => place);
  return { ok: places.length === 0, places };
}

export const PERSONAL_DATA_MESSAGE = (places: readonly string[]): string =>
  `${places.join(", ")}: contains something from your profile or saved answers, so it can't be saved in a fix. Use a profile reference instead.`;
