// U4 generators (PBT-07): references, step values of each kind, steps of every allowed shape,
// valid step lists, and profiles whose values are distinct and are never option labels.
import fc from "fast-check";
import type {
  Profile,
  RuleStep,
  StepTarget,
  StepType,
} from "../../src/types.js";
import { FIELD_VALUE, type ReferenceSection } from "../../src/core/rules.js";

export const sectionArb = fc.constantFrom<ReferenceSection>(
  "contact",
  "education",
  "experience",
);
export const keyArb = fc.stringMatching(/^[a-z][a-z0-9_]{0,11}$/);
export const referenceArb = fc
  .tuple(sectionArb, keyArb)
  .map(([s, k]) => `{{profile.${s}.${k}}}`);

/** Option-like literal text: never a reference, never a month date, never `{{` or `}}`. */
export const literalArb = fc
  .string({ minLength: 1, maxLength: 40 })
  .filter((s) => !s.includes("{{") && !s.includes("}}") && s.trim() !== "")
  .map((s) => `opt ${s}`);

export const valueArb = fc.oneof(
  referenceArb,
  literalArb,
  fc.constant(FIELD_VALUE),
);

/** The allowed shapes of U4 domain-entities.md 4, each with or without its value. */
const SHAPES: readonly [StepType, StepTarget, boolean][] = [
  ["type", "control", true],
  ["click", "control", false],
  ["click", "option", true],
  ["select_option", "control", true],
  ["select_option", "list", true],
  ["wait_for", "list", false],
  ["wait_for", "option", true],
];
const SETTERS = SHAPES.filter(
  ([type, target]) =>
    type === "type" ||
    type === "select_option" ||
    (type === "click" && target === "option"),
);

function stepOf(
  shapes: readonly [StepType, StepTarget, boolean][],
  value: fc.Arbitrary<string>,
): fc.Arbitrary<RuleStep> {
  return fc
    .tuple(fc.constantFrom(...shapes), value)
    .map(([[type, target, needs], v]) =>
      needs ? { type, target, value: v } : { type, target },
    );
}

/** A step list that passes `checkSteps`: 0-18 steps, one setter, then the read-back. */
export function validStepsArb(
  value: fc.Arbitrary<string> = valueArb,
): fc.Arbitrary<RuleStep[]> {
  return fc
    .tuple(
      fc.array(stepOf(SHAPES, value), { maxLength: 17 }),
      stepOf(SETTERS, value),
      fc.nat(),
    )
    .map(([rest, setter, at]) => {
      const steps = [...rest];
      steps.splice(at % (steps.length + 1), 0, setter);
      steps.push({ type: "read_back", target: "control" });
      return steps;
    });
}

/** Any contract-valid step, allowed shape or not (U1's targets and value lengths). */
export const anyStepArb: fc.Arbitrary<RuleStep> = fc.record(
  {
    type: fc.constantFrom<StepType>(
      "type",
      "select_option",
      "click",
      "wait_for",
      "read_back",
    ),
    target: fc.constantFrom<StepTarget>("control", "list", "option"),
    value: valueArb,
  },
  { requiredKeys: ["type", "target"] },
);

/**
 * A flattened profile for the given index-free keys and entry index: each value is distinct,
 * starts with `val`, has at least 4 characters and is never a month date, so no two keys match
 * and no `opt ...` literal matches a profile value.
 */
export function profileFor(
  refs: readonly { section: ReferenceSection; key: string }[],
  entryIndex: number,
): Profile {
  const profile: Profile = {};
  refs.forEach((r, i) => {
    const flat =
      r.section === "contact"
        ? `contact.${r.key}`
        : `${r.section}[${entryIndex}].${r.key}`;
    profile[flat] ??= `val ${i} ${r.section} ${r.key}`;
  });
  return profile;
}
