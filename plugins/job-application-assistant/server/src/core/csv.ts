// U5 CSV writer (C22, DE 8, BR-CSV-1): columns, quoting, the formula guard, the byte order mark
// and CRLF line ends. Pure; the file itself is written by files.ts (nfr-design-patterns.md 3).
import type { DisplayStatus, TrackerRow } from "../types.js";

export const CSV_HEADERS = [
  "Company",
  "Role",
  "Link",
  "Status",
  "Date applied",
  "Last updated",
  "Status changes",
] as const;

/** DE 8: the display status in words. */
export const STATUS_WORDS: Readonly<Record<DisplayStatus, string>> = {
  ranked: "Ranked",
  in_progress: "In progress",
  submitted: "Submitted",
  interview_invited: "Interview invited",
  interview_scheduled: "Interview scheduled",
  offer: "Offer",
  rejected: "Rejected",
  no_response: "No response",
};

/** DE 8: the first characters that get a leading `'` (Q12 A, OWASP, and `'` itself). */
const GUARDED = /^[=+\-@\t\r']/;

/** One cell as written: guarded, then quoted when needed. */
export function csvCell(value: string): string {
  const guarded = GUARDED.test(value) ? `'${value}` : value;
  const quote =
    /[",\r\n]/.test(guarded) ||
    guarded.startsWith(" ") ||
    guarded.endsWith(" ");
  return quote ? `"${guarded.replace(/"/g, '""')}"` : guarded;
}

/** The UTF-8 byte order mark (DE 8). */
const BOM = String.fromCharCode(0xfeff);

/** The file text: a byte order mark, then each row ending in CRLF. */
export function csvText(rows: readonly (readonly string[])[]): string {
  return `${BOM}${rows.map((r) => `${r.map(csvCell).join(",")}\r\n`).join("")}`;
}

/** DE 8: one application's cells, in the column order. */
export function trackerCells(row: TrackerRow): string[] {
  return [
    row.company,
    row.role,
    row.link ?? "",
    STATUS_WORDS[row.displayStatus],
    row.appliedAt ?? "",
    row.updatedAt.slice(0, 10),
    String(row.changeCount),
  ];
}

/** DE 8: the header row and one row per application, as UTF-8 bytes. */
export function trackerCsv(rows: readonly TrackerRow[]): Uint8Array {
  return new TextEncoder().encode(
    csvText([[...CSV_HEADERS], ...rows.map(trackerCells)]),
  );
}
