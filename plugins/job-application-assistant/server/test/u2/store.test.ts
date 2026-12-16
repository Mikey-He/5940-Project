import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  RowInvalidError,
  all,
  close,
  count,
  deleteBy,
  getBy,
  insert,
  isUniqueViolation,
  migrate,
  open,
  updateBy,
  withRead,
  withWrite,
  type Db,
} from "../../src/db.js";
import { newId, toTimestamp } from "../../src/core/schema.js";
import {
  confirmProfileSection,
  getProfile,
  saveProfileRecords,
} from "../../src/store/profile.js";
import { getDocumentRow, putDocument } from "../../src/store/documents.js";
import {
  APPLICATION_NOT_FOUND_MESSAGE,
  findAnswers,
  saveAnswer,
} from "../../src/store/answers.js";
import {
  immigrationFacts,
  sensitiveAnswers,
  setImmigrationFacts,
  setSensitiveAnswer,
} from "../../src/store/sensitive.js";
import {
  QUESTIONNAIRE_MISSING_MESSAGE,
  getQuestionnaire,
  saveQuestionnaire,
} from "../../src/store/questionnaire.js";
import { WEIGHTS_INVALID_MESSAGE } from "../../src/core/questionnaire.js";
import type { QuestionnaireInput } from "../../src/types.js";
import { textArb, yesNoArb } from "../arbitraries.js";
import { check } from "../pbt.js";

const NOW = new Date("2026-12-16T12:00:00Z");
const LATER = new Date("2026-12-17T09:30:00Z");

function freshDb(): Db {
  const db = open(":memory:");
  migrate(db);
  return db;
}
function using<T>(fn: (db: Db) => T): T {
  const db = freshDb();
  try {
    return fn(db);
  } finally {
    close(db);
  }
}

const contact = {
  section: "contact" as const,
  fields: { first_name: "Maya", last_name: "Lee", email: "maya@example.com" },
};
const cornell = {
  section: "education" as const,
  fields: { school: "Cornell University", degree: "BS", start_date: "2022-08" },
};
const acme = {
  section: "experience" as const,
  fields: { company: "Acme", title: "Analyst", start_date: "2024-06" },
};
const northwind = {
  section: "experience" as const,
  fields: { company: "Northwind", title: "Intern", start_date: "2023-06" },
};

describe("db keyed helpers (U1 change, U2 step 10)", () => {
  it("gets, updates and deletes by a schema column, and refuses any other column", () =>
    using((db) => {
      const ts = toTimestamp(NOW);
      const row = {
        category: "veteran" as const,
        id: newId("sensitive"),
        question: "Veteran status",
        answer: "No",
        saved_at: ts,
      };
      withWrite(db, () => insert(db, "sensitive_answers", row));
      expect(getBy(db, "sensitive_answers", "category", "veteran")).toEqual(
        row,
      );
      expect(
        getBy(db, "sensitive_answers", "category", "gender"),
      ).toBeUndefined();
      expect(
        withWrite(db, () =>
          updateBy(db, "sensitive_answers", "category", {
            ...row,
            answer: "Yes",
          }),
        ),
      ).toBe(1);
      expect(getBy(db, "sensitive_answers", "id", row.id)?.answer).toBe("Yes");
      expect(() =>
        getBy(db, "sensitive_answers", "nope; DROP TABLE answers" as "id", "x"),
      ).toThrow(RowInvalidError);
      expect(
        withWrite(db, () =>
          deleteBy(db, "sensitive_answers", "category", "veteran"),
        ),
      ).toBe(1);
      expect(all(db, "sensitive_answers")).toEqual([]);
    }));

  it("recognizes a unique-constraint error by its code", () =>
    using((db) => {
      const r = {
        id: newId("record"),
        section: "contact" as const,
        fields: { email: "a@b.c" },
        confirmed: 0 as const,
        dedupe_key: "contact",
        created_at: toTimestamp(NOW),
        updated_at: toTimestamp(NOW),
      };
      withWrite(db, () => insert(db, "profile_records", r));
      let caught: unknown;
      try {
        withWrite(db, () =>
          insert(db, "profile_records", { ...r, id: newId("record") }),
        );
      } catch (err) {
        caught = err;
      }
      expect(isUniqueViolation(caught)).toBe(true);
      expect(isUniqueViolation(new Error("x"))).toBe(false);
      expect(isUniqueViolation(null)).toBe(false);
    }));
});

