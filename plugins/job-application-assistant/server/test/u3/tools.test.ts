// U3 handlers through U1's tool layer (validation, envelope, log): plan_fill, record_fill_result,
// undo_page and close_run with the run store. Covers U1 BR-RUN and BR-MEM as U3 extends them, the
// ownership guard (BR-OWN), the review list, the fill sheet, the all-or-nothing writes (U3-REL-1),
// the kept store (U3-SCALE-3), result sizes (U3-SCALE-2) and properties P-U3-8 and P-U3-9.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
} from "vitest";
import { all, close, insert, migrate, open, type Db } from "../../src/db.js";
import { closeLog, openLog } from "../../src/log.js";
import { controlFingerprint } from "../../src/core/fingerprint.js";
import { REASON_TEXT } from "../../src/core/plan.js";
import { OUTCOME_TEXT } from "../../src/core/review.js";
import { newId, toTimestamp } from "../../src/core/schema.js";
import {
  clearKeptOriginals,
  keptPageOf,
  keptRunCount,
  runMessages,
} from "../../src/store/runs.js";
import { createToolLayer, type ToolLayer } from "../../src/tools/wrapper.js";
import type { Field } from "../../src/types.js";
import { PROPERTY_TIMEOUT_MS, checkAsync } from "../pbt.js";

let dir: string;
let db: Db;
let lines: string[];
let layer: ToolLayer;
let now = new Date("2026-12-16T12:00:00Z");
const URL_1 = "https://jobs.example.com/apply/1?ref=x";
const ME = { instance: newId("server"), pid: process.pid };

beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "jobapp u3 tools "));
});
afterAll(() => rmSync(dir, { recursive: true, force: true }));
function layerAs(
  self: { instance: string; pid: number },
  processExists: (pid: number) => boolean = () => true,
): ToolLayer {
  return createToolLayer({
    db,
    clearKeptOriginals,
    now: () => now,
    self,
    processExists,
  });
}
function fresh(): void {
  clearKeptOriginals();
  db = open(":memory:");
  migrate(db);
  lines = [];
  layer = layerAs(ME);
}
beforeEach(() => {
  openLog(join(dir, "jobapp.log"), { writeStderr: (l) => lines.push(l) });
  fresh();
});
afterEach(() => {
  closeLog();
  close(db);
  clearKeptOriginals();
  now = new Date("2026-12-16T12:00:00Z");
});

type Out = {
  ok: boolean;
  code?: string;
  message?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- results are checked field by field
  data?: any;
};
async function call(name: string, args: unknown, by = layer): Promise<Out> {
  return (await by.callTool(name, args)).structuredContent as Out;
}

// ---------- Seed data ----------

const SCHOOL_STEPS = [
  { type: "type", target: "control", value: "{{profile.education.school}}" },
  { type: "read_back", target: "control" },
] as const;

function seed(
  profile: { email?: string; school?: string } = {},
  withRule = true,
): string {
  const ts = toTimestamp(now);
  const record = (section: "contact" | "education", fields: object) =>
    insert(db, "profile_records", {
      id: newId("record"),
      section,
      fields: fields as Record<string, string>,
      confirmed: 1,
      dedupe_key: `${section}:${JSON.stringify(fields)}`,
      created_at: ts,
      updated_at: ts,
    });
  record("contact", {
    first_name: "Ada",
    email: profile.email ?? "ada@example.com",
  });
  record("education", { school: profile.school ?? "Cornell University" });
  insert(db, "sensitive_answers", {
    category: "gender",
    id: newId("sensitive"),
    question: "Gender",
    answer: "Female",
    saved_at: ts,
  });
  const id = newId("rule");
  if (withRule)
    insert(db, "rules", {
      id,
      control_fingerprint: controlFingerprint(SCHOOL),
      label: SCHOOL.label,
      field_type: SCHOOL.type,
      steps: SCHOOL_STEPS.map((s) => ({ ...s })),
      enabled: 1,
      failures: 0,
      created_at: ts,
      disabled_at: null,
    });
  return id;
}

