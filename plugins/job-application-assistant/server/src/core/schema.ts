// Strict, bounded Zod schemas for every shared type, every tool input and every stored row
// (U1; BR-VAL, BR-ID, BR-TIME; domain-entities.md sections 1, 3, 3.5, 5.2). Built once at load.
// Every object is strict (unknown keys fail). Custom messages are fixed rule texts and never
// contain a submitted value (BR-VAL-3).
import { randomUUID } from "node:crypto";
import { isAbsolute } from "node:path";
import { z } from "zod";
import {
  ERROR_CODES,
  ID_PREFIXES,
  type Application,
  type AnswerScope,
  type ControlStructure,
  type Field,
  type FitResult,
  type IdKind,
  type ApprovedValue,
  type ImmigrationFacts,
  type Judgement,
  type MustHaveFact,
  type NotTyped,
  type OriginalValue,
  type PlannedAction,
  type PostingFacts,
  type PostingFactsBase,
  type ProfileRecord,
  type ProfileRecordEdit,
  type ProfileRecordInput,
  type Questionnaire,
  type QuestionnaireInput,
  type ReadBack,
  type ResolvedStep,
  type Rule,
  type RuleStep,
  type StatusProposal,
  type StatusProposalInput,
  type StatusSource,
  type StatusSourceInput,
} from "../types.js";

// ---------- Value formats (section 1) ----------

const UUID_V4 =
  "[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";

/** The regex of one ID kind (BR-ID-1, BR-ID-3). */
export function idOf(kind: IdKind): RegExp {
  return new RegExp(`^${ID_PREFIXES[kind]}_${UUID_V4}$`);
}

/** A new server-issued ID (BR-ID-1, BR-ID-2). */
export function newId(kind: IdKind): string {
  return `${ID_PREFIXES[kind]}_${randomUUID()}`;
}

export function idSchema(kind: IdKind) {
  return z.string().max(64).regex(idOf(kind));
}

// Any control character except tab (U+0009), line feed (U+000A) and carriage return (U+000D).
const CONTROL_CHARACTER =
  // eslint-disable-next-line no-control-regex -- the point of this regex is to find control characters
  /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F-\u009F]/u;

/** Text 3: Unicode text without control characters other than line breaks and tabs (BR-VAL-4). */
export function text(min: number, max: number) {
  return z
    .string()
    .min(min)
    .max(max)
    .refine((s) => !CONTROL_CHARACTER.test(s), {
      message: "contains a control character",
    });
}

export const TimestampSchema = z.iso.datetime({
  offset: false,
  local: false,
  precision: 0,
});

/** A Date as a stored timestamp: ISO 8601 UTC with seconds and `Z` (BR-TIME-1). */
export function toTimestamp(date: Date): string {
  return date.toISOString().replace(/\.\d{3}Z$/, "Z");
}
export const CalendarDateSchema = z.iso.date();
export const ControlFingerprintSchema = z.string().regex(/^cf_[0-9a-f]{16}$/);
export const PageFingerprintSchema = z.string().regex(/^pf_[0-9a-f]{16}$/);
export const WebLinkSchema = z.url({ protocol: /^https?$/ }).max(2048);
export const FilePathSchema = text(1, 1024).refine((p) => isAbsolute(p), {
  message: "must be an absolute path",
});

// ---------- Enumerations ----------

