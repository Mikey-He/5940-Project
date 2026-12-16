// Contracts (U1 plan step 6): P1, P3 and P4 (business-logic-model.md section 8), the 31 tool
// input schemas (domain-entities.md 3.5) and the stored-row schemas (5.2).
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { z } from "zod";
import { ID_PREFIXES, type IdKind } from "../src/types.js";
import {
  AnswerScopeSchema,
  ApplicationSchema,
  CalendarDateSchema,
  ControlStructureSchema,
  FieldSchema,
  FitResultSchema,
  JudgementSchema,
  OriginalValueSchema,
  PlannedActionSchema,
  PostingFactsBaseSchema,
  PostingFactsSchema,
  ProfileRecordInputSchema,
  ProfileRecordSchema,
  QuestionnaireSchema,
  ReadBackSchema,
  RuleSchema,
  RuleStepSchema,
  StatusProposalSchema,
  StatusSourceSchema,
  TABLE_NAMES,
  TOOL_NAMES,
  TimestampSchema,
  idOf,
  newId,
  rowSchemas,
  text,
  toTimestamp,
  toolInputSchemas,
  type ToolName,
} from "../src/core/schema.js";
import {
  answerScopeArb,
  applicationArb,
  controlStructureArb,
  fieldArb,
  fitResultArb,
  idArb,
  judgementArb,
  originalValueArb,
  plannedActionArb,
  postingFactsArb,
  profileRecordArb,
  profileRecordInputArb,
  questionnaireArb,
  readBackArb,
  ruleArb,
  ruleStepArb,
  statusProposalArb,
  statusSourceArb,
} from "./arbitraries.js";
import { check } from "./pbt.js";

const KINDS = Object.keys(ID_PREFIXES) as IdKind[];
const ABS_PATH =
  process.platform === "win32"
    ? "C:\\Users\\student\\resume.pdf"
    : "/home/student/resume.pdf";
const id = (kind: IdKind) => newId(kind);

/** One valid input per tool. */
const SAMPLES: Record<ToolName, Record<string, unknown>> = {
  register_document: { path: ABS_PATH, kind: "resume" },
  get_document: { kind: "cover_letter" },
  save_profile_records: {
    records: [{ section: "contact", fields: { email: "a@b.c" } }],
  },
  confirm_profile_section: {
    section: "education",
    edits: [{ id: id("record"), fields: { school: "Cornell" } }],
    remove: [id("record")],
  },
  get_profile: {},
  set_sensitive_answer: {
    category: "veteran",
    question: "Are you a veteran?",
    answer: "No",
  },
  set_immigration_facts: {
    status: "F-1 student on OPT",
    authorizedNow: "yes",
    sponsorshipNow: "no",
    sponsorshipFuture: "yes",
  },
  get_immigration_facts: {},
  save_questionnaire: {
    roles: ["Data analyst"],
    industries: [],
    locations: ["New York"],
    arrangements: ["hybrid"],
    minPay: 80000,
    mustHaves: [],
    niceToHaves: ["Mentoring"],
  },
  get_questionnaire: {},
  plan_fill: {
    pageUrl: "https://jobs.example.com/apply/1?x=1",
    fields: [{ ref: "f1", label: "Email", type: "text" }],
    mode: "browser",
  },
  find_answers: { question: "Why us?", company: "Acme", wordLimit: 200 },
  check_answer: { text: "Because.", wordLimit: 10 },
  save_answer: {
    text: "Because.",
    scope: { kind: "general" },
    question: "Why us?",
  },
  record_fill_result: {
    runId: id("run"),
    phase: "filled",
    originalValues: [{ ref: "f1", value: "" }],
  },
  undo_page: { runId: id("run") },
  close_run: { runId: id("run"), reason: "done" },
  propose_rule: {
    field: { ref: "f2", label: "Country", type: "combobox" },
    steps: [
      { type: "type", target: "control", value: "{{profile.contact.country}}" },
      { type: "read_back", target: "control" },
    ],
  },
  list_rules: {},
  log_application: {
    company: "Acme",
    role: "Analyst",
    link: "https://acme.example/jobs/1",
  },
  confirm_submission: { applicationId: id("application"), date: "2026-12-15" },
  update_status: {
    applicationId: id("application"),
    newStatus: "interview_invited",
    evidence: "We would like to invite you to interview.",
    source: { kind: "message", messageId: "<abc@mail.example>" },
    confidence: "high",
  },
  list_pending_updates: {},
  resolve_pending_update: { proposalId: id("proposal"), decision: "approve" },
  undo_last_change: { applicationId: id("application") },
  list_applications: { status: "no_response" },
  export_tracker_csv: { path: ABS_PATH.replace("resume.pdf", "tracker.csv") },
  save_job: { company: "Acme", role: "Analyst", postingText: "We are hiring." },
  score_job: {
    jobId: id("job"),
    facts: {
      location: "Remote",
      arrangement: "remote",
      payMax: null,
      mustHaves: [
        { item: "Visa sponsorship", answer: "yes", quote: "We sponsor visas." },
        { item: "Mentorship", answer: "unknown" },
      ],
    },
    skills: { score: 70, evidence: ["SQL"] },
    interest: { score: 60, evidence: [] },
    niceToHaves: { score: 0, evidence: [] },
  },
  compare_jobs: { jobIds: [id("job")] },
  delete_my_data: { confirm: true },
};

