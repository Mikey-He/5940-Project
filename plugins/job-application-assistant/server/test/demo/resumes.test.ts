// U6 Code Generation step 6, redone for change request 2: the PDF writer and the résumé and
// cover-letter generator (L7; BR-DOC-1 to BR-DOC-9, U6-REL-4, U6-TEST-4). The committed PDFs are
// compared with a fresh generation by the fixture checks (BR-CHK-7).
import { cpSync, mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { isEntry } from "../../demo/cli.js";
import {
  APPLICANT_IDS,
  readApplicant,
  readCatalog,
} from "../../demo/fixtures.js";
import { fixturesDir, repoRoot } from "../../demo/paths.js";
import {
  PAGE_WIDTH,
  PdfTextError,
  pageCount,
  readPdfLines,
  textWidth,
  writePdf,
  type PdfPage,
} from "../../demo/pdf.js";
import {
  LayoutError,
  coverLetterPage,
  coverLetterPdf,
  displayed,
  educationDates,
  experienceDates,
  formatLetterDate,
  formatMonth,
  resumePage,
  resumePdf,
  wrapToWidth,
  writeAll,
} from "../../demo/resumes.js";
import type { Applicant } from "../../demo/schemas.js";
import { check } from "../pbt.js";

const LETTER_ONLY = new Set(["street", "postal_code"]);

/** Profile values the résumé must show, in their displayed form (BR-DOC-8). */
function resumeValues(a: Applicant): string[] {
  const p = a.profile;
  const contact = Object.entries(p.contact)
    .filter(([k]) => !LETTER_ONLY.has(k))
    .map(([, v]) => v);
  return [
    ...contact,
    ...[...p.education, ...p.experience].flatMap((e) => Object.values(e)),
  ].map(displayed);
}

const words = (text: string) => text.split(/\s+/).filter((w) => w !== "");

describe("résumés (BR-DOC-1 to BR-DOC-6, U6-TEST-4)", () => {
  const applicants = APPLICANT_IDS.map((id) => readApplicant(id));
  const cases = applicants.map((a) => [a.applicantId, a] as const);

  it.each(cases)(
    "applicant %s: the same data gives the same bytes",
    (_id, a) => {
      expect(Buffer.from(resumePdf(a)).equals(Buffer.from(resumePdf(a)))).toBe(
        true,
      );
    },
  );

  it.each(cases)("applicant %s: one page", (_id, a) => {
    expect(pageCount(resumePdf(a))).toBe(1);
  });

  it.each(cases)(
    "applicant %s: every profile value appears in its displayed form",
    (_id, a) => {
      const text = readPdfLines(resumePdf(a)).join("\n");
      for (const value of resumeValues(a)) expect(text).toContain(value);
    },
  );

  it.each(cases)("applicant %s: no ISO date anywhere", (_id, a) => {
    for (const line of readPdfLines(resumePdf(a)))
      expect(line).not.toMatch(/\d{4}-\d{2}/);
  });

  it.each(cases)(
    "applicant %s: 2 to 4 bullets per job, and nothing past the right margin",
    (_id, a) => {
      for (const job of a.resume.experience) {
        expect(job.bullets.length).toBeGreaterThanOrEqual(2);
        expect(job.bullets.length).toBeLessThanOrEqual(4);
      }
      for (const t of resumePage(a).texts)
        expect(t.x + textWidth(t.text, t.size, t.bold)).toBeLessThanOrEqual(
          PAGE_WIDTH - 54 + 0.01,
        );
    },
  );

  it("uses three different layouts, with the headings in each layout's order", () => {
    const headings = (a: Applicant) =>
      resumePage(a)
        .texts.filter((t) => t.bold === true && t.size === 11)
        .map((t) => t.text);
    expect(applicants.map((a) => a.resume.layout)).toEqual([
      "classic",
      "summary_first",
      "experience_first",
    ]);
    expect(headings(applicants[0]!)).toEqual([
      "EDUCATION",
      "EXPERIENCE",
      "PROJECTS",
      "SKILLS",
    ]);
    expect(headings(applicants[1]!).slice(0, 3)).toEqual([
      "SUMMARY",
      "SKILLS",
      "EDUCATION",
    ]);
    expect(headings(applicants[2]!).slice(0, 3)).toEqual([
      "SUMMARY",
      "PROFESSIONAL EXPERIENCE",
      "EDUCATION",
    ]);
  });

  it("draws a rule under every heading", () => {
    for (const a of applicants) {
      const page = resumePage(a);
      const headings = page.texts.filter(
        (t) => t.bold === true && t.size === 11,
      );
      expect(page.rules).toHaveLength(headings.length);
    }
  });

  it("writes no date, Info dictionary or document ID", () => {
    for (const a of applicants) {
      const raw = Buffer.from(resumePdf(a)).toString("latin1");
      for (const key of ["/CreationDate", "/ModDate", "/Info", "/ID"])
        expect(raw).not.toContain(key);
      expect(raw.startsWith("%PDF-1.4\n")).toBe(true);
    }
  });

  it("refuses a résumé that does not fit on one page", () => {
    const a = applicants[0]!;
    const long: Applicant = {
      ...a,
      resume: {
        ...a.resume,
        projects: Array.from({ length: 20 }, (_, i) => ({
          name: `Project ${i}`,
          context: "Course",
          date: "2026-05",
          bullets: ["Did one thing", "Did another thing"],
        })),
      },
    };
    expect(() => resumePage(long)).toThrow(LayoutError);
  });

  it("refuses résumé entries that do not match the profile", () => {
    const a = applicants[0]!;
    expect(() =>
      resumePage({ ...a, resume: { ...a.resume, education: [] } }),
    ).toThrow(LayoutError);
    expect(() =>
      resumePage({ ...a, resume: { ...a.resume, experience: [] } }),
    ).toThrow(LayoutError);
  });
});

describe("cover letters (BR-DOC-7)", () => {
  const applicants = APPLICANT_IDS.map((id) => readApplicant(id));
  const catalog = readCatalog();
  const cases = applicants.map((a) => [a.applicantId, a] as const);

  it.each(cases)(
    "applicant %s: one page, the same bytes every time",
    (_id, a) => {
      const bytes = coverLetterPdf(a, catalog);
      expect(pageCount(bytes)).toBe(1);
      expect(
        Buffer.from(bytes).equals(Buffer.from(coverLetterPdf(a, catalog))),
      ).toBe(true);
    },
  );

  it.each(cases)(
    "applicant %s: 250 to 350 words in three paragraphs, to the employer of its form",
    (_id, a) => {
      const letter = a.coverLetter;
      expect(letter.paragraphs).toHaveLength(3);
      const body = [letter.greeting, ...letter.paragraphs, letter.closing];
      const count = words(body.join(" ")).length + 2; // and the signed name
      expect(count).toBeGreaterThanOrEqual(250);
      expect(count).toBeLessThanOrEqual(350);
      const form = catalog.forms.find((f) => f.formId === letter.formId)!;
      const text = readPdfLines(coverLetterPdf(a, catalog)).join("\n");
      expect(text).toContain(form.employer);
      expect(text).toContain(`Re: ${form.role}`);
      expect(text).toContain(formatLetterDate(letter.date));
      expect(text).toContain(letter.closing);
      for (const key of LETTER_ONLY)
        expect(text).toContain(a.profile.contact[key]);
    },
  );

  it("refuses a form that is not in the catalog", () => {
    const a = applicants[0]!;
    expect(() => coverLetterPage(a, { forms: [] })).toThrow(LayoutError);
  });
});

describe("dates as people write them (BR-DOC-5)", () => {
  it("formats months", () => {
    expect(formatMonth("2027-05")).toBe("May 2027");
    expect(formatMonth("2025-08")).toBe("Aug 2025");
    expect(() => formatMonth("2027-13")).toThrow(LayoutError);
    expect(displayed("2016-07")).toBe("Jul 2016");
    expect(displayed("Ithaca")).toBe("Ithaca");
  });

  it("marks a graduation in or after the as-of month as expected", () => {
    const e = { start_date: "2025-08", graduation_date: "2027-05" };
    expect(educationDates(e, "2026-12")).toBe(
      "Aug 2025 \u2013 Expected May 2027",
    );
    expect(
      educationDates({ ...e, graduation_date: "2026-12" }, "2026-12"),
    ).toBe("Aug 2025 \u2013 Expected Dec 2026");
    expect(
      educationDates({ ...e, graduation_date: "2024-06" }, "2026-12"),
    ).toBe("Aug 2025 \u2013 Jun 2024");
    expect(educationDates({ start_date: "2023-01" }, "2026-12")).toBe(
      "Started Jan 2023",
    );
  });

  it("writes Present for a job without an end date", () => {
    expect(experienceDates({ start_date: "2025-09" })).toBe(
      "Sep 2025 \u2013 Present",
    );
    expect(
      experienceDates({ start_date: "2025-06", end_date: "2025-08" }),
    ).toBe("Jun 2025 \u2013 Aug 2025");
  });

  it("writes the letter date out", () => {
    expect(formatLetterDate("2026-12-01")).toBe("December 1, 2026");
    expect(formatLetterDate("2026-11-24")).toBe("November 24, 2026");
  });
});

describe("writeAll", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "jaa-resumes-"));
    cpSync(join(fixturesDir(), "forms.json"), join(dir, "forms.json"));
    for (const id of APPLICANT_IDS)
      cpSync(
        join(fixturesDir(), "applicants", id, "applicant.json"),
        join(dir, "applicants", id, "applicant.json"),
      );
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("writes both documents for every applicant under the names applicant.json gives", () => {
    const written = writeAll(dir);
    expect(written).toHaveLength(6);
    const catalog = readCatalog(dir);
    for (const id of APPLICANT_IDS) {
      const a = readApplicant(id, dir);
      const resume = readFileSync(
        join(dir, "applicants", id, a.documents.resume),
      );
      expect(resume.equals(Buffer.from(resumePdf(a)))).toBe(true);
      const letter = readFileSync(
        join(dir, "applicants", id, a.documents.cover_letter),
      );
      expect(letter.equals(Buffer.from(coverLetterPdf(a, catalog)))).toBe(true);
    }
  });
});

