import { describe, expect, it } from "vitest";
import fc from "fast-check";
import {
  DEDUPE_KEY_MAX,
  dedupeKey,
  diffKeys,
  fieldProblems,
  flatten,
  normalizeKeyText,
  planConfirm,
  planSave,
  type StoredRecord,
} from "../../src/core/profile.js";
import { newId } from "../../src/core/schema.js";
import type { ProfileRecordInput, Section } from "../../src/types.js";
import { check } from "../pbt.js";

const rec = (
  section: Section,
  fields: Record<string, string>,
  confirmed = false,
): StoredRecord => ({
  id: newId("record"),
  section,
  fields,
  confirmed,
  dedupeKey: dedupeKey(section, fields),
});

// Small pools, so generated records often share a key (P-U2-2, P-U2-3).
const recordArb: fc.Arbitrary<ProfileRecordInput> = fc.oneof(
  fc.record({
    section: fc.constant<Section>("contact"),
    fields: fc.record({
      first_name: fc.constantFrom("Maya", "Sam"),
      last_name: fc.constantFrom("Lee", "Okafor"),
      email: fc.constantFrom("maya@example.com", "sam@example.com"),
    }),
  }),
  fc.record({
    section: fc.constant<Section>("education"),
    fields: fc.record(
      {
        school: fc.constantFrom(
          "Cornell University",
          "Cornéll University",
          "State College",
        ),
        degree: fc.constantFrom("BS", "B.S.", "MPS"),
        start_date: fc.constantFrom("2022-08", "2024-08"),
        major: fc.constantFrom("Information Science", "Statistics"),
      },
      { requiredKeys: ["school"] },
    ),
  }),
  fc.record({
    section: fc.constant<Section>("experience"),
    fields: fc.record(
      {
        company: fc.constantFrom("Acme", "ACME", "Northwind"),
        title: fc.constantFrom("Analyst", "Intern"),
        start_date: fc.constantFrom("2023-06", "2024-06"),
        end_date: fc.constantFrom("2023-08", "2024-08"),
      },
      { requiredKeys: ["company"] },
    ),
  }),
);

/** Applies a save plan to an in-memory table, as the store does inside its transaction. */
function applySave(
  table: StoredRecord[],
  records: readonly ProfileRecordInput[],
) {
  const plan = planSave(table, records, () => newId("record"));
  const next = [
    ...table,
    ...plan.inserts.map((i) => ({ ...i, confirmed: false })),
  ];
  return { plan, next };
}

describe("normalizeKeyText (U2 domain-entities.md 1)", () => {
  it("normalizes like a label and drops accents", () => {
    expect(normalizeKeyText("  Cornéll   University* ")).toBe(
      "cornell university",
    );
    expect(normalizeKeyText("Université de Montréal (required)")).toBe(
      "universite de montreal",
    );
    expect(normalizeKeyText("B.S.")).toBe("b s");
    expect(normalizeKeyText("서울대학교")).toBe("서울대학교");
  });

  it("P-U2-1: is idempotent", () => {
    check(
      fc.property(fc.string({ unit: "grapheme" }), (s) => {
        const once = normalizeKeyText(s);
        expect(normalizeKeyText(once)).toBe(once);
      }),
    );
  });
});

describe("dedupeKey (domain-entities.md 2.2)", () => {
  it("builds one key per section", () => {
    expect(dedupeKey("contact", { email: "a@b.c" })).toBe("contact");
    expect(
      dedupeKey("education", {
        school: "Cornéll University",
        degree: "B.S.",
        start_date: "2022-08",
      }),
    ).toBe("education|cornell university|b s|2022-08");
    expect(dedupeKey("experience", { company: "ACME", title: "Analyst" })).toBe(
      "experience|acme|analyst|",
    );
    expect(dedupeKey("education", {})).toBe("education|||");
  });

  it("cuts a long key at 512 characters without splitting a surrogate pair", () => {
    const long = dedupeKey("experience", { company: "x".repeat(1000) });
    expect(long).toHaveLength(DEDUPE_KEY_MAX);
    const emoji = dedupeKey("experience", {
      company: "y".repeat(500) + "𠀀".repeat(20),
    });
    expect(emoji).toHaveLength(DEDUPE_KEY_MAX - 1); // the pair at 511-512 is left out whole
    expect(/[\uD800-\uDBFF]$/.test(emoji)).toBe(false); // no lone high surrogate at the end
  });
});

