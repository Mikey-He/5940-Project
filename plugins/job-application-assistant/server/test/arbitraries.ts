// Shared fast-check generators (BR-PBT-1, BR-PBT-2). One generator per shared type, inside every
// bound of domain-entities.md, with edge cases: empty and maximum-length strings, Unicode text,
// boundary numbers, empty and full arrays. Other units import and extend these.
import fc from "fast-check";
import { ID_PREFIXES, type IdKind } from "../src/types.js";
import type {
  AnswerScope,
  ControlStructure,
  Field,
  FieldType,
  FitResult,
  Judgement,
  OriginalValue,
  PlannedAction,
  PostingFacts,
  ProfileRecord,
  ProfileRecordInput,
  Questionnaire,
  ReadBack,
  Rule,
  RuleStep,
  Section,
  StatusProposal,
  StatusSource,
  Application,
} from "../src/types.js";
import { SECTION_TABLE, SYNONYM_TABLE } from "../src/core/labels.js";
import { toTimestamp } from "../src/core/schema.js";

// ---------- Text ----------

// Characters that each take one UTF-16 code unit, so a generated length equals the length Zod
// checks. Mostly ASCII, with accented Latin, Greek, Cyrillic, CJK, full-width forms (changed by
// NFKC), line breaks and tabs. Never control characters other than \t, \n, \r, never surrogates.
const SPECIAL_CHARS = [..."\t\n\r éÉßİıΣσςЖж中文ｆｕｌｌ＊（）–—“”'\"<>&*()"];
const charArb: fc.Arbitrary<string> = fc.oneof(
  {
    weight: 8,
    arbitrary: fc
      .integer({ min: 0x20, max: 0x7e })
      .map((c) => String.fromCharCode(c)),
  },
  { weight: 2, arbitrary: fc.constantFrom(...SPECIAL_CHARS) },
  {
    weight: 1,
    arbitrary: fc
      .integer({ min: 0xa0, max: 0xd7ff })
      .map((c) => String.fromCharCode(c)),
  },
);

/** Text 3 of min..max UTF-16 code units, with the empty and maximum lengths as edge cases. */
export function textArb(min: number, max: number): fc.Arbitrary<string> {
  return fc.oneof(
    {
      weight: 6,
      arbitrary: fc.string({
        unit: charArb,
        minLength: min,
        maxLength: Math.min(max, 60),
      }),
    },
    {
      weight: 1,
      arbitrary: fc.string({ unit: charArb, minLength: max, maxLength: max }),
    },
    {
      weight: 1,
      arbitrary: fc.string({ unit: charArb, minLength: min, maxLength: min }),
    },
  );
}

/** A list of 0..max items, with the empty and full lists as edge cases. */
export function listArb<T>(
  item: fc.Arbitrary<T>,
  min: number,
  max: number,
): fc.Arbitrary<T[]> {
  return fc.oneof(
    {
      weight: 6,
      arbitrary: fc.array(item, {
        minLength: min,
        maxLength: Math.min(max, 5),
      }),
    },
    {
      weight: 1,
      arbitrary: fc.array(item, { minLength: max, maxLength: max }),
    },
    {
      weight: 1,
      arbitrary: fc.array(item, { minLength: min, maxLength: min }),
    },
  );
}

const boundedInt = (min: number, max: number) =>
  fc.oneof(fc.integer({ min, max }), fc.constantFrom(min, max));

// ---------- Value formats ----------

export function idArb(kind: IdKind): fc.Arbitrary<string> {
  return fc.uuid({ version: 4 }).map((u) => `${ID_PREFIXES[kind]}_${u}`);
}

const MIN_TIME = Date.UTC(2000, 0, 1);
const MAX_TIME = Date.UTC(2099, 11, 31, 23, 59, 59);
export const dateArb = fc.date({
  min: new Date(MIN_TIME),
  max: new Date(MAX_TIME),
  noInvalidDate: true,
});
export const timestampArb = dateArb.map(toTimestamp);
export const calendarDateArb = dateArb.map((d) => d.toISOString().slice(0, 10));