describe("PDF writer", () => {
  const printable = fc.string({
    unit: fc
      .integer({ min: 0x20, max: 0x7e })
      .map((c) => String.fromCharCode(c)),
    maxLength: 80,
  });
  const text = fc.record({
    x: fc.integer({ min: 0, max: 500 }),
    y: fc.integer({ min: 0, max: 780 }),
    text: fc.oneof(
      printable,
      fc.constantFrom("\u2022", "Aug 2025 \u2013 May 2027"),
    ),
    size: fc.constantFrom(9, 10, 11, 20),
    bold: fc.boolean(),
  });

  it("reads back every text run it wrote, across pages (property)", () => {
    check(
      fc.property(
        fc.array(fc.record({ texts: fc.array(text, { maxLength: 30 }) }), {
          minLength: 1,
          maxLength: 4,
        }),
        (pages) => {
          const full: PdfPage[] = pages.map((p) => ({ ...p, rules: [] }));
          const bytes = writePdf(full);
          expect(readPdfLines(bytes)).toEqual(
            full.flatMap((p) => p.texts.map((t) => t.text)),
          );
          expect(pageCount(bytes)).toBe(full.length);
        },
      ),
    );
  });

  it("refuses text it cannot store exactly, without echoing it", () => {
    const page = (t: string): PdfPage => ({
      texts: [{ x: 0, y: 0, text: t, size: 10 }],
      rules: [],
    });
    expect(() => writePdf([page("Zoë Quiñones")])).toThrow(PdfTextError);
    try {
      writePdf([page("Zoë Quiñones")]);
    } catch (err) {
      expect(String(err)).not.toContain("Zo");
    }
  });
});

