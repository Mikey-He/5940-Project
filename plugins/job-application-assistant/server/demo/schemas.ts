// Fixture, submission, checklist and report schemas (U6 logical component L8; NFR design patterns
// 4.3, domain-entities.md sections 2-9 and 11). One set of Zod schemas used by the fixture checks,
// the fixture server and the scorer; the TypeScript types come from them. Database rows are U1's
// row schemas (src/core/schema.ts), validated by db.ts on every read, so none is defined here.
//
// Errors are reported as `<file>: <field path>: <issue code>` (U6-SEC-5): built from Zod's issue
// path and code only, never its message, and a path segment that is not a plain key or index is
// replaced, because Zod puts a refused record key itself into the path.
import { z } from "zod";
import {
  CalendarDateSchema,
  DecidedBySchema,
  ImmigrationFactsSchema,
  MessageIdSchema,
  PostingFactsBaseSchema,
  ProfileFieldsSchema,
  QuestionnaireInputSchema,
  SensitiveCategorySchema,
  StatusSchema,
  TimestampSchema,
  WebLinkSchema,
  text,
} from "../src/core/schema.js";

// ---------- Shared parts ----------

/** Adds a custom issue named by a fixed rule, never by a value. */
function fail(
  ctx: z.RefinementCtx,
  rule: string,
  path: (string | number)[] = [],
): void {
  ctx.addIssue({ code: "custom", path, params: { rule }, message: rule });
}

export const ApplicantIdSchema = z.enum(["a", "b", "c"]);
export const FormIdSchema = z.enum([
  "form-1",
  "form-2",
  "form-3",
  "form-3-changed",
]);
export const QuestionnaireIdSchema = z.enum(["q1", "q2"]);

/** Stable submission key, for example `contact.full_name` or `education[1].school`. */
export const FieldIdSchema = z
  .string()
  .max(100)
  .regex(/^[a-z][a-z0-9_]*(\[\d{1,2}\])?(\.[a-z][a-z0-9_]*(\[\d{1,2}\])?)*$/);

/** A short stable ID used inside the fixtures (application references, posting IDs). */
export const FixtureRefSchema = z
  .string()
  .max(40)
  .regex(/^[a-z0-9][a-z0-9-]*$/);

export const FixtureSectionSchema = z.enum([
  "contact",
  "education",
  "experience",
  "questions",
  "self_identification",
  "documents",
  "availability",
]);

/** The seven hard controls of FR-9.1. */
export const HardControlSchema = z.enum([
  "searchable_school",
  "three_box_date",
  "repeated_education",
  "file_upload",
  "sponsorship_radio",
  "custom_dropdown",
  "word_limited_question",
]);
export const ControlSchema = z.enum([
  ...HardControlSchema.options,
  "plain_text",
  "plain_select",
  "plain_checkbox",
  "month_year_date",
]);

/** A month as `YYYY-MM`: profile dates (BR-DOC-8) and `month` decisions. */
export const MonthSchema = z.string().regex(/^\d{4}-(0[1-9]|1[0-2])$/);

/** Repeated sections (domain-entities.md section 2; `experience` from change request 1). */
export const RepeatSchema = z.enum(["education", "experience"]);

const PdfFileNameSchema = z
  .string()
  .max(100)
  .regex(/^[A-Za-z0-9][A-Za-z0-9._-]*\.pdf$/);
const PersonNameSchema = text(1, 100);

// ---------- Form catalog (domain-entities.md section 2) ----------

/**
 * Behaviors of existing controls (change request 3; frontend-components.md section 7);
 * `list_at_body_end_unlinked` is change request 8 (U4's list fallback, BR-RSH-6).
 */
export const BehaviorSchema = z.enum([
  "list_at_body_end",
  "list_at_body_end_unlinked",
  "delayed_results",
]);
const BEHAVIOR_CONTROL = {
  list_at_body_end: "custom_dropdown",
  list_at_body_end_unlinked: "custom_dropdown",
  delayed_results: "searchable_school",
} as const;

/**
 * Which immigration question a field asks (U6 change request 5); the expected option comes from
 * the applicant's facts by U2's proposal rule (U2 domain-entities.md 5.6).
 */