const hostLabel = fc.stringMatching(/^[a-z0-9]([a-z0-9-]{0,10}[a-z0-9])?$/);
export const hostArb = fc
  .tuple(
    fc.array(hostLabel, { minLength: 1, maxLength: 3 }),
    fc.constantFrom("com", "org", "edu", "io"),
  )
  .map(([labels, tld]) => [...labels, tld].join("."));
const pathSegment = fc.stringMatching(/^[A-Za-z0-9_-]{1,12}$/);
export const pathArb = fc
  .array(pathSegment, { minLength: 0, maxLength: 4 })
  .map((segments) => `/${segments.join("/")}`);
export const webLinkArb = fc
  .tuple(fc.constantFrom("http", "https"), hostArb, pathArb)
  .map(([scheme, host, path]) => `${scheme}://${host}${path}`);

// ---------- Labels and sections ----------

export const SECTIONS: readonly Section[] = [
  "contact",
  "education",
  "experience",
];
export const sectionArb = fc.constantFrom(...SECTIONS);

/** A known heading of the given section, as a student might see it (case, trailing number). */
export function headingOf(section: Section): fc.Arbitrary<string> {
  return fc
    .tuple(
      fc.constantFrom(...SECTION_TABLE[section]),
      fc.boolean(),
      fc.option(fc.integer({ min: 1, max: 12 }), { nil: undefined }),
    )
    .map(([heading, title, n]) => {
      const text = title
        ? heading.replace(/\b\w/g, (c) => c.toUpperCase())
        : heading;
      return n === undefined ? text : `${text} ${n}`;
    });
}
export const knownHeadingArb = sectionArb.chain(headingOf);

/** Headings that resolve to no section, including missing and empty ones. */
export const unknownHeadingArb: fc.Arbitrary<string | undefined> = fc.oneof(
  fc.constant(undefined),
  fc.constant(""),
  fc.constant("   "),
  fc.constantFrom(
    "Dates",
    "Additional Information",
    "Voluntary Self-Identification",
    "Page 2",
    "References",
    "Education and Experience",
    "Work",
  ),
);

export const tableLabelArb = fc.constantFrom(
  ...new Set(SYNONYM_TABLE.flatMap((r) => r.labels)),
);

/** Normalized labels listed under keys of two sections, or marked "section needed". */
export const SHARED_OR_SECTION_NEEDED: readonly string[] = (() => {
  const sectionsByLabel = new Map<string, Set<string>>();
  for (const row of SYNONYM_TABLE) {
    for (const label of row.labels) {
      const set = sectionsByLabel.get(label) ?? new Set<string>();
      set.add(row.key.split(".")[0] ?? "");
      sectionsByLabel.set(label, set);
    }
  }
  const shared = [...sectionsByLabel]
    .filter(([, s]) => s.size > 1)
    .map(([l]) => l);
  const needed = SYNONYM_TABLE.flatMap((r) => r.sectionNeeded ?? []);
  return [...new Set([...shared, ...needed])];
})();
export const sharedLabelArb = fc.constantFrom(...SHARED_OR_SECTION_NEEDED);

/** Perturbs a label the way forms do: case, extra spaces, punctuation, a required marker. */
export function perturbLabel(label: string): fc.Arbitrary<string> {
  return fc
    .tuple(
      fc.array(fc.boolean(), {
        minLength: label.length,
        maxLength: label.length,
      }),
      fc.constantFrom(" ", "  ", " - ", "/", "_", " : "),
      fc.constantFrom(
        "",
        " ",
        ":",
        "?",
        " *",
        "*",
        " (required)",
        " (Optional)",
        " * ",
      ),
      fc.constantFrom("", " ", "\t", " "),
    )
    .map(([upper, separator, suffix, prefix]) => {
      const cased = [...label]
        .map((c, i) => (upper[i] === true ? c.toUpperCase() : c))
        .join("");
      return `${prefix}${cased.split(" ").join(separator)}${suffix}`;
    });
}

// ---------- Fill types (3.1) ----------

export const fieldTypeArb: fc.Arbitrary<FieldType> = fc.constantFrom(
  "text",
  "select",
  "combobox",
  "date",
  "radio",
  "checkbox",
  "file",
  "textarea",
);
export const refArb = fc.stringMatching(/^[A-Za-z0-9_:.-]{1,40}$/);

