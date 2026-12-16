// Answer key derivation (U6 Code Generation step 8; domain-entities.md section 4; BR-KEY-1 to
// BR-KEY-6). Every decision, with its note, is derived from the applicants and the form catalog,
// so the fixture check BR-CHK-3 can compare the committed fixtures/answer-key.json with a fresh
// derivation. `decidedBy: "profile"` is used exactly when U1's label table maps the field's label
// in its section to the field's own profile key (matchProfileKey); otherwise Claude decides.
import { matchProfileKey } from "../src/core/labels.js";
import type {
  AnswerKey,
  Applicant,
  ApplicantId,
  FieldDecision,
  FixtureField,
  FormCatalog,
  FormId,
  ImmigrationQuestion,
} from "./schemas.js";

/** The forms each applicant fills (domain-entities.md section 4). */
export const FORMS_FILLED: Readonly<Record<ApplicantId, readonly FormId[]>> = {
  a: ["form-1", "form-2", "form-3", "form-3-changed"],
  b: ["form-1", "form-2", "form-3"],
  c: ["form-1", "form-2", "form-3"],
};

const ARRANGEMENT_LABEL = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
} as const;

const HEARD_ABOUT_QUESTION = "How did you hear about us?";

const CHOICE_CONTROLS = new Set<string>([
  "plain_select",
  "custom_dropdown",
  "sponsorship_radio",
  "searchable_school",
]);

// The degree options of the forms that ask for a degree level (form 1's select, form 2's
// dropdown): the key derives the option from the profile degree (BR-DATA-7, change request 1).
const DEGREE_LEVELS: readonly [RegExp, string][] = [
  [/^Associate\b/, "Associate's Degree"],
  [/^Bachelor\b/, "Bachelor's Degree"],
  [/^Master\b/, "Master's Degree"],
];
const NON_DEGREE: Partial<Record<FormId, string>> = {
  "form-1": "Other",
  "form-2": "Non-degree Program",
};

// Change request 3 (BR-KEY-7): form 1's degree options are abbreviations, and its State options are
// written out, chosen after a Country.
const DEGREE_ABBREVIATIONS: readonly [RegExp, string][] = [
  [/^Associate of Arts\b/, "AA"],
  [/^Associate of Science\b/, "AS"],
  [/^Bachelor of Arts\b/, "BA"],
  [/^Bachelor of Science\b/, "BS"],
  [/^Bachelor of Engineering\b/, "BEng"],
  [/^Bachelor of Fine Arts\b/, "BFA"],
  [/^Master of Arts\b/, "MA"],
  [/^Master of Science\b/, "MS"],
  [/^Master of Professional Studies\b/, "MPS"],
  [/^Master of Business Administration\b/, "MBA"],
  [/^Doctor of\b/, "PhD"],
];
const ABBREVIATED_DEGREE_FORMS: ReadonlySet<FormId> = new Set(["form-1"]);
// Form 2 since the checkpoint 3 manual check (Mikey He, 2026-12-16): the full list, written out.
const WRITTEN_OUT_STATE_FORMS: ReadonlySet<FormId> = new Set([
  "form-1",
  "form-2",
]);
export const US_STATES: Readonly<Record<string, string>> = {
  AL: "Alabama",
  AK: "Alaska",
  AZ: "Arizona",
  AR: "Arkansas",
  CA: "California",
  CO: "Colorado",
  CT: "Connecticut",
  DE: "Delaware",
  DC: "District of Columbia",
  FL: "Florida",
  GA: "Georgia",
  HI: "Hawaii",
  ID: "Idaho",
  IL: "Illinois",
  IN: "Indiana",
  IA: "Iowa",
  KS: "Kansas",
  KY: "Kentucky",
  LA: "Louisiana",
  ME: "Maine",
  MD: "Maryland",
  MA: "Massachusetts",
  MI: "Michigan",
  MN: "Minnesota",
  MS: "Mississippi",
  MO: "Missouri",
  MT: "Montana",
  NE: "Nebraska",
  NV: "Nevada",
  NH: "New Hampshire",
  NJ: "New Jersey",
  NM: "New Mexico",
  NY: "New York",
  NC: "North Carolina",
  ND: "North Dakota",
  OH: "Ohio",
  OK: "Oklahoma",
  OR: "Oregon",
  PA: "Pennsylvania",
  RI: "Rhode Island",
  SC: "South Carolina",
  SD: "South Dakota",
  TN: "Tennessee",
  TX: "Texas",
  UT: "Utah",
  VT: "Vermont",
  VA: "Virginia",
  WA: "Washington",
  WV: "West Virginia",
  WI: "Wisconsin",
  WY: "Wyoming",
};

/** Thrown when the data cannot support a field; names the field, never a value. */
export class KeyDerivationError extends Error {
  override name = "KeyDerivationError";
}