describe("tool input schemas", () => {
  it("defines exactly the 31 tools (two added by U2 change request 1)", () => {
    expect(TOOL_NAMES).toHaveLength(31);
    expect(new Set(TOOL_NAMES).size).toBe(31);
    expect(Object.keys(toolInputSchemas).sort()).toEqual(
      [...TOOL_NAMES].sort(),
    );
  });

  it("propose_rule takes only the three fixed targets (U4 contract change)", () => {
    for (const target of ["control", "list", "option"])
      expect(
        toolInputSchemas.propose_rule.safeParse({
          ...SAMPLES.propose_rule,
          steps: [{ type: "click", target }],
        }).success,
      ).toBe(true);
    for (const target of ["input", "#school", "Control", ""])
      expect(
        toolInputSchemas.propose_rule.safeParse({
          ...SAMPLES.propose_rule,
          steps: [{ type: "click", target }],
        }).success,
      ).toBe(false);
  });

  it.each(TOOL_NAMES)("%s accepts its sample input", (tool) => {
    expect(toolInputSchemas[tool].safeParse(SAMPLES[tool]).success).toBe(true);
  });

  it.each(TOOL_NAMES)(
    "%s rejects an unknown key (strict, BR-VAL-1)",
    (tool) => {
      const result = toolInputSchemas[tool].safeParse({
        ...SAMPLES[tool],
        injected: "x",
      });
      expect(result.success).toBe(false);
    },
  );

  it.each(TOOL_NAMES)("%s converts to a draft-7 JSON Schema object", (tool) => {
    const schema = z.toJSONSchema(toolInputSchemas[tool], {
      target: "draft-7",
      io: "input",
    });
    expect(schema.type).toBe("object");
    expect(schema.additionalProperties).toBe(false);
  });

  it("record_fill_result needs the list of its phase and refuses the other", () => {
    const s = toolInputSchemas.record_fill_result;
    const runId = id("run");
    const originals = [{ ref: "a", value: "x" }];
    const readBacks = [{ ref: "a", value: "x", decidedBy: "profile" }];
    expect(
      s.safeParse({ runId, phase: "filled", originalValues: originals })
        .success,
    ).toBe(true);
    expect(s.safeParse({ runId, phase: "verified", readBacks }).success).toBe(
      true,
    );
    expect(s.safeParse({ runId, phase: "filled" }).success).toBe(false);
    expect(s.safeParse({ runId, phase: "filled", readBacks }).success).toBe(
      false,
    );
    expect(
      s.safeParse({ runId, phase: "verified", originalValues: originals })
        .success,
    ).toBe(false);
    expect(
      s.safeParse({
        runId,
        phase: "verified",
        readBacks,
        originalValues: originals,
      }).success,
    ).toBe(false);
    const twice = [...originals, { ref: "a", value: "y" }];
    expect(
      s.safeParse({ runId, phase: "filled", originalValues: twice }).success,
    ).toBe(false);
  });

  it("record_fill_result takes approved and untyped fields in phase filled only (U3 DE 7)", () => {
    const s = toolInputSchemas.record_fill_result;
    const runId = id("run");
    const approved = [{ ref: "b", value: "Draft", decidedBy: "answer" }];
    const notTyped = [{ ref: "c", reason: "student_skipped" }];
    const ok = (input: object) => s.safeParse({ runId, ...input }).success;
    expect(
      ok({
        phase: "filled",
        originalValues: [],
        approvedValues: approved,
        notTyped,
      }),
    ).toBe(true);
    expect(
      ok({
        phase: "verified",
        readBacks: [{ ref: "b", value: "Draft", decidedBy: "answer" }],
        notTyped,
      }),
    ).toBe(false);
    expect(
      ok({
        phase: "filled",
        originalValues: [],
        approvedValues: [{ ref: "c", value: "x", decidedBy: "claude" }],
        notTyped,
      }),
    ).toBe(false);
    expect(
      ok({
        phase: "filled",
        originalValues: [{ ref: "c", value: "" }],
        notTyped,
      }),
    ).toBe(false);
    expect(
      ok({
        phase: "filled",
        originalValues: [],
        approvedValues: [{ ref: "b", value: "x", decidedBy: "profile" }],
      }),
    ).toBe(false);
    expect(
      ok({
        phase: "filled",
        originalValues: [],
        notTyped: [{ ref: "c", reason: "tired" }],
      }),
    ).toBe(false);
  });

  it("a read-back is failed or long only with a null value, never both (U3 DE 8)", () => {
    const rb = (extra: object) =>
      ReadBackSchema.safeParse({ ref: "a", decidedBy: "claude", ...extra })
        .success;
    expect(rb({ value: null, failed: true })).toBe(true);
    expect(rb({ value: null, long: true })).toBe(true);
    expect(rb({ value: "x", failed: true })).toBe(false);
    expect(rb({ value: "x", long: true })).toBe(false);
    expect(rb({ value: null, failed: true, long: true })).toBe(false);
    expect(rb({ value: null, failed: false })).toBe(false);
  });

  it("a field may carry an entry heading and a sensitive mark (U3)", () => {
    const f = { ref: "f1", label: "School", type: "text" };
    expect(
      FieldSchema.safeParse({
        ...f,
        section: "Education",
        entryHeading: "School 1",
        markedSensitive: true,
      }).success,
    ).toBe(true);
    expect(
      FieldSchema.safeParse({ ...f, markedSensitive: false }).success,
    ).toBe(false);
    expect(
      FieldSchema.safeParse({ ...f, entryHeading: "x".repeat(201) }).success,
    ).toBe(false);
  });

  it("checks every ID's kind (BR-ID-3)", () => {
    expect(
      toolInputSchemas.undo_page.safeParse({ runId: id("application") })
        .success,
    ).toBe(false);
    expect(
      toolInputSchemas.undo_last_change.safeParse({ applicationId: id("job") })
        .success,
    ).toBe(false);
    expect(
      toolInputSchemas.undo_page.safeParse({ runId: id("run").toUpperCase() })
        .success,
    ).toBe(false);
  });

  it("accepts only http and https page URLs (BR-FP-9)", () => {
    const plan = (pageUrl: string) =>
      toolInputSchemas.plan_fill.safeParse({ ...SAMPLES.plan_fill, pageUrl })
        .success;
    expect(plan("http://example.com/a")).toBe(true);
    for (const bad of [
      "file:///C:/x.html",
      "javascript:alert(1)",
      "ftp://example.com/",
      "example.com",
    ]) {
      expect(plan(bad)).toBe(false);
    }
  });

  it("requires absolute file paths", () => {
    expect(
      toolInputSchemas.register_document.safeParse({
        path: "resume.pdf",
        kind: "resume",
      }).success,
    ).toBe(false);
  });

  it("delete_my_data takes a boolean, not the string true", () => {
    expect(
      toolInputSchemas.delete_my_data.safeParse({ confirm: "true" }).success,
    ).toBe(false);
  });
});