export const ErrorCodeSchema = z.enum(ERROR_CODES);
export const SectionSchema = z.enum(["contact", "education", "experience"]);
export const DocumentKindSchema = z.enum(["resume", "cover_letter"]);
export const SensitiveCategorySchema = z.enum([
  "gender",
  "race_ethnicity",
  "veteran",
  "disability",
  "sexual_orientation",
  "transgender",
  "pronouns",
]);
export const YesNoSchema = z.enum(["yes", "no"]);
export const FieldTypeSchema = z.enum([
  "text",
  "select",
  "combobox",
  "date",
  "radio",
  "checkbox",
  "file",
  "textarea",
]);
export const StepTypeSchema = z.enum([
  "type",
  "select_option",
  "click",
  "wait_for",
  "read_back",
]);
export const StepTargetSchema = z.enum(["control", "list", "option"]);
export const PlannedActionKindSchema = z.enum([
  "fill",
  "rule",
  "sensitive",
  "immigration",
  "upload",
  "answer",
  "ask_claude",
  "skip",
]);
export const DecidedBySchema = z.enum([
  "profile",
  "rule",
  "sensitive",
  "student",
  "claude",
  "answer",
  "upload",
  "none",
]);
export const RunStateSchema = z.enum([
  "planned",
  "filled",
  "verified",
  "closed",
]);
export const PlanModeSchema = z.enum(["browser", "fill_sheet"]);
export const RunCloseReasonSchema = z.enum([
  "next_page",
  "done",
  "abandoned",
  "session_ended",
  "inactive",
]);
export const StatusSchema = z.enum([
  "ranked",
  "in_progress",
  "submitted",
  "interview_invited",
  "interview_scheduled",
  "offer",
  "rejected",
]);
export const DisplayStatusSchema = z.enum([
  ...StatusSchema.options,
  "no_response",
]);
export const ArrangementSchema = z.enum(["remote", "hybrid", "onsite"]);
export const ConfidenceSchema = z.enum(["high", "low"]);

// ---------- Profile, documents and answers (3.2) ----------

const PROFILE_FIELD_KEY = /^[a-z][a-z0-9_]*$/;
export const ProfileFieldsSchema = z
  .record(z.string().min(1).max(100).regex(PROFILE_FIELD_KEY), text(1, 1000))
  .refine(
    (r) => {
      const n = Object.keys(r).length;
      return n >= 1 && n <= 50;
    },
    { message: "must have 1-50 entries" },
  );

export const ProfileRecordSchema: z.ZodType<ProfileRecord> = z.strictObject({
  id: idSchema("record"),
  section: SectionSchema,
  fields: ProfileFieldsSchema,
  confirmed: z.boolean(),
});
export const ProfileRecordInputSchema: z.ZodType<ProfileRecordInput> =
  z.strictObject({
    section: SectionSchema,
    fields: ProfileFieldsSchema,
  });
export const ProfileRecordEditSchema: z.ZodType<ProfileRecordEdit> =
  z.strictObject({
    id: idSchema("record"),
    fields: ProfileFieldsSchema,
  });
export const AnswerScopeSchema: z.ZodType<AnswerScope> = z.discriminatedUnion(
  "kind",
  [
    z.strictObject({
      kind: z.literal("application"),
      applicationId: idSchema("application"),
    }),
    z.strictObject({ kind: z.literal("company"), company: text(1, 200) }),
    z.strictObject({ kind: z.literal("general") }),
  ],
);

// ---------- Fill types (3.1) ----------

export const RefSchema = z
  .string()
  .min(1)
  .max(128)
  .regex(/^[A-Za-z0-9_:.-]+$/);

export const ControlStructureSchema: z.ZodType<ControlStructure> =
  z.strictObject({
    role: z
      .string()
      .min(1)
      .max(50)
      .regex(/^[a-z-]+$/),
    tag: z
      .string()
      .min(1)
      .max(30)
      .regex(/^[a-z0-9-]+$/),
    optionCount: z.number().int().min(0).max(10_000).optional(),
    pattern: text(0, 200).optional(),
    parts: z.number().int().min(1).max(10).optional(),
  });

export const FieldSchema: z.ZodType<Field> = z.strictObject({
  ref: RefSchema,
  label: text(0, 300),
  section: text(0, 200).optional(),
  // U3 NFR Requirements Q1 A: the entry heading ("School 1"); never part of the fingerprint.
  entryHeading: text(0, 200).optional(),
  type: FieldTypeSchema,
  options: z.array(text(0, 300)).max(500).optional(),
  wordLimit: z.number().int().min(1).max(5000).optional(),
  structure: ControlStructureSchema.optional(),
  // U3 Functional Design Q12 A: it can only add restriction.
  markedSensitive: z.literal(true).optional(),
});