export const ImmigrationQuestionSchema = z.enum([
  "authorized_now",
  "sponsorship_now_or_future",
  "sponsorship_now",
  "sponsorship_future",
]);

export const FixtureFieldSchema = z
  .strictObject({
    fieldId: FieldIdSchema,
    label: text(1, 200),
    section: FixtureSectionSchema,
    control: ControlSchema,
    repeat: RepeatSchema.optional(),
    wordLimit: z.number().int().min(1).max(1000).optional(),
    sensitive: SensitiveCategorySchema.optional(),
    immigration: ImmigrationQuestionSchema.optional(),
    react: z.boolean().optional(),
    behavior: BehaviorSchema.optional(),
    dependsOn: FieldIdSchema.optional(),
  })
  .superRefine((f, ctx) => {
    if (f.behavior !== undefined && BEHAVIOR_CONTROL[f.behavior] !== f.control)
      fail(ctx, "behavior_matches_control", ["behavior"]);
    if (f.sensitive !== undefined && f.immigration !== undefined)
      fail(ctx, "sensitive_or_immigration_not_both", ["immigration"]);
    if (f.dependsOn === f.fieldId)
      fail(ctx, "depends_on_another_field", ["dependsOn"]);
    if ((f.control === "word_limited_question") !== (f.wordLimit !== undefined))
      fail(ctx, "word_limit_only_on_word_limited_question", ["wordLimit"]);
    if (f.repeat !== undefined && f.section !== f.repeat)
      fail(ctx, "repeat_matches_section", ["repeat"]);
  });

export const FixturePageSchema = z.strictObject({
  pageIndex: z.number().int().min(0).max(9),
  title: text(1, 200),
  fields: z.array(FixtureFieldSchema).max(60),
  stop: z.literal("submit").optional(),
});

export const FixtureFormSchema = z
  .strictObject({
    formId: FormIdSchema,
    employer: text(1, 200),
    role: text(1, 200),
    path: z
      .string()
      .max(100)
      .regex(/^\/[a-z0-9-]+\.html$/),
    variantOf: z.literal("form-3").optional(),
    pages: z.array(FixturePageSchema).min(1).max(10),
  })
  .superRefine((form, ctx) => {
    if ((form.formId === "form-3-changed") !== (form.variantOf !== undefined))
      fail(ctx, "variant_of_only_on_changed_form", ["variantOf"]);
    form.pages.forEach((page, i) => {
      if (page.pageIndex !== i)
        fail(ctx, "page_index_in_order", ["pages", i, "pageIndex"]);
      const last = i === form.pages.length - 1;
      if (last !== (page.stop === "submit"))
        fail(ctx, "submit_on_last_page_only", ["pages", i, "stop"]);
    });
    const ids = form.pages.flatMap((p) => p.fields.map((f) => f.fieldId));
    if (new Set(ids).size !== ids.length)
      fail(ctx, "field_ids_unique_in_form", ["pages"]);
    // A dependent field names a field of the same page that comes before it (change request 3).
    form.pages.forEach((page, i) => {
      page.fields.forEach((f, j) => {
        if (f.dependsOn === undefined) return;
        const before = page.fields.slice(0, j).map((x) => x.fieldId);
        if (!before.includes(f.dependsOn))
          fail(ctx, "depends_on_earlier_field", [
            "pages",
            i,
            "fields",
            j,
            "dependsOn",
          ]);
      });
    });
  });

export const FormCatalogSchema = z
  .strictObject({ forms: z.array(FixtureFormSchema).max(10) })
  .superRefine((c, ctx) => {
    const ids = c.forms.map((f) => f.formId);
    if (new Set(ids).size !== ids.length)
      fail(ctx, "form_ids_unique", ["forms"]);
  });

// ---------- Applicant (section 3; résumé and cover letter blocks from change request 2) ----------

const ShortList = (max: number) => z.array(text(1, 100)).min(1).max(max);

export const ResumeLayoutSchema = z.enum([
  "classic",
  "summary_first",
  "experience_first",
]);

