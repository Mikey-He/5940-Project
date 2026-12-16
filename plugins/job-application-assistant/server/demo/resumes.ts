// Résumé and cover-letter generator (U6 logical component L7; business-logic-model.md section 5;
// BR-DOC-1 to BR-DOC-9, changed by change request 2; U6-REL-4, U6-TEST-4, BR-CHK-7).
// `npm run demo:resumes` writes resume.pdf and cover-letter.pdf for every applicant from its
// applicant.json and the form catalog. The same data always gives the same bytes. Every profile
// value is drawn whole in one text run, in its displayed form (`displayed`), so the CI text check
// can find it.
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { isEntry } from "./cli.js";
import { APPLICANT_IDS, readApplicant, readCatalog } from "./fixtures.js";
import { fixturesDir } from "./paths.js";
import {
  PAGE_HEIGHT,
  PAGE_WIDTH,
  textWidth,
  writePdf,
  type PdfPage,
} from "./pdf.js";
import type { Applicant, FormCatalog } from "./schemas.js";

type Entry = Record<string, string>;
const get = (e: Entry, key: string): string => e[key] ?? "";

const MONTHS = [
  "Jan",
  "Feb",
  "Mar",
  "Apr",
  "May",
  "Jun",
  "Jul",
  "Aug",
  "Sep",
  "Oct",
  "Nov",
  "Dec",
];
const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DASH = "–";
const BULLET = "•";
const MONTH = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Thrown when a document does not fit its page or its data does not match; no values. */
export class LayoutError extends Error {
  override name = "LayoutError";
}

/** BR-DOC-5: a month `2027-05` as people write it, "May 2027". */
export function formatMonth(month: string): string {
  const m = MONTH.exec(month);
  if (m === null) throw new LayoutError("A résumé date is not a month.");
  return `${MONTHS[Number(m[2]) - 1] ?? ""} ${m[1] ?? ""}`;
}

/** BR-DOC-8: the form in which a profile value appears on the résumé. */
export function displayed(value: string): string {
  return MONTH.test(value) ? formatMonth(value) : value;
}

/** BR-DOC-5: the dates of an education entry, relative to the résumé's as-of month. */
export function educationDates(e: Entry, asOf: string): string {
  const start = formatMonth(get(e, "start_date"));
  const end = e["graduation_date"];
  // U2 checkpoint 4 Question 1 A: "Started" so the one month is not read as an end date.
  if (end === undefined) return `Started ${start}`;
  const shown = formatMonth(end);
  return `${start} ${DASH} ${end >= asOf ? `Expected ${shown}` : shown}`;
}

/** BR-DOC-5: the dates of a job; one without an end date is current. */
export function experienceDates(e: Entry): string {
  const end = e["end_date"];
  const shown = end === undefined ? "Present" : formatMonth(end);
  return `${formatMonth(get(e, "start_date"))} ${DASH} ${shown}`;
}

/** A calendar date `2026-12-01` written out, "December 1, 2026" (BR-DOC-7). */
export function formatLetterDate(date: string): string {
  const [y, m, d] = date.split("-").map(Number);
  return `${MONTH_NAMES[(m ?? 1) - 1] ?? ""} ${d ?? 1}, ${y ?? 0}`;
}

/** Splits text at spaces into lines no wider than `width` points. */
export function wrapToWidth(
  text: string,
  width: number,
  size: number,
  bold = false,
): string[] {
  const out: string[] = [];
  let line = "";
  for (const word of text.split(" ")) {
    const next = line === "" ? word : `${line} ${word}`;
    if (line !== "" && textWidth(next, size, bold) > width) {
      out.push(line);
      line = word;
    } else line = next;
  }
  if (line !== "") out.push(line);
  return out;
}

// ---------- Page layout ----------

const MARGIN = 54;
const RIGHT = PAGE_WIDTH - MARGIN;
const BODY = 10;
const LEADING = 13;

type Run = { text: string; bold?: boolean };

/** Places lines from the top of one page; refuses to run past the bottom margin. */
class Page {
  readonly page: PdfPage = { texts: [], rules: [] };
  private y = PAGE_HEIGHT - MARGIN;

  get cursor(): number {
    return this.y;
  }