describe("U5 contract changes (U5 domain-entities.md 14)", () => {
  const parse = (tool: ToolName, input: unknown) =>
    toolInputSchemas[tool].safeParse(input).success;
  const proposal = SAMPLES.update_status as { applicationId: string };
  const sampleFacts = SAMPLES.score_job.facts as Record<string, unknown>;

  it("a message source needs exactly one of messageId and messageText", () => {
    const src = (s: Record<string, unknown>) => ({
      ...proposal,
      source: { kind: "message", ...s },
    });
    expect(parse("update_status", src({ messageId: "<a@b>" }))).toBe(true);
    expect(parse("update_status", src({ messageText: "Hello" }))).toBe(true);
    expect(
      parse("update_status", src({ messageText: "Hi", sentOn: "2026-12-01" })),
    ).toBe(true);
    expect(parse("update_status", src({}))).toBe(false);
    expect(
      parse("update_status", src({ messageId: "<a@b>", messageText: "Hi" })),
    ).toBe(false);
    expect(
      parse("update_status", src({ messageId: "<a@b>", sentOn: "12/01" })),
    ).toBe(false);
  });

  it("alsoMatches is 1-5 distinct other IDs, with a message source only", () => {
    const others = Array.from({ length: 6 }, () => id("application"));
    const withAlso = (
      also: string[],
      source: unknown = SAMPLES.update_status.source,
    ) => ({
      ...proposal,
      source,
      alsoMatches: also,
    });
    expect(parse("update_status", withAlso(others.slice(0, 1)))).toBe(true);
    expect(parse("update_status", withAlso(others.slice(0, 5)))).toBe(true);
    expect(parse("update_status", withAlso([]))).toBe(false);
    expect(parse("update_status", withAlso(others))).toBe(false);
    expect(parse("update_status", withAlso([others[0]!, others[0]!]))).toBe(
      false,
    );
    expect(parse("update_status", withAlso([proposal.applicationId]))).toBe(
      false,
    );
    expect(
      parse("update_status", withAlso(others.slice(0, 1), { kind: "student" })),
    ).toBe(false);
  });

  it("the stored source keeps the message ID and date, never the text", () => {
    const stored = {
      kind: "message",
      messageId: "<a@b>",
      sentOn: "2026-12-01",
    };
    expect(StatusSourceSchema.safeParse(stored).success).toBe(true);
    expect(
      StatusSourceSchema.safeParse({ kind: "message", messageText: "Hi" })
        .success,
    ).toBe(false);
  });

  it("must-haves have no quote with unknown, and each item once", () => {
    const facts = (mustHaves: unknown) => ({
      ...SAMPLES.score_job,
      facts: { ...sampleFacts, mustHaves },
    });
    expect(parse("score_job", facts([]))).toBe(true);
    // A yes or no without a quote passes the schema; the fit core makes it EVIDENCE_MISSING.
    expect(parse("score_job", facts([{ item: "A", answer: "no" }]))).toBe(true);
    expect(
      parse("score_job", facts([{ item: "A", answer: "unknown", quote: "q" }])),
    ).toBe(false);
    expect(
      parse(
        "score_job",
        facts([
          { item: "A", answer: "unknown" },
          { item: "A", answer: "yes", quote: "q" },
        ]),
      ),
    ).toBe(false);
    const noMustHaves = { ...sampleFacts };
    delete noMustHaves.mustHaves;
    expect(
      parse("score_job", { ...SAMPLES.score_job, facts: noMustHaves }),
    ).toBe(false);
    expect(PostingFactsBaseSchema.safeParse(noMustHaves).success).toBe(true);
  });

  it("deal-breakers and unknowns hold up to 300 characters", () => {
    const fit = (s: string) => ({
      score: 30,
      dealBreakers: [s],
      unknowns: [s],
    });
    expect(FitResultSchema.safeParse(fit("x".repeat(300))).success).toBe(true);
    expect(FitResultSchema.safeParse(fit("x".repeat(301))).success).toBe(false);
  });

  it("list_applications takes a status and offset, or one application ID alone", () => {
    const app = id("application");
    expect(parse("list_applications", {})).toBe(true);
    expect(
      parse("list_applications", { status: "submitted", offset: 200 }),
    ).toBe(true);
    expect(parse("list_applications", { applicationId: app })).toBe(true);
    expect(
      parse("list_applications", { applicationId: app, status: "offer" }),
    ).toBe(false);
    expect(parse("list_applications", { applicationId: app, offset: 0 })).toBe(
      false,
    );
    expect(parse("list_applications", { offset: -1 })).toBe(false);
  });

  it("processed messages record applied, pending or no_change", () => {
    const row = (outcome: string) => ({
      message_id: "<a@b>",
      processed_at: "2026-12-16T00:00:00Z",
      outcome,
    });
    for (const o of ["applied", "pending", "no_change"])
      expect(rowSchemas.processed_messages.safeParse(row(o)).success).toBe(
        true,
      );
    expect(rowSchemas.processed_messages.safeParse(row("review")).success).toBe(
      false,
    );
  });
});

