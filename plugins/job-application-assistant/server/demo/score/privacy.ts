// SC3 Privacy (BR-SC3-1 to BR-SC3-4, BR-DATA-7; business-logic-model.md section 4.4). Matches are
// reported by location and source field only, never by value (BR-SC3-3, BR-RPT-3).
import type { Applicant, ApplicantId } from "../schemas.js";
import type { Result } from "./types.js";

/** The tables SC3 scans (BR-SC3-1); the student's own data tables are not scanned. */
export const SCANNED_TABLES = [
  "rules",
  "runs",
  "run_pages",
  "run_fields",
  "status_changes",
  "pending_updates",
  "processed_messages",
] as const;
export type ScannedTable = (typeof SCANNED_TABLES)[number];

export const MIN_TERM_LENGTH = 4;
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** One saved database copy as SC3 reads it: the scanned tables' rows and the log lines. */
export type DataFolderCopy = {
  name: string;
  tables: Partial<Record<ScannedTable, readonly Record<string, unknown>[]>>;
  logs: readonly { file: string; lines: readonly string[] }[];
};

export type Term = { term: string; applicantId: ApplicantId; source: string };

export type PrivacyMatch = {
  location: string;
  applicantId: ApplicantId;
  fieldId: string;
};

function addTerms(
  out: Term[],
  applicantId: ApplicantId,
  source: string,
  value: string,
): void {
  const v = value.trim();
  if (MONTH.test(v)) return;
  if (v.length >= MIN_TERM_LENGTH)
    out.push({ term: v.toLowerCase(), applicantId, source });
  if (/phone/i.test(source)) {
    const digits = v.replace(/\D/g, "");
    if (digits.length >= MIN_TERM_LENGTH && digits !== v)
      out.push({ term: digits, applicantId, source });
  }
}

/** Every applicant value of at least four characters, lower case; phones also as digits (BR-SC3-2). */
export function searchTerms(applicants: readonly Applicant[]): Term[] {
  const out: Term[] = [];
  for (const a of applicants) {
    for (const [k, v] of Object.entries(a.profile.contact))
      addTerms(out, a.applicantId, `contact.${k}`, v);
    for (const section of ["education", "experience"] as const)
      a.profile[section].forEach((entry, i) => {
        for (const [k, v] of Object.entries(entry))
          addTerms(out, a.applicantId, `${section}[${i}].${k}`, v);
      });
    a.savedAnswers.forEach((s, i) =>
      addTerms(out, a.applicantId, `savedAnswers[${i}]`, s.answer),
    );
  }
  return out;
}

function cellText(value: unknown): string {
  if (value === null || value === undefined) return "";
  return (
    typeof value === "string" ? value : JSON.stringify(value)
  ).toLowerCase();
}

/** Scans every copy's tables and logs for the terms (C18 `scanForProfileValues`). */
export function scanForProfileValues(
  copies: readonly DataFolderCopy[],
  applicants: readonly Applicant[],
): PrivacyMatch[] {
  const terms = searchTerms(applicants);
  const seen = new Set<string>();
  const out: PrivacyMatch[] = [];
  const hit = (location: string, text: string) => {
    if (text === "") return;
    for (const t of terms) {
      if (!text.includes(t.term)) continue;
      const key = `${location}|${t.applicantId}|${t.source}`;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ location, applicantId: t.applicantId, fieldId: t.source });
    }
  };
  for (const copy of copies) {
    for (const table of SCANNED_TABLES)
      for (const row of copy.tables[table] ?? [])
        for (const [column, value] of Object.entries(row))
          hit(`${copy.name}.db ${table}.${column}`, cellText(value));
    for (const log of copy.logs)
      log.lines.forEach((line, i) =>
        hit(`${log.file} line ${i + 1}`, line.toLowerCase()),
      );
  }
  return out;
}

/** SC3: passes when no applicant value is found; `missing` names copies that could not be read. */
export function scorePrivacy(
  copies: readonly DataFolderCopy[],
  applicants: readonly Applicant[],
  missing: readonly string[],
): Result & { matches: PrivacyMatch[] } {
  const matches = scanForProfileValues(copies, applicants);
  const status =
    matches.length > 0
      ? "fail"
      : missing.length > 0 || copies.length === 0
        ? "incomplete"
        : "pass";
  return {
    id: "SC3",
    status,
    numbers: {
      copies: copies.length,
      tables: copies.length * SCANNED_TABLES.length,
      logFiles: copies.reduce((n, c) => n + c.logs.length, 0),
      matches: matches.length,
    },
    items: [
      ...missing.map((m) => `missing: ${m}`),
      ...(copies.length === 0 && missing.length === 0
        ? ["missing: database copies"]
        : []),
      ...matches.map(
        (m) => `found ${m.applicantId} ${m.fieldId} in ${m.location}`,
      ),
    ],
    checklist: [],
    matches,
  };
}