  gap(points: number): void {
    this.y -= points;
    if (this.y < MARGIN)
      throw new LayoutError("The document does not fit on one page.");
  }

  /** Runs side by side from the left margin (plus indent), and optional right-aligned text. */
  line(
    runs: Run[],
    right?: string,
    size = BODY,
    step = LEADING,
    indent = 0,
  ): void {
    this.gap(step);
    let x = MARGIN + indent;
    for (const run of runs) {
      if (run.text === "") continue;
      this.page.texts.push({
        x,
        y: this.y,
        text: run.text,
        size,
        bold: run.bold,
      });
      x += textWidth(run.text, size, run.bold);
    }
    if (right !== undefined) {
      this.page.texts.push({
        x: RIGHT - textWidth(right, size),
        y: this.y,
        text: right,
        size,
      });
    }
  }

  centered(text: string, size: number, bold: boolean, step: number): void {
    this.gap(step);
    const x = (PAGE_WIDTH - textWidth(text, size, bold)) / 2;
    this.page.texts.push({ x, y: this.y, text, size, bold });
  }

  /** BR-DOC-1: a bold capital heading with a horizontal rule under it. */
  heading(text: string): void {
    this.gap(8);
    this.line([{ text: text.toUpperCase(), bold: true }], undefined, 11, 13);
    this.page.rules.push({ x1: MARGIN, x2: RIGHT, y: this.y - 4, width: 0.6 });
    this.gap(4);
  }

  paragraph(text: string, size = BODY, step = LEADING): void {
    for (const l of wrapToWidth(text, RIGHT - MARGIN, size))
      this.line([{ text: l }], undefined, size, step);
  }

  /** BR-DOC-3: a bullet with its text wrapped under a hanging indent. */
  bullet(text: string): void {
    wrapToWidth(text, RIGHT - MARGIN - 16, BODY).forEach((l, i) => {
      if (i === 0) {
        this.line([{ text: BULLET }], undefined, BODY, LEADING, 5);
        this.page.texts.push({
          x: MARGIN + 16,
          y: this.y,
          text: l,
          size: BODY,
        });
      } else this.line([{ text: l }], undefined, BODY, LEADING, 16);
    });
  }
}

// ---------- Résumé (BR-DOC-1 to BR-DOC-6) ----------

const fullName = (a: Applicant): string =>
  `${get(a.profile.contact, "first_name")} ${get(a.profile.contact, "last_name")}`;

function educationSection(p: Page, a: Applicant): void {
  p.heading("Education");
  a.profile.education.forEach((e, i) => {
    const extra = a.resume.education[i];
    if (extra === undefined)
      throw new LayoutError(
        "Résumé education entries do not match the profile.",
      );
    if (i > 0) p.gap(4);
    p.line(
      [{ text: get(e, "school"), bold: true }, { text: `, ${extra.location}` }],
      educationDates(e, a.resume.asOf),
    );
    p.line(
      [{ text: `${get(e, "degree")} in ${get(e, "major")}` }],
      // U6 change request 6: the GPA is the profile's, written as the résumé shows it.
      e["gpa"] === undefined ? undefined : `GPA: ${e["gpa"]}`,
    );
    p.paragraph(`Relevant coursework: ${extra.coursework.join(", ")}`);
  });
}

function experienceSection(p: Page, a: Applicant, title: string): void {
  p.heading(title);
  a.profile.experience.forEach((e, i) => {
    const extra = a.resume.experience[i];
    if (extra === undefined)
      throw new LayoutError(
        "Résumé experience entries do not match the profile.",
      );
    if (i > 0) p.gap(4);
    p.line(
      [
        { text: get(e, "title"), bold: true },
        { text: `, ${get(e, "company")}, ${extra.location}` },
      ],
      experienceDates(e),
    );
    for (const b of extra.bullets) p.bullet(b);
  });
}

function projectsSection(p: Page, a: Applicant): void {
  p.heading("Projects");
  a.resume.projects.forEach((project, i) => {
    if (i > 0) p.gap(4);
    p.line(
      [{ text: project.name, bold: true }, { text: ` | ${project.context}` }],
      formatMonth(project.date),
    );
    for (const b of project.bullets) p.bullet(b);
  });
}