describe("wrapToWidth", () => {
  it("keeps every word and stays within the width (property)", () => {
    check(
      fc.property(
        fc.array(fc.stringMatching(/^[a-z]{1,12}$/), { maxLength: 60 }),
        fc.integer({ min: 80, max: 500 }),
        (ws, width) => {
          const lines = wrapToWidth(ws.join(" "), width, 10);
          expect(lines.join(" ")).toBe(ws.join(" "));
          for (const line of lines)
            if (line.includes(" "))
              expect(textWidth(line, 10)).toBeLessThanOrEqual(width);
        },
      ),
    );
  });
});

describe("repoRoot", () => {
  it("finds the folder with fixtures/ and plugins/", () => {
    expect(
      readFileSync(
        join(repoRoot(), "fixtures", "applicants", "a", "applicant.json"),
        "utf8",
      ),
    ).toContain('"applicantId": "a"');
  });

  it("fails clearly outside the repository", () => {
    expect(() => repoRoot(join(tmpdir(), "x", "y.js"))).toThrow(
      /repository root/,
    );
  });
});

describe("isEntry", () => {
  it("matches the program's own name only", () => {
    expect(isEntry("resumes", "/x/server/.build/demo/resumes.js")).toBe(true);
    expect(isEntry("resumes", "C:\\x\\demo\\resumes.ts")).toBe(true);
    expect(isEntry("resumes", "/x/server/.build/demo/score.js")).toBe(false);
    expect(isEntry("resumes", undefined)).toBe(false);
  });
});
