// U5 CSV writer (step 7): the byte-for-byte example files (U5-TEST-3), the round trip through a
// separate parser (P-U5-3, NFR-5.3) and the formula guard (P-U5-4, U5-SEC-3).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import {
  CSV_HEADERS,
  csvCell,
  csvText,
  trackerCells,
  trackerCsv,
} from "../../src/core/csv.js";
import type { DisplayStatus, Status, TrackerRow } from "../../src/types.js";
import { check } from "../pbt.js";
import { parseCsv, unguard } from "./csvParse.js";

const example = (name: string) =>
  new Uint8Array(readFileSync(join(import.meta.dirname, "csv", name)));

const row = (over: Partial<TrackerRow>): TrackerRow => ({
  id: "app_x",
  company: "C",
  role: "R",
  status: "in_progress",
  updatedAt: "2026-12-16T09:00:00Z",
  displayStatus: "in_progress",
  lastChangeAt: "2026-12-16T09:00:00Z",
  changeCount: 1,
  ...over,
});

const EXAMPLE_ROWS: TrackerRow[] = [
  row({
    company: "=1+1 Analytics",
    role: 'Analyst, "Data"',
    link: "https://a.example.com/j?x=1",
    status: "submitted",
    displayStatus: "no_response",
    appliedAt: "2026-11-01",
    updatedAt: "2026-11-01T10:00:00Z",
    changeCount: 2,
  }),
  row({
    company: " Leading space",
    role: "Line1\nLine2",
    status: "ranked",
    displayStatus: "ranked",
    updatedAt: "2026-12-15T23:59:59Z",
  }),
  row({
    company: "'quoted",
    role: "-5 Ops",
    status: "offer",
    displayStatus: "offer",
    appliedAt: "2026-10-01",
    updatedAt: "2026-12-01T08:00:00Z",
    changeCount: 4,
  }),
  row({
    company: "@home\tTab",
    role: "+plus",
    status: "interview_invited",
    displayStatus: "interview_invited",
    appliedAt: "2026-11-20",
    updatedAt: "2026-12-10T00:00:00Z",
    changeCount: 3,
  }),
  row({
    company: "\rCR start",
    role: "\tTab start",
    status: "interview_scheduled",
    displayStatus: "interview_scheduled",
    appliedAt: "2026-11-21",
    updatedAt: "2026-12-11T00:00:00Z",
  }),
  row({ company: "Café Über 日本", role: "Data Analyst " }),
];

describe("example files, byte for byte (U5-TEST-3)", () => {
  it("writes the example rows exactly as the hand-written file", () => {
    expect(Buffer.from(trackerCsv(EXAMPLE_ROWS))).toEqual(
      Buffer.from(example("tracker-example.csv")),
    );
  });

  it("writes the header row only when nothing matches (BR-CSV-5)", () => {
    expect(Buffer.from(trackerCsv([]))).toEqual(
      Buffer.from(example("tracker-empty.csv")),
    );
  });

  it("the parser reads the example back to the original cells", () => {
    const rows = parseCsv(example("tracker-example.csv"));
    expect(rows[0]).toEqual([...CSV_HEADERS]);
    expect(rows.slice(1).map((r) => r.map(unguard))).toEqual(
      EXAMPLE_ROWS.map(trackerCells),
    );
  });
});

describe("cells (DE 8)", () => {
  it.each([
    ["plain", "plain"],
    ["a,b", '"a,b"'],
    ['say "hi"', '"say ""hi"""'],
    [" pad", '" pad"'],
    ["pad ", '"pad "'],
    ["=SUM(A1)", "'=SUM(A1)"],
    ["-1", "'-1"],
    ["+1", "'+1"],
    ["@x", "'@x"],
    ["\tx", "'\tx"],
    ["\rx", '"\'\rx"'],
    ["'x", "''x"],
    ["=a,b", '"\'=a,b"'],
    ["", ""],
    ["a-b=c", "a-b=c"],
  ])("%j is written as %j", (value, written) => {
    expect(csvCell(value)).toBe(written);
  });

  it("writes the status in words, dates as YYYY-MM-DD and empty cells for missing values", () => {
    const statuses: [DisplayStatus, string][] = [
      ["ranked", "Ranked"],
      ["no_response", "No response"],
      ["interview_scheduled", "Interview scheduled"],
    ];
    for (const [displayStatus, word] of statuses)
      expect(trackerCells(row({ displayStatus }))[3]).toBe(word);
    expect(trackerCells(row({}))).toEqual([
      "C",
      "R",
      "",
      "In progress",
      "",
      "2026-12-16",
      "1",
    ]);
  });
});

/** Text with every character the writer must handle, and well-formed Unicode. */
const trickyText = fc.string({
  unit: fc.oneof(
    { weight: 4, arbitrary: fc.constantFrom("a", "Z", "7", "é", "日", "😀") },
    {
      weight: 3,
      arbitrary: fc.constantFrom(",", '"', "\r", "\n", "\r\n", " ", "\t"),
    },
    { weight: 2, arbitrary: fc.constantFrom("=", "+", "-", "@", "'") },
    { weight: 1, arbitrary: fc.string({ unit: "grapheme", maxLength: 1 }) },
  ),
  maxLength: 30,
});

describe("round trip and guard (P-U5-3, P-U5-4)", () => {
  it("P-U5-3: any cells read back the same after dropping one guard mark", () => {
    check(
      fc.property(
        fc.array(fc.array(trickyText, { minLength: 1, maxLength: 7 }), {
          minLength: 1,
          maxLength: 8,
        }),
        (rows) => {
          const bytes = new TextEncoder().encode(csvText(rows));
          expect(parseCsv(bytes).map((r) => r.map(unguard))).toEqual(rows);
        },
      ),
    );
  });

  it("P-U5-3: any tracker rows read back the same", () => {
    const statusArb = fc.constantFrom<Status>(
      "ranked",
      "in_progress",
      "submitted",
      "offer",
    );
    const rowArb = fc
      .record({
        company: trickyText.filter((t) => t.length > 0),
        role: trickyText.filter((t) => t.length > 0),
        status: statusArb,
        changeCount: fc.nat(1000),
      })
      .map((r) => row({ ...r, displayStatus: r.status }));
    check(
      fc.property(fc.array(rowArb, { maxLength: 10 }), (rows) => {
        const parsed = parseCsv(trackerCsv(rows));
        expect(parsed[0]).toEqual([...CSV_HEADERS]);
        expect(parsed.slice(1).map((r) => r.map(unguard))).toEqual(
          rows.map(trackerCells),
        );
      }),
    );
  });

  it("P-U5-4: every cell that starts with = + - @, tab or CR starts with ' in the file", () => {
    check(
      fc.property(
        fc.array(trickyText, { minLength: 1, maxLength: 7 }),
        (cells) => {
          const read = parseCsv(new TextEncoder().encode(csvText([cells])))[0]!;
          cells.forEach((c, i) => {
            if (/^[=+\-@\t\r]/.test(c))
              expect(read[i]!.startsWith("'")).toBe(true);
          });
        },
      ),
    );
  });

  it("the parser refuses malformed files", () => {
    const enc = (s: string) => new TextEncoder().encode(s);
    expect(() => parseCsv(enc("a,b"))).toThrow();
    expect(() => parseCsv(enc('"a\r\n'))).toThrow();
    expect(() => parseCsv(enc("a\nb\r\n"))).toThrow();
    expect(() => parseCsv(enc('"a"b\r\n'))).toThrow();
    expect(() => parseCsv(enc("a\rb\r\n"))).toThrow();
  });
});