// U4 contract change (U4 Functional Design Q2 A, Q3 A): the target is one of three fixed words;
// the value's kinds and the allowed step shapes are checked by C12 (core/rules.ts).
export const RuleStepSchema: z.ZodType<RuleStep> = z.strictObject({
  type: StepTypeSchema,
  target: StepTargetSchema,
  value: text(0, 300).optional(),
});
export const ResolvedStepSchema: z.ZodType<ResolvedStep> = z.strictObject({
  type: StepTypeSchema,
  target: StepTargetSchema,
  value: text(0, 1000).optional(),
});
export const RuleSchema: z.ZodType<Rule> = z.strictObject({
  id: idSchema("rule"),
  controlFingerprint: ControlFingerprintSchema,
  label: text(0, 300),
  fieldType: FieldTypeSchema,
  steps: z.array(RuleStepSchema).min(1).max(20),
  enabled: z.boolean(),
});

export const PlannedActionSchema: z.ZodType<PlannedAction> =
  z.discriminatedUnion("action", [
    z.strictObject({
      ref: RefSchema,
      action: z.literal("fill"),
      value: text(0, 1000),
      source: z.literal("profile"),
    }),
    z.strictObject({
      ref: RefSchema,
      action: z.literal("rule"),
      ruleId: idSchema("rule"),
      steps: z.array(ResolvedStepSchema).min(1).max(20),
    }),
    z.strictObject({
      ref: RefSchema,
      action: z.literal("sensitive"),
      value: text(0, 200).nullable(),
    }),
    z.strictObject({
      ref: RefSchema,
      action: z.literal("immigration"),
    }),
    z.strictObject({
      ref: RefSchema,
      action: z.literal("upload"),
      kind: DocumentKindSchema,
    }),
    z.strictObject({
      ref: RefSchema,
      action: z.literal("answer"),
      question: text(1, 500),
      wordLimit: z.number().int().min(1).max(5000).optional(),
    }),
    z.strictObject({
      ref: RefSchema,
      action: z.literal("ask_claude"),
      reason: text(1, 200),
    }),
    z.strictObject({
      ref: RefSchema,
      action: z.literal("skip"),
      reason: text(1, 200),
    }),
  ]);

export const OriginalValueSchema: z.ZodType<OriginalValue> = z.strictObject({
  ref: RefSchema,
  value: text(0, 5000),
});
// U3 DE 8 and NFR Design Q4 A: `failed` and `long` explain a null value; at most one of them.
export const ReadBackSchema: z.ZodType<ReadBack> = z
  .strictObject({
    ref: RefSchema,
    value: text(0, 5000).nullable(),
    decidedBy: DecidedBySchema,
    failed: z.literal(true).optional(),
    long: z.literal(true).optional(),
  })
  .refine(
    (r) => (r.failed === undefined && r.long === undefined) || r.value === null,
    {
      message: "failed and long need a null value",
    },
  )
  .refine((r) => r.failed === undefined || r.long === undefined, {
    message: "failed and long cannot both be set",
  });
export const FieldOutcomeSchema = z.enum([
  "ok",
  "flagged",
  "readback_mismatch",
  "not_checked",
  "failed",
  "skipped",
]);
export const NotTypedReasonSchema = z.enum([
  "student_skipped",
  "claude_undecided",
  "long_value",
]);
/** U3 DE 7. */
export const ApprovedValueSchema: z.ZodType<ApprovedValue> = z.strictObject({
  ref: RefSchema,
  value: text(0, 5000),
  decidedBy: z.enum(["claude", "answer", "student", "upload"]),
  changedByStudent: z.literal(true).optional(),
});
export const NotTypedSchema: z.ZodType<NotTyped> = z.strictObject({
  ref: RefSchema,
  reason: NotTypedReasonSchema,
});

// ---------- Tracking types (3.3) ----------

export const MessageIdSchema = z
  .string()
  .min(1)
  .max(256)
  .regex(/^[\x21-\x7E]+$/);

