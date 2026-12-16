// The fill planner (C10, U3; pure, no I/O). One action per field in BR-PLN-1's order, the section
// kind and entry number (BR-ENT), option matching (BR-OPT), a rule's `{{field.value}}` from the
// profile, the reasons, `sectionsToAdd` and the values the server expects to read back.
// Sources: U3 business-rules.md BR-PLN, BR-ENT, BR-OPT; domain-entities.md 2, 3, 5, 6 and 10.
// BR-PLN-7: a pure function of its inputs; the same input gives the same plan.
import type {
  DocumentKind,
  Field,
  PlannedAction,
  Profile,
  ReasonCode,
  ResolvedStep,
  Rule,
  Section,
  SectionToAdd,
  SensitiveCategory,
} from "../types.js";
import { controlFingerprint } from "./fingerprint.js";
import {
  isTableLabel,
  matchProfileKey,
  normalizeLabel,
  resolveSection,
} from "./labels.js";
import { FIELD_VALUE, expectedReadBack, resolveSteps } from "./rules.js";
import { valuesMatch } from "./ruleSafety.js";
import { answerFor, classify } from "./sensitive.js";
import { sameState } from "./usStates.js";

/** domain-entities.md 10: the fixed reason texts, at most 200 characters (U1). */
export const REASON_TEXT: Readonly<Record<ReasonCode, string>> = {
  needs_section: "label needs its section",
  no_match: "no profile fact for this label",
  options_differ: "the options are worded differently",
  no_entry: "no such entry in your profile",
  no_saved_answer: "no saved answer",
  ambiguous: "this question touches more than one sensitive topic",
  sensitive_unknown: "sensitive question: answer it yourself",
  not_fillable: "this control cannot be filled by the plugin",
  long_value: "this field already holds a long text: check it yourself",
};

/** BR-PLN-3: the longest profile value `fill` types. */
export const FILL_VALUE_MAX = 1000;

const CHOICE_TYPES: ReadonlySet<Field["type"]> = new Set([
  "select",
  "radio",
  "combobox",
]);

export type PagePlan = {
  plan: PlannedAction[];
  /** The value the server computed for a ref (domain-entities.md 6), kept in memory only. */
  expected: Map<string, string>;
  /** Why a field is blank or left to Claude: every `ask_claude`, `skip` and null `sensitive`. */
  reasons: Map<string, ReasonCode>;
  sectionsToAdd: SectionToAdd[];
};

/** U2's saved demographic answers by category; a category never set is absent. */
export type SavedAnswers = Partial<Record<SensitiveCategory, string>>;

type Repeated = "education" | "experience";
const REPEATED: readonly Repeated[] = ["education", "experience"];

/** Where a field sits: its section kind, how that kind was found, and its entry number. */
type Place = {
  kind: Section | null;
  /** True when the kind came from `section` or `entryHeading`, false when from the label. */
  fromHeading: boolean;
  entry: number;
};

// ---------- Option matching (BR-OPT-1) ----------

/** True when the option means the value: `valuesMatch`, or the same US state. */
export function optionMatches(option: string, value: string): boolean {
  return valuesMatch(value, option) || sameState(value, option);
}

/** The one option the value matches, or null for none or several (BR-OPT-1, BR-OPT-2). */
export function matchOption(
  options: readonly string[],
  value: string,
): string | null {
  const found = options.filter((o) => optionMatches(o, value));
  return found.length === 1 ? (found[0] ?? null) : null;
}

/** True for a choice field (select, radio, combobox). */
export function isChoice(field: Pick<Field, "type">): boolean {
  return CHOICE_TYPES.has(field.type);
}

// ---------- A rule's {{field.value}} ----------

/** True when a step still waits for the value Claude or the student decides. */
export function needsFieldValue(steps: readonly ResolvedStep[]): boolean {
  return steps.some((s) => s.value === FIELD_VALUE);
}

/** The steps with every `{{field.value}}` replaced by the value (domain-entities.md 3, Q6 A). */
export function withFieldValue(
  steps: readonly ResolvedStep[],
  value: string,
): ResolvedStep[] {
  return steps.map((s) => (s.value === FIELD_VALUE ? { ...s, value } : s));
}

// ---------- Sections and entries (BR-ENT) ----------

/** The trailing number of an entry heading ("School 1" gives 1), or null. */
export function headingNumber(entryHeading: string | undefined): number | null {
  const m = /(?:^| )(\p{Nd}+)$/u.exec(normalizeLabel(entryHeading ?? ""));
  if (m === null) return null;
  const n = Number(m[1]);
  return Number.isSafeInteger(n) && n >= 1 ? n : null;
}

