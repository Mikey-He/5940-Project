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
  MustHaveFact,
  OriginalValue,
  PlannedAction,
  PostingFacts,
  PostingFactsBase,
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
import { toTimestamp, type Row, type TableName } from "../src/core/schema.js";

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

export const boundedInt = (min: number, max: number) =>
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

// A label starting "xn--" is punycode, and the URL parser refuses one that does not decode
// (seed 1089567682 on macOS, Node 22.13.0: "xn--a"); real links do not contain such labels.
const hostLabel = fc
  .stringMatching(/^[a-z0-9]([a-z0-9-]{0,10}[a-z0-9])?$/)
  .filter((label) => !label.startsWith("xn--"));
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
    entryHeading: fc.oneof(knownHeadingArb, textArb(0, 200)),
    type: fieldTypeArb,
    options: listArb(textArb(0, 300), 0, 500),
    wordLimit: boundedInt(1, 5000),
    structure: controlStructureArb,
    markedSensitive: fc.constant(true as const),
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
export const stepTargetArb = fc.constantFrom(
  "control" as const,
  "list" as const,
  "option" as const,
);
// The U1 contract shape only (any type, target and value); U4's allowed shapes and value kinds
// have their own generators in test/u4/arbitraries.ts.
export const ruleStepArb: fc.Arbitrary<RuleStep> = fc.record(
  { type: stepTypeArb, target: stepTargetArb, value: textArb(0, 300) },
  { requiredKeys: ["type", "target"] },
);
export const controlFingerprintArb = fc
  .stringMatching(/^[0-9a-f]{16}$/)
  .map((h) => `cf_${h}`);