const SCHOOL: Field = {
  ref: "f_school",
  label: "School",
  section: "Education",
  entryHeading: "School 1",
  type: "combobox",
  structure: { role: "combobox", tag: "input" },
};
const PAGE: Field[] = [
  {
    ref: "f_first",
    label: "First name",
    section: "Contact information",
    type: "text",
  },
  {
    ref: "f_email",
    label: "Email *",
    section: "Contact information",
    type: "text",
  },
  SCHOOL,
  {
    ref: "f_gender",
    label: "Gender",
    type: "select",
    options: ["Female", "Male"],
  },
  {
    ref: "f_visa",
    label: "Will you require visa sponsorship?",
    type: "radio",
    options: ["Yes", "No"],
  },
  { ref: "f_resume", label: "Resume/CV", type: "file" },
  { ref: "f_why", label: "Why do you want to work here?", type: "textarea" },
  { ref: "f_middle", label: "Middle name", type: "text" },
  {
    ref: "f_school2",
    label: "School",
    section: "Education",
    entryHeading: "School 2",
    type: "combobox",
    structure: { role: "combobox", tag: "input" },
  },
];
const APPROVED = [
  { ref: "f_visa", value: "No", decidedBy: "student" },
  { ref: "f_resume", value: "resume.pdf", decidedBy: "upload" },
  { ref: "f_why", value: "I like the work.", decidedBy: "answer" },
  { ref: "f_middle", value: "M", decidedBy: "claude" },
];
const TYPED = PAGE.filter((f) => f.ref !== "f_school2").map((f) => f.ref);
const ORIGINALS = TYPED.map((ref) => ({
  ref,
  value: ref === "f_first" ? "Ada" : "",
}));
const SHOWN: Record<string, string> = {
  f_first: "Ada",
  f_email: "ada@example.com",
  f_school: "Cornell University",
  f_gender: "Female",
  f_visa: "No",
  f_resume: "resume.pdf",
  f_why: "I like the work.",
  f_middle: "M",
};
const goodReads = (over: Record<string, string | null> = {}) =>
  TYPED.map((ref) => ({
    ref,
    value: ref in over ? (over[ref] ?? null) : (SHOWN[ref] ?? null),
    decidedBy: "claude",
  }));

async function plan(over: object = {}, by = layer): Promise<Out> {
  return call("plan_fill", { pageUrl: URL_1, fields: PAGE, ...over }, by);
}
async function filled(runId: string, over: object = {}, by = layer) {
  return call(
    "record_fill_result",
    {
      runId,
      phase: "filled",
      originalValues: ORIGINALS,
      approvedValues: APPROVED,
      ...over,
    },
    by,
  );
}
async function verified(runId: string, reads = goodReads(), by = layer) {
  return call(
    "record_fill_result",
    { runId, phase: "verified", readBacks: reads },
    by,
  );
}
const pageRow = (runId: string, index = 0) =>
  all(db, "run_pages").find(
    (p) => p.run_id === runId && p.page_index === index,
  );
const runRow = (runId: string) => all(db, "runs").find((r) => r.id === runId);
const snapshot = () =>
  JSON.stringify(
    ["runs", "run_pages", "run_fields", "rules"].map((t) =>
      all(db, t as "runs"),
    ),
  );

// ---------- plan_fill ----------

