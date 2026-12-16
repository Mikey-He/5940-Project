// The unique dedupe_key index as a backstop (U2 nfr-design-patterns.md 1, U2-CONC-1): if a row
// with the planned key appears between the plan and the insert, the record is counted as a
// duplicate or a differing record, never INTERNAL_ERROR. BEGIN IMMEDIATE makes this impossible in
// practice, so the test makes `insert` store the other row first and then fail as SQLite would.
import { describe, expect, it, vi } from "vitest";
import * as realDb from "../../src/db.js";
import { newId, toTimestamp } from "../../src/core/schema.js";
import { saveProfileRecords } from "../../src/store/profile.js";

vi.mock("../../src/db.js", async (importOriginal) => {
  const actual = await importOriginal<typeof import("../../src/db.js")>();
  return { ...actual, insert: vi.fn(actual.insert) };
});
const db =
  await vi.importActual<typeof import("../../src/db.js")>("../../src/db.js");

const NOW = new Date("2026-12-16T12:00:00Z");
const acme = {
  section: "experience" as const,
  fields: { company: "Acme", title: "Analyst", start_date: "2024-06" },
};

function racedInsert(otherFields: Record<string, string>, otherId: string) {
  vi.mocked(realDb.insert).mockImplementationOnce((conn, table, row) => {
    const r = row as { dedupe_key: string };
    db.insert(conn, "profile_records", {
      id: otherId,
      section: "experience",
      fields: otherFields,
      confirmed: 1,
      dedupe_key: r.dedupe_key,
      created_at: toTimestamp(NOW),
      updated_at: toTimestamp(NOW),
    });
    throw Object.assign(new Error("UNIQUE constraint failed"), {
      errcode: 2067,
    });
  });
}

describe("profile save under a concurrent insert of the same key", () => {
  it("counts an equal record as a duplicate", () => {
    const conn = db.open(":memory:");
    db.migrate(conn);
    racedInsert(acme.fields, newId("record"));
    expect(saveProfileRecords(conn, [acme], NOW)).toMatchObject({
      added: 0,
      duplicates: 1,
      differing: [],
    });
    db.close(conn);
  });

  it("reports a different record as differing, with key names only", () => {
    const conn = db.open(":memory:");
    db.migrate(conn);
    const other = newId("record");
    racedInsert({ ...acme.fields, location: "Ithaca" }, other);
    expect(saveProfileRecords(conn, [acme], NOW)).toMatchObject({
      added: 0,
      duplicates: 0,
      differing: [
        {
          id: other,
          section: "experience",
          confirmed: true,
          keys: ["location"],
        },
      ],
    });
    db.close(conn);
  });

  it("lets any other insert error through (the wrapper turns it into INTERNAL_ERROR)", () => {
    const conn = db.open(":memory:");
    db.migrate(conn);
    vi.mocked(realDb.insert).mockImplementationOnce(() => {
      throw new Error("disk I/O error");
    });
    expect(() => saveProfileRecords(conn, [acme], NOW)).toThrow(
      "disk I/O error",
    );
    expect(db.all(conn, "profile_records")).toEqual([]);
    db.close(conn);
  });
});
