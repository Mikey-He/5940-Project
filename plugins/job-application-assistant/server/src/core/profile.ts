// Profile records (C6, U2): deduplication keys, field checks, the save and confirm plans and the
// flattened profile. Pure functions; src/store/profile.ts runs them inside one transaction.
// Sources: U2 domain-entities.md sections 1-3, business-rules.md BR-PRO-1 to BR-PRO-13.
import type {
  Profile,
  ProfileRecordEdit,
  ProfileRecordInput,
  Section,
} from "../types.js";
import { normalizeLabel } from "./labels.js";

/** `normalizeLabel`, then accents removed (U2 domain-entities.md 1). Idempotent (P-U2-1). */
export function normalizeKeyText(value: string): string {
  // NFC after dropping the marks puts back what NFD split without a mark (for example Hangul).
  return normalizeLabel(value)
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .normalize("NFC");
}

export const DEDUPE_KEY_MAX = 512;
const DATE_KEYS: ReadonlySet<string> = new Set([
  "start_date",
  "graduation_date",
  "end_date",
]);
const MONTH = /^\d{4}-(0[1-9]|1[0-2])$/;

/** The deduplication key of a record (domain-entities.md 2.2, Q3 A). */
export function dedupeKey(
  section: Section,
  fields: Readonly<Record<string, string>>,
): string {
  if (section === "contact") return "contact";
  const [first, second] =
    section === "education" ? ["school", "degree"] : ["company", "title"];
  const key = [
    section,
    normalizeKeyText(fields[first] ?? ""),
    normalizeKeyText(fields[second] ?? ""),
    fields["start_date"] ?? "",
  ].join("|");
  if (key.length <= DEDUPE_KEY_MAX) return key;
  // Never cut a surrogate pair in half, so the key stays valid text.
  const cut = /[\uD800-\uDBFF]/.test(key.charAt(DEDUPE_KEY_MAX - 1))
    ? DEDUPE_KEY_MAX - 1
    : DEDUPE_KEY_MAX;
  return key.slice(0, cut);
}

/** The names of the keys that were added, removed or changed, sorted (BR-PRO-3, BR-PRIV-3). */
export function diffKeys(
  stored: Readonly<Record<string, string>>,
  extracted: Readonly<Record<string, string>>,
): string[] {
  const names = new Set([...Object.keys(stored), ...Object.keys(extracted)]);
  return [...names].filter((k) => stored[k] !== extracted[k]).sort();
}

export type FieldProblem = { key: string; message: string };

/**
 * BR-PRO-4 and BR-PRO-6: a contact record may not hold the derived `full_name`, and every date is
 * a month `YYYY-MM`. Problems name the key and the rule, never the value (BR-PRIV-2).
 */
export function fieldProblems(
  section: Section,
  fields: Readonly<Record<string, string>>,
): FieldProblem[] {
  const problems: FieldProblem[] = [];
  for (const [key, value] of Object.entries(fields)) {
    if (section === "contact" && key === "full_name") {
      problems.push({ key, message: "derived from first and last name" });
    } else if (DATE_KEYS.has(key) && !MONTH.test(value)) {
      problems.push({ key, message: "must be a month written YYYY-MM" });
    }
  }
  return problems;
}

/** A stored record as the plans need it, in résumé order (`rowid`). */
export type StoredRecord = {
  id: string;
  section: Section;
  fields: Record<string, string>;
  confirmed: boolean;
  dedupeKey: string;
};

export type Differing = {
  id: string;
  section: Section;
  confirmed: boolean;
  keys: string[];
};

export type SavePlan = {
  inserts: {
    id: string;
    section: Section;
    fields: Record<string, string>;
    dedupeKey: string;
  }[];
  duplicates: number;
  differing: Differing[];
};

function sameFields(
  a: Readonly<Record<string, string>>,
  b: Readonly<Record<string, string>>,
): boolean {
  return diffKeys(a, b).length === 0;
}

/**
 * BR-PRO-2, BR-PRO-3, BR-PRO-5: new keys are inserted unconfirmed; a key already stored, or seen
 * earlier in the same call, is a duplicate when the fields are equal and differing otherwise. No
 * stored record is ever changed.
 */
export function planSave(
  stored: readonly StoredRecord[],
  records: readonly ProfileRecordInput[],
  newRecordId: () => string,
): SavePlan {
  const byKey = new Map<
    string,
    {
      id: string;
      section: Section;
      fields: Record<string, string>;
      confirmed: boolean;
    }
  >();
  for (const r of stored) byKey.set(r.dedupeKey, r);
  const plan: SavePlan = { inserts: [], duplicates: 0, differing: [] };
  for (const record of records) {
    const key = dedupeKey(record.section, record.fields);
    const first = byKey.get(key);
    if (first === undefined) {
      const id = newRecordId();
      const fields = { ...record.fields };
      byKey.set(key, { id, section: record.section, fields, confirmed: false });
      plan.inserts.push({
        id,
        section: record.section,
        fields,
        dedupeKey: key,
      });
    } else if (sameFields(first.fields, record.fields)) {
      plan.duplicates += 1;
    } else {
      plan.differing.push({
        id: first.id,
        section: first.section,
        confirmed: first.confirmed,
        keys: diffKeys(first.fields, record.fields),
      });
    }
  }
  return plan;
}