describe("plan_fill (business-logic-model.md 3.1)", () => {
  it("plans every field in order, writes the run, page and field rows, and keeps the page", async () => {
    const ruleId = seed();
    const out = await plan();
    expect(out.ok).toBe(true);
    const {
      runId,
      pageIndex,
      pageFingerprint,
      plan: actions,
      sectionsToAdd,
    } = out.data;
    expect(pageIndex).toBe(0);
    expect(pageFingerprint).toMatch(/^pf_[0-9a-f]{16}$/);
    expect(sectionsToAdd).toEqual([]);
    expect(actions.map((a: { action: string }) => a.action)).toEqual([
      "fill",
      "fill",
      "rule",
      "sensitive",
      "immigration",
      "upload",
      "answer",
      "ask_claude",
      "skip",
    ]);
    expect(actions[2]).toEqual({
      ref: "f_school",
      action: "rule",
      ruleId,
      steps: [
        { type: "type", target: "control", value: "Cornell University" },
        { type: "read_back", target: "control" },
      ],
    });
    const run = runRow(runId);
    expect(run).toMatchObject({
      mode: "browser",
      owner_instance: ME.instance,
      owner_pid: ME.pid,
      closed_at: null,
    });
    expect(pageRow(runId)).toMatchObject({
      state: "planned",
      url_host: "jobs.example.com",
      field_count: 9,
    });
    const fields = all(db, "run_fields");
    expect(fields.map((f) => [f.ref, f.label, f.action, f.rule_id])).toEqual(
      PAGE.map((f, i) => [
        f.ref,
        f.label,
        actions[i].action,
        f.ref === "f_school" ? ruleId : null,
      ]),
    );
    expect(
      fields.every((f) => f.outcome === null && f.decided_by === null),
    ).toBe(true);
    expect(keptPageOf(runId)).toMatchObject({
      pageIndex: 0,
      originals: null,
      fill: null,
    });
    const line = lines
      .map((l) => JSON.parse(l) as Record<string, unknown>)
      .find((l) => l.event === "fill_planned");
    expect(line).toMatchObject({
      runId,
      pageIndex: 0,
      counts: {
        fill: 2,
        rule: 1,
        sensitive: 1,
        immigration: 1,
        upload: 1,
        answer: 1,
        ask_claude: 1,
        skip: 1,
        sections_to_add: 0,
      },
    });
  });

  it("refuses a ref listed twice and writes nothing", async () => {
    const out = await call("plan_fill", {
      pageUrl: URL_1,
      fields: [PAGE[0], { ...PAGE[1], ref: "f_first" }],
    });
    expect(out).toEqual({
      ok: false,
      code: "INVALID_INPUT",
      message: runMessages.duplicateRef("f_first"),
    });
    expect(all(db, "runs")).toEqual([]);
  });

  it("plans a planned page again in place, replacing its field rows (U3 BR-ENT-5)", async () => {
    seed();
    const first = await plan();
    const runId = first.data.runId;
    now = new Date("2026-12-16T12:05:00Z");
    const again = await plan({ runId, fields: PAGE.slice(0, 2) });
    expect(again.data).toMatchObject({ runId, pageIndex: 0 });
    expect(all(db, "run_fields").map((f) => f.ref)).toEqual([
      "f_first",
      "f_email",
    ]);
    expect(pageRow(runId)).toMatchObject({
      field_count: 2,
      planned_at: "2026-12-16T12:05:00Z",
    });
    expect(runRow(runId)?.last_activity_at).toBe("2026-12-16T12:05:00Z");
    expect(keptPageOf(runId)?.page.plan).toHaveLength(2);
  });

  it("starts the next page only after close_run next_page, and keeps the run's mode", async () => {
    seed();
    const runId = (await plan()).data.runId;
    await filled(runId);
    expect(await plan({ runId })).toEqual({
      ok: false,
      code: "RUN_STATE_INVALID",
      message: runMessages.planBusy,
    });
    await verified(runId);
    expect(
      (await call("close_run", { runId, reason: "next_page" })).data,
    ).toEqual({ closed: true, runClosed: false });
    expect(await plan({ runId, mode: "fill_sheet" })).toMatchObject({
      code: "RUN_STATE_INVALID",
      message: runMessages.modeFixed,
    });
    const next = await plan({ runId, mode: "browser" });
    expect(next.data.pageIndex).toBe(1);
    expect(pageRow(runId, 0)).toMatchObject({
      state: "closed",
      close_reason: "next_page",
    });
    expect(keptPageOf(runId)?.pageIndex).toBe(1);
  });

  it("reads the profile, answers and rules fresh: a change another session made is planned (Q2 A)", async () => {
    seed({}, false);
    const runId = (await plan()).data.runId;
    expect(keptPageOf(runId)?.page.plan[2]?.action).toBe("ask_claude");
    const ts = toTimestamp(now);
    insert(db, "rules", {
      id: newId("rule"),
      control_fingerprint: controlFingerprint(SCHOOL),
      label: SCHOOL.label,
      field_type: SCHOOL.type,
      steps: SCHOOL_STEPS.map((s) => ({ ...s })),
      enabled: 1,
      failures: 0,
      created_at: ts,
      disabled_at: null,
    });
    const again = await plan({ runId });
    expect(again.data.plan[2].action).toBe("rule");
  });
});

// ---------- record_fill_result ----------

