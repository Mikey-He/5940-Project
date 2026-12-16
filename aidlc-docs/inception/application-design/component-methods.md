# Component Methods

**Version 2** (after the change request): adds tracking and ranking tools and methods; removes shared-library tools (`list_share_candidates`, `export_rule_candidate`, `draft_rule_issue`, `sync_rules`). Detailed business rules are defined per unit in Functional Design during Construction.

**Updated 2026-12-15 (U1 Functional Design)**: `NOT_IMPLEMENTED` error code; typed ID prefixes; `plan_fill` computes the page fingerprint and takes an optional `mode`; `record_fill_result` has two phases (`filled` with originals before typing, `verified` with read-backs); `undo_page` returns the page to `planned`; label normalization and the synonym table move to `core/labels.ts` (U1), and labels shared across sections ("End date", "Start date", "Title") are resolved with the field's section. Run ownership (change request 2026-12-15): each run records its owner server (`srv_` instance ID and PID) and its last activity; C5 refuses calls on a run owned by another open session; startup closes only runs whose owner has ended or that had no activity for 24 hours; a clean shutdown closes the server's own runs (`core/runOwner.ts`, U1). Full rules: `aidlc-docs/construction/u1-foundation-and-contracts/functional-design/`.

## Shared Types

```ts
type Result<T> = { ok: true; data: T } | { ok: false; code: ErrorCode; message: string };

type ErrorCode =
  | "INVALID_INPUT" | "NOT_FOUND" | "RUN_STATE_INVALID" | "FILE_MISSING" | "FILE_CHANGED"
  | "FILE_TYPE_REJECTED" | "FILE_TOO_LARGE" | "RULE_SCHEMA_INVALID" | "PERSONAL_DATA_FOUND"
  | "CONFIRMATION_REQUIRED" | "QUESTIONNAIRE_MISSING" | "WEIGHTS_INVALID" | "EVIDENCE_MISSING"
  | "STATUS_TRANSITION_INVALID" | "DUPLICATE_IGNORED" | "NOT_IMPLEMENTED" | "INTERNAL_ERROR"
  | "DELETE_INCOMPLETE" | "FILE_EXISTS" | "PATH_NOT_ALLOWED";   // DELETE_INCOMPLETE: U1 change request; the last two: U5 Functional Design

// IDs: a type prefix plus a UUID v4, e.g. "app_3f1c...". Prefixes: rec_ (profile record), doc_, ans_, sen_ (sensitive answer),
// rule_, run_, job_, rank_, app_, chg_ (status change), prop_ (pending proposal). Each tool checks the prefix it expects.

type DocumentKind = "resume" | "cover_letter";
type Section = "contact" | "education" | "experience";
type ProfileRecord = { id: string; section: Section; fields: Record<string, string>; confirmed: boolean };
type Profile = Record<string, string>;          // flattened confirmed facts, e.g. "education[0].school" (bracket form, U2; corrected by the U3 contract changes)
type AnswerScope = { kind: "application"; applicationId: string } | { kind: "company"; company: string } | { kind: "general" };
type SensitiveCategory = "gender" | "race_ethnicity" | "veteran" | "disability" | "sexual_orientation" | "transgender" | "pronouns";   // changed by U2 Code Generation change request 1
type ImmigrationFacts = { status: string; authorizedNow: "yes" | "no"; sponsorshipNow: "yes" | "no"; sponsorshipFuture: "yes" | "no" };   // change request 1

type Field = { ref: string; label: string; section?: string; entryHeading?: string; markedSensitive?: true; type: "text" | "select" | "combobox" | "date" | "radio" | "checkbox" | "file" | "textarea"; options?: string[]; wordLimit?: number; structure?: ControlStructure };
type ControlStructure = { role: string; tag: string; optionCount?: number; pattern?: string; parts?: number };
type PlannedAction =
  | { ref: string; action: "fill"; value: string; source: "profile" }
  | { ref: string; action: "rule"; ruleId: string; steps: ResolvedStep[] }
  | { ref: string; action: "sensitive"; value: string | null }
  | { ref: string; action: "immigration" }          // change request 1: Claude proposes, the student approves
  | { ref: string; action: "upload"; kind: DocumentKind }
  | { ref: string; action: "answer"; question: string; wordLimit?: number }
  | { ref: string; action: "ask_claude"; reason: string }
  | { ref: string; action: "skip"; reason: string };
type StepType = "type" | "select_option" | "click" | "wait_for" | "read_back";
type RuleStep = { type: StepType; target: string; value?: string };
type Rule = { id: string; controlFingerprint: string; steps: RuleStep[]; enabled: boolean };
type ReadBack = { ref: string; value: string | null; decidedBy: "profile" | "rule" | "sensitive" | "student" | "claude" | "answer" | "upload" | "none"; failed?: true; long?: true };   // failed, long: U3 (only with value null)
type ApprovedValue = { ref: string; value: string; decidedBy: "claude" | "answer" | "student" | "upload"; changedByStudent?: true };   // U3
type NotTyped = { ref: string; reason: "student_skipped" | "claude_undecided" | "long_value" };   // U3   // student: change request 1
type RunState = "planned" | "filled" | "verified" | "closed";   // filled = originals kept, typing may have started
type PlanMode = "browser" | "fill_sheet";

// Tracking
type Status = "ranked" | "in_progress" | "submitted" | "interview_invited" | "interview_scheduled" | "offer" | "rejected";
type DisplayStatus = Status | "no_response";
type Application = { id: string; company: string; role: string; link?: string; appliedAt?: string; status: Status; updatedAt: string };
type StatusSource = { kind: "student" } | { kind: "message"; messageId?: string; messageText?: string; sentOn?: string };   // exactly one of messageId, messageText; stored as { kind, messageId, sentOn? } (U5 Functional Design)
type StatusProposal = { applicationId: string; newStatus: Status; evidence: string; source: StatusSource; confidence: "high" | "low"; alsoMatches?: string[] };   // alsoMatches: U5 Functional Design Q5 A

// Ranking
type Arrangement = "remote" | "hybrid" | "onsite";
type Questionnaire = { roles: string[]; industries: string[]; locations: string[]; arrangements: Arrangement[]; minPay: number | null;
  companySize?: string; startDate?: string; mustHaves: string[]; niceToHaves: string[];
  weights: { skills: number; interest: number; niceToHaves: number }; noResponseDays: number };
type PostingFacts = { location: string | null; arrangement: Arrangement | null; payMax: number | null;
  mustHaves: { item: string; answer: "yes" | "no" | "unknown"; quote?: string }[] };   // mustHaves: U5 Functional Design Q14 A
type Judgement = { score: number; evidence: string[] };
type FitResult = { score: number; dealBreakers: string[]; unknowns: string[] };   // items up to 300 characters (U5 Functional Design)
```

