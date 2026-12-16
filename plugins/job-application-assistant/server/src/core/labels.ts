// Label normalization, the section and synonym tables, and label keys (U1; BR-LBL-1 to BR-LBL-8;
// domain-entities.md section 6; business-logic-model.md 4.1). One table serves the fill planner
// (U3), the control fingerprints and the rule replay (U4). Tables change only by a reviewed
// contract change.
import type { Field, Section } from "../types.js";

// 6.1 Section table: normalized section headings per profile section.
export const SECTION_TABLE: Readonly<Record<Section, readonly string[]>> = {
  contact: [
    "contact",
    "contact information",
    "contact info",
    "contact details",
    "personal information",
    "personal details",
    "my information",
  ],
  education: [
    "education",
    "education history",
    "academic background",
    "academic history",
    "schools attended",
  ],
  experience: [
    "experience",
    "work experience",
    "professional experience",
    "employment",
    "employment history",
    "work history",
  ],
};

export type SynonymRow = {
  /** Index-free profile key, `section.field`; its first part is its profile section. */
  readonly key: string;
  /** Normalized labels. */
  readonly labels: readonly string[];
  /** Labels listed once but too generic to use without a resolved section ("Yes" rows). */
  readonly sectionNeeded?: readonly string[];
};

// 6.2 Synonym table. Shared labels (listed under keys of two sections) need a resolved section
// by construction (BR-LBL-4), so only "title" is marked here.
export const SYNONYM_TABLE: readonly SynonymRow[] = [
  { key: "contact.first_name", labels: ["first name", "given name"] },
  { key: "contact.last_name", labels: ["last name", "family name", "surname"] },
  { key: "contact.email", labels: ["email", "e mail", "email address"] },
  { key: "contact.phone", labels: ["phone", "mobile", "phone number"] },
  // U2 Functional Design Q1 A and CQ1 A (Mikey He, 2026-12-16), U6 change request 4. Full name
  // is derived from the first and last name, never stored (BR-PRO-12); a bare "address" stays out.
  { key: "contact.full_name", labels: ["full name"] },
  {
    key: "contact.street",
    labels: ["street", "street address", "address line 1"],
  },
  { key: "contact.city", labels: ["city"] },
  { key: "contact.state", labels: ["state", "state province"] },
  {
    key: "contact.postal_code",
    labels: ["zip", "zip code", "postal code", "zip postal code"],
  },
  { key: "contact.website", labels: ["website", "personal website"] },
  {
    key: "education.school",
    labels: ["school", "university", "institution", "school name"],
  },
  { key: "education.degree", labels: ["degree", "degree type"] },
  { key: "education.major", labels: ["major", "field of study", "discipline"] },
  { key: "education.start_date", labels: ["start date"] },
  {
    key: "education.graduation_date",
    labels: ["graduation date", "expected graduation", "end date"],
  },
  // U2 checkpoint 4 Question 2 A (Mikey He, 2026-12-16).
  {
    key: "education.gpa",
    labels: ["gpa", "grade point average", "cumulative gpa"],
  },
  {
    key: "experience.company",
    labels: ["company", "employer", "company name"],
  },
  {
    key: "experience.title",
    labels: ["title", "job title", "position"],
    sectionNeeded: ["title"],
  },
  { key: "experience.start_date", labels: ["start date"] },
  { key: "experience.end_date", labels: ["end date"] },
];

const TRAILING_MARKERS = ["*", "(required)", "(optional)"];

/**
 * BR-LBL-1: NFKC, lowercase, remove trailing required or optional markers, every character that
 * is not a letter or digit becomes a space, spaces collapsed and trimmed. Idempotent (BR-LBL-2).
 */
export function normalizeLabel(label: string): string {
  // NFKC again after lowercasing: lowercasing can leave text that NFKC would still change.
  let s = label.normalize("NFKC").toLowerCase().normalize("NFKC").trim();
  let removed = true;
  while (removed) {
    removed = false;
    for (const marker of TRAILING_MARKERS) {
      if (s.endsWith(marker)) {
        s = s.slice(0, s.length - marker.length).trim();
        removed = true;
      }
    }
  }
  return s.replace(/[^\p{L}\p{N}]+/gu, " ").trim();
}