describe("record_fill_result phase filled (business-logic-model.md 3.2)", () => {
  it("records the page, returns alreadyFilled and keeps the values", async () => {
    seed();
    const runId = (await plan()).data.runId;
    const out = await filled(runId);
    expect(out).toEqual({
      ok: true,
      data: { state: "filled", alreadyFilled: ["f_first"] },
    });
    expect(pageRow(runId)).toMatchObject({
      state: "filled",
      filled_at: "2026-12-16T12:00:00Z",
    });
    const k = keptPageOf(runId);
    expect(k?.originals).toEqual(ORIGINALS);
    expect([...(k?.fill?.approved.keys() ?? [])]).toEqual(
      APPROVED.map((a) => a.ref),
    );
    const line = lines
      .map((l) => JSON.parse(l) as Record<string, unknown>)
      .find((l) => l.event === "fill_recorded");
    expect(line?.counts).toEqual({
      originals: 8,
      approved: 4,
      not_typed: 0,
      already_filled: 1,
      immigration_proposed: 1,
      immigration_changed_by_student: 0,
    });
  });

  it("refuses a missing decision, a ref outside the plan or a skip ref, and changes nothing", async () => {
    seed();
    const runId = (await plan()).data.runId;
    const before = snapshot();
    const cases = [
      await filled(runId, { approvedValues: APPROVED.slice(1) }),
      await filled(runId, { originalValues: [{ ref: "nope", value: "" }] }),
      await filled(runId, {
        originalValues: [{ ref: "f_school2", value: "" }],
      }),
    ];
    for (const c of cases) expect(c.code).toBe("INVALID_INPUT");
    expect(cases[0]?.message).toContain('ref "f_visa"');
    expect(snapshot()).toBe(before);
    expect(keptPageOf(runId)?.originals).toBeNull();
  });

  it("accepts a page where every planned field is left untyped", async () => {
    seed();
    const runId = (await plan()).data.runId;
    const out = await filled(runId, {
      originalValues: [],
      approvedValues: [],
      notTyped: TYPED.map((ref) => ({ ref, reason: "student_skipped" })),
    });
    expect(out.data).toEqual({ state: "filled", alreadyFilled: [] });
  });

  it("refuses a second phase filled and a fill-sheet run", async () => {
    seed();
    const runId = (await plan()).data.runId;
    await filled(runId);
    expect(await filled(runId)).toMatchObject({
      code: "RUN_STATE_INVALID",
      message: runMessages.filledTwice,
    });
    const sheet = (await plan({ mode: "fill_sheet" })).data.runId;
    expect(await filled(sheet)).toMatchObject({
      code: "RUN_STATE_INVALID",
      message: runMessages.fillSheet,
    });
  });
});

describe("record_fill_result phase verified (business-logic-model.md 3.3)", () => {
  it("writes each outcome and decision, and returns the review list", async () => {
    seed();
    const runId = (await plan()).data.runId;
    await filled(runId);
    const out = await verified(runId);
    expect(out.data.state).toBe("verified");
    expect(out.data.review).toMatchObject({
      groups: {
        profile: { labels: ["First name", "Email *", "Gender"], total: 3 },
        rule: { labels: ["School"], total: 1 },
        claude: ["Middle name"],
        approvedByYou: ["Will you require visa sponsorship?"],
        answers: ["Why do you want to work here?"],
        uploads: ["Resume/CV"],
        flagged: [{ label: "School", reason: REASON_TEXT.no_entry }],
        skipped: [],
      },
      alreadyFilled: 1,
      disabledRules: [],
      teachOffer: [],
      ready: false,
    });
    const rows = new Map(all(db, "run_fields").map((f) => [f.ref, f]));
    expect(rows.get("f_school")).toMatchObject({
      outcome: "ok",
      decided_by: "rule",
    });
    expect(rows.get("f_school2")).toMatchObject({
      outcome: "flagged",
      decided_by: "none",
    });
    expect(rows.get("f_middle")).toMatchObject({
      outcome: "ok",
      decided_by: "claude",
    });
    expect(pageRow(runId)?.state).toBe("verified");
  });

  it("turns off a rule whose read-back failed, in the same call (BR-RB-5, BR-RFL-1)", async () => {
    const ruleId = seed();
    const runId = (await plan()).data.runId;
    await filled(runId);
    const out = await verified(
      runId,
      goodReads({ f_school: "Ithaca College" }),
    );
    expect(out.data.review.disabledRules).toEqual([ruleId]);
    expect(out.data.review.groups.flagged).toContainEqual({
      label: "School",
      reason: OUTCOME_TEXT.ruleOff,
    });
    expect(out.data.review.teachOffer).toEqual(["School"]);
    const rule = all(db, "rules").find((r) => r.id === ruleId);
    expect(rule).toMatchObject({ enabled: 0, failures: 1 });
  });

  it("does not report a rule the student skipped", async () => {
    const ruleId = seed();
    const runId = (await plan()).data.runId;
    await filled(runId, {
      originalValues: ORIGINALS.filter((o) => o.ref !== "f_school"),
      notTyped: [{ ref: "f_school", reason: "student_skipped" }],
    });
    const out = await verified(runId, goodReads({ f_school: null }));
    expect(out.data.review.groups.skipped).toEqual(["School"]);
    expect(all(db, "rules").find((r) => r.id === ruleId)?.enabled).toBe(1);
  });

  it("refuses a read-back ref outside the plan, verified before filled, and verified twice", async () => {
    seed();
    const runId = (await plan()).data.runId;
    expect(await verified(runId)).toMatchObject({
      code: "RUN_STATE_INVALID",
      message: runMessages.notFilled,
    });
    await filled(runId);
    expect(
      await verified(runId, [{ ref: "zz", value: "x", decidedBy: "claude" }]),
    ).toEqual({
      ok: false,
      code: "INVALID_INPUT",
      message: runMessages.readBackRef("zz"),
    });
    await verified(runId);
    expect(await verified(runId)).toMatchObject({
      message: runMessages.verifiedTwice,
    });
  });
});

