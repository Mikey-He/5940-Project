// The review core (U3; pure, no I/O): the checks of phase `filled`, the values the server keeps,
// `alreadyFilled` (BR-REF-1), each field's outcome (domain-entities.md 8), which rules ran, and the
// review list (domain-entities.md 9) with BR-APR-9's limits. Labels and reasons only, never values.
// Sources: U3 business-logic-model.md 3.2 and 3.3; business-rules.md BR-RB, BR-RFL, BR-TOF.
import type {
  ApprovedValue,
  DecidedBy,
  Field,
  FieldOutcome,
  NotTyped,
  NotTypedReason,
  OriginalValue,
  PlannedAction,
  ReadBack,
  ReasonCode,
  Result,
  ReviewList,
} from "../types.js";
import {
  REASON_TEXT,
  isChoice,
  needsFieldValue,
  optionMatches,
  withFieldValue,
} from "./plan.js";
import { expectedReadBack } from "./rules.js";
import { checkEligible, valuesMatch } from "./ruleSafety.js";

/** BR-APR-9: a labels-only group shows at most this many labels. */
export const LABEL_LIMIT = 25;

/** domain-entities.md 8: the review-list texts of the outcomes that are not planned reasons. */
export const OUTCOME_TEXT = {
  readback_mismatch: "the page shows a different value",
  not_checked: "could not be checked",
  failed: "could not be filled",
  undecided: "left blank for you to fill",
  ruleOff: "the saved fix stopped working and was turned off",
} as const;

/** What the server keeps for a planned page (domain-entities.md 6). */
export type KeptPlan = {
  fields: readonly Field[];
  plan: readonly PlannedAction[];
  expected: ReadonlyMap<string, string>;
  reasons: ReadonlyMap<string, ReasonCode>;
};

/** What phase `filled` adds (domain-entities.md 7). */
export type KeptFill = {
  approved: ReadonlyMap<string, ApprovedValue>;
  notTyped: ReadonlyMap<string, NotTypedReason>;
  alreadyFilled: readonly string[];
};

export type FieldResult = {
  ref: string;
  outcome: FieldOutcome;
  decidedBy: DecidedBy;
  /** The review-list reason of a field that is not `ok` or `skipped`. */
  reason?: string;
};

// ---------- Phase `filled` (business-logic-model.md 3.2) ----------

const NEEDS_DECISION: ReadonlySet<PlannedAction["action"]> = new Set([
  "ask_claude",
  "answer",
  "immigration",
  "upload",
]);

function invalid(message: string): Result<never> {
  return { ok: false, code: "INVALID_INPUT", message };
}

/**
 * BR-RUN-3 and business-logic-model.md 3.2 steps 2 to 4: every ref is in the plan and is not a
 * `skip`; every field that needs a decision is approved or left untyped; a rule's `{{field.value}}`
 * on a choice field with known options is one of them. Messages name refs, never values. The
 * schema already refused a ref twice in a list, in both lists, or untyped with an original.
 */
export function checkFilled(
  page: KeptPlan,
  originals: readonly OriginalValue[],
  approved: readonly ApprovedValue[],
  notTyped: readonly NotTyped[],
): Result<void> {
  const actions = new Map(page.plan.map((a) => [a.ref, a]));
  const lists: [string, readonly { ref: string }[]][] = [
    ["originalValues", originals],
    ["approvedValues", approved],
    ["notTyped", notTyped],
  ];
  for (const [name, list] of lists)
    for (const { ref } of list) {
      const action = actions.get(ref);
      if (action === undefined)
        return invalid(
          `${name}: ref "${ref}" is not a field of this page's plan.`,
        );
      if (action.action === "skip")
        return invalid(
          `${name}: ref "${ref}" is planned to stay as it is and is not typed.`,
        );
    }
  const decided = new Set([...approved, ...notTyped].map((x) => x.ref));
  const fields = new Map(page.fields.map((f) => [f.ref, f]));
  const approvedByRef = new Map(approved.map((a) => [a.ref, a]));
  for (const action of page.plan) {
    const needs =
      NEEDS_DECISION.has(action.action) ||
      (action.action === "rule" && needsFieldValue(action.steps));
    if (needs && !decided.has(action.ref))
      return invalid(
        `approvedValues: ref "${action.ref}" needs an approved value or a notTyped entry.`,
      );
    const value = approvedByRef.get(action.ref)?.value;
    const field = fields.get(action.ref);
    if (
      action.action === "rule" &&
      needsFieldValue(action.steps) &&
      value !== undefined &&
      field !== undefined &&
      isChoice(field) &&
      (field.options?.length ?? 0) > 0 &&
      !(field.options ?? []).some((o) => optionMatches(o, value))
    )
      return invalid(
        `approvedValues: ref "${action.ref}" is a choice field, and its value must be one of its options.`,
      );
  }
  return { ok: true, data: undefined };
}