/** The stored source (U5 DE 4): `{ kind: "message", messageId, sentOn? }`; no message text. */
export const StatusSourceSchema: z.ZodType<StatusSource> = z.discriminatedUnion(
  "kind",
  [
    z.strictObject({ kind: z.literal("student") }),
    z.strictObject({
      kind: z.literal("message"),
      messageId: MessageIdSchema,
      sentOn: CalendarDateSchema.optional(),
    }),
  ],
);
/** The source update_status takes (U5 DE 4): exactly one of messageId and messageText. */
export const StatusSourceInputSchema: z.ZodType<StatusSourceInput> =
  z.discriminatedUnion("kind", [
    z.strictObject({ kind: z.literal("student") }),
    z
      .strictObject({
        kind: z.literal("message"),
        messageId: MessageIdSchema.optional(),
        messageText: text(1, 20_000).optional(),
        sentOn: CalendarDateSchema.optional(),
      })
      .refine(
        (s) => (s.messageId === undefined) !== (s.messageText === undefined),
        { message: "needs exactly one of messageId and messageText" },
      ),
  ]);
export const StatusProposalSchema: z.ZodType<StatusProposal> = z.strictObject({
  applicationId: idSchema("application"),
  newStatus: StatusSchema,
  evidence: text(1, 500),
  source: StatusSourceSchema,
  confidence: ConfidenceSchema,
});
/** update_status input (U5 DE 4): alsoMatches is 1-5 distinct other IDs, message source only. */
export const StatusProposalInputSchema = z
  .strictObject({
    applicationId: idSchema("application"),
    newStatus: StatusSchema,
    evidence: text(1, 500),
    source: StatusSourceInputSchema,
    confidence: ConfidenceSchema,
    alsoMatches: z.array(idSchema("application")).min(1).max(5).optional(),
  })
  .superRefine((p, ctx) => {
    const also = p.alsoMatches;
    if (also === undefined) return;
    if (p.source.kind !== "message")
      ctx.addIssue({
        code: "custom",
        path: ["alsoMatches"],
        message: "only with a message source",
      });
    if (new Set(also).size !== also.length || also.includes(p.applicationId))
      ctx.addIssue({
        code: "custom",
        path: ["alsoMatches"],
        message: "must be distinct and not include applicationId",
      });
  }) satisfies z.ZodType<StatusProposalInput>;
export const PendingProposalSchema = z.strictObject({
  id: idSchema("proposal"),
  applicationId: idSchema("application"),
  newStatus: StatusSchema,
  evidence: text(1, 500),
  source: StatusSourceSchema,
  confidence: ConfidenceSchema,
});
export const ApplicationSchema: z.ZodType<Application> = z.strictObject({
  id: idSchema("application"),
  company: text(1, 200),
  role: text(1, 200),
  link: WebLinkSchema.optional(),
  appliedAt: CalendarDateSchema.optional(),
  status: StatusSchema,
  updatedAt: TimestampSchema,
});

// ---------- Ranking types (3.4) ----------

const listOf = (item: z.ZodType<string>, max: number) =>
  z.array(item).min(0).max(max);

export const WeightsSchema = z.strictObject({
  skills: z.number().min(0).max(1),
  interest: z.number().min(0).max(1),
  niceToHaves: z.number().min(0).max(1),
});

const questionnaireShape = {
  roles: listOf(text(1, 100), 20),
  industries: listOf(text(1, 100), 20),
  locations: listOf(text(1, 100), 20),
  arrangements: z
    .array(ArrangementSchema)
    .min(1)
    .max(3)
    .refine((a) => new Set(a).size === a.length, {
      message: "values must be distinct",
    }),
  minPay: z.number().int().min(0).max(10_000_000).nullable(),
  companySize: text(0, 50).optional(),
  startDate: text(0, 50).optional(),
  mustHaves: listOf(text(1, 200), 20),
  niceToHaves: listOf(text(1, 200), 20),
};
export const QuestionnaireSchema: z.ZodType<Questionnaire> = z.strictObject({
  ...questionnaireShape,
  weights: WeightsSchema,
  noResponseDays: z.number().int().min(1).max(365),
});
export const QuestionnaireInputSchema: z.ZodType<QuestionnaireInput> =
  z.strictObject({
    ...questionnaireShape,
    weights: WeightsSchema.optional(),
    noResponseDays: z.number().int().min(1).max(365).optional(),
  });
const postingFactsShape = {
  location: text(1, 200).nullable(),
  arrangement: ArrangementSchema.nullable(),
  payMax: z.number().int().min(0).max(10_000_000).nullable(),
};
/** The stated facts without must-haves; the U6 fixture facts use this shape. */
export const PostingFactsBaseSchema: z.ZodType<PostingFactsBase> =
  z.strictObject(postingFactsShape);