export const controlStructureArb: fc.Arbitrary<ControlStructure> = fc.record(
  {
    role: fc.stringMatching(/^[a-z-]{1,20}$/),
    tag: fc.stringMatching(/^[a-z0-9-]{1,12}$/),
    optionCount: boundedInt(0, 10_000),
    pattern: textArb(0, 200),
    parts: boundedInt(1, 10),
  },
  { requiredKeys: ["role", "tag"] },
);

export const fieldArb: fc.Arbitrary<Field> = fc.record(
  {
    ref: refArb,
    label: fc.oneof(tableLabelArb, textArb(0, 300)),
    section: fc.oneof(knownHeadingArb, textArb(0, 200)),
    type: fieldTypeArb,
    options: listArb(textArb(0, 300), 0, 500),
    wordLimit: boundedInt(1, 5000),
    structure: controlStructureArb,
  },
  { requiredKeys: ["ref", "label", "type"] },
);

const stepTypeArb = fc.constantFrom(
  "type",
  "select_option",
  "click",
  "wait_for",
  "read_back",
);
export const ruleStepArb: fc.Arbitrary<RuleStep> = fc.record(
  { type: stepTypeArb, target: textArb(1, 300), value: textArb(0, 300) },
  { requiredKeys: ["type", "target"] },
);
export const controlFingerprintArb = fc
  .stringMatching(/^[0-9a-f]{16}$/)
  .map((h) => `cf_${h}`);
export const ruleArb: fc.Arbitrary<Rule> = fc.record({
  id: idArb("rule"),
  controlFingerprint: controlFingerprintArb,
  steps: listArb(ruleStepArb, 1, 20),
  enabled: fc.boolean(),
});

export const plannedActionArb: fc.Arbitrary<PlannedAction> = fc.oneof(
  fc.record({
    ref: refArb,
    action: fc.constant("fill" as const),
    value: textArb(0, 1000),
    source: fc.constant("profile" as const),
  }),
  fc.record({
    ref: refArb,
    action: fc.constant("rule" as const),
    ruleId: idArb("rule"),
    steps: listArb(
      fc.record(
        { type: stepTypeArb, target: textArb(1, 300), value: textArb(0, 1000) },
        { requiredKeys: ["type", "target"] },
      ),
      1,
      20,
    ),
  }),
  fc.record({
    ref: refArb,
    action: fc.constant("sensitive" as const),
    value: fc.option(textArb(0, 200), { nil: null }),
  }),
  fc.record({
    ref: refArb,
    action: fc.constant("upload" as const),
    kind: fc.constantFrom("resume" as const, "cover_letter" as const),
  }),
  fc.record(
    {
      ref: refArb,
      action: fc.constant("answer" as const),
      question: textArb(1, 500),
      wordLimit: boundedInt(1, 5000),
    },
    { requiredKeys: ["ref", "action", "question"] },
  ),
  fc.record({
    ref: refArb,
    action: fc.constant("ask_claude" as const),
    reason: textArb(1, 200),
  }),
  fc.record({
    ref: refArb,
    action: fc.constant("skip" as const),
    reason: textArb(1, 200),
  }),
);

export const originalValueArb: fc.Arbitrary<OriginalValue> = fc.record({
  ref: refArb,
  value: textArb(0, 5000),
});
export const readBackArb: fc.Arbitrary<ReadBack> = fc.record({
  ref: refArb,
  value: fc.option(textArb(0, 5000), { nil: null }),
  decidedBy: fc.constantFrom(
    "profile",
    "rule",
    "sensitive",
    "claude",
    "answer",
    "upload",
    "none",
  ),
});

// ---------- Profile, documents and answers (3.2) ----------

const profileFieldsArb = fc.dictionary(
  fc.stringMatching(/^[a-z][a-z0-9_]{0,20}$/),
  textArb(1, 1000),
  { minKeys: 1, maxKeys: 50 },
);
export const profileRecordInputArb: fc.Arbitrary<ProfileRecordInput> =
  fc.record({
    section: sectionArb,
    fields: profileFieldsArb,
  });