## C4 - Tool Layer (MCP tools)

| Tool | Input | Output (`data`) | Calls |
| --- | --- | --- | --- |
| `register_document` | `{ path: string(≤1024), kind }` | `{ kind, fileName, size }` | C7 |
| `get_document` | `{ kind }` | `{ path }` or `FILE_MISSING` / `FILE_CHANGED` | C7 |
| `save_profile_records` | `{ records (≤100) }` | `{ added, duplicates, sections }` | C6 |
| `confirm_profile_section` | `{ section, edits? }` | `{ confirmed }` | C6 |
| `get_profile` | `{}` | `{ records }` (confirmed only) | C6 |
| `set_sensitive_answer` | `{ category, question(≤300), answer(≤200) }` | `{ category }` | C9 |
| `set_immigration_facts` | `ImmigrationFacts` (status ≤200) | `{ saved: true }` | C9 |
| `get_immigration_facts` | `{}` | `{ facts: ImmigrationFacts & { savedAt } \| null }` | C9 |
| `save_questionnaire` | `Questionnaire` | `{ saved: true }` or `WEIGHTS_INVALID` | C21 |
| `get_questionnaire` | `{}` | `{ questionnaire: Questionnaire \| null }` (`null` when none is saved; U2 checkpoint 4 Question 3 A) | C21 |
| `plan_fill` | `{ runId?, pageUrl, fields (1..200), mode?: PlanMode }` | `{ runId, pageIndex, pageFingerprint, plan, sectionsToAdd }` (U3) | C5, C10 |
| `find_answers` | `{ question(≤500), company?, applicationId?, wordLimit? }` | `{ answers: { id, text, scope, old }[] }` | C8 |
| `check_answer` | `{ text(≤5000), wordLimit? }` | `{ words, withinLimit }` | C8 |
| `save_answer` | `{ text, scope, question }` | `{ id }` | C8 |
| `record_fill_result` | `{ runId, phase: "filled", originalValues (0..200), approvedValues?, notTyped? }` or `{ runId, phase: "verified", readBacks (1..200) }` | `{ state: "filled", alreadyFilled }` or `{ state: "verified", review }`, where `review` is U3's `ReviewList` with `disabledRules` inside (U3) | C5, C11 |
| `undo_page` | `{ runId }` | `{ restore: { ref, value }[], state: "planned" }` | C5 |
| `close_run` | `{ runId, reason }` | `{ closed: true, runClosed }` (U3) | C5 |
| `propose_rule` | `{ field, steps (1..20) }` | `{ ruleId, created, replaced, disabledRuleId? }` or `RULE_SCHEMA_INVALID` / `PERSONAL_DATA_FOUND` (U4 Functional Design, Mikey He, 2026-12-16) | C11, C12 |
| `list_rules` | `{}` | `{ rules: { id, label, fieldType, stepCount, enabled, createdAt, disabledAt, failures }[] }` (U4 Functional Design, Mikey He, 2026-12-16) | C11 |
| `log_application` | `{ company(≤200), role(≤200), link?: url, jobId? }` | `{ applicationId, created: boolean }` | C22 |
| `confirm_submission` | `{ applicationId, date }` | `{ status: "submitted" }` | C22 |
| `update_status` | `StatusProposal` | `{ outcome: "applied" \| "pending" \| "no_change", undoId?, pendingIds? }` or `DUPLICATE_IGNORED` (U5 Functional Design, Mikey He, 2026-12-16) | C22 |
| `list_pending_updates` | `{}` | `{ proposals: (StatusProposal & { id })[], total }` (at most 100, oldest first; U5 NFR Requirements Q2 A) | C22 |
| `resolve_pending_update` | `{ proposalId, decision: "approve" \| "reject" }` | `{ status }` | C22 |
| `undo_last_change` | `{ applicationId }` | `{ status }` | C22 |
| `list_applications` | `{ status?: DisplayStatus, offset? }` or `{ applicationId }` | `{ applications: (Application & { displayStatus, lastChangeAt, changeCount, timeline? })[], total }` (at most 200 rows; `timeline` only for one application; U5 NFR Requirements Q2 A, Mikey He, 2026-12-16) | C22, C21 |
| `export_tracker_csv` | `{ path, status? }` | `{ path, rows }` | C22 |
| `save_job` | `{ company, role, link?, postingText(≤20000) }` | `{ jobId, created }` | C23 |
| `score_job` | `{ jobId, facts: PostingFacts, skills, interest, niceToHaves: Judgement }` | `FitResult` or `EVIDENCE_MISSING` / `QUESTIONNAIRE_MISSING` | C23, C21, C22 |
| `compare_jobs` | `{ jobIds (1..20) }` | `{ jobs: { jobId, company, role, link, score, rankedAt, dealBreakers, unknowns, reasons }[] }` (highest first, unranked last; U5 Functional Design, Mikey He, 2026-12-16) | C23 |
| `delete_my_data` | `{ confirm: true }` | `{ deleted }` | C14 |