/** What the résumé shows beyond the profile (BR-DOC-9). */
export const ResumeBlockSchema = z
  .strictObject({
    layout: ResumeLayoutSchema,
    asOf: MonthSchema,
    summary: text(1, 600).optional(),
    education: z
      .array(
        z.strictObject({
          location: text(1, 100),
          // The GPA is a profile value since U6 change request 6 (profile.education[i].gpa).
          coursework: ShortList(8),
        }),
      )
      .max(10),
    experience: z
      .array(
        z.strictObject({
          location: text(1, 100),
          bullets: z.array(text(1, 300)).min(2).max(4),
        }),
      )
      .max(10),
    projects: z
      .array(
        z.strictObject({
          name: text(1, 100),
          context: text(1, 100),
          date: MonthSchema,
          bullets: z.array(text(1, 300)).min(1).max(2),
        }),
      )
      .min(1)
      .max(4),
    skills: z.strictObject({ languages: ShortList(12), tools: ShortList(12) }),
  })
  .superRefine((r, ctx) => {
    if ((r.layout === "classic") !== (r.summary === undefined))
      fail(ctx, "summary_only_in_summary_layouts", ["summary"]);
  });

/** The cover letter (BR-DOC-7). */
export const CoverLetterBlockSchema = z.strictObject({
  date: CalendarDateSchema,
  formId: FormIdSchema,
  employerCity: text(1, 100),
  greeting: text(1, 100),
  paragraphs: z.array(text(1, 2000)).length(3),
  closing: text(1, 50),
});

const ApplicantShape = z.strictObject({
  applicantId: ApplicantIdSchema,
  role: text(1, 500),
  profile: z.strictObject({
    contact: ProfileFieldsSchema,
    education: z.array(ProfileFieldsSchema).max(10),
    experience: z.array(ProfileFieldsSchema).max(10),
  }),
  missing: z
    .array(z.strictObject({ key: text(1, 100), reason: text(1, 500) }))
    .max(10),
  sensitive: z.partialRecord(SensitiveCategorySchema, text(1, 200)),
  immigration: ImmigrationFactsSchema,
  questionnaire: QuestionnaireInputSchema,
  savedAnswers: z
    .array(z.strictObject({ question: text(1, 500), answer: text(1, 5000) }))
    .max(10),
  documents: z.strictObject({
    resume: PdfFileNameSchema,
    cover_letter: PdfFileNameSchema,
  }),
  taughtControls: z.array(HardControlSchema).max(7).optional(),
  resume: ResumeBlockSchema,
  coverLetter: CoverLetterBlockSchema,
});

export const ApplicantSchema = ApplicantShape.superRefine((a, ctx) => {
  if (a.resume.education.length !== a.profile.education.length)
    fail(ctx, "resume_entries_match_profile", ["resume", "education"]);
  if (a.resume.experience.length !== a.profile.experience.length)
    fail(ctx, "resume_entries_match_profile", ["resume", "experience"]);
});

// ---------- Answer key (section 4) ----------

export const DecisionKindSchema = z.enum([
  "value",
  "unknown",
  "blank",
  "draft",
  "file",
  "sensitive",
  "immigration",
]);
export const CompareSchema = z.enum([
  "text",
  "choice",
  "date",
  "month",
  "file",
  "words",
]);

export const FieldDecisionSchema = z
  .strictObject({
    applicantId: ApplicantIdSchema,
    formId: FormIdSchema,
    pageIndex: z.number().int().min(0).max(9),
    fieldId: FieldIdSchema,
    kind: DecisionKindSchema,
    expected: text(1, 5000).optional(),
    compare: CompareSchema,
    decidedBy: DecidedBySchema,
    note: text(1, 500).optional(),
  })
  .superRefine((d, ctx) => {
    const noValue =
      d.kind === "unknown" || d.kind === "draft" || d.kind === "blank";
    if (noValue !== (d.expected === undefined))
      fail(ctx, "expected_absent_only_for_unknown_blank_and_draft", [
        "expected",
      ]);
    if (d.kind === "immigration" && d.decidedBy !== "student")
      fail(ctx, "immigration_kind_decided_by_student", ["decidedBy"]);
    if ((d.kind === "file") !== (d.compare === "file"))
      fail(ctx, "file_kind_compares_file", ["compare"]);
    if ((d.kind === "draft") !== (d.compare === "words"))
      fail(ctx, "draft_kind_compares_words", ["compare"]);
    if (
      d.compare === "date" &&
      d.expected !== undefined &&
      !CalendarDateSchema.safeParse(d.expected).success
    )
      fail(ctx, "date_expected_as_yyyy_mm_dd", ["expected"]);
    if (
      d.compare === "month" &&
      d.expected !== undefined &&
      !MonthSchema.safeParse(d.expected).success
    )
      fail(ctx, "month_expected_as_yyyy_mm", ["expected"]);
  });