// ---------- undo_page and close_run ----------

describe("undo_page (U1 BR-RUN-4, BR-RUN-5)", () => {
  it("returns exactly the originals once, clears the outcomes and returns the page to planned", async () => {
    seed();
    const runId = (await plan()).data.runId;
    await filled(runId);
    await verified(runId);
    const out = await call("undo_page", { runId });
    expect(out).toEqual({
      ok: true,
      data: { restore: ORIGINALS, state: "planned" },
    });
    expect(pageRow(runId)).toMatchObject({
      state: "planned",
      filled_at: null,
      verified_at: null,
    });
    expect(all(db, "run_fields").every((f) => f.outcome === null)).toBe(true);
    expect(keptPageOf(runId)).toMatchObject({ originals: null, fill: null });
    expect(await call("undo_page", { runId })).toMatchObject({
      code: "RUN_STATE_INVALID",
      message: runMessages.nothingToUndo,
    });
  });

  it("cannot undo an earlier page, nor in fill-sheet mode", async () => {
    seed();
    const runId = (await plan()).data.runId;
    await filled(runId);
    await verified(runId);
    await call("close_run", { runId, reason: "next_page" });
    expect(await call("undo_page", { runId })).toMatchObject({
      code: "RUN_STATE_INVALID",
      message: runMessages.earlierPage,
    });
    const sheet = (await plan({ mode: "fill_sheet" })).data.runId;
    expect(await call("undo_page", { runId: sheet })).toMatchObject({
      message: runMessages.fillSheet,
    });
  });
});

describe("close_run (business-logic-model.md 3.4)", () => {
  it("closes a verified page with done, closes the run and forgets the page", async () => {
    seed();
    const runId = (await plan()).data.runId;
    await filled(runId);
    expect(await call("close_run", { runId, reason: "done" })).toMatchObject({
      code: "RUN_STATE_INVALID",
      message: runMessages.notVerified,
    });
    await verified(runId);
    expect(await call("close_run", { runId, reason: "done" })).toEqual({
      ok: true,
      data: { closed: true, runClosed: true },
    });
    expect(runRow(runId)).toMatchObject({ close_reason: "done" });
    expect(pageRow(runId)).toMatchObject({
      state: "closed",
      close_reason: "done",
    });
    expect(keptPageOf(runId)).toBeUndefined();
    expect(await call("undo_page", { runId })).toMatchObject({
      code: "RUN_STATE_INVALID",
      message: runMessages.closed,
    });
  });

  it("abandons a run from any open state, also between pages", async () => {
    seed();
    const a = (await plan()).data.runId;
    expect(
      (await call("close_run", { runId: a, reason: "abandoned" })).ok,
    ).toBe(true);
    expect(pageRow(a)).toMatchObject({ close_reason: "abandoned" });
    const b = (await plan()).data.runId;
    await filled(b);
    await verified(b);
    await call("close_run", { runId: b, reason: "next_page" });
    expect(
      await call("close_run", { runId: b, reason: "next_page" }),
    ).toMatchObject({ message: runMessages.pageClosed });
    expect(
      (await call("close_run", { runId: b, reason: "abandoned" })).ok,
    ).toBe(true);
    expect(runRow(b)).toMatchObject({ close_reason: "abandoned" });
  });

  it("closes a fill-sheet page from planned and marks its fields not_checked or flagged (US-9.4)", async () => {
    seed();
    const runId = (await plan({ mode: "fill_sheet" })).data.runId;
    expect((await call("close_run", { runId, reason: "done" })).ok).toBe(true);
    const rows = new Map(all(db, "run_fields").map((f) => [f.ref, f]));
    expect(rows.get("f_email")).toMatchObject({
      outcome: "not_checked",
      decided_by: "profile",
    });
    expect(rows.get("f_middle")).toMatchObject({
      outcome: "flagged",
      decided_by: "none",
    });
  });

  it("answers NOT_FOUND for an unknown run", async () => {
    expect(
      await call("close_run", {
        runId: "run_00000000-0000-4000-8000-000000000000",
        reason: "done",
      }),
    ).toEqual({ ok: false, code: "NOT_FOUND", message: runMessages.notFound });
  });
});