describe("profile store (BR-PRO)", () => {
  it("saves new records unconfirmed in résumé order, and a re-run changes nothing (US-1.3)", () =>
    using((db) => {
      const first = saveProfileRecords(
        db,
        [contact, cornell, acme, northwind],
        NOW,
      );
      expect(first).toMatchObject({ added: 4, duplicates: 0, differing: [] });
      expect(first.records.map((r) => [r.section, r.confirmed])).toEqual([
        ["contact", false],
        ["education", false],
        ["experience", false],
        ["experience", false],
      ]);
      const before = all(db, "profile_records");
      const again = saveProfileRecords(
        db,
        [contact, cornell, acme, northwind],
        LATER,
      );
      expect(again).toMatchObject({ added: 0, duplicates: 4, differing: [] });
      expect(all(db, "profile_records")).toEqual(before);
    }));

  it("reports a differing record by key names and keeps the student's correction", () =>
    using((db) => {
      saveProfileRecords(db, [cornell], NOW);
      const [edu] = getProfile(db).records;
      if (edu === undefined) throw new Error("no record");
      expect(
        confirmProfileSection(
          db,
          "education",
          [
            {
              id: edu.id,
              fields: { ...cornell.fields, major: "Information Science" },
            },
          ],
          undefined,
          NOW,
        ),
      ).toEqual({ ok: true, data: { confirmed: 1, removed: 0, edited: 1 } });
      const rerun = saveProfileRecords(db, [cornell], LATER);
      expect(rerun.added).toBe(0);
      expect(rerun.differing).toEqual([
        { id: edu.id, section: "education", confirmed: true, keys: ["major"] },
      ]);
      expect(getProfile(db).profile["education[0].major"]).toBe(
        "Information Science",
      );
    }));

  it("confirms with removals and edits in one transaction and flattens only confirmed records", () =>
    using((db) => {
      saveProfileRecords(db, [contact, cornell, acme, northwind], NOW);
      const records = getProfile(db).records;
      const [, , a, n] = records;
      if (a === undefined || n === undefined)
        throw new Error("records missing");
      expect(getProfile(db).profile).toEqual({});
      expect(
        confirmProfileSection(
          db,
          "experience",
          [
            {
              id: n.id,
              fields: {
                company: "Northwind",
                title: "Data Intern",
                start_date: "2023-06",
              },
            },
          ],
          [a.id],
          LATER,
        ),
      ).toEqual({ ok: true, data: { confirmed: 1, removed: 1, edited: 1 } });
      expect(
        confirmProfileSection(db, "contact", undefined, undefined, LATER),
      ).toEqual({
        ok: true,
        data: { confirmed: 1, removed: 0, edited: 0 },
      });
      const { profile } = getProfile(db);
      expect(profile).toEqual({
        "contact.first_name": "Maya",
        "contact.last_name": "Lee",
        "contact.email": "maya@example.com",
        "contact.full_name": "Maya Lee",
        "experience[0].company": "Northwind",
        "experience[0].title": "Data Intern",
        "experience[0].start_date": "2023-06",
      });
      const stored = getBy(db, "profile_records", "id", n.id);
      expect(stored?.dedupe_key).toBe(
        "experience|northwind|data intern|2023-06",
      );
      expect(stored?.created_at).toBe(toTimestamp(NOW));
      expect(stored?.updated_at).toBe(toTimestamp(LATER));
    }));

  it("swaps two records' keys without meeting the unique index", () =>
    using((db) => {
      saveProfileRecords(db, [acme, northwind], NOW);
      const [a, n] = getProfile(db).records;
      if (a === undefined || n === undefined)
        throw new Error("records missing");
      const result = confirmProfileSection(
        db,
        "experience",
        [
          { id: a.id, fields: northwind.fields },
          { id: n.id, fields: acme.fields },
        ],
        undefined,
        LATER,
      );
      expect(result.ok).toBe(true);
      expect(getBy(db, "profile_records", "id", a.id)?.fields).toEqual(
        northwind.fields,
      );
    }));

  it("changes nothing when any part of the call fails (BR-PRO-8, BR-PRO-9)", () =>
    using((db) => {
      saveProfileRecords(db, [cornell, acme, northwind], NOW);
      const [e, a, n] = getProfile(db).records;
      if (e === undefined || a === undefined || n === undefined)
        throw new Error("records missing");
      const before = all(db, "profile_records");
      expect(
        confirmProfileSection(db, "experience", undefined, [a.id, e.id], LATER),
      ).toEqual({
        ok: false,
        code: "INVALID_INPUT",
        message: "Invalid input: remove[1]: record of another section",
      });
      expect(
        confirmProfileSection(
          db,
          "experience",
          [{ id: n.id, fields: acme.fields }],
          [],
          LATER,
        ),
      ).toMatchObject({
        ok: false,
        code: "INVALID_INPUT",
        message: "Invalid input: edits[0]: same entry as another record",
      });
      expect(
        confirmProfileSection(
          db,
          "experience",
          undefined,
          [newId("record")],
          LATER,
        ),
      ).toMatchObject({
        ok: false,
        code: "NOT_FOUND",
      });
      expect(all(db, "profile_records")).toEqual(before);
    }));
});