/** The section kind: from `section`, then `entryHeading`, then the label alone (DE 2). */
function kindOf(field: Field): { kind: Section | null; fromHeading: boolean } {
  const heading =
    resolveSection(field.section) ?? resolveSection(field.entryHeading);
  if (heading !== null) return { kind: heading, fromHeading: true };
  const key = matchProfileKey(field.label, undefined);
  const kind = key === null ? null : (key.split(".")[0] as Section);
  return { kind, fromHeading: false };
}

/** The index-free profile key of a field in its place (U1 `matchProfileKey`), or null. */
function keyOf(field: Field, place: Place): string | null {
  return matchProfileKey(
    field.label,
    place.fromHeading && place.kind !== null ? place.kind : undefined,
  );
}

/**
 * BR-ENT-1: the entry number of each field. A trailing heading number n gives entry n - 1.
 * Without one, fields of the same kind are counted in page order: a key already seen in the
 * current entry starts the next one. Fields with no key are counted by their normalized label.
 */
function placesOf(fields: readonly Field[]): Place[] {
  const current = new Map<Repeated, { entry: number; seen: Set<string> }>();
  return fields.map((field) => {
    const { kind, fromHeading } = kindOf(field);
    if (kind === null || kind === "contact")
      return { kind, fromHeading, entry: 0 };
    const state = current.get(kind) ?? { entry: 0, seen: new Set<string>() };
    current.set(kind, state);
    const place: Place = { kind, fromHeading, entry: 0 };
    const key = keyOf(field, place) ?? `label:${normalizeLabel(field.label)}`;
    const number = headingNumber(field.entryHeading);
    if (number !== null) {
      if (number - 1 !== state.entry) {
        state.entry = number - 1;
        state.seen = new Set();
      }
    } else if (state.seen.has(key)) {
      state.entry += 1;
      state.seen = new Set();
    }
    if (key !== "label:") state.seen.add(key);
    return { ...place, entry: state.entry };
  });
}

/** The number of profile entries of each repeated kind (confirmed records, U2 `flatten`). */
export function entryCounts(profile: Profile): Record<Repeated, number> {
  const counts: Record<Repeated, number> = { education: 0, experience: 0 };
  for (const key of Object.keys(profile)) {
    const m = /^(education|experience)\[(\d+)\]\./.exec(key);
    if (m === null) continue;
    const kind = m[1] as Repeated;
    counts[kind] = Math.max(counts[kind], Number(m[2]) + 1);
  }
  return counts;
}

/** The flattened profile key of an index-free key in an entry (U2's bracket form). */
export function indexedKey(key: string, entry: number): string {
  const [section, name] = key.split(".") as [string, string];
  return section === "contact" ? key : `${section}[${entry}].${name}`;
}

// ---------- One field ----------

/** BR-PLN-4: the document kind a file field's label names, or null. */
export function uploadKind(label: string): DocumentKind | null {
  const words = ` ${normalizeLabel(label)} `;
  const resume = / (resume|résumé|cv) /u.test(words);
  const cover = words.includes(" cover letter ");
  if (resume === cover) return null;
  return resume ? "resume" : "cover_letter";
}

type Decided = {
  action: PlannedAction;
  expected?: string;
  reason?: ReasonCode;
};

function ask(ref: string, reason: ReasonCode): Decided {
  return {
    action: { ref, action: "ask_claude", reason: REASON_TEXT[reason] },
    reason,
  };
}

function skip(ref: string, reason: ReasonCode): Decided {
  return {
    action: { ref, action: "skip", reason: REASON_TEXT[reason] },
    reason,
  };
}

/** BR-PLN-1 (2): the sensitive or immigration action, or null for an ordinary field. */
function sensitiveAction(field: Field, saved: SavedAnswers): Decided | null {
  const found = classify(field.label, field.markedSensitive === true);
  if (found === null) return null;
  const ref = field.ref;
  if (found === "immigration")
    return { action: { ref, action: "immigration" } };
  if (found === "ambiguous" || found === "sensitive_unknown")
    return { action: { ref, action: "sensitive", value: null }, reason: found };
  const value = answerFor(field, saved[found]);
  return value === null
    ? {
        action: { ref, action: "sensitive", value: null },
        reason: "no_saved_answer",
      }
    : { action: { ref, action: "sensitive", value }, expected: value };
}

/** The value a field gets from the profile, or why it gets none (BR-PLN-3, BR-OPT). */
function profileValue(
  field: Field,
  value: string,
): { value: string } | { reason: ReasonCode } {
  if (value.length > FILL_VALUE_MAX) return { reason: "no_match" };
  if (!isChoice(field)) return { value };
  const option = matchOption(field.options ?? [], value);
  return option === null ? { reason: "options_differ" } : { value: option };
}