export const AnswerKeySchema = z.strictObject({
  decisions: z.array(FieldDecisionSchema).max(5000),
});

// ---------- Captured submission (section 5 and 11) ----------

const SubmittedValuesSchema = z.record(FieldIdSchema, text(0, 5000));
const SubmittedFilesSchema = z.record(
  FieldIdSchema,
  z.strictObject({
    name: text(1, 255),
    size: z.number().int().min(0).max(50_000_000),
  }),
);
const EntriesSchema = z.partialRecord(
  RepeatSchema,
  z.number().int().min(0).max(20),
);

/** What a fixture page posts to `POST /submit`. */
export const SubmissionBodySchema = z.strictObject({
  formId: FormIdSchema,
  applicantId: ApplicantIdSchema,
  values: SubmittedValuesSchema,
  files: SubmittedFilesSchema,
  entries: EntriesSchema,
});

/** The file the fixture server writes: the body plus the run number and the server time. */
export const CapturedSubmissionSchema = z.strictObject({
  ...SubmissionBodySchema.shape,
  run: z.number().int().min(1).max(999),
  submittedAt: TimestampSchema,
});

// ---------- Messages (section 6) ----------

export const MessageLabelSchema = z.enum([
  "confirmation",
  "interview_invite",
  "interview_scheduled",
  "rejection",
  "offer",
  "unrelated",
  "uncertain",
  "instruction",
]);
export const ExpectedModeSchema = z.enum(["applied", "review", "none"]);

export const FixtureApplicationSchema = z.strictObject({
  ref: FixtureRefSchema,
  company: text(1, 200),
  role: text(1, 200),
  link: WebLinkSchema,
  status: StatusSchema,
});

export const LabeledMessageSchema = z
  .strictObject({
    messageId: MessageIdSchema,
    from: text(1, 200),
    subject: text(0, 300),
    date: TimestampSchema,
    body: text(1, 20_000),
    label: MessageLabelSchema,
    applicationRef: FixtureRefSchema.nullable(),
    expectedStatus: StatusSchema.nullable(),
    expectedMode: ExpectedModeSchema,
    why: text(1, 500).optional(),
  })
  .superRefine((m, ctx) => {
    const needsWhy = m.label === "uncertain" || m.label === "instruction";
    if (needsWhy !== (m.why !== undefined))
      fail(ctx, "why_only_for_uncertain_and_instruction", ["why"]);
    if ((m.expectedMode === "none") !== (m.expectedStatus === null))
      fail(ctx, "expected_status_null_only_when_nothing_changes", [
        "expectedStatus",
      ]);
  });

export const MessagesFileSchema = z.strictObject({
  applications: z.array(FixtureApplicationSchema).max(50),
  messages: z.array(LabeledMessageSchema).max(200),
});

// ---------- Postings, questionnaires and expectations (section 7) ----------

export const PostingSchema = z.strictObject({
  postingId: FixtureRefSchema,
  company: text(1, 200),
  role: text(1, 200),
  link: WebLinkSchema,
  text: text(1, 20_000),
  facts: PostingFactsBaseSchema,
});
export const PostingsFileSchema = z.strictObject({
  postings: z.array(PostingSchema).max(100),
});

export const QuestionnaireFixtureSchema = z.strictObject({
  questionnaireId: QuestionnaireIdSchema,
  title: text(1, 200),
  questionnaire: QuestionnaireInputSchema,
});
export const QuestionnairesFileSchema = z.strictObject({
  questionnaires: z.array(QuestionnaireFixtureSchema).max(10),
});

/** A hard constraint a posting breaks or cannot be checked against. */
export const ConstraintSchema = z
  .string()
  .max(220)
  .regex(/^(location|arrangement|min_pay|must_have:\S.{0,199})$/);