// ---------- Ownership (BR-OWN, U1 BR-RUN-10 to BR-RUN-14) ----------

describe("run ownership (BR-OWN-1)", () => {
  const other = { instance: newId("server"), pid: 4_000_000 };

  it("refuses every run call from another live session and changes nothing", async () => {
    seed();
    const runId = (await plan()).data.runId;
    await filled(runId);
    const before = snapshot();
    const them = layerAs(other, () => true);
    for (const out of [
      await plan({ runId }, them),
      await filled(runId, {}, them),
      await verified(runId, goodReads(), them),
      await call("undo_page", { runId }, them),
      await call("close_run", { runId, reason: "abandoned" }, them),
    ])
      expect(out).toEqual({
        ok: false,
        code: "RUN_STATE_INVALID",
        message: runMessages.liveOther,
      });
    expect(snapshot()).toBe(before);
    expect(keptPageOf(runId)?.originals).toEqual(ORIGINALS);
  });

  it("closes the run of an ended session, then refuses (BR-RUN-11)", async () => {
    seed();
    const runId = (await plan()).data.runId;
    const out = await call(
      "undo_page",
      { runId },
      layerAs(other, () => false),
    );
    expect(out).toMatchObject({ message: runMessages.ended });
    expect(runRow(runId)).toMatchObject({ close_reason: "session_ended" });
  });

  it("closes a run inactive for more than 24 hours as inactive", async () => {
    seed();
    const runId = (await plan()).data.runId;
    now = new Date("2026-12-17T12:00:01Z");
    const out = await call(
      "undo_page",
      { runId },
      layerAs(other, () => true),
    );
    expect(out).toMatchObject({ message: runMessages.ended });
    expect(runRow(runId)).toMatchObject({ close_reason: "inactive" });
  });

  it("forgets the kept page of a run deleted or closed elsewhere (BR-RUN-14)", async () => {
    seed();
    const runId = (await plan()).data.runId;
    await filled(runId);
    db.raw.exec(
      `UPDATE runs SET closed_at = '2026-12-16T12:00:00Z', close_reason = 'inactive'`,
    );
    expect(await call("undo_page", { runId })).toMatchObject({
      message: runMessages.closed,
    });
    expect(keptPageOf(runId)).toBeUndefined();
  });
});

// ---------- Kept store, transactions and sizes ----------

describe("the kept store is cleared (U3-SCALE-3, BR-MEM-2)", () => {
  it("by delete_my_data and by the shutdown hook", async () => {
    seed();
    const runId = (await plan()).data.runId;
    await filled(runId);
    expect(keptRunCount()).toBe(1);
    expect((await call("delete_my_data", { confirm: true })).ok).toBe(true);
    expect(keptRunCount()).toBe(0);
    seed();
    await plan();
    clearKeptOriginals();
    expect(keptRunCount()).toBe(0);
  });
});

describe("one transaction per call: a failed write changes nothing (U3-REL-1)", () => {
  const trigger = (table: string, when: "INSERT" | "UPDATE") =>
    db.raw.exec(
      `CREATE TEMP TRIGGER fail_${table}_${when} BEFORE ${when} ON ${table} BEGIN SELECT RAISE(ABORT, 'test'); END`,
    );

  it("plan_fill", async () => {
    seed();
    trigger("run_fields", "INSERT");
    expect(await plan()).toMatchObject({ code: "INTERNAL_ERROR" });
    expect(all(db, "runs")).toEqual([]);
    expect(keptRunCount()).toBe(0);
  });

  it.each([
    ["filled", "run_pages"],
    ["verified", "run_fields"],
    ["undo", "run_pages"],
    ["close", "runs"],
  ] as const)("%s", async (step, table) => {
    seed();
    const runId = (await plan()).data.runId;
    if (step !== "filled") await filled(runId);
    if (step === "undo" || step === "close") await verified(runId);
    const before = snapshot();
    const kept = JSON.stringify(keptPageOf(runId)?.originals);
    trigger(table, "UPDATE");
    const out =
      step === "filled"
        ? await filled(runId)
        : step === "verified"
          ? await verified(runId)
          : step === "undo"
            ? await call("undo_page", { runId })
            : await call("close_run", { runId, reason: "done" });
    expect(out).toMatchObject({ code: "INTERNAL_ERROR" });
    expect(snapshot()).toBe(before);
    expect(JSON.stringify(keptPageOf(runId)?.originals)).toBe(kept);
  });
});