describe("fieldProblems (BR-PRO-4, BR-PRO-6)", () => {
  it("refuses a stored full name and any date that is not YYYY-MM", () => {
    expect(fieldProblems("contact", { full_name: "Maya Lee" })).toEqual([
      { key: "full_name", message: "derived from first and last name" },
    ]);
    expect(fieldProblems("experience", { full_name: "x" })).toEqual([]);
    for (const bad of [
      "present",
      "2024",
      "2024-13",
      "2024-00",
      "2024-6",
      "06/2024",
      "2024-06-01",
    ]) {
      expect(fieldProblems("experience", { end_date: bad })).toEqual([
        { key: "end_date", message: "must be a month written YYYY-MM" },
      ]);
    }
    expect(
      fieldProblems("education", {
        start_date: "2022-08",
        graduation_date: "2026-05",
      }),
    ).toEqual([]);
  });

  it("never puts the value in a problem (BR-PRIV-2)", () => {
    const [problem] = fieldProblems("education", { start_date: "Planted-77" });
    expect(JSON.stringify(problem)).not.toContain("Planted-77");
  });
});

describe("diffKeys", () => {
  it("names added, removed and changed keys, sorted, never values", () => {
    expect(
      diffKeys({ a: "1", b: "2", c: "3" }, { a: "1", b: "9", d: "4" }),
    ).toEqual(["b", "c", "d"]);
    expect(diffKeys({ a: "1" }, { a: "1" })).toEqual([]);
  });
});

describe("planSave (BR-PRO-2, BR-PRO-3, BR-PRO-5)", () => {
  it("adds new records, counts duplicates and reports differing ones by key name", () => {
    const stored = [
      rec(
        "education",
        { school: "Cornell University", degree: "BS", start_date: "2022-08" },
        true,
      ),
    ];
    const plan = planSave(
      stored,
      [
        {
          section: "education",
          fields: {
            school: "Cornéll University",
            degree: "BS",
            start_date: "2022-08",
          },
        },
        {
          section: "education",
          fields: {
            school: "Cornell University",
            degree: "BS",
            start_date: "2022-08",
            major: "IS",
          },
        },
        {
          section: "experience",
          fields: { company: "Acme", title: "Analyst" },
        },
        {
          section: "experience",
          fields: { company: "ACME", title: "analyst" },
        },
        {
          section: "experience",
          fields: { company: "Acme", title: "Analyst", location: "Ithaca" },
        },
      ],
      () => "rec_new",
    );
    expect(plan.inserts).toHaveLength(1);
    expect(plan.inserts[0]?.dedupeKey).toBe("experience|acme|analyst|");
    expect(plan.duplicates).toBe(0);
    expect(plan.differing).toEqual([
      {
        id: stored[0]?.id,
        section: "education",
        confirmed: true,
        keys: ["school"],
      },
      {
        id: stored[0]?.id,
        section: "education",
        confirmed: true,
        keys: ["major"],
      },
      {
        id: "rec_new",
        section: "experience",
        confirmed: false,
        keys: ["company", "title"],
      },
      {
        id: "rec_new",
        section: "experience",
        confirmed: false,
        keys: ["location"],
      },
    ]);
  });

  it("treats a second contact record in one call like any same-key record", () => {
    const plan = planSave(
      [],
      [
        { section: "contact", fields: { email: "a@b.c" } },
        { section: "contact", fields: { email: "a@b.c" } },
        { section: "contact", fields: { email: "x@y.z" } },
      ],
      () => "rec_c",
    );
    expect(plan.inserts).toHaveLength(1);
    expect(plan.duplicates).toBe(1);
    expect(plan.differing).toEqual([
      { id: "rec_c", section: "contact", confirmed: false, keys: ["email"] },
    ]);
  });

  it("P-U2-2: saving the same records twice adds nothing and changes nothing the second time", () => {
    check(
      fc.property(
        fc.array(recordArb, { minLength: 1, maxLength: 12 }),
        (records) => {
          const first = applySave([], records);
          const second = applySave(first.next, records);
          expect(second.plan.inserts).toEqual([]);
          expect(second.next).toEqual(first.next);
          // Every record of the second save is a duplicate of, or differs from, a stored one.
          expect(second.plan.duplicates + second.plan.differing.length).toBe(
            records.length,
          );
        },
      ),
    );
  });

  it("P-U2-3: stored keys are unique and there is one record per distinct key", () => {
    check(
      fc.property(
        fc.array(fc.array(recordArb, { maxLength: 8 }), { maxLength: 4 }),
        (batches) => {
          let table: StoredRecord[] = [];
          for (const batch of batches) table = applySave(table, batch).next;
          const keys = table.map((r) => r.dedupeKey);
          expect(new Set(keys).size).toBe(keys.length);
          const distinct = new Set(
            batches.flat().map((r) => dedupeKey(r.section, r.fields)),
          );
          expect(table).toHaveLength(distinct.size);
        },
      ),
    );
  });

  it("P-U2-4: a confirmed record is never changed by a later save", () => {
    check(
      fc.property(
        fc.array(recordArb, { minLength: 1, maxLength: 8 }),
        fc.array(recordArb, { maxLength: 8 }),
        (initial, later) => {
          const confirmed = applySave([], initial).next.map((r) => ({
            ...r,
            confirmed: true,
          }));
          const snapshot = structuredClone(confirmed);
          const { next } = applySave(confirmed, later);
          expect(next.slice(0, snapshot.length)).toEqual(snapshot);
        },
      ),
    );
  });
});

