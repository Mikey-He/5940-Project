// BR-CHK-6: the synthetic-data rules BR-DATA-2 to BR-DATA-5, read as BR-DATA-7 defines them;
// and BR-CHK-7: the committed résumés and cover letters equal a fresh generation (U6-TEST-3,
// U6-TEST-4, U6-SEC-6). Failures name the file, applicant and rule, never the value (U6-SEC-5).
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import {
  isReservedDomain,
  pageText,
  syntheticDataProblems,
} from "../../demo/checks.js";
import { readApplicants, readCatalog } from "../../demo/fixtures.js";
import { readPdfLines } from "../../demo/pdf.js";
import { coverLetterPdf, resumePdf } from "../../demo/resumes.js";
import type { Applicant } from "../../demo/schemas.js";
import { FIXTURES, fixtureFiles, readText } from "./files.js";

const applicants = readApplicants();
const catalog = readCatalog();
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** BR-DATA-7: profile values and saved answers, without month dates, at least 4 characters. */
function applicantValues(a: Applicant): string[] {
  const p = a.profile;
  const values = [
    ...Object.values(p.contact),
    ...[...p.education, ...p.experience].flatMap((e) => Object.values(e)),
    ...a.savedAnswers.map((s) => s.answer),
  ];
  return values.filter((v) => v.length >= 4 && !MONTH.test(v));
}

const pdfText = (rel: string) =>
  readPdfLines(readFileSync(join(FIXTURES, rel))).join("\n");

/** Everything of one applicant another applicant's value must not appear in. */
function applicantTexts(a: Applicant): [string, string][] {
  const dir = `applicants/${a.applicantId}`;
  return [
    [`${dir}/applicant.json`, readText(`${dir}/applicant.json`)],
    [`${dir}/${a.documents.resume}`, pdfText(`${dir}/${a.documents.resume}`)],
    [
      `${dir}/${a.documents.cover_letter}`,
      pdfText(`${dir}/${a.documents.cover_letter}`),
    ],
  ];
}

describe("BR-CHK-6: synthetic data (BR-DATA-2, 3, 5)", () => {
  const textFiles = fixtureFiles().filter((f) =>
    /\.(json|html|js|css)$/.test(f),
  );

  it.each(textFiles)("%s", (rel) => {
    expect(syntheticDataProblems(rel, readText(rel))).toEqual([]);
  });

  it.each(applicants.map((a) => [a.applicantId, a] as const))(
    "applicant %s: the PDFs and the website use reserved domains and phone numbers",
    (_id, a) => {
      for (const [file, text] of applicantTexts(a).slice(1))
        expect(syntheticDataProblems(file, text)).toEqual([]);
      const site = a.profile.contact["website"];
      expect(site === undefined || isReservedDomain(site)).toBe(true);
    },
  );
});

describe("BR-CHK-6: no applicant value elsewhere (BR-DATA-4, BR-DATA-7)", () => {
  it("no applicant's value appears in another applicant's data or documents", () => {
    const problems: string[] = [];
    for (const a of applicants) {
      const values = applicantValues(a).map((v) => v.toLowerCase());
      for (const other of applicants) {
        if (other === a) continue;
        for (const [file, text] of applicantTexts(other)) {
          const lower = text.toLowerCase();
          values.forEach((v, i) => {
            if (lower.includes(v))
              problems.push(
                `${file}: value ${i} of applicant ${a.applicantId}`,
              );
          });
        }
      }
    }
    expect(problems).toEqual([]);
  });

  it("no applicant's value appears in the text a form page shows", () => {
    const problems: string[] = [];
    for (const form of catalog.forms) {
      const text = pageText(readText(`forms${form.path}`)).toLowerCase();
      for (const a of applicants)
        applicantValues(a).forEach((v, i) => {
          if (text.includes(v.toLowerCase()))
            problems.push(
              `forms${form.path}: value ${i} of applicant ${a.applicantId}`,
            );
        });
    }
    expect(problems).toEqual([]);
  });
});

describe("BR-CHK-7: committed PDFs equal a fresh generation", () => {
  it.each(applicants.map((a) => [a.applicantId, a] as const))(
    "applicant %s",
    (_id, a) => {
      const dir = join(FIXTURES, "applicants", a.applicantId);
      const resume = readFileSync(join(dir, a.documents.resume));
      expect(resume.equals(Buffer.from(resumePdf(a))), "resume").toBe(true);
      const letter = readFileSync(join(dir, a.documents.cover_letter));
      expect(
        letter.equals(Buffer.from(coverLetterPdf(a, catalog))),
        "cover letter",
      ).toBe(true);
    },
  );
});
