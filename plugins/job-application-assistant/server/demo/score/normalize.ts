// Value normalization for comparing a submitted value with the key (BR-SC1-2). Every function is
// idempotent (property P19).
import type { FieldDecision } from "../schemas.js";

export type Compare = FieldDecision["compare"];

/** Trims and collapses runs of white space; keeps case. */
export function normalizeText(value: string): string {
  return value.replace(/\s+/g, " ").trim();
}

const pad = (n: number): string => String(n).padStart(2, "0");

function calendarDate(y: number, m: number, d: number): string | null {
  const date = new Date(Date.UTC(y, m - 1, d));
  if (
    date.getUTCFullYear() !== y ||
    date.getUTCMonth() !== m - 1 ||
    date.getUTCDate() !== d
  )
    return null;
  return `${String(y).padStart(4, "0")}-${pad(m)}-${pad(d)}`;
}

function asDate(t: string): string | null {
  let m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(t);
  if (m) return calendarDate(Number(m[1]), Number(m[2]), Number(m[3]));
  m = /^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec(t);
  if (m) return calendarDate(Number(m[3]), Number(m[1]), Number(m[2]));
  return null;
}

function asMonth(t: string): string | null {
  const m = /^(\d{4})-(\d{1,2})$/.exec(t) ?? null;
  const us = m === null ? /^(\d{1,2})\/(\d{4})$/.exec(t) : null;
  const year = m ? Number(m[1]) : us ? Number(us[2]) : NaN;
  const month = m ? Number(m[2]) : us ? Number(us[1]) : NaN;
  if (!Number.isInteger(year) || month < 1 || month > 12) return null;
  return `${String(year).padStart(4, "0")}-${pad(month)}`;
}

/**
 * `text` and `words`: trimmed, spaces collapsed, case kept. `choice`: also lower case. `date`:
 * `YYYY-MM-DD` from `YYYY-MM-DD` or `MM/DD/YYYY` when the date exists. `month`: `YYYY-MM` from
 * `YYYY-MM` or `MM/YYYY`. `file`: the file name without folders. Anything that does not parse
 * stays as normalized text, so it simply does not match.
 */
export function normalizeValue(compare: Compare, value: string): string {
  const t = normalizeText(value);
  switch (compare) {
    case "choice":
      return normalizeText(t.toLowerCase());
    case "date":
      return asDate(t) ?? t;
    case "month":
      return asMonth(t) ?? t;
    case "file":
      return normalizeText(t.split(/[\\/]/).pop() ?? "");
    default:
      return t;
  }
}

/** Equal after normalization, and not blank: a blank value never matches (Q9 B). */
export function sameValue(
  compare: Compare,
  submitted: string,
  expected: string,
): boolean {
  const s = normalizeValue(compare, submitted);
  return s !== "" && s === normalizeValue(compare, expected);
}

/** Words are runs of non-space characters (BR-SC5-1): the plugin's own counter (U2 Q17 A). */
export { countWords as wordCount } from "../../src/core/words.js";