export type ConfirmProblem = {
  code: "NOT_FOUND" | "INVALID_INPUT";
  path: string;
  message: string;
};

export type ConfirmPlan = {
  removeIds: string[];
  updates: { id: string; fields: Record<string, string>; dedupeKey: string }[];
  confirmIds: string[];
};

/**
 * BR-PRO-7 to BR-PRO-10: removals, then whole-record edits, then every remaining record of the
 * section confirmed. Any problem fails the whole call, so nothing changes (all or nothing).
 */
export function planConfirm(
  stored: readonly StoredRecord[],
  section: Section,
  edits: readonly ProfileRecordEdit[] = [],
  remove: readonly string[] = [],
): { ok: true; plan: ConfirmPlan } | { ok: false; problem: ConfirmProblem } {
  const byId = new Map(stored.map((r) => [r.id, r]));
  const check = (id: string, path: string): ConfirmProblem | undefined => {
    const record = byId.get(id);
    if (record === undefined) {
      return {
        code: "NOT_FOUND",
        path,
        message: "no profile record has this ID",
      };
    }
    if (record.section !== section) {
      return {
        code: "INVALID_INPUT",
        path,
        message: "record of another section",
      };
    }
    return undefined;
  };
  for (const [i, id] of remove.entries()) {
    const problem = check(id, `remove[${i}]`);
    if (problem !== undefined) return { ok: false, problem };
  }
  const removed = new Set(remove);
  // Keys that stay in the table: every record not removed and not edited keeps its key.
  const edited = new Set(edits.map((e) => e.id));
  const taken = new Map<string, string>();
  for (const r of stored) {
    if (!removed.has(r.id) && !edited.has(r.id)) taken.set(r.dedupeKey, r.id);
  }
  const updates: ConfirmPlan["updates"] = [];
  for (const [i, edit] of edits.entries()) {
    const problem = check(edit.id, `edits[${i}].id`);
    if (problem !== undefined) return { ok: false, problem };
    if (removed.has(edit.id)) {
      return {
        ok: false,
        problem: {
          code: "INVALID_INPUT",
          path: `edits[${i}].id`,
          message: "also listed in remove",
        },
      };
    }
    const fieldProblem = fieldProblems(section, edit.fields)[0];
    if (fieldProblem !== undefined) {
      return {
        ok: false,
        problem: {
          code: "INVALID_INPUT",
          path: `edits[${i}].fields.${fieldProblem.key}`,
          message: fieldProblem.message,
        },
      };
    }
    const key = dedupeKey(section, edit.fields);
    const owner = taken.get(key);
    if (owner !== undefined && owner !== edit.id) {
      return {
        ok: false,
        problem: {
          code: "INVALID_INPUT",
          path: `edits[${i}]`,
          message: "same entry as another record",
        },
      };
    }
    taken.set(key, edit.id);
    updates.push({ id: edit.id, fields: { ...edit.fields }, dedupeKey: key });
  }
  const confirmIds = stored
    .filter((r) => r.section === section && !removed.has(r.id))
    .map((r) => r.id);
  return { ok: true, plan: { removeIds: [...remove], updates, confirmIds } };
}

/**
 * BR-PRO-11, BR-PRO-12 (Q7 A, Q1 A): confirmed records only, numbered per section from 0 in résumé
 * order; `contact.full_name` derived when both names are confirmed.
 */
export function flatten(
  records: readonly Pick<StoredRecord, "section" | "fields" | "confirmed">[],
): Profile {
  const profile: Profile = {};
  const index: Record<Section, number> = {
    contact: 0,
    education: 0,
    experience: 0,
  };
  for (const r of records) {
    if (!r.confirmed) continue;
    const prefix =
      r.section === "contact" ? "contact" : `${r.section}[${index[r.section]}]`;
    if (r.section !== "contact") index[r.section] += 1;
    for (const [key, value] of Object.entries(r.fields)) {
      profile[`${prefix}.${key}`] = value;
    }
  }
  const first = profile["contact.first_name"];
  const last = profile["contact.last_name"];
  delete profile["contact.full_name"];
  if (first !== undefined && last !== undefined) {
    profile["contact.full_name"] = `${first} ${last}`;
  }
  return profile;
}