/** A section heading normalized as a label, with one trailing number removed (BR-LBL-3). */
export function normalizeHeading(sectionText: string | undefined): string {
  return normalizeLabel(sectionText ?? "")
    .replace(/(^| )\p{Nd}+$/u, "")
    .trim();
}

const SECTION_BY_HEADING = new Map<string, Section>();
for (const [section, headings] of Object.entries(SECTION_TABLE) as [
  Section,
  readonly string[],
][]) {
  for (const heading of headings) SECTION_BY_HEADING.set(heading, section);
}

type Candidate = { key: string; section: Section; sectionNeeded: boolean };
const CANDIDATES_BY_LABEL = new Map<string, Candidate[]>();
for (const row of SYNONYM_TABLE) {
  const section = row.key.split(".")[0] as Section;
  for (const label of row.labels) {
    const list = CANDIDATES_BY_LABEL.get(label) ?? [];
    list.push({
      key: row.key,
      section,
      sectionNeeded: row.sectionNeeded?.includes(label) ?? false,
    });
    CANDIDATES_BY_LABEL.set(label, list);
  }
}

/** BR-LBL-3: the profile section of a heading by exact match, or null when unclear. */
export function resolveSection(
  sectionText: string | undefined,
): Section | null {
  const heading = normalizeHeading(sectionText);
  if (heading === "") return null;
  return SECTION_BY_HEADING.get(heading) ?? null;
}

/** True when the normalized label is listed in the synonym table. */
export function isTableLabel(label: string): boolean {
  return CANDIDATES_BY_LABEL.has(normalizeLabel(label));
}

/**
 * BR-LBL-4: the index-free profile key for a label in its section, or null when code must not
 * decide (no candidate, the label belongs to another section, or a shared or generic label whose
 * section is unclear).
 */
export function matchProfileKey(
  label: string,
  sectionText: string | undefined,
): string | null {
  const candidates = CANDIDATES_BY_LABEL.get(normalizeLabel(label));
  if (candidates === undefined) return null;
  const section = resolveSection(sectionText);
  if (section !== null) {
    return candidates.find((c) => c.section === section)?.key ?? null;
  }
  const only = candidates.length === 1 ? candidates[0] : undefined;
  return only !== undefined && !only.sectionNeeded ? only.key : null;
}

/** BR-LBL-6: the label key used in control fingerprints. Never contains a section index. */
export function labelKey(field: Pick<Field, "label" | "section">): string {
  const key = matchProfileKey(field.label, field.section);
  if (key !== null) return key;
  const label = normalizeLabel(field.label);
  if (CANDIDATES_BY_LABEL.has(label))
    return `label:${label}@${normalizeHeading(field.section)}`;
  return `label:${label}`;
}

/**
 * BR-LBL-5: table integrity. Returns the problems found (empty when the tables are sound): a
 * (profile section, label) pair mapped to two keys, a heading in two sections, a key whose
 * section is unknown, or a table entry that is not already normalized.
 */
export function checkTables(
  sections: Readonly<Record<string, readonly string[]>> = SECTION_TABLE,
  synonyms: readonly SynonymRow[] = SYNONYM_TABLE,
): string[] {
  const problems: string[] = [];
  const headingOwner = new Map<string, string>();
  for (const [section, headings] of Object.entries(sections)) {
    for (const heading of headings) {
      if (normalizeHeading(heading) !== heading)
        problems.push(`heading not normalized: ${heading}`);
      const owner = headingOwner.get(heading);
      if (owner !== undefined && owner !== section)
        problems.push(`heading in two sections: ${heading}`);
      headingOwner.set(heading, section);
    }
  }
  const pairOwner = new Map<string, string>();
  for (const row of synonyms) {
    const section = row.key.split(".")[0] ?? "";
    if (!(section in sections))
      problems.push(`unknown section in key: ${row.key}`);
    for (const label of row.labels) {
      if (normalizeLabel(label) !== label)
        problems.push(`label not normalized: ${label}`);
      const pair = `${section}|${label}`;
      const owner = pairOwner.get(pair);
      if (owner !== undefined && owner !== row.key)
        problems.push(`label mapped twice in ${section}: ${label}`);
      pairOwner.set(pair, row.key);
    }
    for (const label of row.sectionNeeded ?? []) {
      if (!row.labels.includes(label))
        problems.push(`section-needed label not listed: ${label}`);
    }
  }
  return problems;
}