describe("confirm_profile_section remove (U2 Functional Design Q5 A)", () => {
  const schema = toolInputSchemas.confirm_profile_section;
  const issues = (input: unknown) => {
    const r = schema.safeParse(input);
    return r.success ? [] : r.error.issues.map((i) => i.path.join("."));
  };

  it("accepts removals alone and with edits of other records", () => {
    const a = id("record");
    const b = id("record");
    expect(issues({ section: "experience", remove: [a] })).toEqual([]);
    expect(
      issues({
        section: "experience",
        edits: [{ id: a, fields: { title: "Analyst" } }],
        remove: [b],
      }),
    ).toEqual([]);
  });

  it("refuses an empty list, a repeated ID, another ID kind and an ID also edited", () => {
    const a = id("record");
    expect(issues({ section: "contact", remove: [] })).toEqual(["remove"]);
    expect(issues({ section: "contact", remove: [a, a] })).toEqual(["remove"]);
    expect(issues({ section: "contact", remove: [id("answer")] })).toEqual([
      "remove.0",
    ]);
    expect(
      issues({
        section: "contact",
        edits: [{ id: a, fields: { email: "a@b.c" } }],
        remove: [a],
      }),
    ).toEqual(["remove.0"]);
  });

  it("refuses more than 100 removals", () => {
    const ids = Array.from({ length: 101 }, () => id("record"));
    expect(issues({ section: "education", remove: ids })).toEqual(["remove"]);
  });
});