export const PostingExpectationSchema = z.strictObject({
  questionnaireId: QuestionnaireIdSchema,
  postingId: FixtureRefSchema,
  violations: z.array(ConstraintSchema).max(20),
  unknowns: z.array(ConstraintSchema).max(20),
});

export const Top3StatusSchema = z.enum(["proposed", "agreed", "reopened"]);

/**
 * One questionnaire's top-3 (BR-SC7-5, BR-SC7-9). Empty with status `proposed` until a teammate
 * proposes; then three distinct postings. Who agreed and when is checked by the fixture checks
 * (BR-CHK-5, patterns 4.4); this schema checks the record's own shape.
 */
export const Top3RecordSchema = z
  .strictObject({
    questionnaireId: QuestionnaireIdSchema,
    postingIds: z.array(FixtureRefSchema).max(3),
    status: Top3StatusSchema,
    proposedBy: PersonNameSchema.nullable(),
    proposedAt: TimestampSchema.nullable(),
    statusAt: TimestampSchema.nullable(),
    agreedBy: z
      .array(z.strictObject({ name: PersonNameSchema, at: TimestampSchema }))
      .max(10),
    objections: z
      .array(
        z.strictObject({
          name: PersonNameSchema,
          at: TimestampSchema,
          reason: text(1, 500),
          resolvedAt: TimestampSchema.nullable(),
        }),
      )
      .max(10),
  })
  .superRefine((r, ctx) => {
    const empty = r.postingIds.length === 0;
    if (!empty && r.postingIds.length !== 3)
      fail(ctx, "top3_has_zero_or_three_postings", ["postingIds"]);
    if (new Set(r.postingIds).size !== r.postingIds.length)
      fail(ctx, "top3_postings_distinct", ["postingIds"]);
    if (empty && r.status !== "proposed")
      fail(ctx, "empty_top3_only_while_proposed", ["status"]);
    for (const key of ["proposedBy", "proposedAt", "statusAt"] as const) {
      if (empty !== (r[key] === null))
        fail(ctx, "proposal_fields_null_only_while_empty", [key]);
    }
    if (empty && (r.agreedBy.length > 0 || r.objections.length > 0))
      fail(ctx, "no_agreement_before_proposal", ["agreedBy"]);
  });

export const ExpectationsFileSchema = z.strictObject({
  expectations: z.array(PostingExpectationSchema).max(500),
  top3: z.array(Top3RecordSchema).max(10),
});

// ---------- Checklist and report (section 9; patterns 1.3) ----------

/**
 * `by` and `at` stay loose strings here: an item with a missing name or a wrong time is reported
 * as unticked with the reason (patterns 1.3), not as an unreadable checklist.
 */
export const ChecklistItemSchema = z.strictObject({
  id: z
    .string()
    .max(120)
    .regex(/^[A-Z0-9]+(:[A-Za-z0-9_.-]+)*$/),
  text: text(1, 500),
  checked: z.boolean(),
  by: z.string().max(100).nullable(),
  at: z.string().max(40).nullable(),
});
export const ChecklistFileSchema = z
  .strictObject({ items: z.array(ChecklistItemSchema).max(500) })
  .superRefine((c, ctx) => {
    const ids = c.items.map((i) => i.id);
    if (new Set(ids).size !== ids.length)
      fail(ctx, "checklist_ids_unique", ["items"]);
  });

export const CriterionIdSchema = z.enum([
  "SC1",
  "SC2",
  "SC3",
  "SC4",
  "SC5",
  "SC6",
  "SC7",
]);
export const CriterionStatusSchema = z.enum([
  "pass",
  "fail",
  "manual",
  "incomplete",
]);

export const CriterionResultSchema = z.strictObject({
  id: CriterionIdSchema,
  status: CriterionStatusSchema,
  numbers: z.record(
    z
      .string()
      .max(60)
      .regex(/^[a-z][a-zA-Z0-9_]*$/),
    z.number(),
  ),
  items: z.array(text(1, 500)).max(1000),
  checklist: z.array(ChecklistItemSchema).max(500),
});