/**
 * The value each ref is compared with (domain-entities.md 6): for a rule waiting for
 * `{{field.value}}`, the expected read-back once the approved value is put in; otherwise the
 * approved value when there is one, else the value the server computed.
 */
export function keptValues(
  page: KeptPlan,
  approved: ReadonlyMap<string, ApprovedValue>,
): Map<string, string> {
  const out = new Map<string, string>();
  for (const action of page.plan) {
    const value = approved.get(action.ref)?.value;
    let kept: string | undefined;
    if (
      action.action === "rule" &&
      needsFieldValue(action.steps) &&
      value !== undefined
    )
      kept = expectedReadBack(withFieldValue(action.steps, value));
    else kept = value ?? page.expected.get(action.ref);
    if (kept !== undefined) out.set(action.ref, kept);
  }
  return out;
}

/** BR-REF-1: the refs whose original value already matches the kept value, in input order. */
export function alreadyFilled(
  originals: readonly OriginalValue[],
  kept: ReadonlyMap<string, string>,
): string[] {
  return originals
    .filter((o) => {
      const value = kept.get(o.ref);
      return value !== undefined && valuesMatch(value, o.value);
    })
    .map((o) => o.ref);
}

// ---------- Phase `verified` (business-logic-model.md 3.3) ----------

function plannedBlank(
  action: PlannedAction,
  approved: ApprovedValue | undefined,
): boolean {
  return (
    action.action === "skip" ||
    (action.action === "sensitive" &&
      action.value === null &&
      approved === undefined)
  );
}

/** The planned reason's text, or the fixed text for a field left undecided without one. */
function blankReason(page: KeptPlan, ref: string): string {
  const code = page.reasons.get(ref);
  return code === undefined ? OUTCOME_TEXT.undecided : REASON_TEXT[code];
}

/**
 * domain-entities.md 8: one outcome per planned field. Untyped and planned-blank fields first,
 * then a failed fill, then a value that could not be read, then the comparison. A field with no
 * read-back, or no kept value, could not be checked.
 */
export function outcomes(
  page: KeptPlan,
  fill: KeptFill,
  readBacks: readonly ReadBack[],
): FieldResult[] {
  const reads = new Map(readBacks.map((r) => [r.ref, r]));
  const kept = keptValues(page, fill.approved);
  return page.plan.map((action): FieldResult => {
    const ref = action.ref;
    const untyped = fill.notTyped.get(ref);
    if (untyped === "student_skipped")
      return { ref, outcome: "skipped", decidedBy: "none" };
    if (untyped === "long_value")
      return {
        ref,
        outcome: "flagged",
        decidedBy: "none",
        reason: REASON_TEXT.long_value,
      };
    if (
      untyped === "claude_undecided" ||
      plannedBlank(action, fill.approved.get(ref))
    )
      return {
        ref,
        outcome: "flagged",
        decidedBy: "none",
        reason: blankReason(page, ref),
      };
    const read = reads.get(ref);
    const decidedBy: DecidedBy =
      action.action === "rule" ? "rule" : (read?.decidedBy ?? "none");
    if (read?.failed === true)
      return { ref, outcome: "failed", decidedBy, reason: OUTCOME_TEXT.failed };
    const value = kept.get(ref);
    if (read === undefined || read.value === null || value === undefined)
      return {
        ref,
        outcome: "not_checked",
        decidedBy,
        reason: OUTCOME_TEXT.not_checked,
      };
    return valuesMatch(value, read.value)
      ? { ref, outcome: "ok", decidedBy }
      : {
          ref,
          outcome: "readback_mismatch",
          decidedBy,
          reason: OUTCOME_TEXT.readback_mismatch,
        };
  });
}

/** BR-RB-5: the rules that ran on this page and whether each read back correctly. */
export function ruleChecks(
  page: KeptPlan,
  fill: KeptFill,
  results: readonly FieldResult[],
): { ruleId: string; success: boolean }[] {
  const outcomeOf = new Map(results.map((r) => [r.ref, r.outcome]));
  const skipped = new Set(fill.alreadyFilled);
  const out: { ruleId: string; success: boolean }[] = [];
  for (const action of page.plan) {
    if (action.action !== "rule") continue;
    if (fill.notTyped.has(action.ref) || skipped.has(action.ref)) continue;
    out.push({
      ruleId: action.ruleId,
      success: outcomeOf.get(action.ref) === "ok",
    });
  }
  return out;
}