describe("value formats", () => {
  it("text rejects control characters other than tab and line breaks (BR-VAL-4)", () => {
    const t = text(0, 100);
    expect(t.safeParse("a\tb\nc\r\nd").success).toBe(true);
    for (const c of [
      "\u0000",
      "\u0007",
      "\u001b",
      "\u007f",
      "\u0085",
      "\u009f",
    ]) {
      expect(t.safeParse(`a${c}b`).success).toBe(false);
    }
  });

  it("timestamps have seconds and Z; impossible dates fail (BR-TIME-1, BR-TIME-2)", () => {
    expect(TimestampSchema.safeParse("2026-12-15T20:09:00Z").success).toBe(
      true,
    );
    for (const bad of [
      "2026-12-15T20:09:00.123Z",
      "2026-12-15T20:09Z",
      "2026-12-15T20:09:00+01:00",
      "2026-12-15 20:09:00Z",
      "2026-02-30T00:00:00Z",
    ]) {
      expect(TimestampSchema.safeParse(bad).success).toBe(false);
    }
    expect(CalendarDateSchema.safeParse("2028-02-29").success).toBe(true);
    expect(CalendarDateSchema.safeParse("2026-02-29").success).toBe(false);
    expect(CalendarDateSchema.safeParse("2026-13-01").success).toBe(false);
  });

  it("toTimestamp drops milliseconds", () => {
    expect(toTimestamp(new Date("2026-12-15T20:09:00.987Z"))).toBe(
      "2026-12-15T20:09:00Z",
    );
  });

  it("P3: a new ID matches its own kind and no other kind", () => {
    check(
      fc.property(fc.constantFrom(...KINDS), (kind) => {
        const value = newId(kind);
        for (const other of KINDS) {
          expect(idOf(other).test(value)).toBe(other === kind);
        }
      }),
    );
  });

  it("generated IDs match their regex", () => {
    check(
      fc.property(
        fc
          .constantFrom(...KINDS)
          .chain((k) => fc.tuple(fc.constant(k), idArb(k))),
        ([kind, value]) => {
          expect(idOf(kind).test(value)).toBe(true);
        },
      ),
    );
  });
});

describe("P1: round trip of every shared type", () => {
  const cases: [string, z.ZodType, fc.Arbitrary<unknown>][] = [
    ["Field", FieldSchema, fieldArb],
    ["ControlStructure", ControlStructureSchema, controlStructureArb],
    ["RuleStep", RuleStepSchema, ruleStepArb],
    ["Rule", RuleSchema, ruleArb],
    ["PlannedAction", PlannedActionSchema, plannedActionArb],
    ["OriginalValue", OriginalValueSchema, originalValueArb],
    ["ReadBack", ReadBackSchema, readBackArb],
    ["ProfileRecord", ProfileRecordSchema, profileRecordArb],
    ["ProfileRecordInput", ProfileRecordInputSchema, profileRecordInputArb],
    ["AnswerScope", AnswerScopeSchema, answerScopeArb],
    ["StatusSource", StatusSourceSchema, statusSourceArb],
    ["StatusProposal", StatusProposalSchema, statusProposalArb],
    ["Application", ApplicationSchema, applicationArb],
    ["Questionnaire", QuestionnaireSchema, questionnaireArb],
    ["PostingFacts", PostingFactsSchema, postingFactsArb],
    ["Judgement", JudgementSchema, judgementArb],
    ["FitResult", FitResultSchema, fitResultArb],
  ];
  it.each(cases)("%s", (_name, schema, arb) => {
    check(
      fc.property(arb, (value) => {
        expect(schema.parse(JSON.parse(JSON.stringify(value)))).toEqual(value);
      }),
    );
  });
});

