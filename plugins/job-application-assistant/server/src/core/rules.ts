// Rule core (C12, U4; pure, no I/O): step shapes, value kinds, profile references, resolving a rule
// for one field, and the time limits shared by Claude's skill and the replay. The safety checks
// (eligibility, sanitizer, scan, valuesMatch) are in core/ruleSafety.ts. Sources: U4
// domain-entities.md 1 to 5, business-rules.md BR-RSH, BR-STV, BR-USE-2; nfr-design-patterns.md 4.
import type {
  Profile,
  ResolvedStep,
  Result,
  RuleStep,
  StepTarget,
  StepType,
} from "../types.js";

/** Each step waits at most this long (BR-RSH-4, U4-PERF-2). */
export const STEP_LIMIT_MS = 5000;
/** A whole rule runs at most this long (BR-RSH-4; U4 NFR Requirements Q3 A). */
export const RULE_LIMIT_MS = 20000;
/** The list fallback looks again this long after the first new list appears (BR-RSH-6; NFR Design Q5 A). */
export const LIST_SETTLE_MS = 250;

/** Claude puts the value already decided for the field here at fill time (domain-entities.md 2). */
export const FIELD_VALUE = "{{field.value}}";

export type ReferenceSection = "contact" | "education" | "experience";
export type Reference = { section: ReferenceSection; key: string };

const REFERENCE =
  /^\{\{profile\.(contact|education|experience)\.([a-z0-9_]{1,64})\}\}$/;

/** domain-entities.md 1: the section and key of a whole-value reference, or null. */
export function parseReference(value: string): Reference | null {
  const m = REFERENCE.exec(value);
  if (m === null) return null;
  return { section: m[1] as ReferenceSection, key: m[2] as string };
}

/** The reference written for an index-free key such as `education.school`. */
export function referenceFor(section: ReferenceSection, key: string): string {
  return `{{profile.${section}.${key}}}`;
}

export type ValueKind = "reference" | "field_value" | "literal";

/** BR-STV-1: a value is wholly one kind; any other use of `{{` or `}}` is not a value at all. */
export function valueKind(value: string): ValueKind | null {
  if (value === FIELD_VALUE) return "field_value";
  if (parseReference(value) !== null) return "reference";
  if (value.includes("{{") || value.includes("}}")) return null;
  return "literal";
}

/** domain-entities.md 4: the allowed (type, target) pairs and whether each needs a value. */
const SHAPES: Readonly<Record<StepType, Partial<Record<StepTarget, boolean>>>> =
  {
    type: { control: true },
    click: { control: false, option: true },
    select_option: { control: true, list: true },
    wait_for: { list: false, option: true },
    read_back: { control: false },
  };

/** True when the step has an allowed shape, with a value exactly when the shape needs one. */
export function isAllowedShape(step: RuleStep): boolean {
  const needsValue = SHAPES[step.type][step.target];
  if (needsValue === undefined) return false;
  return needsValue ? step.value !== undefined : step.value === undefined;
}

/** The steps that set the field's value; the last one gives the expected read-back. */
export function setsValue(step: Pick<RuleStep, "type" | "target">): boolean {
  return (
    step.type === "type" ||
    step.type === "select_option" ||
    (step.type === "click" && step.target === "option")
  );
}

function invalid(message: string): Result<never> {
  return { ok: false, code: "RULE_SCHEMA_INVALID", message };
}

/**
 * BR-RSH-1 to BR-RSH-3 and BR-STV-1 (the count of 1 to 20 is the schema's): every step has an
 * allowed shape and a value of one kind, at least one step sets the value, and exactly one
 * read-back of the control comes last. Messages name places, never values (BR-RPV-2).
 */
export function checkSteps(steps: readonly RuleStep[]): Result<void> {
  for (const [i, step] of steps.entries()) {
    if (!isAllowedShape(step))
      return invalid(
        `steps[${i}]: a ${step.type} step can't act on the ${step.target} that way. See the allowed steps in the teach-a-fix skill.`,
      );
    if (step.value !== undefined && valueKind(step.value) === null)
      return invalid(
        `steps[${i}].value: a value must be a whole profile reference, {{field.value}}, or an option's text, with nothing around it.`,
      );
  }
  if (!steps.some(setsValue))
    return invalid(
      "steps: a fix needs at least one step that types or chooses the value.",
    );
  const readBacks = steps.flatMap((s, i) =>
    s.type === "read_back" ? [i] : [],
  );
  if (readBacks.length !== 1 || readBacks[0] !== steps.length - 1)
    return invalid(
      "steps: a fix ends with exactly one read_back step, which checks what the field shows.",
    );
  return { ok: true, data: undefined };
}

/** The flattened profile key a reference names for one entry (domain-entities.md 1). */
export function profileKey(ref: Reference, entryIndex: number): string {
  return ref.section === "contact"
    ? `contact.${ref.key}`
    : `${ref.section}[${entryIndex}].${ref.key}`;
}

export type Resolved =
  { ok: true; steps: ResolvedStep[] } | { ok: false; unresolved: number[] };

/**
 * domain-entities.md 5 (BR-USE-2, BR-USE-3): each reference becomes the confirmed value for the
 * field's entry; `{{field.value}}` and option labels are kept. When a reference has no confirmed
 * value, the result names the step positions only, never a key's value.
 */
export function resolveSteps(
  steps: readonly RuleStep[],
  profile: Profile,
  entryIndex: number,
): Resolved {
  const unresolved: number[] = [];
  const out = steps.map((step, i): ResolvedStep => {
    if (step.value === undefined)
      return { type: step.type, target: step.target };
    const ref = parseReference(step.value);
    if (ref === null)
      return { type: step.type, target: step.target, value: step.value };
    const value = profile[profileKey(ref, entryIndex)];
    if (value === undefined) {
      unresolved.push(i);
      return { type: step.type, target: step.target };
    }
    return { type: step.type, target: step.target, value };
  });
  return unresolved.length > 0
    ? { ok: false, unresolved }
    : { ok: true, steps: out };
}

/** domain-entities.md 5: the expected read-back is the value of the last value-setting step. */
export function expectedReadBack(
  steps: readonly ResolvedStep[],
): string | undefined {
  for (let i = steps.length - 1; i >= 0; i -= 1) {
    const s = steps[i];
    if (s !== undefined && setsValue(s)) return s.value;
  }
  return undefined;
}

/** The entry index of a fixture field ID such as `education[1].school` (0 for contact fields). */
export function entryIndexOf(fieldId: string): number {
  const m = /^(?:education|experience)\[(\d{1,3})\]\./.exec(fieldId);
  return m === null ? 0 : Number(m[1]);
}