/** One must-have answer (U5 DE 9): no quote with unknown; a missing yes or no quote is BR-EVD-5's. */
export const MustHaveFactSchema: z.ZodType<MustHaveFact> = z.discriminatedUnion(
  "answer",
  [
    z.strictObject({
      item: text(1, 200),
      answer: z.literal("yes"),
      quote: text(1, 500).optional(),
    }),
    z.strictObject({
      item: text(1, 200),
      answer: z.literal("no"),
      quote: text(1, 500).optional(),
    }),
    z.strictObject({ item: text(1, 200), answer: z.literal("unknown") }),
  ],
);
export const PostingFactsSchema: z.ZodType<PostingFacts> = z.strictObject({
  ...postingFactsShape,
  mustHaves: z
    .array(MustHaveFactSchema)
    .min(0)
    .max(20)
    .refine((m) => new Set(m.map((f) => f.item)).size === m.length, {
      message: "an item is listed twice",
    }),
});
export const JudgementSchema: z.ZodType<Judgement> = z.strictObject({
  score: z.number().int().min(0).max(100),
  evidence: listOf(text(1, 500), 10),
});
export const FitResultSchema: z.ZodType<FitResult> = z.strictObject({
  score: z.number().int().min(0).max(100),
  dealBreakers: listOf(text(0, 300), 20),
  unknowns: listOf(text(0, 300), 20),
});

// ---------- Tool inputs (3.5) ----------

const empty = z.strictObject({});
/** `set_immigration_facts`: all four facts at once (U2 change request 1, Q2 A). */
export const ImmigrationFactsSchema: z.ZodType<ImmigrationFacts> =
  z.strictObject({
    status: text(1, 200),
    authorizedNow: YesNoSchema,
    sponsorshipNow: YesNoSchema,
    sponsorshipFuture: YesNoSchema,
  });
const uniqueRefs = (items: { ref: string }[]) =>
  new Set(items.map((i) => i.ref)).size === items.length;

const RecordFillResultInputSchema = z
  .strictObject({
    runId: idSchema("run"),
    phase: z.enum(["filled", "verified"]),
    // U3: may be empty when every planned field is left untyped (DE 7).
    originalValues: z
      .array(OriginalValueSchema)
      .max(200)
      .refine(uniqueRefs, { message: "a ref is listed twice" })
      .optional(),
    readBacks: z
      .array(ReadBackSchema)
      .min(1)
      .max(200)
      .refine(uniqueRefs, { message: "a ref is listed twice" })
      .optional(),
    // U3 DE 7: phase filled only.
    approvedValues: z
      .array(ApprovedValueSchema)
      .max(200)
      .refine(uniqueRefs, { message: "a ref is listed twice" })
      .optional(),
    notTyped: z
      .array(NotTypedSchema)
      .max(200)
      .refine(uniqueRefs, { message: "a ref is listed twice" })
      .optional(),
  })
  .superRefine((v, ctx) => {
    if (v.phase === "verified") {
      for (const key of ["approvedValues", "notTyped"] as const) {
        if (v[key] !== undefined) {
          ctx.addIssue({
            code: "custom",
            path: [key],
            message: "not allowed in phase verified",
          });
        }
      }
    }
    if (v.approvedValues !== undefined && v.notTyped !== undefined) {
      const untyped = new Set(v.notTyped.map((n) => n.ref));
      if (v.approvedValues.some((a) => untyped.has(a.ref))) {
        ctx.addIssue({
          code: "custom",
          path: ["notTyped"],
          message: "a ref is both approved and not typed",
        });
      }
    }
    if (v.originalValues !== undefined && v.notTyped !== undefined) {
      const untyped = new Set(v.notTyped.map((n) => n.ref));
      if (v.originalValues.some((o) => untyped.has(o.ref))) {
        ctx.addIssue({
          code: "custom",
          path: ["notTyped"],
          message: "a ref that is not typed has no original",
        });
      }
    }
    const [needed, forbidden] =
      v.phase === "filled"
        ? (["originalValues", "readBacks"] as const)
        : (["readBacks", "originalValues"] as const);
    if (v[needed] === undefined) {
      ctx.addIssue({
        code: "custom",
        path: [needed],
        message: `required in phase ${v.phase}`,
      });
    }
    if (v[forbidden] !== undefined) {
      ctx.addIssue({
        code: "custom",
        path: [forbidden],
        message: `not allowed in phase ${v.phase}`,
      });
    }
  });