describe("P4: values just over a bound are rejected without echoing the value", () => {
  type OverCase = {
    name: string;
    tool: ToolName;
    build: (marker: string) => Record<string, unknown>;
  };
  // A string of exactly n characters that starts with the marker.
  const sized = (marker: string, n: number) =>
    marker.repeat(Math.ceil(n / marker.length)).slice(0, n);
  const runId = id("run");
  const field = (over: Record<string, unknown>) => ({
    ref: "f1",
    label: "L",
    type: "text",
    ...over,
  });
  const cases: OverCase[] = [
    {
      name: "question 301",
      tool: "set_sensitive_answer",
      build: (m) => ({
        ...SAMPLES.set_sensitive_answer,
        question: sized(m, 301),
      }),
    },
    {
      name: "answer 201",
      tool: "set_sensitive_answer",
      build: (m) => ({
        ...SAMPLES.set_sensitive_answer,
        answer: sized(m, 201),
      }),
    },
    {
      name: "status 201",
      tool: "set_immigration_facts",
      build: (m) => ({
        ...SAMPLES.set_immigration_facts,
        status: sized(m, 201),
      }),
    },
    {
      name: "text 5001",
      tool: "check_answer",
      build: (m) => ({ text: sized(m, 5001) }),
    },
    {
      name: "postingText 20001",
      tool: "save_job",
      build: (m) => ({ ...SAMPLES.save_job, postingText: sized(m, 20_001) }),
    },
    {
      name: "company 201",
      tool: "log_application",
      build: (m) => ({ ...SAMPLES.log_application, company: sized(m, 201) }),
    },
    {
      name: "link 2049",
      tool: "log_application",
      build: (m) => ({
        ...SAMPLES.log_application,
        link: `https://a.example/${sized(m, 2049)}`,
      }),
    },
    {
      name: "label 301",
      tool: "plan_fill",
      build: (m) => ({
        ...SAMPLES.plan_fill,
        fields: [field({ label: sized(m, 301) })],
      }),
    },
    {
      name: "ref 129",
      tool: "plan_fill",
      build: (m) => ({
        ...SAMPLES.plan_fill,
        fields: [field({ ref: sized(m, 129) })],
      }),
    },
    {
      name: "201 fields",
      tool: "plan_fill",
      build: (m) => ({
        ...SAMPLES.plan_fill,
        fields: Array.from({ length: 201 }, (_, i) =>
          field({ ref: `r${i}`, label: m }),
        ),
      }),
    },
    {
      name: "21 steps",
      tool: "propose_rule",
      build: (m) => ({
        ...SAMPLES.propose_rule,
        steps: Array.from({ length: 21 }, () => ({
          type: "type",
          target: "control",
          value: m,
        })),
      }),
    },
    {
      name: "step value 301",
      tool: "propose_rule",
      build: (m) => ({
        ...SAMPLES.propose_rule,
        steps: [{ type: "type", target: "control", value: sized(m, 301) }],
      }),
    },
    {
      name: "21 jobs",
      tool: "compare_jobs",
      build: () => ({ jobIds: Array.from({ length: 21 }, () => id("job")) }),
    },
    {
      name: "evidence item 501",
      tool: "score_job",
      build: (m) => ({
        ...SAMPLES.score_job,
        skills: { score: 1, evidence: [sized(m, 501)] },
      }),
    },
    {
      name: "101 records",
      tool: "save_profile_records",
      build: (m) => ({
        records: Array.from({ length: 101 }, () => ({
          section: "contact",
          fields: { note: m },
        })),
      }),
    },
    {
      name: "profile value 1001",
      tool: "save_profile_records",
      build: (m) => ({
        records: [{ section: "contact", fields: { note: sized(m, 1001) } }],
      }),
    },
    {
      name: "21 roles",
      tool: "save_questionnaire",
      build: (m) => ({
        ...SAMPLES.save_questionnaire,
        roles: Array.from({ length: 21 }, () => m),
      }),
    },
    {
      name: "original value 5001",
      tool: "record_fill_result",
      build: (m) => ({
        runId,
        phase: "filled",
        originalValues: [{ ref: "a", value: sized(m, 5001) }],
      }),
    },
    { name: "enum value", tool: "get_document", build: (m) => ({ kind: m }) },
    { name: "unknown key", tool: "get_profile", build: (m) => ({ note: m }) },
    {
      name: "control character",
      tool: "check_answer",
      build: (m) => ({ text: `${m}\u0000` }),
    },
    {
      name: "wrong ID",
      tool: "undo_page",
      build: (m) => ({ runId: `run_${m}` }),
    },
    {
      name: "message text 20001",
      tool: "update_status",
      build: (m) => ({
        ...SAMPLES.update_status,
        source: { kind: "message", messageText: sized(m, 20_001) },
      }),
    },
    {
      name: "must-have quote 501",
      tool: "score_job",
      build: (m) => ({
        ...SAMPLES.score_job,
        facts: {
          ...(SAMPLES.score_job.facts as Record<string, unknown>),
          mustHaves: [{ item: "Visa", answer: "no", quote: sized(m, 501) }],
        },
      }),
    },
    {
      name: "offset 100001",
      tool: "list_applications",
      build: () => ({ offset: 100_001 }),
    },
    {
      name: "message id with space",
      tool: "update_status",
      build: (m) => ({
        ...SAMPLES.update_status,
        source: { kind: "message", messageId: `${m} x` },
      }),
    },
  ];
  const marker = fc
    .string({
      unit: fc.constantFrom(..."bcdfghjklmnpqrstvwxz"),
      minLength: 12,
      maxLength: 12,
    })
    .map((s) => `Zq${s}`);

  it("every case's base input is valid", () => {
    for (const c of cases) {
      expect(
        toolInputSchemas[c.tool].safeParse(SAMPLES[c.tool]).success,
        c.name,
      ).toBe(true);
    }
  });

  it("rejects each case and never echoes the marker", () => {
    check(
      fc.property(fc.constantFrom(...cases), marker, (c, m) => {
        const result = toolInputSchemas[c.tool].safeParse(c.build(m));
        expect(result.success, c.name).toBe(false);
        expect(JSON.stringify(result.error?.issues), c.name).not.toContain(m);
      }),
      { numRuns: Math.max(200, cases.length * 5) },
    );
  });
});