function skillsSection(p: Page, a: Applicant): void {
  p.heading("Skills");
  p.line([
    { text: "Languages: ", bold: true },
    { text: a.resume.skills.languages.join(", ") },
  ]);
  p.line([
    { text: "Tools: ", bold: true },
    { text: a.resume.skills.tools.join(", ") },
  ]);
}

function summarySection(p: Page, a: Applicant): void {
  p.heading("Summary");
  p.paragraph(a.resume.summary ?? "");
}

/** The résumé page of an applicant, in the order of its layout (BR-DOC-6). */
export function resumePage(a: Applicant): PdfPage {
  const p = new Page();
  const c = a.profile.contact;
  p.centered(fullName(a), 20, true, 20);
  p.centered(
    [
      `${get(c, "city")}, ${get(c, "state")}`,
      get(c, "email"),
      get(c, "phone"),
      get(c, "website"),
    ].join(" | "),
    9.5,
    false,
    16,
  );
  switch (a.resume.layout) {
    case "classic":
      educationSection(p, a);
      experienceSection(p, a, "Experience");
      projectsSection(p, a);
      skillsSection(p, a);
      break;
    case "summary_first":
      summarySection(p, a);
      skillsSection(p, a);
      educationSection(p, a);
      experienceSection(p, a, "Experience");
      projectsSection(p, a);
      break;
    case "experience_first":
      summarySection(p, a);
      experienceSection(p, a, "Professional Experience");
      educationSection(p, a);
      projectsSection(p, a);
      skillsSection(p, a);
      break;
  }
  return p.page;
}

// ---------- Cover letter (BR-DOC-7) ----------

/** The cover letter page: sender, date, employer, greeting, three paragraphs, sign-off. */
export function coverLetterPage(a: Applicant, catalog: FormCatalog): PdfPage {
  const letter = a.coverLetter;
  const form = catalog.forms.find((f) => f.formId === letter.formId);
  if (form === undefined)
    throw new LayoutError(
      "The cover letter names a form that is not in the catalog.",
    );
  const c = a.profile.contact;
  const p = new Page();
  const size = 11;
  const step = 15;
  const plain = (text: string, bold = false) =>
    p.line([{ text, bold }], undefined, size, step);
  p.line([{ text: fullName(a), bold: true }], undefined, 14, 16);
  plain(get(c, "street"));
  plain(`${get(c, "city")}, ${get(c, "state")} ${get(c, "postal_code")}`);
  plain(`${get(c, "email")} | ${get(c, "phone")}`);
  plain(get(c, "website"));
  p.gap(14);
  plain(formatLetterDate(letter.date));
  p.gap(14);
  plain(form.employer);
  plain(letter.employerCity);
  p.gap(10);
  plain(`Re: ${form.role}`, true);
  p.gap(10);
  plain(letter.greeting);
  for (const paragraph of letter.paragraphs) {
    p.gap(8);
    p.paragraph(paragraph, size, step);
  }
  p.gap(10);
  plain(letter.closing);
  p.gap(24);
  plain(fullName(a));
  return p.page;
}

export function resumePdf(a: Applicant): Uint8Array {
  return writePdf([resumePage(a)]);
}

export function coverLetterPdf(a: Applicant, catalog: FormCatalog): Uint8Array {
  return writePdf([coverLetterPage(a, catalog)]);
}

/** Writes both PDFs for every applicant; returns the paths written, relative to fixtures/. */
export function writeAll(fixtures = fixturesDir()): string[] {
  const catalog = readCatalog(fixtures);
  const written: string[] = [];
  for (const id of APPLICANT_IDS) {
    const a = readApplicant(id, fixtures);
    const pairs: [string, Uint8Array][] = [
      [a.documents.resume, resumePdf(a)],
      [a.documents.cover_letter, coverLetterPdf(a, catalog)],
    ];
    for (const [name, bytes] of pairs) {
      const rel = `applicants/${id}/${name}`;
      writeFileSync(join(fixtures, rel), bytes);
      written.push(rel);
    }
  }
  return written;
}

if (isEntry("resumes")) {
  for (const rel of writeAll()) process.stdout.write(`wrote fixtures/${rel}\n`);
}