describe("result sizes (U3-SCALE-2)", () => {
  it("stays under 1 MB for a page at every bound, and 100 KB for a 30-field page", async () => {
    seed();
    const big: Field[] = Array.from({ length: 200 }, (_, i) => ({
      ref: `${String(i).padStart(3, "0")}${"r".repeat(125)}`,
      label: `Question ${i} ${"x".repeat(280)}`,
      section: "s".repeat(200),
      type: "text",
    }));
    const p = await call("plan_fill", { pageUrl: URL_1, fields: big });
    expect(JSON.stringify(p).length).toBeLessThan(1_000_000);
    const runId = p.data.runId;
    await call("record_fill_result", {
      runId,
      phase: "filled",
      originalValues: [],
      notTyped: big.map((f) => ({ ref: f.ref, reason: "claude_undecided" })),
    });
    const v = await call("record_fill_result", {
      runId,
      phase: "verified",
      readBacks: big.map((f) => ({
        ref: f.ref,
        value: null,
        decidedBy: "none",
      })),
    });
    expect(v.ok).toBe(true);
    expect(JSON.stringify(v).length).toBeLessThan(1_000_000);
    const small = await call("plan_fill", {
      pageUrl: URL_1,
      fields: big.slice(0, 30),
    });
    expect(JSON.stringify(small).length).toBeLessThan(100_000);
  });
});

// ---------- Properties ----------

type Model = {
  runId?: string;
  runOpen: boolean;
  mode: "browser" | "fill_sheet";
  page: "planned" | "filled" | "verified" | "between" | null;
  originals?: string;
};
type Real = { layer: ToolLayer };
const SMALL: Field[] = [
  { ref: "a", label: "Email", type: "text" },
  { ref: "b", label: "Middle name", type: "text" },
];

class Plan implements fc.AsyncCommand<Model, Real> {
  constructor(
    readonly continueRun: boolean,
    readonly mode: "browser" | "fill_sheet",
  ) {}
  check = () => true;
  async run(m: Model, r: Real) {
    const cont = this.continueRun && m.runId !== undefined;
    const out = await call(
      "plan_fill",
      {
        pageUrl: URL_1,
        fields: SMALL,
        ...(cont ? { runId: m.runId } : { mode: this.mode }),
      },
      r.layer,
    );
    if (!cont) {
      expect(out.ok).toBe(true);
      Object.assign(m, {
        runId: out.data.runId,
        runOpen: true,
        mode: this.mode,
        page: "planned",
        originals: undefined,
      });
      return;
    }
    if (m.runOpen && (m.page === "planned" || m.page === "between")) {
      expect(out.ok).toBe(true);
      m.page = "planned";
      m.originals = undefined;
    } else expect(out.code).toBe("RUN_STATE_INVALID");
  }
  toString = () => `plan(${this.continueRun}, ${this.mode})`;
}

class Filled implements fc.AsyncCommand<Model, Real> {
  constructor(readonly tag: string) {}
  check = (m: Readonly<Model>) => m.runId !== undefined;
  async run(m: Model, r: Real) {
    const out = await call(
      "record_fill_result",
      {
        runId: m.runId,
        phase: "filled",
        originalValues: [{ ref: "a", value: this.tag }],
        approvedValues: [{ ref: "b", value: "M", decidedBy: "claude" }],
      },
      r.layer,
    );
    if (m.runOpen && m.mode === "browser" && m.page === "planned") {
      expect(out.ok).toBe(true);
      m.page = "filled";
      m.originals = this.tag;
    } else expect(out.code).toBe("RUN_STATE_INVALID");
  }
  toString = () => `filled(${this.tag})`;
}