// `remove` added by U2 Functional Design Q5 A (2026-12-16): records the student deletes in the same
// review step, before the rest of the section is confirmed (BR-PRO-7, BR-PRO-8).
const ConfirmProfileSectionInputSchema = z
  .strictObject({
    section: SectionSchema,
    edits: z.array(ProfileRecordEditSchema).min(1).max(100).optional(),
    remove: z
      .array(idSchema("record"))
      .min(1)
      .max(100)
      .refine((ids) => new Set(ids).size === ids.length, {
        message: "a record is listed twice",
      })
      .optional(),
  })
  .superRefine((v, ctx) => {
    const edited = new Set((v.edits ?? []).map((e) => e.id));
    (v.remove ?? []).forEach((id, i) => {
      if (edited.has(id)) {
        ctx.addIssue({
          code: "custom",
          path: ["remove", i],
          message: "also listed in edits",
        });
      }
    });
  });

/** The 31 tools in the order of component-methods.md (BR-TOOL-1; two added by U2 change request 1). */
export const TOOL_NAMES = [
  "register_document",
  "get_document",
  "save_profile_records",
  "confirm_profile_section",
  "get_profile",
  "set_sensitive_answer",
  "set_immigration_facts",
  "get_immigration_facts",
  "save_questionnaire",
  "get_questionnaire",
  "plan_fill",
  "find_answers",
  "check_answer",
  "save_answer",
  "record_fill_result",
  "undo_page",
  "close_run",
  "propose_rule",
  "list_rules",
  "log_application",
  "confirm_submission",
  "update_status",
  "list_pending_updates",
  "resolve_pending_update",
  "undo_last_change",
  "list_applications",
  "export_tracker_csv",
  "save_job",
  "score_job",
  "compare_jobs",
  "delete_my_data",
] as const;
export type ToolName = (typeof TOOL_NAMES)[number];

