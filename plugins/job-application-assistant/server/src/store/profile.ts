// Profile records in the database (C6, U2): the save and confirm plans of core/profile.ts run
// inside one withWrite each, so a second session waits and then sees the first one's rows
// (U2-CONC-1). Sources: U2 business-rules.md BR-PRO-2 to BR-PRO-13; nfr-design-patterns.md 1.
import type {
  Profile,
  ProfileRecord,
  ProfileRecordEdit,
  ProfileRecordInput,
  Result,
  Section,
} from "../types.js";
import {
  all,
  deleteBy,
  getBy,
  insert,
  isUniqueViolation,
  updateBy,
  withRead,
  withWrite,
  type Db,
} from "../db.js";
import {
  diffKeys,
  flatten,
  planConfirm,
  planSave,
  type Differing,
  type StoredRecord,
} from "../core/profile.js";
import { newId, toTimestamp, type Row } from "../core/schema.js";

function toStored(row: Row<"profile_records">): StoredRecord {
  return {
    id: row.id,
    section: row.section,
    fields: row.fields,
    confirmed: row.confirmed === 1,
    dedupeKey: row.dedupe_key,
  };
}

function storedRecords(db: Db): StoredRecord[] {
  return all(db, "profile_records").map(toStored);
}

export type RecordSummary = {
  id: string;
  section: Section;
  confirmed: boolean;
};
export type SaveResult = {
  added: number;
  duplicates: number;
  differing: Differing[];
  records: RecordSummary[];
};

/** BR-PRO-2, BR-PRO-3, BR-PRO-5, BR-PRO-13: new records unconfirmed; stored records unchanged. */
export function saveProfileRecords(
  db: Db,
  records: readonly ProfileRecordInput[],
  now: Date,
): SaveResult {
  const ts = toTimestamp(now);
  return withWrite(db, () => {
    const plan = planSave(storedRecords(db), records, () => newId("record"));
    let added = 0;
    let duplicates = plan.duplicates;
    const differing = [...plan.differing];
    for (const r of plan.inserts) {
      try {
        insert(db, "profile_records", {
          id: r.id,
          section: r.section,
          fields: r.fields,
          confirmed: 0,
          dedupe_key: r.dedupeKey,
          created_at: ts,
          updated_at: ts,
        });
        added += 1;
      } catch (err) {
        // Backstop of the unique index (nfr-design-patterns.md 1): never INTERNAL_ERROR.
        if (!isUniqueViolation(err)) throw err;
        const existing = getBy(
          db,
          "profile_records",
          "dedupe_key",
          r.dedupeKey,
        );
        if (existing === undefined) throw err;
        const keys = diffKeys(existing.fields, r.fields);
        if (keys.length === 0) duplicates += 1;
        else {
          differing.push({
            id: existing.id,
            section: existing.section,
            confirmed: existing.confirmed === 1,
            keys,
          });
        }
      }
    }
    const summary = storedRecords(db).map(({ id, section, confirmed }) => ({
      id,
      section,
      confirmed,
    }));
    return { added, duplicates, differing, records: summary };
  });
}

/**
 * BR-PRO-7 to BR-PRO-10: removals, whole-record edits, then the section confirmed, all in one
 * transaction; any problem fails the call and nothing changes.
 */
export function confirmProfileSection(
  db: Db,
  section: Section,
  edits: readonly ProfileRecordEdit[] | undefined,
  remove: readonly string[] | undefined,
  now: Date,
): Result<{ confirmed: number; removed: number; edited: number }> {
  const ts = toTimestamp(now);
  return withWrite(db, () => {
    const rows = all(db, "profile_records");
    const planned = planConfirm(rows.map(toStored), section, edits, remove);
    if (!planned.ok) {
      const { code, path, message } = planned.problem;
      // The wrapper's format for INVALID_INPUT (BR-VAL-3): the path and the rule, never a value.
      return code === "INVALID_INPUT"
        ? { ok: false, code, message: `Invalid input: ${path}: ${message}` }
        : { ok: false, code, message: `${path}: ${message}` };
    }
    const { plan } = planned;
    for (const id of plan.removeIds) deleteBy(db, "profile_records", "id", id);
    const byId = new Map(rows.map((r) => [r.id, r]));
    const edited = new Map(plan.updates.map((u) => [u.id, u]));
    // Edited records first take a temporary key, so edits that swap keys never meet the unique
    // index halfway; every edited record is in the section, so the next loop writes its result.
    for (const u of plan.updates) {
      const r = byId.get(u.id);
      if (r !== undefined) {
        updateBy(db, "profile_records", "id", {
          ...r,
          dedupe_key: `edit|${u.id}`,
          updated_at: ts,
        });
      }
    }
    for (const id of plan.confirmIds) {
      const r = byId.get(id);
      if (r === undefined) continue;
      const u = edited.get(id);
      updateBy(db, "profile_records", "id", {
        ...r,
        ...(u === undefined
          ? {}
          : { fields: u.fields, dedupe_key: u.dedupeKey }),
        confirmed: 1,
        updated_at: ts,
      });
    }
    return {
      ok: true,
      data: {
        confirmed: plan.confirmIds.length,
        removed: plan.removeIds.length,
        edited: plan.updates.length,
      },
    };
  });
}

/** `get_profile` (domain-entities.md 3): every record for the review, and the confirmed profile. */
export function getProfile(db: Db): {
  records: ProfileRecord[];
  profile: Profile;
} {
  return withRead(db, () => {
    const stored = storedRecords(db);
    return {
      records: stored.map(({ id, section, fields, confirmed }) => ({
        id,
        section,
        fields,
        confirmed,
      })),
      profile: flatten(stored),
    };
  });
}