describe("planConfirm (BR-PRO-7 to BR-PRO-10)", () => {
  const a = rec("experience", {
    company: "Acme",
    title: "Analyst",
    start_date: "2023-06",
  });
  const b = rec("experience", {
    company: "Northwind",
    title: "Intern",
    start_date: "2024-06",
  });
  const e = rec("education", { school: "Cornell University", degree: "BS" });
  const stored = [e, a, b];

  it("removes, replaces whole records and confirms the rest of the section", () => {
    const result = planConfirm(
      stored,
      "experience",
      [{ id: b.id, fields: { company: "Northwind", title: "Data Intern" } }],
      [a.id],
    );
    expect(result).toEqual({
      ok: true,
      plan: {
        removeIds: [a.id],
        updates: [
          {
            id: b.id,
            fields: { company: "Northwind", title: "Data Intern" },
            dedupeKey: "experience|northwind|data intern|",
          },
        ],
        confirmIds: [b.id],
      },
    });
  });

  it("confirms nothing when the section has no records left (BR-PRO-10)", () => {
    const result = planConfirm([e], "experience");
    expect(result).toEqual({
      ok: true,
      plan: { removeIds: [], updates: [], confirmIds: [] },
    });
  });

  it("fails the whole call on an unknown ID, another section, a field problem or a key clash", () => {
    const problem = (r: ReturnType<typeof planConfirm>) =>
      r.ok ? undefined : r.problem;
    expect(
      problem(planConfirm(stored, "experience", [], [newId("record")])),
    ).toEqual({
      code: "NOT_FOUND",
      path: "remove[0]",
      message: "no profile record has this ID",
    });
    expect(
      problem(
        planConfirm(stored, "experience", [
          { id: e.id, fields: { company: "x" } },
        ]),
      ),
    ).toEqual({
      code: "INVALID_INPUT",
      path: "edits[0].id",
      message: "record of another section",
    });
    expect(
      problem(
        planConfirm(stored, "experience", [
          { id: a.id, fields: { company: "Acme", end_date: "now" } },
        ]),
      ),
    ).toEqual({
      code: "INVALID_INPUT",
      path: "edits[0].fields.end_date",
      message: "must be a month written YYYY-MM",
    });
    expect(
      problem(
        planConfirm(stored, "experience", [
          {
            id: a.id,
            fields: {
              company: "northwind",
              title: "INTERN",
              start_date: "2024-06",
            },
          },
        ]),
      ),
    ).toEqual({
      code: "INVALID_INPUT",
      path: "edits[0]",
      message: "same entry as another record",
    });
    expect(
      problem(
        planConfirm(stored, "experience", [
          { id: a.id, fields: { company: "Z" } },
          { id: b.id, fields: { company: "z" } },
        ]),
      ),
    ).toEqual({
      code: "INVALID_INPUT",
      path: "edits[1]",
      message: "same entry as another record",
    });
    expect(
      problem(
        planConfirm(
          stored,
          "experience",
          [{ id: a.id, fields: { company: "Q" } }],
          [a.id],
        ),
      ),
    ).toEqual({
      code: "INVALID_INPUT",
      path: "edits[0].id",
      message: "also listed in remove",
    });
  });

  it("allows an edit to take the key of a record removed in the same call", () => {
    const result = planConfirm(
      stored,
      "experience",
      [{ id: a.id, fields: { ...b.fields } }],
      [b.id],
    );
    expect(result.ok).toBe(true);
  });

  it("allows two edits to swap keys", () => {
    const result = planConfirm(stored, "experience", [
      { id: a.id, fields: { ...b.fields } },
      { id: b.id, fields: { ...a.fields } },
    ]);
    expect(result.ok).toBe(true);
  });

  it("refuses full_name in a contact edit", () => {
    const c = rec("contact", { first_name: "Maya" });
    const result = planConfirm([c], "contact", [
      { id: c.id, fields: { first_name: "Maya", full_name: "Maya Lee" } },
    ]);
    expect(result.ok ? undefined : result.problem.path).toBe(
      "edits[0].fields.full_name",
    );
  });
});