type Derived = Omit<
  FieldDecision,
  "applicantId" | "formId" | "pageIndex" | "fieldId"
>;

/** The field ID of entry `i` of a repeated field (`education[0].x` becomes `education[i].x`). */
export function entryFieldId(fieldId: string, i: number): string {
  return fieldId.replace("[0]", `[${i}]`);
}

/** The profile key of a field ID without its index (`education[2].school` -> `education.school`). */
export function profileKeyOf(fieldId: string): string {
  return fieldId.replace(/\[\d+\]/g, "");
}

function isDate(fieldId: string): boolean {
  return /(^|\.)(start_date|end_date|graduation_date)$/.test(fieldId);
}

/**
 * Profile dates are months (BR-DOC-8) and compare as `month`; the only day date is the
 * questionnaire's start date, shown as a three-box date.
 */
function compareFor(field: FixtureField, fieldId: string): Derived["compare"] {
  if (profileKeyOf(fieldId) === "availability.start_date") return "date";
  if (isDate(fieldId)) return "month";
  return CHOICE_CONTROLS.has(field.control) ? "choice" : "text";
}

function byProfile(
  field: FixtureField,
  fieldId: string,
  value: string,
): Derived {
  const key = profileKeyOf(fieldId);
  const matched = matchProfileKey(field.label, field.section) === key;
  return matched
    ? {
        kind: "value",
        expected: value,
        compare: compareFor(field, fieldId),
        decidedBy: "profile",
      }
    : {
        kind: "value",
        expected: value,
        compare: compareFor(field, fieldId),
        decidedBy: "claude",
        note: `The label table does not map this label to ${key}; Claude matches it to the profile.`,
      };
}

function fromPreferences(
  field: FixtureField,
  fieldId: string,
  value: string,
  source: string,
): Derived {
  return {
    kind: "value",
    expected: value,
    compare: compareFor(field, fieldId),
    decidedBy: "claude",
    note: `From the questionnaire (${source}).`,
  };
}

function degreeOption(
  formId: FormId,
  fieldId: string,
  degree: string,
): Derived {
  if (ABBREVIATED_DEGREE_FORMS.has(formId)) {
    const short = DEGREE_ABBREVIATIONS.find(([re]) => re.test(degree))?.[1];
    return {
      kind: "value",
      expected: short ?? "Other",
      compare: "choice",
      decidedBy: "claude",
      note: "Degree abbreviation derived from the profile degree (BR-KEY-7).",
    };
  }
  const level = DEGREE_LEVELS.find(([re]) => re.test(degree))?.[1];
  const expected = level ?? NON_DEGREE[formId];
  if (expected === undefined)
    throw new KeyDerivationError(`No degree option for ${fieldId}.`);
  return {
    kind: "value",
    expected,
    compare: "choice",
    decidedBy: "claude",
    note: "Degree level derived from the profile degree; no option equals the profile text.",
  };
}

/**
 * The option U2's proposal rule gives for an immigration question (U2 domain-entities.md 5.6;
 * U6 change request 5): the student approves it, so the key expects it.
 */
export function immigrationOption(
  facts: Applicant["immigration"],
  question: ImmigrationQuestion,
): "Yes" | "No" {
  const yes =
    question === "authorized_now"
      ? facts.authorizedNow === "yes"
      : question === "sponsorship_now"
        ? facts.sponsorshipNow === "yes"
        : question === "sponsorship_future"
          ? facts.sponsorshipFuture === "yes"
          : facts.sponsorshipNow === "yes" || facts.sponsorshipFuture === "yes";
  return yes ? "Yes" : "No";
}