31 tools in total (29 in the application design; U2 Code Generation change request 1 added `set_immigration_facts` and `get_immigration_facts`). `tech-env.md` lists the core tools; this table adds the ones the stories need (for example `confirm_profile_section`, `check_answer`, `undo_page`, `close_run`, `list_rules`).

## C5 - Run Manager
```ts
startPage(runId: string | undefined, pageUrl: string, fields: Field[], mode: PlanMode): Result<{ runId: string; pageIndex: number; pageFingerprint: string }>;
transition(runId: string, to: RunState): Result<void>;
keepOriginals(runId: string, originals: { ref: string; value: string }[]): Result<void>;   // memory only; planned -> filled; refused for fill_sheet runs
undoActions(runId: string): Result<{ ref: string; value: string }[]>;                     // filled or verified -> planned; originals discarded
recordOutcome(runId: string, plan: PlannedAction[], readBacks: ReadBack[]): ReviewList;
close(runId: string, reason: "next_page" | "done" | "abandoned"): void;
// every call on an existing run first runs guardRun: ownerStatus from core/runOwner.ts (U1); BR-RUN-10 to BR-RUN-14
```

## C6 - Profile Service
```ts
saveExtracted(records: ProfileRecordInput[]): { added: number; duplicates: number };
confirmSection(section: Section, edits?: ProfileRecordEdit[], remove?: string[]): number;   // remove added by U2 Functional Design Q5 A
confirmedRecords(): ProfileRecord[];
flatten(records: ProfileRecord[]): Profile;
```

## C7 - Document Registry
```ts
register(path: string, kind: DocumentKind): Result<{ fileName: string; size: number }>;
resolve(kind: DocumentKind): Result<{ path: string }>;
hashFile(path: string): Promise<string>;
```