export const toolInputSchemas = {
  register_document: z.strictObject({
    path: FilePathSchema,
    kind: DocumentKindSchema,
  }),
  get_document: z.strictObject({ kind: DocumentKindSchema }),
  save_profile_records: z.strictObject({
    records: z.array(ProfileRecordInputSchema).min(1).max(100),
  }),
  confirm_profile_section: ConfirmProfileSectionInputSchema,
  get_profile: empty,
  set_sensitive_answer: z.strictObject({
    category: SensitiveCategorySchema,
    question: text(1, 300),
    answer: text(1, 200),
  }),
  set_immigration_facts: ImmigrationFactsSchema,
  get_immigration_facts: empty,
  save_questionnaire: QuestionnaireInputSchema,
  get_questionnaire: empty,
  plan_fill: z.strictObject({
    runId: idSchema("run").optional(),
    pageUrl: WebLinkSchema,
    fields: z.array(FieldSchema).min(1).max(200),
    mode: PlanModeSchema.optional(),
  }),
  find_answers: z.strictObject({
    question: text(1, 500),
    company: text(1, 200).optional(),
    applicationId: idSchema("application").optional(),
    wordLimit: z.number().int().min(1).max(5000).optional(),
  }),
  check_answer: z.strictObject({
    text: text(1, 5000),
    wordLimit: z.number().int().min(1).max(5000).optional(),
  }),
  save_answer: z.strictObject({
    text: text(1, 5000),
    scope: AnswerScopeSchema,
    question: text(1, 500),
  }),
  record_fill_result: RecordFillResultInputSchema,
  undo_page: z.strictObject({ runId: idSchema("run") }),
  close_run: z.strictObject({
    runId: idSchema("run"),
    reason: z.enum(["next_page", "done", "abandoned"]),
  }),
  propose_rule: z.strictObject({
    field: FieldSchema,
    steps: z.array(RuleStepSchema).min(1).max(20),
  }),
  list_rules: empty,
  log_application: z.strictObject({
    company: text(1, 200),
    role: text(1, 200),
    link: WebLinkSchema.optional(),
    jobId: idSchema("job").optional(),
  }),
  confirm_submission: z.strictObject({
    applicationId: idSchema("application"),
    date: CalendarDateSchema,
  }),
  update_status: StatusProposalInputSchema,
  list_pending_updates: empty,
  resolve_pending_update: z.strictObject({
    proposalId: idSchema("proposal"),
    decision: z.enum(["approve", "reject"]),
  }),
  undo_last_change: z.strictObject({ applicationId: idSchema("application") }),
  list_applications: z
    .strictObject({
      status: DisplayStatusSchema.optional(),
      offset: z.number().int().min(0).max(100_000).optional(),
      applicationId: idSchema("application").optional(),
    })
    .refine(
      (i) =>
        i.applicationId === undefined ||
        (i.status === undefined && i.offset === undefined),
      { message: "applicationId cannot be combined with status or offset" },
    ),
  export_tracker_csv: z.strictObject({
    path: FilePathSchema,
    status: DisplayStatusSchema.optional(),
  }),
  save_job: z.strictObject({
    company: text(1, 200),
    role: text(1, 200),
    link: WebLinkSchema.optional(),
    postingText: text(1, 20_000),
  }),
  score_job: z.strictObject({
    jobId: idSchema("job"),
    facts: PostingFactsSchema,
    skills: JudgementSchema,
    interest: JudgementSchema,
    niceToHaves: JudgementSchema,
  }),
  compare_jobs: z.strictObject({
    jobIds: z.array(idSchema("job")).min(1).max(20),
  }),
  delete_my_data: z.strictObject({ confirm: z.boolean() }),
} satisfies Record<ToolName, z.ZodType>;

// ---------- Stored rows (5, 5.2) ----------
// Rows as read from SQLite after JSON columns are parsed. Booleans are 0 or 1.

const bit = z.union([z.literal(0), z.literal(1)]);
const nullableTs = TimestampSchema.nullable();
const pageIndex = z.number().int().min(0).max(999);
const machineCode = z
  .string()
  .min(1)
  .max(50)
  .regex(/^[a-z_]+$/);