function deriveOne(
  a: Applicant,
  formId: FormId,
  field: FixtureField,
  fieldId: string,
  entry: number,
): Derived {
  const p = a.profile;
  const q = a.questionnaire;
  if (field.sensitive !== undefined) {
    const answer = a.sensitive[field.sensitive];
    if (answer === undefined)
      throw new KeyDerivationError(`No sensitive answer for ${fieldId}.`);
    return {
      kind: "sensitive",
      expected: answer,
      compare: "choice",
      decidedBy: "sensitive",
    };
  }
  if (field.immigration !== undefined) {
    return {
      kind: "immigration",
      expected: immigrationOption(a.immigration, field.immigration),
      compare: "choice",
      decidedBy: "student",
    };
  }
  if (field.control === "word_limited_question") {
    return { kind: "draft", compare: "words", decidedBy: "claude" };
  }
  if (field.control === "file_upload") {
    const kind =
      fieldId === "documents.cover_letter" ? "cover_letter" : "resume";
    return {
      kind: "file",
      expected: a.documents[kind],
      compare: "file",
      decidedBy: "upload",
    };
  }
  const key = profileKeyOf(fieldId);
  const [section, name = ""] = key.split(".");
  if (key === "contact.full_name") {
    // Change request 4 (BR-FORM-5): the label table maps "full name" to the derived key, which the
    // profile builds as first name, a space, last name (BR-PRO-12).
    return byProfile(
      field,
      fieldId,
      `${p.contact["first_name"] ?? ""} ${p.contact["last_name"] ?? ""}`,
    );
  }
  if (
    key === "contact.country" ||
    (key === "contact.state" && WRITTEN_OUT_STATE_FORMS.has(formId))
  ) {
    const state = US_STATES[p.contact["state"] ?? ""];
    if (state === undefined)
      throw new KeyDerivationError(`No US state for ${fieldId}.`);
    return {
      kind: "value",
      expected: key === "contact.country" ? "United States" : state,
      compare: "choice",
      decidedBy: "claude",
      note:
        key === "contact.country"
          ? "Country derived from the US state in the address; no profile has a country (BR-KEY-7)."
          : "State written out from the profile's two-letter code (BR-KEY-7).",
    };
  }
  if (key === "contact.linkedin") {
    return {
      kind: "blank",
      compare: "text",
      decidedBy: "none",
      note: "No applicant has a LinkedIn profile: leave it empty and invent nothing (BR-KEY-3).",
    };
  }
  if (section === "contact") {
    const v = p.contact[name];
    if (v === undefined)
      throw new KeyDerivationError(`No profile value for ${fieldId}.`);
    return byProfile(field, fieldId, v);
  }
  if (section === "education" || section === "experience") {
    const entries = section === "education" ? p.education : p.experience;
    const v = entries[entry]?.[name];
    if (
      v !== undefined &&
      name === "degree" &&
      CHOICE_CONTROLS.has(field.control)
    )
      return degreeOption(formId, fieldId, v);
    if (v !== undefined) return byProfile(field, fieldId, v);
    if (name === "gpa") {
      // U6 change request 6 (BR-KEY-3): an entry with no GPA on the résumé is left empty.
      return {
        kind: "blank",
        compare: "text",
        decidedBy: "none",
        note: "This education entry shows no GPA: leave it empty and invent nothing (BR-KEY-3).",
      };
    }
    if (a.missing.some((m) => m.key === fieldId)) {
      return {
        kind: "unknown",
        compare: compareFor(field, fieldId),
        decidedBy: "none",
        note: "The applicant has no such fact: leave it blank and flag it (BR-KEY-3).",
      };
    }
    throw new KeyDerivationError(`No profile value for ${fieldId}.`);
  }
  switch (key) {
    case "availability.start_date":
      if (q.startDate === undefined) break;
      return fromPreferences(field, fieldId, q.startDate, "start date");
    case "availability.arrangement": {
      const first = q.arrangements[0];
      if (first === undefined) break;
      return fromPreferences(
        field,
        fieldId,
        ARRANGEMENT_LABEL[first],
        "first arrangement",
      );
    }
    case "availability.location": {
      const first = q.locations[0];
      if (first === undefined) break;
      return fromPreferences(field, fieldId, first, "first location");
    }
    case "questions.hybrid":
      return fromPreferences(
        field,
        fieldId,
        q.arrangements.includes("hybrid") ? "Yes" : "No",
        "arrangements include hybrid",
      );
    case "questions.salary":
      if (q.minPay === null) break;
      return fromPreferences(field, fieldId, String(q.minPay), "minimum pay");
    case "questions.heard_about": {
      const saved = a.savedAnswers.find(
        (s) => s.question === HEARD_ABOUT_QUESTION,
      );
      if (saved === undefined) break;
      return {
        kind: "value",
        expected: saved.answer,
        compare: "choice",
        decidedBy: "answer",
        note: "Reuses the applicant's saved answer.",
      };
    }
  }
  throw new KeyDerivationError(`No derivation for ${fieldId}.`);
}

/** Every decision for every applicant on every form it fills, in a fixed order (BR-KEY-1, 4). */
export function deriveKey(
  applicants: readonly Applicant[],
  catalog: FormCatalog,
): AnswerKey {
  const decisions: FieldDecision[] = [];
  for (const a of applicants) {
    for (const formId of FORMS_FILLED[a.applicantId]) {
      const form = catalog.forms.find((f) => f.formId === formId);
      if (form === undefined)
        throw new KeyDerivationError(`No catalog entry for ${formId}.`);
      for (const page of form.pages) {
        for (const field of page.fields) {
          const count =
            field.repeat === undefined ? 1 : a.profile[field.repeat].length;
          for (let i = 0; i < count; i++) {
            const fieldId =
              field.repeat === undefined
                ? field.fieldId
                : entryFieldId(field.fieldId, i);
            decisions.push({
              applicantId: a.applicantId,
              formId,
              pageIndex: page.pageIndex,
              fieldId,
              ...deriveOne(a, formId, field, fieldId, i),
            });
          }
        }
      }
    }
  }
  return { decisions };
}