/** BR-PLN-1 (5), U4 BR-USE-2 and BR-USE-3: the rule action, or null to plan as without a rule. */
function ruleAction(
  field: Field,
  rule: Rule | undefined,
  profile: Profile,
  entry: number,
  profileFact: string | undefined,
): Decided | null {
  if (rule === undefined || !rule.enabled) return null;
  const resolved = resolveSteps(rule.steps, profile, entry);
  if (!resolved.ok) return null;
  let steps = resolved.steps;
  if (needsFieldValue(steps) && profileFact !== undefined) {
    const fits = profileValue(field, profileFact);
    if ("value" in fits) steps = withFieldValue(steps, fits.value);
  }
  const action: PlannedAction = {
    ref: field.ref,
    action: "rule",
    ruleId: rule.id,
    steps,
  };
  const expected = needsFieldValue(steps) ? undefined : expectedReadBack(steps);
  return expected === undefined ? { action } : { action, expected };
}

function decide(
  field: Field,
  place: Place,
  profile: Profile,
  saved: SavedAnswers,
  rules: ReadonlyMap<string, Rule>,
  counts: Record<Repeated, number>,
): Decided {
  const ref = field.ref;
  // (1) A control the plugin cannot fill: in code, a file field of no known kind (DE 3, BR-PLN-4).
  const kind = field.type === "file" ? uploadKind(field.label) : null;
  if (field.type === "file" && kind === null) return skip(ref, "not_fillable");
  // (2) Safety first (BR-PLN-2).
  const sensitive = sensitiveAction(field, saved);
  if (sensitive !== null) return sensitive;
  // (3) An upload.
  if (kind !== null) return { action: { ref, action: "upload", kind } };
  const key = keyOf(field, place);
  // (4) An open question (BR-PLN-5).
  const label = normalizeLabel(field.label);
  if (
    key === null &&
    label !== "" &&
    (field.type === "textarea" || field.wordLimit !== undefined)
  ) {
    const action: PlannedAction =
      field.wordLimit === undefined
        ? { ref, action: "answer", question: field.label }
        : {
            ref,
            action: "answer",
            question: field.label,
            wordLimit: field.wordLimit,
          };
    return { action };
  }
  // A missing entry, before rules (BR-PLN-1, BR-ENT-2).
  if (
    (place.kind === "education" || place.kind === "experience") &&
    place.entry >= counts[place.kind]
  )
    return skip(ref, "no_entry");
  const fact = key === null ? undefined : profile[indexedKey(key, place.entry)];
  // (5) A saved fix (U4 BR-USE-2).
  const rule = ruleAction(
    field,
    rules.get(controlFingerprint(field)),
    profile,
    place.entry,
    fact,
  );
  if (rule !== null) return rule;
  // (6) The profile (BR-PLN-3).
  if (key === null)
    return ask(
      ref,
      !place.fromHeading && isTableLabel(field.label)
        ? "needs_section"
        : "no_match",
    );
  if (fact === undefined) return ask(ref, "no_match");
  const fits = profileValue(field, fact);
  if ("reason" in fits) return ask(ref, fits.reason);
  // (7) is the asks above.
  return {
    action: { ref, action: "fill", value: fits.value, source: "profile" },
    expected: fits.value,
  };
}

/** BR-ENT-3: profile entries of a kind the page shows that have no section on the page. */
function sectionsToAddOf(
  places: readonly Place[],
  counts: Record<Repeated, number>,
): SectionToAdd[] {
  const out: SectionToAdd[] = [];
  for (const kind of REPEATED) {
    const entries = places
      .filter((p) => p.kind === kind)
      .map((p) => p.entry + 1);
    if (entries.length === 0) continue;
    const count = counts[kind] - Math.max(...entries);
    if (count > 0) out.push({ section: kind, count });
  }
  return out;
}

/**
 * C10 `planPage`: the plan of one page. `rules` holds the enabled rules by control fingerprint;
 * `saved` the student's demographic answers. Never returns a saved written answer, an immigration
 * fact or a demographic answer other than `answerFor`'s result (BR-PLN-6).
 */
export function planPage(
  fields: readonly Field[],
  profile: Profile,
  saved: SavedAnswers,
  rules: ReadonlyMap<string, Rule>,
): PagePlan {
  const places = placesOf(fields);
  const counts = entryCounts(profile);
  const plan: PlannedAction[] = [];
  const expected = new Map<string, string>();
  const reasons = new Map<string, ReasonCode>();
  fields.forEach((field, i) => {
    const place = places[i] as Place;
    const d = decide(field, place, profile, saved, rules, counts);
    plan.push(d.action);
    if (d.expected !== undefined) expected.set(field.ref, d.expected);
    if (d.reason !== undefined) reasons.set(field.ref, d.reason);
  });
  return {
    plan,
    expected,
    reasons,
    sectionsToAdd: sectionsToAddOf(places, counts),
  };
}