// ---------- The review list (domain-entities.md 9) ----------

function labelGroup(labels: readonly string[]): {
  labels: string[];
  total: number;
} {
  return { labels: labels.slice(0, LABEL_LIMIT), total: labels.length };
}

const NEVER_TAUGHT: ReadonlySet<PlannedAction["action"]> = new Set([
  "sensitive",
  "immigration",
  "upload",
  "answer",
]);

/** BR-TOF-1: a failed or mismatched field, or an `ask_claude` left blank, that U4 allows. */
function teachable(
  field: Field,
  action: PlannedAction,
  outcome: FieldOutcome,
): boolean {
  if (NEVER_TAUGHT.has(action.action)) return false;
  const offered =
    outcome === "failed" ||
    outcome === "readback_mismatch" ||
    // Only a control that could not take the profile's value; never a field blank because the
    // profile has no value for it (BR-TOF-1, walkthrough finding 8).
    (action.action === "ask_claude" &&
      action.reason === REASON_TEXT.options_differ &&
      outcome === "flagged");
  return offered && checkEligible(field).ok;
}

/**
 * The review list: one group per field by how its value was decided, flagged fields with their
 * reasons, the rules turned off on this page, the fields a fix can be taught for, and `ready`.
 */
export function reviewList(
  page: KeptPlan,
  fill: KeptFill,
  results: readonly FieldResult[],
  disabledRules: readonly string[],
): ReviewList {
  const fields = new Map(page.fields.map((f) => [f.ref, f]));
  const actions = new Map(page.plan.map((a) => [a.ref, a]));
  const off = new Set(disabledRules);
  const groups = {
    profile: [] as string[],
    rule: [] as string[],
    claude: [] as string[],
    approvedByYou: [] as string[],
    answers: [] as string[],
    uploads: [] as string[],
    flagged: [] as { label: string; reason: string }[],
    skipped: [] as string[],
  };
  const teachOffer: string[] = [];
  for (const r of results) {
    const field = fields.get(r.ref);
    const action = actions.get(r.ref);
    if (field === undefined || action === undefined) continue;
    const label = field.label;
    if (r.outcome === "skipped") {
      groups.skipped.push(label);
      continue;
    }
    if (r.outcome !== "ok") {
      const ruleOff =
        action.action === "rule" &&
        off.has(action.ruleId) &&
        r.outcome !== "flagged";
      groups.flagged.push({
        label,
        reason: ruleOff ? OUTCOME_TEXT.ruleOff : (r.reason ?? ""),
      });
      if (teachable(field, action, r.outcome) && !teachOffer.includes(label))
        teachOffer.push(label);
      continue;
    }
    const approved = fill.approved.get(r.ref);
    if (
      action.action === "immigration" ||
      approved?.decidedBy === "student" ||
      approved?.changedByStudent === true
    )
      groups.approvedByYou.push(label);
    else if (action.action === "fill" || action.action === "sensitive")
      groups.profile.push(label);
    else if (action.action === "rule") groups.rule.push(label);
    // An ask_claude field filled with the student's saved answer is one of their answers, not
    // Claude's decision (FR-2.3 version 2.13, domain-entities.md 9).
    else if (action.action === "answer" || approved?.decidedBy === "answer")
      groups.answers.push(label);
    else if (action.action === "upload") groups.uploads.push(label);
    else groups.claude.push(label);
  }
  return {
    groups: {
      ...groups,
      profile: labelGroup(groups.profile),
      rule: labelGroup(groups.rule),
    },
    alreadyFilled: fill.alreadyFilled.length,
    disabledRules: [...off],
    teachOffer,
    ready: results.every((r) => r.outcome === "ok" || r.outcome === "skipped"),
  };
}

// ---------- The fill sheet (domain-entities.md 8) ----------

/**
 * US-9.4: nothing is read back, so at close a field with a value the server planned gets
 * `not_checked`, and any other field `flagged`.
 */
export function sheetOutcomes(page: KeptPlan): FieldResult[] {
  return page.plan.map((action): FieldResult => {
    const ref = action.ref;
    if (!page.expected.has(ref))
      return {
        ref,
        outcome: "flagged",
        decidedBy: "none",
        reason: blankReason(page, ref),
      };
    const decidedBy: DecidedBy =
      action.action === "rule"
        ? "rule"
        : action.action === "sensitive"
          ? "sensitive"
          : "profile";
    return {
      ref,
      outcome: "not_checked",
      decidedBy,
      reason: OUTCOME_TEXT.not_checked,
    };
  });
}