describe("documents store (BR-REG-5)", () => {
  it("keeps one row per kind, replaced on registration", () =>
    using((db) => {
      const abs =
        process.platform === "win32"
          ? "C:\\Users\\maya\\resume.pdf"
          : "/home/maya/resume.pdf";
      expect(getDocumentRow(db, "resume")).toBeUndefined();
      const first = putDocument(
        db,
        {
          kind: "resume",
          path: abs,
          fileName: "resume.pdf",
          size: 10,
          sha256: "a".repeat(64),
        },
        NOW,
      );
      const second = putDocument(
        db,
        {
          kind: "resume",
          path: abs,
          fileName: "resume.pdf",
          size: 12,
          sha256: "b".repeat(64),
        },
        LATER,
      );
      expect(second.id).not.toBe(first.id);
      expect(all(db, "documents")).toEqual([second]);
      expect(getDocumentRow(db, "resume")?.size_bytes).toBe(12);
      expect(getDocumentRow(db, "cover_letter")).toBeUndefined();
    }));
});

describe("answers store (BR-ANS-5 to BR-ANS-7)", () => {
  it("saves, refreshes an identical answer, and finds it", () =>
    using((db) => {
      const a = saveAnswer(
        db,
        {
          text: "I like data.",
          scope: { kind: "general" },
          question: "Why this role?",
        },
        NOW,
      );
      expect(a).toMatchObject({ ok: true, data: { refreshed: false } });
      const again = saveAnswer(
        db,
        {
          text: "I like data.",
          scope: { kind: "general" },
          question: "why THIS role",
        },
        LATER,
      );
      expect(
        again.ok && a.ok && again.data.id === a.data.id && again.data.refreshed,
      ).toBe(true);
      expect(all(db, "answers")).toHaveLength(1);
      expect(all(db, "answers")[0]?.saved_at).toBe(toTimestamp(LATER));
      const other = saveAnswer(
        db,
        {
          text: "I like data!",
          scope: { kind: "general" },
          question: "Why this role?",
        },
        LATER,
      );
      expect(other).toMatchObject({ ok: true, data: { refreshed: false } });
      expect(all(db, "answers")).toHaveLength(2);
      const found = findAnswers(
        db,
        { question: "Why do you want this role?" },
        LATER,
      );
      // Same scope, overlap and date: the order then follows the (random) IDs.
      expect(found.map((s) => s.text).sort()).toEqual([
        "I like data!",
        "I like data.",
      ]);
      expect(found[0]?.wordCount).toBe(3);
    }));

  it("refuses an application scope that names no application", () =>
    using((db) => {
      expect(
        saveAnswer(
          db,
          {
            text: "x",
            scope: { kind: "application", applicationId: newId("application") },
            question: "q",
          },
          NOW,
        ),
      ).toEqual({
        ok: false,
        code: "NOT_FOUND",
        message: APPLICATION_NOT_FOUND_MESSAGE,
      });
      const app = newId("application");
      withWrite(db, () =>
        insert(db, "applications", {
          id: app,
          company: "Acme",
          role: "Analyst",
          link: null,
          link_key: null,
          job_id: null,
          applied_at: null,
          status: "in_progress",
          student_edited_at: null,
          created_at: toTimestamp(NOW),
          updated_at: toTimestamp(NOW),
        }),
      );
      expect(
        saveAnswer(
          db,
          {
            text: "x",
            scope: { kind: "application", applicationId: app },
            question: "q",
          },
          NOW,
        ).ok,
      ).toBe(true);
    }));
});

