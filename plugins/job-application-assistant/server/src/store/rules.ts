// Rules in the database (C11, U4). Every function runs inside the caller's withWrite or withRead
// (U1 nfr-design-patterns.md 1.1), so `propose_rule` reads, checks and replaces in one transaction
// under the write lock (U4 nfr-design-patterns.md 2.2). Sources: U4 business-rules.md BR-LIFE-1 to
// BR-LIFE-5, BR-SCN-1; domain-entities.md 6 and 8.
import type { Field, Profile, Rule, RuleStep, RuleView } from "../types.js";
import {
  all,
  disableRule,
  enabledRule,
  failRule,
  getBy,
  insert,
  newestRules,
  type Db,
} from "../db.js";
import { flatten } from "../core/profile.js";
import { newId, toTimestamp, type Row } from "../core/schema.js";

/** At most this many rules are listed (domain-entities.md 8). */
export const MAX_LISTED_RULES = 500;

/** The steps as one comparable text, independent of key order (BR-LIFE-2 compares steps). */
function stepsKey(steps: readonly RuleStep[]): string {
  return JSON.stringify(steps.map((s) => [s.type, s.target, s.value ?? null]));
}

function toRule(row: Row<"rules">): Rule {
  return {
    id: row.id,
    controlFingerprint: row.control_fingerprint,
    label: row.label,
    fieldType: row.field_type,
    steps: row.steps,
    enabled: row.enabled === 1,
  };
}

/** C11 `ruleFor` (BR-USE-2): the one enabled rule for a control, or null. */
export function enabledFor(db: Db, controlFingerprint: string): Rule | null {
  const row = enabledRule(db, controlFingerprint);
  return row === undefined ? null : toRule(row);
}

export type ScanSources = {
  /** The flattened confirmed profile, for the sanitizer (BR-SAN-1). */
  confirmed: Profile;
  /** Every profile value with its flattened key, confirmed or not, for the scan (BR-SCN-1). */
  values: [string, string][];
  /** Every saved answer's text (BR-SCN-1). */
  answers: string[];
};

/** Reads what the sanitizer and the scan need, on every call (NFR Design Q2 A: no cache). */
export function scanSources(db: Db): ScanSources {
  const records = all(db, "profile_records").map((r) => ({
    section: r.section,
    fields: r.fields,
    confirmed: r.confirmed === 1,
  }));
  const everything = flatten(records.map((r) => ({ ...r, confirmed: true })));
  return {
    confirmed: flatten(records),
    values: Object.entries(everything),
    answers: all(db, "answers").map((a) => a.text),
  };
}

export type Replaced = {
  ruleId: string;
  created: boolean;
  disabledRuleId?: string;
};

/**
 * BR-LIFE-1, BR-LIFE-2: an identical enabled rule (same steps) is kept and nothing is written;
 * otherwise the enabled rule, if any, is disabled and the new rule stored as enabled. Runs inside
 * `propose_rule`'s withWrite, after the write lock is taken, so of two sessions the later replaces
 * the earlier (U4-CONC-1).
 */
export function replaceRule(
  db: Db,
  controlFingerprint: string,
  field: Pick<Field, "label" | "type">,
  steps: readonly RuleStep[],
  now: Date,
): Replaced {
  const ts = toTimestamp(now);
  const current = enabledRule(db, controlFingerprint);
  if (current !== undefined && stepsKey(current.steps) === stepsKey(steps))
    return { ruleId: current.id, created: false };
  if (current !== undefined) disableRule(db, current.id, ts);
  const id = newId("rule");
  insert(db, "rules", {
    id,
    control_fingerprint: controlFingerprint,
    label: field.label,
    field_type: field.type,
    steps: [...steps],
    enabled: 1,
    failures: 0,
    created_at: ts,
    disabled_at: null,
  });
  return current === undefined
    ? { ruleId: id, created: true }
    : { ruleId: id, created: true, disabledRuleId: current.id };
}

/**
 * C11 `noteReadBack` (BR-LIFE-3, BR-LIFE-4, BR-USE-5): a successful read-back changes nothing; a
 * failed one counts a failure and disables the rule in one statement. `disabled` is true only when
 * this call turned an enabled rule off. An unknown rule changes nothing.
 */
export function noteReadBack(
  db: Db,
  ruleId: string,
  success: boolean,
  now: Date,
): { disabled: boolean } {
  if (success) return { disabled: false };
  const before = getBy(db, "rules", "id", ruleId);
  if (before === undefined) return { disabled: false };
  failRule(db, ruleId, toTimestamp(now));
  return { disabled: before.enabled === 1 };
}

/** `list_rules` (domain-entities.md 8): newest first, at most 500, without steps or fingerprints. */
export function listRules(db: Db): RuleView[] {
  return newestRules(db, MAX_LISTED_RULES).map((r) => ({
    id: r.id,
    label: r.label,
    fieldType: r.field_type,
    stepCount: r.steps.length,
    enabled: r.enabled === 1,
    createdAt: r.created_at,
    disabledAt: r.disabled_at,
    failures: r.failures,
  }));
}