## C8 - Answer Service
```ts
find(question: string, ctx: { company?: string; applicationId?: string; wordLimit?: number }, now: Date): { id: string; text: string; scope: AnswerScope; old: boolean }[];
save(text: string, scope: AnswerScope, question: string, now: Date): string;
countWords(text: string): number;
isOld(savedAt: Date, now: Date): boolean;
```

## C9 - Sensitive Answer Guard
```ts
classify(field: Field, claudeMarkedSensitive?: boolean): SensitiveCategory | "immigration" | "ambiguous" | "sensitive_unknown" | null;   // change request 1
setAnswer(category: SensitiveCategory, question: string, answer: string): void;
setImmigrationFacts(facts: ImmigrationFacts): void;   // change request 1
immigrationFacts(): ImmigrationFacts | null;   // change request 1
answerFor(field: Field, category: SensitiveCategory): string | null;
```

## C10 - Fill Planner
```ts
planFill(fields: Field[], profile: Profile, rules: Rule[], guard: SensitiveGuard): PlannedAction[];
// label normalization and profile-key matching come from core/labels.ts (U1)
```

## C11 - Rule Service
```ts
propose(field: Field, steps: RuleStepInput[], profile: Profile): Result<{ ruleId: string; created: boolean; replaced: number; disabledRuleId?: string }>;
ruleFor(controlFingerprint: string): Rule | null;          // the one enabled rule (U4 BR-LIFE-1)
noteReadBack(ruleId: string, success: boolean): { disabled: boolean };
list(): RuleView[];                                        // U4 domain-entities.md 8
```

## C12 - Rule Core
```ts
RuleSchema: z.ZodType<Rule>;
controlFingerprint(field: Field): string;               // in core/fingerprint.ts (U1); "cf_" + 16 hex
pageFingerprint(pageUrl: string, fields: Field[]): string;  // in core/fingerprint.ts (U1); "pf_" + 16 hex; query and fragment dropped
resolveSteps(rule: Rule, profile: Profile, entryIndex: number): ResolvedStep[] | "unresolved";
sanitize(steps: RuleStepInput[], profile: Profile): { steps: RuleStep[]; replaced: number };
scanPersonalData(rule: Rule, label: string, terms: string[]): { ok: boolean; findings: string[] };  // findings are places, never values
valuesMatch(expected: string, shown: string | null): boolean;      // shared with U3 (U4 domain-entities.md 7)
checkEligible(field: Field): Result<void>;                          // U4 BR-ELG
```

## Labels (`core/labels.ts`, U1, shared by C10, C12 and C17)
```ts
normalizeLabel(label: string): string;
resolveSection(sectionText: string | undefined): Section | null;          // exact match on the section table; null = unclear
matchProfileKey(label: string, sectionText: string | undefined): string | null;
  // index-free key, e.g. "experience.end_date"; a shared or generic label needs a resolved section, else null (ask_claude);
  // C10 adds the section index ("experience[1].end_date")
labelKey(field: Field): string;                  // matchProfileKey(label, section), else "label:" + normalized label (+ "@" + heading for table labels); used in control fingerprints
```

## Run ownership (`core/runOwner.ts`, U1, used by C4 at startup and shutdown and by C5)
```ts
type OwnerStatus = "OWN" | "LIVE_OTHER" | "ENDED" | "INACTIVE";
ownerStatus(run: { ownerInstance: string; ownerPid: number; lastActivityAt: string },
            self: { instance: string; pid: number }, now: Date,
            processExists: (pid: number) => boolean): OwnerStatus;   // pure; ENDED and INACTIVE runs are closed
```

## C14 - Repository
```ts
open(dbPath: string): Db;
migrate(db: Db): void;                               // reads user_version inside BEGIN IMMEDIATE (U1 NFR Design Q1 A)
withWrite<T>(db: Db, fn: () => T): T;                // BEGIN IMMEDIATE; fn must be synchronous; rollback in finally (Q1 A, Q3 A)
withRead<T>(db: Db, fn: () => T): T;                 // one snapshot for several reads
records, documents, answers, sensitive, questionnaire, rules, runs,
jobs, rankings, applications, statusHistory, pendingUpdates, processedMessages: typed parameterized query helpers;
deleteAll(db: Db): Record<string, number>;
```

## C15 - Logger
```ts
openLog(logPath: string): void;                       // shared by all server processes; one synchronous append per line (U1 NFR Design Q13 A)
log(level: "info" | "warn" | "error", event: string, meta: { runId?: string; tool?: string; outcome?: string; durationMs?: number }): void;
```

