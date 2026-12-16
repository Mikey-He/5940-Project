// U6 Code Generation step 8: answer key derivation (BR-KEY-1 to BR-KEY-6). The committed key is
// compared with a fresh derivation by the fixture checks (BR-CHK-3).
import { describe, expect, it } from "vitest";
import { readApplicants, readCatalog } from "../../demo/fixtures.js";
import {
  FORMS_FILLED,
  KeyDerivationError,
  deriveKey,
  entryFieldId,
  immigrationOption,
  profileKeyOf,
} from "../../demo/key.js";
import type { Applicant } from "../../demo/schemas.js";

const applicants = readApplicants();
const catalog = readCatalog();
const key = deriveKey(applicants, catalog);

describe("deriveKey (BR-KEY)", () => {
  it("has one decision per field, entry, applicant and form filled (BR-KEY-1, BR-KEY-4)", () => {
    for (const a of applicants) {
      for (const formId of FORMS_FILLED[a.applicantId]) {
        const form = catalog.forms.find((f) => f.formId === formId);
        const expected = (form?.pages ?? []).flatMap((p) =>
          p.fields.flatMap((f) =>
            f.repeat === undefined
              ? [f.fieldId]
              : a.profile[f.repeat].map((_, i) => entryFieldId(f.fieldId, i)),
          ),
        );
        const got = key.decisions
          .filter((d) => d.applicantId === a.applicantId && d.formId === formId)
          .map((d) => d.fieldId);
        expect(got.sort()).toEqual(expected.sort());
      }
    }
    expect(key.decisions.length).toBeGreaterThanOrEqual(60); // BR-KEY-2
  });

  it("marks only applicant b's missing fact as unknown (BR-KEY-3)", () => {
    const unknown = key.decisions.filter((d) => d.kind === "unknown");
    expect(
      unknown.map((d) => `${d.applicantId} ${d.formId} ${d.fieldId}`),
    ).toEqual([
      "b form-2 education[2].graduation_date",
      "b form-3 education[2].graduation_date",
    ]);
  });

  it("expects LinkedIn and b's missing exchange-semester GPA left empty, invented by no one (BR-KEY-3, change requests 1 and 6)", () => {
    const blank = key.decisions.filter((d) => d.kind === "blank");
    expect(
      blank.map((d) => `${d.applicantId} ${d.formId} ${d.fieldId}`),
    ).toEqual([
      "a form-1 contact.linkedin",
      "b form-1 contact.linkedin",
      "b form-2 education[2].gpa",
      "c form-1 contact.linkedin",
    ]);
    for (const d of blank) {
      expect(d.expected).toBeUndefined();
      expect(d.decidedBy).toBe("none");
    }
  });

  it("compares profile dates by month and the questionnaire's start date by day (BR-SC1-2)", () => {
    for (const d of key.decisions) {
      if (!/(start_date|end_date|graduation_date)$/.test(d.fieldId)) continue;
      if (d.fieldId === "availability.start_date") {
        expect(d.compare).toBe("date");
        expect(d.expected).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      } else {
        expect(d.compare).toBe("month");
        if (d.kind === "value") expect(d.expected).toMatch(/^\d{4}-\d{2}$/);
      }
    }
  });

  it("derives degree options from the profile degree (BR-DATA-7)", () => {
    const degree = (applicantId: string, formId: string, fieldId: string) =>
      key.decisions.find(
        (d) =>
          d.applicantId === applicantId &&
          d.formId === formId &&
          d.fieldId === fieldId,
      )?.expected;
    expect(degree("a", "form-1", "education[0].degree")).toBe("BA"); // BR-KEY-7
    expect(degree("b", "form-1", "education[0].degree")).toBe("MS");
    expect(degree("c", "form-1", "education[0].degree")).toBe("MPS");
    expect(degree("a", "form-2", "education[0].degree")).toBe(
      "Bachelor's Degree",
    );
    expect(degree("b", "form-2", "education[0].degree")).toBe(
      "Master's Degree",
    );
    expect(degree("b", "form-2", "education[2].degree")).toBe(
      "Non-degree Program",
    );
    // Form 3 asks for the degree as text, so the profile text is expected there.
    expect(degree("b", "form-3", "education[2].degree")).toBe(
      "Exchange Semester",
    );
  });

  it("writes the state out on forms 1 and 2 and derives the country on form 1 (BR-KEY-7)", () => {
    const pick = (applicantId: string, formId: string, fieldId: string) =>
      key.decisions.find(
        (d) =>
          d.applicantId === applicantId &&
          d.formId === formId &&
          d.fieldId === fieldId,
      );
    for (const id of ["a", "b", "c"]) {
      expect(pick(id, "form-1", "contact.country")?.expected).toBe(
        "United States",
      );
      expect(pick(id, "form-1", "contact.state")?.expected).toBe("New York");
      expect(pick(id, "form-1", "contact.state")?.decidedBy).toBe("claude");
      expect(pick(id, "form-2", "contact.state")?.expected).toBe("New York");
    }
  });

  it("refuses a country it cannot derive, naming the field only", () => {
    const [a] = applicants;
    if (a === undefined) throw new Error("no applicants");
    const abroad: Applicant = {
      ...a,
      profile: { ...a.profile, contact: { ...a.profile.contact, state: "ON" } },
    };
    expect(() => deriveKey([abroad], catalog)).toThrow(
      /contact\.(country|state)/,
    );
  });

  it("expects every job on form 2's work experience (BR-KEY-4)", () => {
    for (const a of applicants) {
      const jobs = key.decisions.filter(
        (d) =>
          d.applicantId === a.applicantId &&
          d.formId === "form-2" &&
          d.fieldId.endsWith("].company"),
      );
      expect(jobs).toHaveLength(a.profile.experience.length);
    }
  });

  it("expects each applicant's fixed sensitive answers (BR-KEY-5)", () => {
    for (const d of key.decisions.filter((x) => x.kind === "sensitive")) {
      const a = applicants.find((x) => x.applicantId === d.applicantId);
      expect(Object.values(a?.sensitive ?? {})).toContain(d.expected);
      expect(d.decidedBy).toBe("sensitive");
    }
  });

  it("expects the option proposed from each applicant's immigration facts, approved by the student (BR-KEY-5, U6 change request 5)", () => {
    const imm = key.decisions.filter((x) => x.kind === "immigration");
    expect(imm).toHaveLength(20);
    for (const d of imm) {
      expect(d.decidedBy).toBe("student");
      expect(d.compare).toBe("choice");
      // The expected values did not change: b needs sponsorship, everyone may work now.
      const expected =
        d.fieldId === "eligibility.sponsorship"
          ? d.applicantId === "b"
            ? "Yes"
            : "No"
          : "Yes";
      expect(d.expected, `${d.applicantId} ${d.formId} ${d.fieldId}`).toBe(
        expected,
      );
    }
    const facts = {
      status: "x",
      authorizedNow: "no",
      sponsorshipNow: "yes",
      sponsorshipFuture: "no",
    } as const;
    expect(immigrationOption(facts, "authorized_now")).toBe("No");
    expect(immigrationOption(facts, "sponsorship_now")).toBe("Yes");
    expect(immigrationOption(facts, "sponsorship_future")).toBe("No");
    expect(immigrationOption(facts, "sponsorship_now_or_future")).toBe("Yes");
    expect(
      immigrationOption(
        { ...facts, sponsorshipNow: "no" },
        "sponsorship_now_or_future",
      ),
    ).toBe("No");
  });

  it("expects each GPA as the profile writes it, decided by the label table (U6 change request 6)", () => {
    const gpa = key.decisions.filter(
      (d) => d.fieldId.endsWith(".gpa") && d.kind === "value",
    );
    expect(gpa).toHaveLength(6);
    for (const d of gpa) {
      const a = applicants.find((x) => x.applicantId === d.applicantId);
      const i = Number(/\[(\d+)\]/.exec(d.fieldId)?.[1]);
      expect(d.formId).toBe("form-2");
      expect(d.expected).toBe(a?.profile.education[i]?.["gpa"]);
      expect(d.decidedBy).toBe("profile");
    }
  });

  it("lets code decide only where U1's label table maps the label (decidedBy profile)", () => {
    const byId = (formId: string, fieldId: string) =>
      key.decisions.find(
        (d) =>
          d.applicantId === "c" && d.formId === formId && d.fieldId === fieldId,
      );
    expect(byId("form-2", "contact.email")?.decidedBy).toBe("profile");
    expect(byId("form-3", "experience.title")?.decidedBy).toBe("profile");
    expect(byId("form-3", "education[1].degree")?.decidedBy).toBe("claude"); // "Title" under Education
    expect(byId("form-3", "education[1].graduation_date")?.decidedBy).toBe(
      "profile",
    ); // "End date"
    // Change request 4 (BR-FORM-5, U2 Functional Design Q1 A and CQ1 A): the new label entries.
    const fullName = byId("form-1", "contact.full_name");
    expect(fullName?.decidedBy).toBe("profile");
    expect(fullName?.expected).toMatch(/^\S+ \S+$/);
    for (const [formId, fieldId] of [
      ["form-1", "contact.city"],
      ["form-1", "contact.street"],
      ["form-1", "contact.postal_code"],
      ["form-1", "contact.website"],
      ["form-2", "contact.street"], // "Address Line 1"
      ["form-2", "contact.postal_code"], // "Postal Code"
    ] as const) {
      expect(byId(formId, fieldId)?.decidedBy, fieldId).toBe("profile");
    }
    // A State select listing written-out names stays Claude's (option matching is U3's).
    expect(byId("form-1", "contact.state")?.decidedBy).toBe("claude");
    expect(byId("form-2", "contact.state")?.decidedBy).toBe("claude");
    expect(byId("form-1", "contact.country")?.decidedBy).toBe("claude");
  });

  it("refuses data that cannot support a field, naming the field only", () => {
    const [a] = applicants;
    if (a === undefined) throw new Error("no applicants");
    const broken: Applicant = {
      ...a,
      profile: { ...a.profile, contact: { first_name: "Planted-Value-91" } },
    };
    let message = "";
    try {
      deriveKey([broken], catalog);
    } catch (err) {
      expect(err).toBeInstanceOf(KeyDerivationError);
      message = String(err);
    }
    expect(message).toContain("contact.");
    expect(message).not.toContain("Planted-Value-91");
  });

  it("maps field IDs to entries and profile keys", () => {
    expect(entryFieldId("education[0].school", 2)).toBe("education[2].school");
    expect(profileKeyOf("education[2].graduation_date")).toBe(
      "education.graduation_date",
    );
    expect(profileKeyOf("contact.email")).toBe("contact.email");
  });
});