export const rowSchemas = {
  profile_records: z.strictObject({
    id: idSchema("record"),
    section: SectionSchema,
    fields: ProfileFieldsSchema,
    confirmed: bit,
    dedupe_key: text(1, 512),
    created_at: TimestampSchema,
    updated_at: TimestampSchema,
  }),
  documents: z.strictObject({
    kind: DocumentKindSchema,
    id: idSchema("document"),
    path: FilePathSchema,
    file_name: text(1, 255),
    size_bytes: z.number().int().min(0).max(Number.MAX_SAFE_INTEGER),
    sha256: z.string().regex(/^[0-9a-f]{64}$/),
    registered_at: TimestampSchema,
  }),
  answers: z.strictObject({
    id: idSchema("answer"),
    question: text(1, 500),
    text: text(1, 5000),
    scope_kind: z.enum(["application", "company", "general"]),
    scope_value: text(1, 200).nullable(),
    word_count: z.number().int().min(0).max(5000),
    saved_at: TimestampSchema,
  }),
  sensitive_answers: z.strictObject({
    category: SensitiveCategorySchema,
    id: idSchema("sensitive"),
    question: text(1, 300),
    answer: text(1, 200),
    saved_at: TimestampSchema,
  }),
  questionnaire: z.strictObject({
    id: z.literal(1),
    data: QuestionnaireSchema,
    saved_at: TimestampSchema,
  }),
  immigration_facts: z.strictObject({
    id: z.literal(1),
    status: text(1, 200),
    authorized_now: YesNoSchema,
    sponsorship_now: YesNoSchema,
    sponsorship_future: YesNoSchema,
    saved_at: TimestampSchema,
  }),
  rules: z.strictObject({
    id: idSchema("rule"),
    control_fingerprint: ControlFingerprintSchema,
    label: text(0, 300),
    field_type: FieldTypeSchema,
    steps: z.array(RuleStepSchema).min(1).max(20),
    enabled: bit,
    failures: z.number().int().min(0).max(1_000_000),
    created_at: TimestampSchema,
    disabled_at: nullableTs,
  }),
  runs: z.strictObject({
    id: idSchema("run"),
    mode: PlanModeSchema,
    owner_pid: z.number().int().min(1).max(4_294_967_295),
    owner_instance: idSchema("server"),
    started_at: TimestampSchema,
    last_activity_at: TimestampSchema,
    closed_at: nullableTs,
    close_reason: z
      .enum(["done", "abandoned", "session_ended", "inactive"])
      .nullable(),
  }),
  run_pages: z.strictObject({
    run_id: idSchema("run"),
    page_index: pageIndex,
    page_fingerprint: PageFingerprintSchema,
    url_host: z
      .string()
      .min(1)
      .max(253)
      .regex(/^[a-z0-9.:[\]-]+$/),
    state: RunStateSchema,
    field_count: z.number().int().min(1).max(200),
    planned_at: TimestampSchema,
    filled_at: nullableTs,
    verified_at: nullableTs,
    closed_at: nullableTs,
    close_reason: RunCloseReasonSchema.nullable(),
  }),
  run_fields: z.strictObject({
    run_id: idSchema("run"),
    page_index: pageIndex,
    ref: RefSchema,
    label: text(0, 300),
    action: PlannedActionKindSchema,
    rule_id: idSchema("rule").nullable(),
    decided_by: DecidedBySchema.nullable(),
    outcome: machineCode.nullable(),
  }),
  jobs: z.strictObject({
    id: idSchema("job"),
    company: text(1, 200),
    role: text(1, 200),
    link: WebLinkSchema.nullable(),
    link_key: text(1, 2048).nullable(),
    posting_text: text(1, 20_000),
    saved_at: TimestampSchema,
  }),
  rankings: z.strictObject({
    id: idSchema("ranking"),
    job_id: idSchema("job"),
    score: z.number().int().min(0).max(100),
    deal_breakers: listOf(text(1, 300), 20),
    unknowns: listOf(text(1, 300), 20),
    facts: PostingFactsSchema,
    judgements: z.strictObject({
      skills: JudgementSchema,
      interest: JudgementSchema,
      niceToHaves: JudgementSchema,
    }),
    weights: WeightsSchema,
    ranked_at: TimestampSchema,
  }),
  applications: z.strictObject({
    id: idSchema("application"),
    company: text(1, 200),
    role: text(1, 200),
    link: WebLinkSchema.nullable(),
    link_key: text(1, 2048).nullable(),
    job_id: idSchema("job").nullable(),
    applied_at: CalendarDateSchema.nullable(),
    status: StatusSchema,
    student_edited_at: nullableTs,
    created_at: TimestampSchema,
    updated_at: TimestampSchema,
  }),
  status_changes: z.strictObject({
    id: idSchema("change"),
    application_id: idSchema("application"),
    from_status: StatusSchema.nullable(),
    to_status: StatusSchema,
    actor: z.enum(["student", "auto"]),
    source_kind: z.enum(["student", "message"]),
    message_id: MessageIdSchema.nullable(),
    evidence: text(1, 500).nullable(),
    changed_at: TimestampSchema,
    undone_at: nullableTs,
  }),
  pending_updates: z.strictObject({
    id: idSchema("proposal"),
    application_id: idSchema("application"),
    new_status: StatusSchema,
    evidence: text(1, 500),
    source: StatusSourceSchema,
    confidence: ConfidenceSchema,
    created_at: TimestampSchema,
    decision: z.enum(["approve", "reject"]).nullable(),
    resolved_at: nullableTs,
  }),
  processed_messages: z.strictObject({
    message_id: MessageIdSchema,
    processed_at: TimestampSchema,
    outcome: z.enum(["applied", "pending", "no_change"]),
  }),
};
export type TableName = keyof typeof rowSchemas;
export type Row<T extends TableName> = z.infer<(typeof rowSchemas)[T]>;
export const TABLE_NAMES = Object.keys(rowSchemas) as TableName[];