## C21 - Questionnaire Service
```ts
validate(input: unknown): Result<Questionnaire>;        // weights sum to 1; defaults 0.5/0.3/0.2; noResponseDays default 21
save(q: Questionnaire): void;
get(): Questionnaire | null;
```

## C22 - Tracker Service
```ts
logApplication(input: { company: string; role: string; link?: string; jobId?: string }, now: Date): { applicationId: string; created: boolean };
confirmSubmission(applicationId: string, date: string): Result<void>;
canTransition(from: Status, to: Status, actor: "student" | "auto"): boolean;   // no automatic backwards moves; submitted only by student
propose(p: StatusProposal, now: Date): Result<{ outcome: "applied" | "pending" | "no_change"; undoId?: string; pendingIds?: string[] }>;   // candidates counted inside (U5 BR-AUTO-3)
resolvePending(proposalId: string, decision: "approve" | "reject"): Result<{ status: Status }>;
undoLast(applicationId: string): Result<{ status: Status }>;
displayStatus(app: Application, now: Date, noResponseDays: number): DisplayStatus;  // No response computed, never stored
list(filter: DisplayStatus | undefined, now: Date): (Application & { displayStatus: DisplayStatus; timeline: StatusChange[] })[];
toCsv(apps: Application[]): string;
```

## C23 - Fit Scorer
```ts
saveJob(input: { company: string; role: string; link?: string; postingText: string }): { jobId: string; created: boolean };
checkHardConstraints(q: Questionnaire, facts: PostingFacts): { dealBreakers: string[]; unknowns: string[] };
scoreFit(q: Questionnaire, facts: PostingFacts, skills: Judgement, interest: Judgement, nice: Judgement): FitResult;  // cap 35 on any deal-breaker
saveRanking(jobId: string, result: FitResult, inputs: object): void;
compare(jobIds: string[]): { jobId: string; score: number; dealBreakers: string[] }[];
```

## C17 - Replay Harness
```ts
executeRule(page: PlaywrightPage, rule: Rule, profile: Profile): Promise<{ ref: string; value: string }[]>;
replayAll(rules: Rule[], forms: string[], applicants: Profile[]): Promise<ReplayReport>;
```

## C18 - Demo Scorer
**Updated 2026-12-15 (U6 Functional Design, plan Q6 B and Q14 B)**: the plugin stores no filled values (U1), so filled values come from the fixture pages' own submissions and flags from copies of the plugin's data folders. The scorer lives in `server/demo/`; its types are U6's own. Details: `construction/u6-fixtures-tests-and-demo/functional-design/`.
```ts
scoreFilling(submissions: CapturedSubmission[], runs: ScoredRun[], key: AnswerKey, checklist: Checklist): { total: number; correct: number; unflagged: number; duplicates: string[] };
compareCorrections(firstRun: ScoredRun, laterRun: ScoredRun, controls: HardControl[]): { control: HardControl; first: number; later: number }[];
scanForProfileValues(copies: DataFolderCopy[], applicants: Applicant[]): { location: string; applicantId: string; fieldId: string }[];
scoreChangedControl(run: ScoredRun, rules: RuleRow[]): { mismatch: boolean; flagged: boolean; ruleDisabled: boolean };
scoreTracking(outcomes: { messageId: string; mode: "applied" | "review" | "none"; status: Status | null }[], labels: LabeledMessage[]): { accuracy: number; clear: number; uncertainApplied: string[] };
scoreRanking(rankings: RankingRow[], expectations: PostingExpectation[], top3: Top3Record): { violationsFlagged: boolean; evidenceOnAll: boolean; computedTop3: string[]; agreement: "agree" | "partial" | "disagree" };
writeReport(results: CriterionResult[]): { markdown: string; json: string };
```
**In the code (U6 Code Generation steps 15-16, 2026-12-16)**: each method keeps its role; most take one input object and return a `CriterionResult`. `scoreFilling` is in `demo/score/filling.ts`; `compareCorrections` is `scoreLearning` (`learning.ts`, its `corrections`); `scanForProfileValues` is in `privacy.ts`; `scoreChangedControl` is `scoreChangedControlRun` (`changedControl.ts`); `scoreTracking` is `scoreTrackingOutcomes` (`tracking.ts`); `scoreRanking` is in `ranking.ts`; `writeReport(report: DemoReport)` is in `demo/report.ts`. `demo/score.ts` reads the inputs and writes the files.