class Verified implements fc.AsyncCommand<Model, Real> {
  check = (m: Readonly<Model>) => m.runId !== undefined;
  async run(m: Model, r: Real) {
    const out = await call(
      "record_fill_result",
      {
        runId: m.runId,
        phase: "verified",
        readBacks: [{ ref: "a", value: "x", decidedBy: "profile" }],
      },
      r.layer,
    );
    if (m.runOpen && m.mode === "browser" && m.page === "filled") {
      expect(out.ok).toBe(true);
      m.page = "verified";
    } else expect(out.code).toBe("RUN_STATE_INVALID");
  }
  toString = () => "verified";
}

class Undo implements fc.AsyncCommand<Model, Real> {
  check = (m: Readonly<Model>) => m.runId !== undefined;
  async run(m: Model, r: Real) {
    const out = await call("undo_page", { runId: m.runId }, r.layer);
    if (
      m.runOpen &&
      m.mode === "browser" &&
      (m.page === "filled" || m.page === "verified")
    ) {
      expect(out.data).toEqual({
        restore: [{ ref: "a", value: m.originals }],
        state: "planned",
      });
      m.page = "planned";
      m.originals = undefined;
      expect(keptPageOf(m.runId as string)?.originals).toBeNull();
    } else expect(out.code).toBe("RUN_STATE_INVALID");
  }
  toString = () => "undo";
}

class Close implements fc.AsyncCommand<Model, Real> {
  constructor(readonly reason: "next_page" | "done" | "abandoned") {}
  check = (m: Readonly<Model>) => m.runId !== undefined;
  async run(m: Model, r: Real) {
    const out = await call(
      "close_run",
      { runId: m.runId, reason: this.reason },
      r.layer,
    );
    const ready = m.mode === "browser" ? "verified" : "planned";
    const allowed =
      m.runOpen &&
      (this.reason === "abandoned" ? m.page !== null : m.page === ready);
    if (!allowed) {
      expect(out.code).toBe("RUN_STATE_INVALID");
      return;
    }
    expect(out.data).toEqual({
      closed: true,
      runClosed: this.reason !== "next_page",
    });
    expect(keptPageOf(m.runId as string)).toBeUndefined();
    m.originals = undefined;
    if (this.reason === "next_page") m.page = "between";
    else m.runOpen = false;
  }
  toString = () => `close(${this.reason})`;
}

describe("properties (U3 business-rules.md 17)", () => {
  it(
    "P-U3-8: any sequence of the four tools follows the state table; undo returns the last originals once; kept values are gone after undo and close",
    async () => {
      const commands = [
        fc
          .tuple(fc.boolean(), fc.constantFrom("browser", "fill_sheet"))
          .map(([c, mode]) => new Plan(c, mode as "browser" | "fill_sheet")),
        fc.stringMatching(/^[a-z]{1,6}$/).map((t) => new Filled(t)),
        fc.constant(new Verified()),
        fc.constant(new Undo()),
        fc
          .constantFrom("next_page", "done", "abandoned")
          .map((r) => new Close(r as "next_page" | "done" | "abandoned")),
      ];
      await checkAsync(
        fc.asyncProperty(
          fc.commands(commands, { maxCommands: 25 }),
          async (cmds) => {
            fresh();
            seed();
            await fc.asyncModelRun(
              () => ({
                model: { runOpen: false, mode: "browser", page: null } as Model,
                real: { layer },
              }),
              cmds,
            );
          },
        ),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  it("P-U3-9: no generated value appears in a log line or a run row", async () => {
    const secretArb = fc
      .stringMatching(/^[A-Za-z]{10,16}$/)
      .map((s) => `zq${s}`);
    await checkAsync(
      fc.asyncProperty(
        fc.uniqueArray(secretArb, { minLength: 5, maxLength: 5 }),
        async (secrets) => {
          const [email, school, original, approved, shown] = secrets as [
            string,
            string,
            string,
            string,
            string,
          ];
          fresh();
          seed({ email, school });
          const runId = (await plan()).data.runId;
          await filled(runId, {
            originalValues: ORIGINALS.map((o) => ({ ...o, value: original })),
            approvedValues: APPROVED.map((a) => ({ ...a, value: approved })),
          });
          await verified(
            runId,
            TYPED.map((ref) => ({ ref, value: shown, decidedBy: "claude" })),
          );
          await call("undo_page", { runId });
          await call("close_run", { runId, reason: "abandoned" });
          const stored = JSON.stringify(
            ["runs", "run_pages", "run_fields"].map((t) =>
              all(db, t as "runs"),
            ),
          );
          for (const secret of [email, school, original, approved, shown]) {
            expect(lines.join("\n")).not.toContain(secret);
            expect(stored).not.toContain(secret);
          }
        },
      ),
    );
  });
});