describe("flatten (BR-PRO-11, BR-PRO-12)", () => {
  it("numbers confirmed records per section in résumé order and derives the full name", () => {
    const profile = flatten([
      {
        section: "education",
        fields: { school: "Old School" },
        confirmed: false,
      },
      {
        section: "contact",
        fields: { first_name: "Maya", last_name: "Lee", city: "Ithaca" },
        confirmed: true,
      },
      {
        section: "education",
        fields: { school: "Cornell University" },
        confirmed: true,
      },
      { section: "experience", fields: { company: "Acme" }, confirmed: true },
      {
        section: "education",
        fields: { school: "State College" },
        confirmed: true,
      },
    ]);
    expect(profile).toEqual({
      "contact.first_name": "Maya",
      "contact.last_name": "Lee",
      "contact.city": "Ithaca",
      "contact.full_name": "Maya Lee",
      "education[0].school": "Cornell University",
      "education[1].school": "State College",
      "experience[0].company": "Acme",
    });
  });

  it("leaves the full name out unless both names are confirmed", () => {
    expect(
      flatten([
        { section: "contact", fields: { first_name: "Maya" }, confirmed: true },
      ]),
    ).toEqual({ "contact.first_name": "Maya" });
    expect(
      flatten([
        {
          section: "contact",
          fields: { first_name: "Maya", last_name: "Lee" },
          confirmed: false,
        },
      ]),
    ).toEqual({});
  });

  it("P-U2-5: only confirmed keys, indexes 0..n-1 per section, full name exactly when both names are there", () => {
    check(
      fc.property(
        fc.array(fc.record({ record: recordArb, confirmed: fc.boolean() }), {
          maxLength: 12,
        }),
        (items) => {
          const records = items.map((i) => ({
            ...i.record,
            confirmed: i.confirmed,
          }));
          const profile = flatten(records);
          for (const section of ["education", "experience"] as const) {
            const n = records.filter(
              (r) => r.confirmed && r.section === section,
            ).length;
            const indexes = new Set(
              Object.keys(profile)
                .filter((k) => k.startsWith(`${section}[`))
                .map((k) => Number(/\[(\d+)\]/.exec(k)?.[1])),
            );
            // Every generated record has at least one field, so every index appears.
            expect([...indexes].sort((x, y) => x - y)).toEqual([
              ...Array(n).keys(),
            ]);
          }
          const contact = records.filter(
            (r) => r.confirmed && r.section === "contact",
          );
          const last = contact.at(-1)?.fields;
          if (contact.length === 0) {
            expect(
              Object.keys(profile).some((k) => k.startsWith("contact.")),
            ).toBe(false);
          }
          const first = profile["contact.first_name"];
          const lastName = profile["contact.last_name"];
          if (first !== undefined && lastName !== undefined) {
            expect(profile["contact.full_name"]).toBe(`${first} ${lastName}`);
          } else {
            expect(profile["contact.full_name"]).toBeUndefined();
          }
          if (last !== undefined)
            expect(profile["contact.email"]).toBe(last["email"]);
        },
      ),
    );
  });
});