describe("sensitive store (BR-SEN-1, BR-SEN-2)", () => {
  it("keeps one answer per category, replaced in place, and none by default", () =>
    using((db) => {
      expect(sensitiveAnswers(db)).toEqual({});
      const first = setSensitiveAnswer(
        db,
        {
          category: "sexual_orientation",
          question: "Sexual orientation",
          answer: "Decline to answer",
        },
        NOW,
      );
      setSensitiveAnswer(
        db,
        {
          category: "transgender",
          question: "Do you identify as transgender?",
          answer: "No",
        },
        NOW,
      );
      const second = setSensitiveAnswer(
        db,
        {
          category: "sexual_orientation",
          question: "How would you describe your sexual orientation?",
          answer: "Bisexual",
        },
        LATER,
      );
      expect(second.id).toBe(first.id);
      expect(sensitiveAnswers(db)).toEqual({
        sexual_orientation: "Bisexual",
        transgender: "No",
      });
    }));
});

describe("immigration facts store (BR-IMM-1, P-U2-12; U2 change request 1)", () => {
  const facts = {
    status: "F-1 student on OPT",
    authorizedNow: "yes",
    sponsorshipNow: "no",
    sponsorshipFuture: "yes",
  } as const;

  it("has no facts by default, saves all four together and replaces them", () =>
    using((db) => {
      expect(immigrationFacts(db)).toBeNull();
      setImmigrationFacts(db, facts, NOW);
      expect(immigrationFacts(db)).toEqual({
        ...facts,
        savedAt: toTimestamp(NOW),
      });
      const changed = {
        ...facts,
        status: "H-1B",
        sponsorshipNow: "yes",
      } as const;
      setImmigrationFacts(db, changed, LATER);
      expect(immigrationFacts(db)).toEqual({
        ...changed,
        savedAt: toTimestamp(LATER),
      });
      expect(withRead(db, () => count(db, "immigration_facts"))).toBe(1);
    }));

  it("P-U2-12: any saved facts read back unchanged", () =>
    using((db) =>
      check(
        fc.property(
          fc.record({
            status: textArb(1, 200),
            authorizedNow: yesNoArb,
            sponsorshipNow: yesNoArb,
            sponsorshipFuture: yesNoArb,
          }),
          (f) => {
            setImmigrationFacts(db, f, NOW);
            expect(immigrationFacts(db)).toEqual({
              ...f,
              savedAt: toTimestamp(NOW),
            });
          },
        ),
      ),
    ));
});

describe("questionnaire store (BR-QST-1 to BR-QST-4)", () => {
  const input: QuestionnaireInput = {
    roles: ["Data analyst"],
    industries: [],
    locations: ["New York"],
    arrangements: ["hybrid"],
    minPay: 80000,
    mustHaves: [],
    niceToHaves: [],
  };

  it("is missing until saved, then round-trips with defaults (P-U2-8 through the database)", () =>
    using((db) => {
      expect(getQuestionnaire(db)).toEqual({
        ok: false,
        code: "QUESTIONNAIRE_MISSING",
        message: QUESTIONNAIRE_MISSING_MESSAGE,
      });
      const saved = saveQuestionnaire(db, input, NOW);
      expect(saved).toEqual({
        ok: true,
        data: {
          ...input,
          weights: { skills: 0.5, interest: 0.3, niceToHaves: 0.2 },
          noResponseDays: 21,
        },
      });
      expect(getQuestionnaire(db)).toEqual(saved);
      const weights = { skills: 0.4, interest: 0.4, niceToHaves: 0.2 };
      saveQuestionnaire(db, { ...input, weights, noResponseDays: 14 }, LATER);
      const edited = saveQuestionnaire(db, { ...input, minPay: 95000 }, LATER);
      expect(edited).toMatchObject({
        ok: true,
        data: { minPay: 95000, weights, noResponseDays: 14 },
      });
      expect(all(db, "questionnaire")).toHaveLength(1);
    }));

  it("refuses weights that do not add up to 1 and stores nothing", () =>
    using((db) => {
      expect(
        saveQuestionnaire(
          db,
          {
            ...input,
            weights: { skills: 0.5, interest: 0.5, niceToHaves: 0.5 },
          },
          NOW,
        ),
      ).toEqual({
        ok: false,
        code: "WEIGHTS_INVALID",
        message: WEIGHTS_INVALID_MESSAGE,
      });
      expect(all(db, "questionnaire")).toEqual([]);
    }));
});