export const profileRecordArb: fc.Arbitrary<ProfileRecord> = fc.record({
  id: idArb("record"),
  section: sectionArb,
  fields: profileFieldsArb,
  confirmed: fc.boolean(),
});
export const answerScopeArb: fc.Arbitrary<AnswerScope> = fc.oneof(
  fc.record({
    kind: fc.constant("application" as const),
    applicationId: idArb("application"),
  }),
  fc.record({
    kind: fc.constant("company" as const),
    company: textArb(1, 200),
  }),
  fc.record({ kind: fc.constant("general" as const) }),
);

// ---------- Tracking types (3.3) ----------

export const statusArb = fc.constantFrom(
  "ranked",
  "in_progress",
  "submitted",
  "interview_invited",
  "interview_scheduled",
  "offer",
  "rejected",
);
export const messageIdArb = fc.stringMatching(/^[\x21-\x7e]{1,64}$/);
export const statusSourceArb: fc.Arbitrary<StatusSource> = fc.oneof(
  fc.record({ kind: fc.constant("student" as const) }),
  fc.record({ kind: fc.constant("message" as const), messageId: messageIdArb }),
);
export const statusProposalArb: fc.Arbitrary<StatusProposal> = fc.record({
  applicationId: idArb("application"),
  newStatus: statusArb,
  evidence: textArb(1, 500),
  source: statusSourceArb,
  confidence: fc.constantFrom("high", "low"),
});
export const applicationArb: fc.Arbitrary<Application> = fc.record(
  {
    id: idArb("application"),
    company: textArb(1, 200),
    role: textArb(1, 200),
    link: webLinkArb,
    appliedAt: calendarDateArb,
    status: statusArb,
    updatedAt: timestampArb,
  },
  { requiredKeys: ["id", "company", "role", "status", "updatedAt"] },
);

// ---------- Ranking types (3.4) ----------

const arrangementArb = fc.constantFrom(
  "remote" as const,
  "hybrid" as const,
  "onsite" as const,
);
const unitDouble = fc.oneof(
  fc.double({ min: 0, max: 1, noNaN: true, noDefaultInfinity: true }),
  fc.constantFrom(0, 1, 0.5),
);
export const questionnaireArb: fc.Arbitrary<Questionnaire> = fc.record(
  {
    roles: listArb(textArb(1, 100), 0, 20),
    industries: listArb(textArb(1, 100), 0, 20),
    locations: listArb(textArb(1, 100), 0, 20),
    arrangements: fc.uniqueArray(arrangementArb, {
      minLength: 1,
      maxLength: 3,
    }),
    minPay: fc.option(boundedInt(0, 10_000_000), { nil: null }),
    companySize: textArb(0, 50),
    startDate: textArb(0, 50),
    mustHaves: listArb(textArb(1, 200), 0, 20),
    niceToHaves: listArb(textArb(1, 200), 0, 20),
    weights: fc.record({
      skills: unitDouble,
      interest: unitDouble,
      niceToHaves: unitDouble,
    }),
    noResponseDays: boundedInt(1, 365),
  },
  {
    requiredKeys: [
      "roles",
      "industries",
      "locations",
      "arrangements",
      "minPay",
      "mustHaves",
      "niceToHaves",
      "weights",
      "noResponseDays",
    ],
  },
);
export const postingFactsArb: fc.Arbitrary<PostingFacts> = fc.record({
  location: fc.option(textArb(1, 200), { nil: null }),
  arrangement: fc.option(arrangementArb, { nil: null }),
  payMax: fc.option(boundedInt(0, 10_000_000), { nil: null }),
});
export const judgementArb: fc.Arbitrary<Judgement> = fc.record({
  score: boundedInt(0, 100),
  evidence: listArb(textArb(1, 500), 0, 10),
});
export const fitResultArb: fc.Arbitrary<FitResult> = fc.record({
  score: boundedInt(0, 100),
  dealBreakers: listArb(textArb(0, 200), 0, 20),
  unknowns: listArb(textArb(0, 200), 0, 20),
});