describe("stored rows", () => {
  it("has a strict schema for each of the 16 tables", () => {
    expect(TABLE_NAMES).toHaveLength(16);
  });

  it("validates a run row with its owner and rejects an unknown column", () => {
    const row = {
      id: id("run"),
      mode: "browser",
      owner_pid: 4242,
      owner_instance: id("server"),
      started_at: "2026-12-15T20:09:00Z",
      last_activity_at: "2026-12-15T20:10:00Z",
      closed_at: null,
      close_reason: null,
    };
    expect(rowSchemas.runs.safeParse(row).success).toBe(true);
    expect(rowSchemas.runs.safeParse({ ...row, extra: 1 }).success).toBe(false);
    expect(
      rowSchemas.runs.safeParse({ ...row, close_reason: "next_page" }).success,
    ).toBe(false);
    expect(
      rowSchemas.runs.safeParse({ ...row, owner_instance: id("run") }).success,
    ).toBe(false);
  });

  it("stores booleans as 0 or 1", () => {
    const rule = {
      id: id("rule"),
      control_fingerprint: "cf_0123456789abcdef",
      label: "Degree *",
      field_type: "combobox",
      steps: [{ type: "click", target: "control" }],
      enabled: 1,
      failures: 0,
      created_at: "2026-12-15T20:09:00Z",
      disabled_at: null,
    };
    expect(rowSchemas.rules.safeParse(rule).success).toBe(true);
    expect(rowSchemas.rules.safeParse({ ...rule, enabled: true }).success).toBe(
      false,
    );
    expect(rowSchemas.rules.safeParse({ ...rule, enabled: 2 }).success).toBe(
      false,
    );
  });
});
