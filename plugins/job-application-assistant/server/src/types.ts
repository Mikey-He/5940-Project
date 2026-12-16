// Shared contract types (U1). Source of truth: domain-entities.md sections 1-3 and
// component-methods.md "Shared Types". The Zod schemas in core/schema.ts are checked
// against these types, so a change here must be a reviewed contract change.

export type Result<T> =
  { ok: true; data: T } | { ok: false; code: ErrorCode; message: string };

export const ERROR_CODES = [
  "INVALID_INPUT",
  "NOT_FOUND",
  "RUN_STATE_INVALID",
  "FILE_MISSING",
  "FILE_CHANGED",
  "FILE_TYPE_REJECTED",
  "FILE_TOO_LARGE",
  "RULE_SCHEMA_INVALID",
  "PERSONAL_DATA_FOUND",
  "CONFIRMATION_REQUIRED",
  "QUESTIONNAIRE_MISSING",
  "WEIGHTS_INVALID",
  "EVIDENCE_MISSING",
  "STATUS_TRANSITION_INVALID",
  "DUPLICATE_IGNORED",
  "NOT_IMPLEMENTED",
  "INTERNAL_ERROR",
  "DELETE_INCOMPLETE", // U1 change request (WAL privacy fix), BR-DEL-6
  "FILE_EXISTS", // U5 (export), domain-entities.md 14
  "PATH_NOT_ALLOWED", // U5 (export), domain-entities.md 14
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

// ID kinds and their prefixes (domain-entities.md 1.1, BR-ID-1).
export const ID_PREFIXES = {
  record: "rec",
  document: "doc",
  answer: "ans",
  sensitive: "sen",
  rule: "rule",
  run: "run",
  job: "job",
  ranking: "rank",
  application: "app",
  change: "chg",
  proposal: "prop",
  server: "srv",
} as const;
export type IdKind = keyof typeof ID_PREFIXES;

// Profile, documents and answers (3.2)
export type Section = "contact" | "education" | "experience";
export type DocumentKind = "resume" | "cover_letter";
export type ProfileRecord = {
  id: string;
  section: Section;
  fields: Record<string, string>;
  confirmed: boolean;
};
export type ProfileRecordInput = {
  section: Section;
  fields: Record<string, string>;
};
export type ProfileRecordEdit = { id: string; fields: Record<string, string> };
export type Profile = Record<string, string>;
export type AnswerScope =
  | { kind: "application"; applicationId: string }
  | { kind: "company"; company: string }
  | { kind: "general" };
// Demographic categories (U2 change request 1): immigration questions use ImmigrationFacts instead.
export type SensitiveCategory =
  | "gender"
  | "race_ethnicity"
  | "veteran"
  | "disability"
  | "sexual_orientation"
  | "transgender"
  | "pronouns";
export type YesNo = "yes" | "no";
/** The student's four immigration facts, saved together (U2 change request 1, Q2 A). */
export type ImmigrationFacts = {
  status: string;
  authorizedNow: YesNo;
  sponsorshipNow: YesNo;
  sponsorshipFuture: YesNo;
};

// Fill types (3.1)
export type FieldType =
  | "text"
  | "select"
  | "combobox"
  | "date"
  | "radio"
  | "checkbox"
  | "file"
  | "textarea";
export type ControlStructure = {
  role: string;
  tag: string;
  optionCount?: number;
  pattern?: string;
  parts?: number;
};
export type Field = {
  ref: string;
  label: string;
  /** The h2 heading as U4's teach-a-fix skill reads it; used in the fingerprint (U3 DE 1). */
  section?: string;
  /** U3 NFR Requirements Q1 A: the nearest entry heading inside the section ("School 1"). */
  entryHeading?: string;
  type: FieldType;
  options?: string[];
  wordLimit?: number;
  structure?: ControlStructure;
  /** U3 Functional Design Q12 A: Claude marks a sensitive question the phrase lists missed. */
  markedSensitive?: true;
};
export type StepType =
  "type" | "select_option" | "click" | "wait_for" | "read_back";
/** U4 domain-entities.md 3: a part of the control, never a selector (U4 Functional Design Q3 A). */
export type StepTarget = "control" | "list" | "option";
/** `value` is a profile reference, `{{field.value}}` or an option label (U4 domain-entities.md 2). */
export type RuleStep = { type: StepType; target: StepTarget; value?: string };
export type ResolvedStep = {
  type: StepType;
  target: StepTarget;
  value?: string;
};
export type Rule = {
  id: string;
  controlFingerprint: string;
  /** The field's label as the page showed it (U4 migration 3). */
  label: string;
  fieldType: FieldType;
  steps: RuleStep[];
  enabled: boolean;
};
/** `list_rules` (U4 domain-entities.md 8): no steps, no fingerprint. */
export type RuleView = {
  id: string;
  label: string;
  fieldType: FieldType;
  stepCount: number;
  enabled: boolean;
  createdAt: string;
  disabledAt: string | null;
  failures: number;
};
export type PlannedAction =
  | { ref: string; action: "fill"; value: string; source: "profile" }
  | { ref: string; action: "rule"; ruleId: string; steps: ResolvedStep[] }
  | { ref: string; action: "sensitive"; value: string | null }
  | { ref: string; action: "immigration" }
  | { ref: string; action: "upload"; kind: DocumentKind }
  | { ref: string; action: "answer"; question: string; wordLimit?: number }
  | { ref: string; action: "ask_claude"; reason: string }
  | { ref: string; action: "skip"; reason: string };
export type PlannedActionKind = PlannedAction["action"];
export type OriginalValue = { ref: string; value: string };
export type DecidedBy =
  | "profile"
  | "rule"
  | "sensitive"
  | "student"
  | "claude"
  | "answer"
  | "upload"
  | "none";
export type ReadBack = {
  ref: string;
  value: string | null;
  decidedBy: DecidedBy;
  /** Only with `value: null`: Claude could not fill the field (U3 DE 8). */
  failed?: true;
  /** Only with `value: null`: the page holds more than 5,000 characters (U3 NFR Design Q4 A). */
  long?: true;
};
/** U3 DE 7: a value Claude will type that the server did not compute. */
export type ApprovedValue = {
  ref: string;
  value: string;
  decidedBy: "claude" | "answer" | "student" | "upload";
  changedByStudent?: true;
};
export type NotTypedReason =
  "student_skipped" | "claude_undecided" | "long_value";
/** U3 DE 7: a planned field Claude deliberately leaves alone. */
export type NotTyped = { ref: string; reason: NotTypedReason };
/** U3 DE 8; U6 change request 12. */
export type FieldOutcome =
  "ok" | "flagged" | "readback_mismatch" | "not_checked" | "failed" | "skipped";
/** U3 DE 10. */
export type ReasonCode =
  | "needs_section"
  | "no_match"
  | "options_differ"
  | "no_entry"
  | "no_saved_answer"
  | "ambiguous"
  | "sensitive_unknown"
  | "not_fillable"
  | "long_value";
export type SectionToAdd = {
  section: "education" | "experience";
  count: number;
};
/** BR-APR-9: a labels-only group shows at most 25 labels; `total` counts them all. */
export type LabelGroup = { labels: string[]; total: number };
/** U3 DE 9: labels and reasons only, never values. */
export type ReviewList = {
  groups: {
    profile: LabelGroup;
    rule: LabelGroup;
    claude: string[];
    approvedByYou: string[];
    answers: string[];
    uploads: string[];
    flagged: { label: string; reason: string }[];
    skipped: string[];
  };
  alreadyFilled: number;
  disabledRules: string[];
  teachOffer: string[];
  ready: boolean;
};
/** U3 DE 11. */
export type PlanFillResult = {
  runId: string;
  pageIndex: number;
  pageFingerprint: string;
  plan: PlannedAction[];
  sectionsToAdd: SectionToAdd[];
};
export type RecordFillResult =
  | { state: "filled"; alreadyFilled: string[] }
  | { state: "verified"; review: ReviewList };
export type UndoPageResult = { restore: OriginalValue[]; state: "planned" };
export type CloseRunResult = { closed: true; runClosed: boolean };
export type RunState = "planned" | "filled" | "verified" | "closed";
export type PlanMode = "browser" | "fill_sheet";
export type RunCloseReason =
  "next_page" | "done" | "abandoned" | "session_ended" | "inactive";

// Tracking types (3.3)
export type Status =
  | "ranked"
  | "in_progress"
  | "submitted"
  | "interview_invited"
  | "interview_scheduled"
  | "offer"
  | "rejected";
export type DisplayStatus = Status | "no_response";
export type Application = {
  id: string;
  company: string;
  role: string;
  link?: string;
  appliedAt?: string;
  status: Status;
  updatedAt: string;
};
/** The stored source (pending_updates.source); message text is never stored (U5 DE 4). */
export type StatusSource =
  { kind: "student" } | { kind: "message"; messageId: string; sentOn?: string };
/** The source as update_status takes it: exactly one of messageId and messageText (U5 DE 4). */
export type StatusSourceInput =
  | { kind: "student" }
  | {
      kind: "message";
      messageId?: string;
      messageText?: string;
      sentOn?: string;
    };
export type StatusProposal = {
  applicationId: string;
  newStatus: Status;
  evidence: string;
  source: StatusSource;
  confidence: "high" | "low";
};
/** update_status input (U5 DE 4): alsoMatches only with a message source. */
export type StatusProposalInput = Omit<StatusProposal, "source"> & {
  source: StatusSourceInput;
  alsoMatches?: string[];
};
export type PendingProposal = StatusProposal & { id: string };
export type UpdateOutcome = "applied" | "pending" | "no_change";
export type UpdateStatusResult = {
  outcome: UpdateOutcome;
  undoId?: string;
  pendingIds?: string[];
};
/** One status change as list_applications shows it (U5 DE 7); message IDs are never returned. */
export type TimelineEntry = {
  changeId: string;
  from: Status | null;
  to: Status;
  actor: "student" | "auto";
  sourceKind: "student" | "message";
  evidence: string | null;
  changedAt: string;
  undoneAt: string | null;
};
export type TrackerRow = Application & {
  displayStatus: DisplayStatus;
  lastChangeAt: string;
  changeCount: number;
  timeline?: TimelineEntry[];
};

// Ranking types (3.4)
export type Arrangement = "remote" | "hybrid" | "onsite";
export type Weights = { skills: number; interest: number; niceToHaves: number };
export type Questionnaire = {
  roles: string[];
  industries: string[];
  locations: string[];
  arrangements: Arrangement[];
  minPay: number | null;
  companySize?: string;
  startDate?: string;
  mustHaves: string[];
  niceToHaves: string[];
  weights: Weights;
  noResponseDays: number;
};
export type QuestionnaireInput = Omit<
  Questionnaire,
  "weights" | "noResponseDays"
> & {
  weights?: Weights;
  noResponseDays?: number;
};
/** The facts a posting states, without must-haves (U6 fixture facts use this shape). */
export type PostingFactsBase = {
  location: string | null;
  arrangement: Arrangement | null;
  payMax: number | null;
};
/**
 * What the posting says about one questionnaire must-have (U5 DE 9). A yes or no needs a quote:
 * a missing one is EVIDENCE_MISSING from the fit core (BR-EVD-5), not a schema error.
 */
export type MustHaveFact =
  | { item: string; answer: "yes" | "no"; quote?: string }
  | { item: string; answer: "unknown" };
export type PostingFacts = PostingFactsBase & { mustHaves: MustHaveFact[] };
export type Judgement = { score: number; evidence: string[] };
export type FitResult = {
  score: number;
  dealBreakers: string[];
  unknowns: string[];
};
export type JudgementReason = { score: number; quote: string | null };
/** One compare_jobs row (U5 DE 13). */
export type ComparisonRow = {
  jobId: string;
  company: string;
  role: string;
  link: string | null;
  score: number | null;
  rankedAt: string | null;
  dealBreakers: string[];
  unknowns: string[];
  reasons: {
    skills: JudgementReason;
    interest: JudgementReason;
    niceToHaves: JudgementReason;
  } | null;
};

// Run ownership (component-methods.md "Run ownership", BR-RUN-9, BR-RUN-10)
export type OwnerStatus = "OWN" | "LIVE_OTHER" | "ENDED" | "INACTIVE";