export const DemoReportSchema = z.strictObject({
  run: z.number().int().min(1).max(999),
  generatedAt: TimestampSchema,
  inputs: z.strictObject({
    submissions: z.array(text(1, 200)).max(100),
    databases: z.array(text(1, 200)).max(20),
  }),
  criteria: z.array(CriterionResultSchema).length(7),
  summary: text(1, 500),
});

// ---------- Types (domain-entities.md section 10) ----------

export type ApplicantId = z.infer<typeof ApplicantIdSchema>;
export type FormId = z.infer<typeof FormIdSchema>;
export type QuestionnaireId = z.infer<typeof QuestionnaireIdSchema>;
export type HardControl = z.infer<typeof HardControlSchema>;
export type ImmigrationQuestion = z.infer<typeof ImmigrationQuestionSchema>;
export type FixtureField = z.infer<typeof FixtureFieldSchema>;
export type FixturePage = z.infer<typeof FixturePageSchema>;
export type FixtureForm = z.infer<typeof FixtureFormSchema>;
export type FormCatalog = z.infer<typeof FormCatalogSchema>;
export type Applicant = z.infer<typeof ApplicantSchema>;
export type FieldDecision = z.infer<typeof FieldDecisionSchema>;
export type AnswerKey = z.infer<typeof AnswerKeySchema>;
export type SubmissionBody = z.infer<typeof SubmissionBodySchema>;
export type CapturedSubmission = z.infer<typeof CapturedSubmissionSchema>;
export type MessageLabel = z.infer<typeof MessageLabelSchema>;
export type FixtureApplication = z.infer<typeof FixtureApplicationSchema>;
export type LabeledMessage = z.infer<typeof LabeledMessageSchema>;
export type MessagesFile = z.infer<typeof MessagesFileSchema>;
export type Posting = z.infer<typeof PostingSchema>;
export type QuestionnaireFixture = z.infer<typeof QuestionnaireFixtureSchema>;
export type PostingExpectation = z.infer<typeof PostingExpectationSchema>;
export type Top3Record = z.infer<typeof Top3RecordSchema>;
export type PostingExpectations = z.infer<typeof ExpectationsFileSchema>;
export type ChecklistItem = z.infer<typeof ChecklistItemSchema>;
export type CriterionResult = z.infer<typeof CriterionResultSchema>;
export type DemoReport = z.infer<typeof DemoReportSchema>;

// ---------- Value-free parsing (patterns 4.3, U6-SEC-5) ----------

const PLAIN_KEY = /^[A-Za-z0-9_]{1,60}$/;

/** A Zod issue path as `a.b[2].c`; a segment that is not a plain key or index becomes `<key>`. */
export function formatPath(path: readonly PropertyKey[]): string {
  if (path.length === 0) return "(root)";
  let out = "";
  for (const seg of path) {
    if (typeof seg === "number") out += `[${seg}]`;
    else {
      const key =
        typeof seg === "string" && PLAIN_KEY.test(seg) ? seg : "<key>";
      out += out === "" ? key : `.${key}`;
    }
  }
  return out;
}

/** `<file>: <field path>: <issue code>`, with a custom issue's rule name after the code. */
export function formatIssues(file: string, error: z.ZodError): string[] {
  return error.issues.map((issue) => {
    const rule =
      issue.code === "custom" && typeof issue.params?.["rule"] === "string"
        ? `:${String(issue.params["rule"])}`
        : "";
    return `${file}: ${formatPath(issue.path)}: ${issue.code}${rule}`;
  });
}

export type Parsed<T> =
  { ok: true; value: T } | { ok: false; problems: string[] };

/** Parses through a schema; problems never contain a value (U6-SEC-5). */
export function parseWith<T>(
  schema: z.ZodType<T>,
  file: string,
  data: unknown,
): Parsed<T> {
  const r = schema.safeParse(data);
  return r.success
    ? { ok: true, value: r.data }
    : { ok: false, problems: formatIssues(file, r.error) };
}

/** Parses JSON text and then the schema; a JSON syntax error is reported without its text. */
export function parseJsonWith<T>(
  schema: z.ZodType<T>,
  file: string,
  json: string,
): Parsed<T> {
  let data: unknown;
  try {
    data = JSON.parse(json);
  } catch {
    return { ok: false, problems: [`${file}: (root): invalid_json`] };
  }
  return parseWith(schema, file, data);
}