export const ruleArb: fc.Arbitrary<Rule> = fc.record({
  id: idArb("rule"),
  controlFingerprint: controlFingerprintArb,
  label: textArb(0, 300),
  fieldType: fieldTypeArb,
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
        { type: stepTypeArb, target: stepTargetArb, value: textArb(0, 1000) },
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
  fc.record({ ref: refArb, action: fc.constant("immigration" as const) }),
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
const decidedByArb = fc.constantFrom(
  "profile",
  "rule",
  "sensitive",
  "student",
  "claude",
  "answer",
  "upload",
  "none",
) as fc.Arbitrary<ReadBack["decidedBy"]>;
// U3: `failed` or `long` explain a null value (at most one of them).
export const readBackArb: fc.Arbitrary<ReadBack> = fc.oneof(
  fc.record({
    ref: refArb,
    value: fc.option(textArb(0, 5000), { nil: null }),
    decidedBy: decidedByArb,
  }),
  fc.record({
    ref: refArb,
    value: fc.constant(null),
    decidedBy: decidedByArb,
    failed: fc.constant(true as const),
  }),
  fc.record({
    ref: refArb,
    value: fc.constant(null),
    decidedBy: decidedByArb,
    long: fc.constant(true as const),
  }),
);

// ---------- Profile, documents and answers (3.2) ----------

export const profileFieldsArb = fc.dictionary(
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
  fc.record(
    {
      kind: fc.constant("message" as const),
      messageId: messageIdArb,
      sentOn: calendarDateArb,
    },
    { requiredKeys: ["kind", "messageId"] },
  ),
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
export const mustHaveFactArb: fc.Arbitrary<MustHaveFact> = fc.oneof(
  fc.record(
    {
      item: textArb(1, 200),
      answer: fc.constantFrom("yes" as const, "no" as const),
      quote: textArb(1, 500),
    },
    { requiredKeys: ["item", "answer"] },
  ),
  fc.record({ item: textArb(1, 200), answer: fc.constant("unknown" as const) }),
);
export const postingFactsBaseArb: fc.Arbitrary<PostingFactsBase> = fc.record({
  location: fc.option(textArb(1, 200), { nil: null }),
  arrangement: fc.option(arrangementArb, { nil: null }),
  payMax: fc.option(boundedInt(0, 10_000_000), { nil: null }),
});
export const postingFactsArb: fc.Arbitrary<PostingFacts> = fc.record({
  location: fc.option(textArb(1, 200), { nil: null }),
  arrangement: fc.option(arrangementArb, { nil: null }),
  payMax: fc.option(boundedInt(0, 10_000_000), { nil: null }),
  mustHaves: fc.uniqueArray(mustHaveFactArb, {
    maxLength: 20,
    selector: (f) => f.item,
  }),
});
export const judgementArb: fc.Arbitrary<Judgement> = fc.record({
  score: boundedInt(0, 100),
  evidence: listArb(textArb(1, 500), 0, 10),
});
export const fitResultArb: fc.Arbitrary<FitResult> = fc.record({
  score: boundedInt(0, 100),
  dealBreakers: listArb(textArb(0, 300), 0, 20),
  unknowns: listArb(textArb(0, 300), 0, 20),
});

// ---------- Stored rows (domain-entities.md 5.2) ----------
// One row generator per table, and `datasetArb`: rows for all 15 tables whose foreign keys point
// at generated parents and whose unique columns do not collide, for P2 and P11 (BR-DB, BR-DEL).

const bitArb = fc.constantFrom(0 as const, 1 as const);
export const yesNoArb = fc.constantFrom("yes" as const, "no" as const);
const nullable = <T>(arb: fc.Arbitrary<T>) => fc.option(arb, { nil: null });
const hex = (n: number) =>
  fc
    .stringMatching(new RegExp(`^[0-9a-f]{${n}}$`))
    .filter((s) => s.length === n);
const machineCodeArb = fc.stringMatching(/^[a-z_]{1,50}$/);
const runIdArb = idArb("run");
const pageIndexArb = boundedInt(0, 999);
const filePathArb = fc
  .array(fc.stringMatching(/^[A-Za-z0-9_ .-]{1,20}$/), {
    minLength: 1,
    maxLength: 5,
  })
  .map((parts) => `/${parts.join("/")}`);
const fingerprintHex = hex(16);
const closeReasonArb = fc.constantFrom(
  "next_page" as const,
  "done" as const,
  "abandoned" as const,
  "session_ended" as const,
  "inactive" as const,
);
const runStateArb = fc.constantFrom(
  "planned" as const,
  "filled" as const,
  "verified" as const,
  "closed" as const,
);
const actionKindArb = fc.constantFrom(
  "fill" as const,
  "rule" as const,
  "sensitive" as const,
  "immigration" as const,
  "upload" as const,
  "answer" as const,
  "ask_claude" as const,
  "skip" as const,
);
const textListArb = listArb(textArb(1, 200), 0, 20);

export const rowArbs = {
  profile_records: fc.record({
    id: idArb("record"),
    section: sectionArb,
    fields: profileFieldsArb,
    confirmed: bitArb,
    dedupe_key: textArb(1, 512),
    created_at: timestampArb,
    updated_at: timestampArb,
  }),
  documents: fc.record({
    kind: fc.constantFrom("resume" as const, "cover_letter" as const),
    id: idArb("document"),
    path: filePathArb,
    file_name: textArb(1, 255),
    size_bytes: boundedInt(0, Number.MAX_SAFE_INTEGER),
    sha256: hex(64),
    registered_at: timestampArb,
  }),
  answers: fc
    .tuple(
      fc.record({
        id: idArb("answer"),
        question: textArb(1, 500),
        text: textArb(1, 5000),
        word_count: boundedInt(0, 5000),
        saved_at: timestampArb,
      }),
      fc.oneof(
        fc.record({
          scope_kind: fc.constant("application" as const),
          scope_value: idArb("application"),
        }),
        fc.record({
          scope_kind: fc.constant("company" as const),
          scope_value: textArb(1, 200),
        }),
        fc.record({
          scope_kind: fc.constant("general" as const),
          scope_value: fc.constant(null),
        }),
      ),
    )
    .map(([base, scope]) => ({ ...base, ...scope })),
  sensitive_answers: fc.record({
    category: fc.constantFrom(
      "gender" as const,
      "race_ethnicity" as const,
      "veteran" as const,
      "disability" as const,
      "sexual_orientation" as const,
      "transgender" as const,
      "pronouns" as const,
    ),
    id: idArb("sensitive"),
    question: textArb(1, 300),
    answer: textArb(1, 200),
    saved_at: timestampArb,
  }),
  questionnaire: fc.record({
    id: fc.constant(1 as const),
    data: questionnaireArb,
    saved_at: timestampArb,
  }),
  immigration_facts: fc.record({
    id: fc.constant(1 as const),
    status: textArb(1, 200),
    authorized_now: yesNoArb,
    sponsorship_now: yesNoArb,
    sponsorship_future: yesNoArb,
    saved_at: timestampArb,
  }),
  rules: fc.record({
    id: idArb("rule"),
    control_fingerprint: controlFingerprintArb,
    label: textArb(0, 300),
    field_type: fieldTypeArb,
    steps: listArb(ruleStepArb, 1, 20),
    enabled: bitArb,
    failures: boundedInt(0, 1_000_000),
    created_at: timestampArb,
    disabled_at: nullable(timestampArb),
  }),
  runs: fc.record({
    id: runIdArb,
    mode: fc.constantFrom("browser" as const, "fill_sheet" as const),
    owner_pid: boundedInt(1, 4_294_967_295),
    owner_instance: idArb("server"),
    started_at: timestampArb,
    last_activity_at: timestampArb,
    closed_at: nullable(timestampArb),
    close_reason: nullable(
      fc.constantFrom(
        "done" as const,
        "abandoned" as const,
        "session_ended" as const,
        "inactive" as const,
      ),
    ),
  }),
  run_pages: fc.record({
    run_id: runIdArb,
    page_index: pageIndexArb,
    page_fingerprint: fingerprintHex.map((h) => `pf_${h}`),
    url_host: hostArb,
    state: runStateArb,
    field_count: boundedInt(1, 200),
    planned_at: timestampArb,
    filled_at: nullable(timestampArb),
    verified_at: nullable(timestampArb),
    closed_at: nullable(timestampArb),
    close_reason: nullable(closeReasonArb),
  }),
  run_fields: fc.record({
    run_id: runIdArb,
    page_index: pageIndexArb,
    ref: refArb,
    label: textArb(0, 300),
    action: actionKindArb,
    rule_id: nullable(idArb("rule")),
    decided_by: nullable(decidedByArb),
    outcome: nullable(machineCodeArb),
  }),
  jobs: fc.record({
    id: idArb("job"),
    company: textArb(1, 200),
    role: textArb(1, 200),
    link: nullable(webLinkArb),
    link_key: nullable(textArb(1, 2048)),
    posting_text: textArb(1, 20_000),
    saved_at: timestampArb,
  }),
  rankings: fc.record({
    id: idArb("ranking"),
    job_id: idArb("job"),
    score: boundedInt(0, 100),
    deal_breakers: textListArb,
    unknowns: textListArb,
    facts: postingFactsArb,
    judgements: fc.record({
      skills: judgementArb,
      interest: judgementArb,
      niceToHaves: judgementArb,
    }),
    weights: fc.record({
      skills: unitDouble,
      interest: unitDouble,
      niceToHaves: unitDouble,
    }),
    ranked_at: timestampArb,
  }),
  applications: fc.record({
    id: idArb("application"),
    company: textArb(1, 200),
    role: textArb(1, 200),
    link: nullable(webLinkArb),
    link_key: nullable(textArb(1, 2048)),
    job_id: nullable(idArb("job")),
    applied_at: nullable(calendarDateArb),
    status: statusArb,
    student_edited_at: nullable(timestampArb),
    created_at: timestampArb,
    updated_at: timestampArb,
  }),
  status_changes: fc.record({
    id: idArb("change"),
    application_id: idArb("application"),
    from_status: nullable(statusArb),
    to_status: statusArb,
    actor: fc.constantFrom("student" as const, "auto" as const),
    source_kind: fc.constantFrom("student" as const, "message" as const),
    message_id: nullable(messageIdArb),
    evidence: nullable(textArb(1, 500)),
    changed_at: timestampArb,
    undone_at: nullable(timestampArb),
  }),
  pending_updates: fc.record({
    id: idArb("proposal"),
    application_id: idArb("application"),
    new_status: statusArb,
    evidence: textArb(1, 500),
    source: statusSourceArb,
    confidence: fc.constantFrom("high" as const, "low" as const),
    created_at: timestampArb,
    decision: nullable(fc.constantFrom("approve" as const, "reject" as const)),
    resolved_at: nullable(timestampArb),
  }),
  processed_messages: fc.record({
    message_id: messageIdArb,
    processed_at: timestampArb,
    outcome: fc.constantFrom(
      "applied" as const,
      "pending" as const,
      "no_change" as const,
    ),
  }),
} satisfies { [T in TableName]: fc.Arbitrary<Row<T>> };

export type Dataset = { [T in TableName]: Row<T>[] };

/** Up to `max` rows with distinct values for each key function (unique columns). */
function uniqueRows<T>(
  arb: fc.Arbitrary<T>,
  max: number,
  keys: ((row: T) => unknown)[],
): fc.Arbitrary<T[]> {
  return fc.array(arb, { maxLength: max }).map((rows) => {
    const seen = keys.map(() => new Set<unknown>());
    return rows.filter((row) => {
      const values = keys.map((k) => k(row));
      if (values.some((v, i) => v !== null && seen[i]?.has(v) === true))
        return false;
      values.forEach((v, i) => seen[i]?.add(v));
      return true;
    });
  });
}

const pick = <T>(items: readonly T[], i: number): T | undefined =>
  items.length === 0 ? undefined : items[i % items.length];

/**
 * Rows for every table (0 to `max` each) with foreign keys pointing at generated parents and
 * unique columns kept distinct. Child rows without a possible parent are dropped.
 */
export function datasetArb(max = 4): fc.Arbitrary<Dataset> {
  const n = <T>(arb: fc.Arbitrary<T>) => fc.array(arb, { maxLength: max });
  const choice = fc.nat({ max: 1000 });
  return fc
    .record({
      profile_records: uniqueRows(rowArbs.profile_records, max, [
        (r) => r.id,
        (r) => r.dedupe_key,
      ]),
      documents: uniqueRows(rowArbs.documents, 2, [(r) => r.kind, (r) => r.id]),
      answers: uniqueRows(rowArbs.answers, max, [(r) => r.id]),
      sensitive_answers: uniqueRows(rowArbs.sensitive_answers, max, [
        (r) => r.category,
        (r) => r.id,
      ]),
      questionnaire: uniqueRows(rowArbs.questionnaire, 1, [(r) => r.id]),
      immigration_facts: uniqueRows(rowArbs.immigration_facts, 1, [
        (r) => r.id,
      ]),
      // Migration 3's partial unique index: at most one enabled rule per control.
      rules: uniqueRows(rowArbs.rules, max, [
        (r) => r.id,
        (r) => (r.enabled === 1 ? r.control_fingerprint : r.id),
      ]),
      runs: uniqueRows(rowArbs.runs, max, [(r) => r.id]),
      run_pages: n(fc.tuple(rowArbs.run_pages, choice)),
      run_fields: n(fc.tuple(rowArbs.run_fields, choice, choice)),
      jobs: uniqueRows(rowArbs.jobs, max, [(r) => r.id, (r) => r.link_key]),
      rankings: n(fc.tuple(rowArbs.rankings, choice)),
      applications: n(fc.tuple(rowArbs.applications, choice, fc.boolean())),
      processed_messages: uniqueRows(rowArbs.processed_messages, max, [
        (r) => r.message_id,
      ]),
      status_changes: n(fc.tuple(rowArbs.status_changes, choice, choice)),
      pending_updates: n(fc.tuple(rowArbs.pending_updates, choice)),
    })
    .map((g) => {
      const distinct = <T>(rows: T[], key: (r: T) => string) => {
        const seen = new Set<string>();
        return rows.filter((r) => !seen.has(key(r)) && seen.add(key(r)));
      };
      const runPages = distinct(
        g.run_pages.flatMap(([row, i]) => {
          const run = pick(g.runs, i);
          return run === undefined ? [] : [{ ...row, run_id: run.id }];
        }),
        (r) => `${r.run_id}/${r.page_index}`,
      );
      const runFields = distinct(
        g.run_fields.flatMap(([row, i, j]) => {
          const page = pick(runPages, i);
          if (page === undefined) return [];
          const rule = row.rule_id === null ? undefined : pick(g.rules, j);
          return [
            {
              ...row,
              run_id: page.run_id,
              page_index: page.page_index,
              rule_id: rule === undefined ? null : rule.id,
            },
          ];
        }),
        (r) => `${r.run_id}/${r.page_index}/${r.ref}`,
      );
      const rankings = distinct(
        g.rankings.flatMap(([row, i]) => {
          const job = pick(g.jobs, i);
          return job === undefined ? [] : [{ ...row, job_id: job.id }];
        }),
        (r) => r.id,
      );
      const usedJobs = new Set<string>();
      const applications = distinct(
        g.applications.map(([row, i, linkJob]) => {
          const job = linkJob ? pick(g.jobs, i) : undefined;
          if (job === undefined || usedJobs.has(job.id)) {
            return { ...row, job_id: null };
          }
          usedJobs.add(job.id);
          return { ...row, job_id: job.id };
        }),
        (r) => r.id,
      );
      const seenLinkKeys = new Set<string>();
      const uniqueApplications = applications.map((r) => {
        if (r.link_key === null) return r;
        if (seenLinkKeys.has(r.link_key)) return { ...r, link_key: null };
        seenLinkKeys.add(r.link_key);
        return r;
      });
      const statusChanges = distinct(
        g.status_changes.flatMap(([row, i, j]) => {
          const app = pick(uniqueApplications, i);
          if (app === undefined) return [];
          const message =
            row.message_id === null ? undefined : pick(g.processed_messages, j);
          return [
            {
              ...row,
              application_id: app.id,
              message_id: message === undefined ? null : message.message_id,
            },
          ];
        }),
        (r) => r.id,
      );
      const pendingUpdates = distinct(
        g.pending_updates.flatMap(([row, i]) => {
          const app = pick(uniqueApplications, i);
          return app === undefined ? [] : [{ ...row, application_id: app.id }];
        }),
        (r) => r.id,
      );
      const dataset: Dataset = {
        profile_records: g.profile_records,
        documents: g.documents,
        answers: g.answers,
        sensitive_answers: g.sensitive_answers,
        questionnaire: g.questionnaire,
        immigration_facts: g.immigration_facts,
        rules: g.rules,
        runs: g.runs,
        run_pages: runPages,
        run_fields: runFields,
        jobs: g.jobs,
        rankings,
        applications: uniqueApplications,
        processed_messages: g.processed_messages,
        status_changes: statusChanges,
        pending_updates: pendingUpdates,
      };
      return dataset;
    });
}

/** Parents before children, so foreign keys hold while inserting. */
export const INSERT_ORDER: readonly TableName[] = [
  "profile_records",
  "documents",
  "answers",
  "sensitive_answers",
  "questionnaire",
  "immigration_facts",
  "rules",
  "runs",
  "run_pages",
  "run_fields",
  "jobs",
  "rankings",
  "applications",
  "processed_messages",
  "status_changes",
  "pending_updates",
];

// ---------- U6 fixtures, submissions, checklist and report (demo/schemas.ts; P20) ----------
// Each generator produces data that is valid under its schema, including the schema's own
// refinements; P20 fails if one does not (NFR design patterns 4.3).

/** Drops keys whose value is undefined, so a generated object equals its JSON round trip. */
function compact<T extends object>(o: T): T {
  return Object.fromEntries(
    Object.entries(o).filter(([, v]) => v !== undefined),
  ) as T;
}

const HARD_CONTROLS = [
  "searchable_school",
  "three_box_date",
  "repeated_education",
  "file_upload",
  "sponsorship_radio",
  "custom_dropdown",
  "word_limited_question",
] as const;
const CONTROLS = [
  ...HARD_CONTROLS,
  "plain_text",
  "plain_select",
  "plain_checkbox",
  "month_year_date",
] as const;
const FIXTURE_SECTIONS = [
  "contact",
  "education",
  "experience",
  "questions",
  "self_identification",
  "documents",
  "availability",
] as const;
const SENSITIVE = [
  "gender",
  "race_ethnicity",
  "veteran",
  "disability",
  "sexual_orientation",
  "transgender",
  "pronouns",
] as const;
const IMMIGRATION_QUESTIONS = [
  "authorized_now",
  "sponsorship_now_or_future",
  "sponsorship_now",
  "sponsorship_future",
] as const;
const FORM_IDS = ["form-1", "form-2", "form-3", "form-3-changed"] as const;

export const applicantIdArb = fc.constantFrom(
  "a" as const,
  "b" as const,
  "c" as const,
);
export const formIdArb = fc.constantFrom(...FORM_IDS);
export const questionnaireIdArb = fc.constantFrom("q1" as const, "q2" as const);
export const fieldIdArb = fc.stringMatching(
  /^[a-z][a-z0-9_]{0,10}(\[\d\])?(\.[a-z][a-z0-9_]{0,10}(\[\d\])?){0,2}$/,
);
export const fixtureRefArb = fc.stringMatching(/^[a-z0-9][a-z0-9-]{0,15}$/);
const personNameArb = textArb(1, 100);
const pdfNameArb = fc
  .stringMatching(/^[A-Za-z0-9][A-Za-z0-9._-]{0,20}$/)
  .map((n) => `${n}.pdf`);

export const fixtureFieldArb = fc
  .record({
    fieldId: fieldIdArb,
    label: textArb(1, 200),
    section: fc.constantFrom(...FIXTURE_SECTIONS),
    control: fc.constantFrom(...CONTROLS),
    repeat: fc.boolean(),
    wordLimit: boundedInt(1, 1000),
    sensitive: fc.option(fc.constantFrom(...SENSITIVE), { nil: undefined }),
    immigration: fc.option(fc.constantFrom(...IMMIGRATION_QUESTIONS), {
      nil: undefined,
    }),
    react: fc.option(fc.boolean(), { nil: undefined }),
    behavior: fc.boolean(),
  })
  .map(({ behavior, ...f }) =>
    compact({
      ...f,
      // U6 change request 5: a field is demographic or immigration, never both.
      immigration: f.sensitive === undefined ? f.immigration : undefined,
      // Change request 3: a behavior only on the control it belongs to.
      behavior: !behavior
        ? undefined
        : f.control === "custom_dropdown"
          ? ("list_at_body_end" as const)
          : f.control === "searchable_school"
            ? ("delayed_results" as const)
            : undefined,
      repeat:
        f.repeat && (f.section === "education" || f.section === "experience")
          ? f.section
          : undefined,
      wordLimit:
        f.control === "word_limited_question" ? f.wordLimit : undefined,
    }),
  );

export const fixtureFormArb = fc
  .record({
    formId: formIdArb,
    employer: textArb(1, 200),
    role: textArb(1, 200),
    path: fc.stringMatching(/^[a-z0-9-]{1,20}$/).map((n) => `/${n}.html`),
    pageCount: fc.integer({ min: 1, max: 3 }),
    titles: fc.array(textArb(1, 200), { minLength: 3, maxLength: 3 }),
    fields: fc.uniqueArray(fixtureFieldArb, {
      selector: (f) => f.fieldId,
      maxLength: 12,
    }),
    dependents: fc.array(fc.boolean(), { minLength: 12, maxLength: 12 }),
  })
  .map(
    ({ formId, employer, role, path, pageCount, titles, fields, dependents }) =>
      compact({
        formId,
        employer,
        role,
        path,
        variantOf:
          formId === "form-3-changed" ? ("form-3" as const) : undefined,
        pages: Array.from({ length: pageCount }, (_, i) =>
          compact({
            pageIndex: i,
            title: titles[i] ?? "Page",
            // A dependent field depends on the field before it on the same page (change request 3).
            fields: fields
              .filter((_, j) => j % pageCount === i)
              .map((f, j, onPage) =>
                compact({
                  ...f,
                  dependsOn:
                    dependents[j] === true && j > 0
                      ? onPage[j - 1]?.fieldId
                      : undefined,
                }),
              ),
            stop: i === pageCount - 1 ? ("submit" as const) : undefined,
          }),
        ),
      }),
  );

export const formCatalogArb = fc.record({
  forms: fc.uniqueArray(fixtureFormArb, {
    selector: (f) => f.formId,
    maxLength: 4,
  }),
});

const sensitiveAnswersArb = fc.record(
  Object.fromEntries(SENSITIVE.map((c) => [c, textArb(1, 200)])) as Record<
    (typeof SENSITIVE)[number],
    fc.Arbitrary<string>
  >,
  { requiredKeys: [] },
);

export const monthArb = fc
  .record({ y: boundedInt(1900, 2100), m: boundedInt(1, 12) })
  .map(({ y, m }) => `${y}-${String(m).padStart(2, "0")}`);
const shortListArb = (max: number) => listArb(textArb(1, 100), 1, max);
const resumeEducationArb = fc
  .record({
    location: textArb(1, 100),
    // The GPA is a profile value since U6 change request 6.
    coursework: shortListArb(8),
  })
  .map(compact);
const resumeExperienceArb = fc.record({
  location: textArb(1, 100),
  bullets: listArb(textArb(1, 300), 2, 4),
});
const coverLetterArb = fc.record({
  date: calendarDateArb,
  formId: formIdArb,
  employerCity: textArb(1, 100),
  greeting: textArb(1, 100),
  paragraphs: fc.array(textArb(1, 2000), { minLength: 3, maxLength: 3 }),
  closing: textArb(1, 50),
});

/** A résumé block whose entries match the given profile entry counts (BR-DOC-9). */
const resumeBlockArb = (education: number, experience: number) =>
  fc
    .record({
      layout: fc.constantFrom(
        "classic" as const,
        "summary_first" as const,
        "experience_first" as const,
      ),
      asOf: monthArb,
      summary: textArb(1, 600),
      education: fc.array(resumeEducationArb, {
        minLength: education,
        maxLength: education,
      }),
      experience: fc.array(resumeExperienceArb, {
        minLength: experience,
        maxLength: experience,
      }),
      projects: listArb(
        fc.record({
          name: textArb(1, 100),
          context: textArb(1, 100),
          date: monthArb,
          bullets: listArb(textArb(1, 300), 1, 2),
        }),
        1,
        4,
      ),
      skills: fc.record({
        languages: shortListArb(12),
        tools: shortListArb(12),
      }),
    })
    .map((r) =>
      compact({
        ...r,
        summary: r.layout === "classic" ? undefined : r.summary,
      }),
    );

export const applicantArb = fc
  .record({
    applicantId: applicantIdArb,
    role: textArb(1, 500),
    profile: fc.record({
      contact: profileFieldsArb,
      education: listArb(profileFieldsArb, 0, 10),
      experience: listArb(profileFieldsArb, 0, 10),
    }),
    missing: listArb(
      fc.record({ key: textArb(1, 100), reason: textArb(1, 500) }),
      0,
      10,
    ),
    sensitive: sensitiveAnswersArb,
    immigration: fc.record({
      status: textArb(1, 200),
      authorizedNow: yesNoArb,
      sponsorshipNow: yesNoArb,
      sponsorshipFuture: yesNoArb,
    }),
    questionnaire: questionnaireArb,
    savedAnswers: listArb(
      fc.record({ question: textArb(1, 500), answer: textArb(1, 5000) }),
      0,
      10,
    ),
    documents: fc.record({ resume: pdfNameArb, cover_letter: pdfNameArb }),
    taughtControls: fc.option(
      fc.uniqueArray(fc.constantFrom(...HARD_CONTROLS), { maxLength: 7 }),
      { nil: undefined },
    ),
    coverLetter: coverLetterArb,
  })
  .chain((a) =>
    resumeBlockArb(a.profile.education.length, a.profile.experience.length).map(
      (resume) => compact({ ...a, resume }),
    ),
  );

export const fieldDecisionArb = fc
  .record({
    applicantId: applicantIdArb,
    formId: formIdArb,
    pageIndex: boundedInt(0, 9),
    fieldId: fieldIdArb,
    kind: fc.constantFrom(
      "value" as const,
      "unknown" as const,
      "blank" as const,
      "draft" as const,
      "file" as const,
      "sensitive" as const,
      "immigration" as const,
    ),
    valueCompare: fc.constantFrom(
      "text" as const,
      "choice" as const,
      "date" as const,
      "month" as const,
    ),
    text: textArb(1, 5000),
    date: calendarDateArb,
    month: monthArb,
    file: pdfNameArb,
    decidedBy: decidedByArb,
    note: fc.option(textArb(1, 500), { nil: undefined }),
  })
  .map((d) => {
    const compare =
      d.kind === "file"
        ? "file"
        : d.kind === "draft"
          ? "words"
          : d.valueCompare;
    const expected =
      d.kind === "unknown" || d.kind === "draft" || d.kind === "blank"
        ? undefined
        : d.kind === "file"
          ? d.file
          : compare === "date"
            ? d.date
            : compare === "month"
              ? d.month
              : d.text;
    return compact({
      applicantId: d.applicantId,
      formId: d.formId,
      pageIndex: d.pageIndex,
      fieldId: d.fieldId,
      kind: d.kind,
      expected,
      compare,
      // U6 change request 5: an immigration decision is the student's approval.
      decidedBy: d.kind === "immigration" ? ("student" as const) : d.decidedBy,
      note: d.note,
    });
  });

export const answerKeyArb = fc.record({
  decisions: listArb(fieldDecisionArb, 0, 20),
});

const submissionBodyRecord = {
  formId: formIdArb,
  applicantId: applicantIdArb,
  values: fc.dictionary(fieldIdArb, textArb(0, 5000), { maxKeys: 10 }),
  files: fc.dictionary(
    fieldIdArb,
    fc.record({ name: textArb(1, 255), size: boundedInt(0, 50_000_000) }),
    { maxKeys: 3 },
  ),
  entries: fc.record(
    { education: boundedInt(0, 20), experience: boundedInt(0, 20) },
    { requiredKeys: [] },
  ),
};
export const submissionBodyArb = fc.record(submissionBodyRecord);
export const capturedSubmissionArb = fc.record({
  ...submissionBodyRecord,
  run: boundedInt(1, 999),
  submittedAt: timestampArb,
});

const MESSAGE_LABELS = [
  "confirmation",
  "interview_invite",
  "interview_scheduled",
  "rejection",
  "offer",
  "unrelated",
  "uncertain",
  "instruction",
] as const;

export const fixtureApplicationArb = fc.record({
  ref: fixtureRefArb,
  company: textArb(1, 200),
  role: textArb(1, 200),
  link: webLinkArb,
  status: statusArb,
});

export const labeledMessageArb = fc
  .record({
    messageId: messageIdArb,
    from: textArb(1, 200),
    subject: textArb(0, 300),
    date: timestampArb,
    body: textArb(1, 20_000),
    label: fc.constantFrom(...MESSAGE_LABELS),
    applicationRef: fc.option(fixtureRefArb, { nil: null }),
    status: statusArb,
    expectedMode: fc.constantFrom(
      "applied" as const,
      "review" as const,
      "none" as const,
    ),
    why: textArb(1, 500),
  })
  .map(({ status, why, ...m }) =>
    compact({
      ...m,
      expectedStatus: m.expectedMode === "none" ? null : status,
      why:
        m.label === "uncertain" || m.label === "instruction" ? why : undefined,
    }),
  );

export const messagesFileArb = fc.record({
  applications: listArb(fixtureApplicationArb, 0, 5),
  messages: listArb(labeledMessageArb, 0, 5),
});

export const postingArb = fc.record({
  postingId: fixtureRefArb,
  company: textArb(1, 200),
  role: textArb(1, 200),
  link: webLinkArb,
  text: textArb(1, 20_000),
  facts: postingFactsBaseArb,
});
export const postingsFileArb = fc.record({
  postings: listArb(postingArb, 0, 5),
});

export const questionnaireFixtureArb = fc.record({
  questionnaireId: questionnaireIdArb,
  title: textArb(1, 200),
  questionnaire: questionnaireArb,
});
export const questionnairesFileArb = fc.record({
  questionnaires: listArb(questionnaireFixtureArb, 0, 2),
});

export const constraintArb = fc.oneof(
  fc.constantFrom("location", "arrangement", "min_pay"),
  fc
    .stringMatching(/^[A-Za-z0-9][A-Za-z0-9 ]{0,30}$/)
    .map((item) => `must_have:${item}`),
);
export const postingExpectationArb = fc.record({
  questionnaireId: questionnaireIdArb,
  postingId: fixtureRefArb,
  violations: listArb(constraintArb, 0, 20),
  unknowns: listArb(constraintArb, 0, 20),
});

const emptyTop3Arb = questionnaireIdArb.map((questionnaireId) => ({
  questionnaireId,
  postingIds: [] as string[],
  status: "proposed" as const,
  proposedBy: null,
  proposedAt: null,
  statusAt: null,
  agreedBy: [] as { name: string; at: string }[],
  objections: [] as {
    name: string;
    at: string;
    reason: string;
    resolvedAt: string | null;
  }[],
}));
const proposedTop3Arb = fc.record({
  questionnaireId: questionnaireIdArb,
  postingIds: fc.uniqueArray(fixtureRefArb, { minLength: 3, maxLength: 3 }),
  status: fc.constantFrom(
    "proposed" as const,
    "agreed" as const,
    "reopened" as const,
  ),
  proposedBy: personNameArb,
  proposedAt: timestampArb,
  statusAt: timestampArb,
  agreedBy: listArb(
    fc.record({ name: personNameArb, at: timestampArb }),
    0,
    10,
  ),
  objections: listArb(
    fc.record({
      name: personNameArb,
      at: timestampArb,
      reason: textArb(1, 500),
      resolvedAt: fc.option(timestampArb, { nil: null }),
    }),
    0,
    10,
  ),
});
export const top3RecordArb = fc.oneof(emptyTop3Arb, proposedTop3Arb);

export const expectationsFileArb = fc.record({
  expectations: listArb(postingExpectationArb, 0, 5),
  top3: listArb(top3RecordArb, 0, 2),
});

export const checklistItemArb = fc.record({
  id: fc.stringMatching(/^[A-Z0-9]{1,6}(:[A-Za-z0-9_.-]{1,10}){0,3}$/),
  text: textArb(1, 500),
  checked: fc.boolean(),
  by: fc.option(fc.string({ maxLength: 100 }), { nil: null }),
  at: fc.option(fc.oneof(timestampArb, fc.string({ maxLength: 40 })), {
    nil: null,
  }),
});
export const checklistFileArb = fc.record({
  items: fc.uniqueArray(checklistItemArb, {
    selector: (i) => i.id,
    maxLength: 8,
  }),
});

const finiteNumberArb = fc
  .oneof(fc.integer(), fc.double({ noNaN: true, noDefaultInfinity: true }))
  .map((n) => (Object.is(n, -0) ? 0 : n));

export const criterionResultArb = (id: string) =>
  fc.record({
    id: fc.constant(id),
    status: fc.constantFrom(
      "pass" as const,
      "fail" as const,
      "manual" as const,
      "incomplete" as const,
    ),
    numbers: fc.dictionary(
      fc.stringMatching(/^[a-z][a-zA-Z0-9_]{0,20}$/),
      finiteNumberArb,
      { maxKeys: 6 },
    ),
    items: listArb(textArb(1, 500), 0, 5),
    checklist: fc.array(checklistItemArb, { maxLength: 3 }),
  });

export const demoReportArb = fc.record({
  run: boundedInt(1, 999),
  generatedAt: timestampArb,
  inputs: fc.record({
    submissions: listArb(textArb(1, 200), 0, 5),
    databases: listArb(textArb(1, 200), 0, 6),
  }),
  criteria: fc.tuple(
    ...["SC1", "SC2", "SC3", "SC4", "SC5", "SC6", "SC7"].map(
      criterionResultArb,
    ),
  ),
  summary: textArb(1, 500),
});
