// Fill runs (C5, U3): each run tool's one transaction, the ownership guard, the re-plan transition
// and the kept-page store. Everything planning depends on is read fresh inside the transaction
// (NFR Design Q2 A), and memory changes only after the commit (U3-REL-1). Kept values are never
// logged, stored or returned, except undo's originals (BR-MEM, extended).
// Sources: U1 business-rules.md BR-RUN, BR-MEM; business-logic-model.md 5.1 (guardRun);
// U3 business-logic-model.md 3; nfr-design-patterns.md 2 and 3.
import type {
  ApprovedValue,
  CloseRunResult,
  Field,
  NotTyped,
  OriginalValue,
  PlanFillResult,
  PlanMode,
  ReadBack,
  RecordFillResult,
  Result,
  Rule,
  RunCloseReason,
  UndoPageResult,
} from "../types.js";
import {
  all,
  clearFieldResults,
  closeRuns,
  deletePageFields,
  enabledRulesFor,
  getBy,
  insert,
  lastPage,
  pageCount,
  setFieldResult,
  updateBy,
  updatePage,
  withWrite,
  type Db,
} from "../db.js";
import { controlFingerprint, pageFingerprint } from "../core/fingerprint.js";
import { planPage, type SavedAnswers } from "../core/plan.js";
import { flatten } from "../core/profile.js";
import {
  alreadyFilled,
  checkFilled,
  keptValues,
  outcomes,
  reviewList,
  ruleChecks,
  sheetOutcomes,
  type FieldResult,
  type KeptFill,
  type KeptPlan,
} from "../core/review.js";
import { ownerStatus, type ServerSelf } from "../core/runOwner.js";
import { newId, toTimestamp, type Row } from "../core/schema.js";
import { noteReadBack } from "./rules.js";

// ---------- Messages (they name places, never values: BR-PRV-3) ----------

export const runMessages = {
  notFound: "No fill run has that ID.",
  closed: "This fill run is closed. Start a new fill with plan_fill.",
  liveOther:
    "This run belongs to another open Claude Code session; continue it there.",
  ended:
    "This fill ended with its Claude Code session, so its changes cannot be undone here. Start a new fill.",
  fillSheet: "Not available in fill-sheet mode: the student typed the values.",
  modeFixed:
    "The fill mode is fixed for the whole run; plan this page in the run's own mode or start a new fill.",
  planBusy:
    "This page has recorded values. Undo it or close it with close_run before planning again.",
  filledTwice:
    "Phase filled was already sent for this page. Undo the page or send phase verified.",
  notFilled: "Send phase filled, before typing, before phase verified.",
  verifiedTwice:
    "This page is already verified. Undo it to fill it again, or close it.",
  nothingToUndo: "Nothing to undo: no values were recorded on this page.",
  earlierPage:
    "Earlier pages cannot be undone: the student has moved on, and the site may already have saved them.",
  notVerified:
    "Read the page back (phase verified) before closing it, or close the run as abandoned.",
  sheetNotPlanned: "This fill-sheet page is not open.",
  pageClosed:
    "This page is already closed. Plan the next page, or close the run as abandoned.",
  notKept:
    "This page's plan is no longer kept in this session. Close the run as abandoned and start a new fill.",
  duplicateRef: (ref: string) =>
    `fields: ref "${ref}" is listed twice; every control needs its own ref.`,
  readBackRef: (ref: string) =>
    `readBacks: ref "${ref}" is not a field of this page's plan.`,
} as const;

function fail(
  code: "NOT_FOUND" | "RUN_STATE_INVALID" | "INVALID_INPUT",
  message: string,
): Result<never> {
  return { ok: false, code, message };
}

// ---------- The kept-page store (nfr-design-patterns.md 3) ----------

/** One open run's current page in this process: the plan, and what phase `filled` sent. */
export type KeptPage = {
  pageIndex: number;
  page: KeptPlan;
  originals: OriginalValue[] | null;
  fill: KeptFill | null;
};

const kept = new Map<string, KeptPage>();

/** BR-MEM-2: shutdown and `delete_my_data` discard every kept page of this process. */
export function clearKeptOriginals(): void {
  kept.clear();
}

/** For tests (U3-SCALE-3): the kept page of a run, if any. Never returned by a tool. */
export function keptPageOf(runId: string): KeptPage | undefined {
  return kept.get(runId);
}

/** For tests: the number of runs with a kept page. */
export function keptRunCount(): number {
  return kept.size;
}

// ---------- Ownership (U1 business-logic-model.md 5.1, BR-OWN-1) ----------

export type RunContext = {
  db: Db;
  now: Date;
  self: ServerSelf;
  processExists: (pid: number) => boolean;
};

type Guarded =
  | { ok: true; run: Row<"runs"> }
  | { ok: false; result: Result<never>; forget: boolean };

/**
 * guardRun: a missing or closed run is refused and its kept page forgotten (BR-RUN-14); a run of
 * another live session is refused unchanged; a run whose owner ended or went inactive is closed as
 * at startup, then refused (BR-RUN-11). Runs inside the caller's withWrite.
 */
function guard(ctx: RunContext, runId: string): Guarded {
  const run = getBy(ctx.db, "runs", "id", runId);
  if (run === undefined)
    return {
      ok: false,
      result: fail("NOT_FOUND", runMessages.notFound),
      forget: true,
    };
  if (run.closed_at !== null)
    return {
      ok: false,
      result: fail("RUN_STATE_INVALID", runMessages.closed),
      forget: true,
    };
  const status = ownerStatus(
    {
      ownerInstance: run.owner_instance,
      ownerPid: run.owner_pid,
      lastActivityAt: run.last_activity_at,
    },
    ctx.self,
    ctx.now,
    ctx.processExists,
  );
  if (status === "OWN") return { ok: true, run };
  if (status === "LIVE_OTHER")
    return {
      ok: false,
      result: fail("RUN_STATE_INVALID", runMessages.liveOther),
      forget: false,
    };
  closeRuns(
    ctx.db,
    [run.id],
    status === "ENDED" ? "session_ended" : "inactive",
    toTimestamp(ctx.now),
  );
  return {
    ok: false,
    result: fail("RUN_STATE_INVALID", runMessages.ended),
    forget: false,
  };
}

/** BR-RUN-13: the accepted call's activity, in the same transaction as its state change. */
function touch(ctx: RunContext, run: Row<"runs">): void {
  updateBy(ctx.db, "runs", "id", {
    ...run,
    last_activity_at: toTimestamp(ctx.now),
  });
}

/**
 * Runs one tool's work in one withWrite. A refusal that found a gone run forgets its kept page;
 * `after` changes memory only once the transaction has committed.
 */
function runCall<T>(
  ctx: RunContext,
  runId: string | undefined,
  work: (run: Row<"runs"> | null) => { result: Result<T>; after?: () => void },
): Result<T> {
  let forget = false;
  const done = withWrite(ctx.db, () => {
    if (runId === undefined) return work(null);
    const g = guard(ctx, runId);
    if (!g.ok) {
      forget = g.forget;
      return { result: g.result as Result<T> };
    }
    return work(g.run);
  });
  if (forget && runId !== undefined) kept.delete(runId);
  done.after?.();
  return done.result;
}

/** The kept page of the run's current page, or null when this process does not hold it. */
function keptFor(runId: string, page: Row<"run_pages">): KeptPage | null {
  const k = kept.get(runId);
  return k !== undefined && k.pageIndex === page.page_index ? k : null;
}

// ---------- Reads for planning (fresh in the transaction, Q2 A) ----------

function confirmedProfile(db: Db) {
  return flatten(
    all(db, "profile_records").map((r) => ({
      section: r.section,
      fields: r.fields,
      confirmed: r.confirmed === 1,
    })),
  );
}

function savedAnswers(db: Db): SavedAnswers {
  return Object.fromEntries(
    all(db, "sensitive_answers").map((r) => [r.category, r.answer]),
  );
}

function rulesFor(db: Db, fields: readonly Field[]): Map<string, Rule> {
  const fingerprints = [...new Set(fields.map(controlFingerprint))];
  return new Map(
    enabledRulesFor(db, fingerprints).map((r) => [
      r.control_fingerprint,
      {
        id: r.id,
        controlFingerprint: r.control_fingerprint,
        label: r.label,
        fieldType: r.field_type,
        steps: r.steps,
        enabled: r.enabled === 1,
      },
    ]),
  );
}

// ---------- plan_fill (business-logic-model.md 3.1) ----------

export type PlanInput = {
  runId?: string | undefined;
  pageUrl: string;
  fields: Field[];
  mode?: PlanMode | undefined;
};

export function planFill(
  ctx: RunContext,
  input: PlanInput,
): Result<PlanFillResult & { counts: Record<string, number> }> {
  const refs = new Set<string>();
  for (const f of input.fields) {
    if (refs.has(f.ref))
      return fail("INVALID_INPUT", runMessages.duplicateRef(f.ref));
    refs.add(f.ref);
  }
  const fingerprint = pageFingerprint(input.pageUrl, input.fields);
  const host = new URL(input.pageUrl).host.toLowerCase();
  const ts = toTimestamp(ctx.now);
  return runCall(ctx, input.runId, (found) => {
    let run: Row<"runs">;
    let pageIndex: number;
    let replan = false;
    if (found === null) {
      run = {
        id: newId("run"),
        mode: input.mode ?? "browser",
        owner_pid: ctx.self.pid,
        owner_instance: ctx.self.instance,
        started_at: ts,
        last_activity_at: ts,
        closed_at: null,
        close_reason: null,
      };
      insert(ctx.db, "runs", run);
      pageIndex = 0;
    } else {
      run = found;
      if (input.mode !== undefined && input.mode !== run.mode)
        return { result: fail("RUN_STATE_INVALID", runMessages.modeFixed) };
      const last = lastPage(ctx.db, run.id);
      if (last === undefined) pageIndex = 0;
      else if (last.state === "planned") {
        pageIndex = last.page_index;
        replan = true;
      } else if (last.state === "closed") pageIndex = last.page_index + 1;
      else return { result: fail("RUN_STATE_INVALID", runMessages.planBusy) };
      touch(ctx, run);
    }
    const p = planPage(
      input.fields,
      confirmedProfile(ctx.db),
      savedAnswers(ctx.db),
      rulesFor(ctx.db, input.fields),
    );
    const page: Row<"run_pages"> = {
      run_id: run.id,
      page_index: pageIndex,
      page_fingerprint: fingerprint,
      url_host: host,
      state: "planned",
      field_count: input.fields.length,
      planned_at: ts,
      filled_at: null,
      verified_at: null,
      closed_at: null,
      close_reason: null,
    };
    if (replan) {
      deletePageFields(ctx.db, run.id, pageIndex);
      updatePage(ctx.db, page);
    } else insert(ctx.db, "run_pages", page);
    input.fields.forEach((f, i) => {
      const action = p.plan[i];
      if (action === undefined) return;
      insert(ctx.db, "run_fields", {
        run_id: run.id,
        page_index: pageIndex,
        ref: f.ref,
        label: f.label,
        action: action.action,
        rule_id: action.action === "rule" ? action.ruleId : null,
        decided_by: null,
        outcome: null,
      });
    });
    const counts: Record<string, number> = {
      sections_to_add: p.sectionsToAdd.reduce((n, s) => n + s.count, 0),
    };
    for (const a of p.plan) counts[a.action] = (counts[a.action] ?? 0) + 1;
    const runId = run.id;
    return {
      result: {
        ok: true,
        data: {
          runId,
          pageIndex,
          pageFingerprint: fingerprint,
          plan: p.plan,
          sectionsToAdd: p.sectionsToAdd,
          counts,
        },
      },
      after: () =>
        kept.set(runId, {
          pageIndex,
          page: {
            fields: input.fields,
            plan: p.plan,
            expected: p.expected,
            reasons: p.reasons,
          },
          originals: null,
          fill: null,
        }),
    };
  });
}

// ---------- record_fill_result (business-logic-model.md 3.2 and 3.3) ----------

export type FilledInput = {
  runId: string;
  originalValues: OriginalValue[];
  approvedValues?: ApprovedValue[] | undefined;
  notTyped?: NotTyped[] | undefined;
};

/** The page a run call works on: the run's current page, in browser mode, held by this process. */
function currentBrowserPage(
  ctx: RunContext,
  run: Row<"runs">,
): { ok: true; page: Row<"run_pages"> } | { ok: false; result: Result<never> } {
  if (run.mode === "fill_sheet")
    return {
      ok: false,
      result: fail("RUN_STATE_INVALID", runMessages.fillSheet),
    };
  const page = lastPage(ctx.db, run.id);
  if (page === undefined || page.state === "closed")
    return {
      ok: false,
      result: fail("RUN_STATE_INVALID", runMessages.pageClosed),
    };
  return { ok: true, page };
}

export function recordFilled(
  ctx: RunContext,
  input: FilledInput,
): Result<
  Extract<RecordFillResult, { state: "filled" }> & {
    counts: Record<string, number>;
  }
> {
  const approved = input.approvedValues ?? [];
  const notTyped = input.notTyped ?? [];
  return runCall(ctx, input.runId, (found) => {
    const run = found as Row<"runs">;
    const current = currentBrowserPage(ctx, run);
    if (!current.ok) return { result: current.result };
    const page = current.page;
    if (page.state !== "planned")
      return {
        result: fail("RUN_STATE_INVALID", runMessages.filledTwice),
      };
    const k = keptFor(run.id, page);
    if (k === null)
      return { result: fail("RUN_STATE_INVALID", runMessages.notKept) };
    const checked = checkFilled(
      k.page,
      input.originalValues,
      approved,
      notTyped,
    );
    if (!checked.ok) return { result: checked };
    const approvedMap = new Map(approved.map((a) => [a.ref, a]));
    const already = alreadyFilled(
      input.originalValues,
      keptValues(k.page, approvedMap),
    );
    updatePage(ctx.db, {
      ...page,
      state: "filled",
      filled_at: toTimestamp(ctx.now),
    });
    touch(ctx, run);
    const immigration = new Set(
      k.page.plan.filter((a) => a.action === "immigration").map((a) => a.ref),
    );
    const counts = {
      originals: input.originalValues.length,
      approved: approved.length,
      not_typed: notTyped.length,
      already_filled: already.length,
      immigration_proposed: approved.filter((a) => immigration.has(a.ref))
        .length,
      immigration_changed_by_student: approved.filter(
        (a) => immigration.has(a.ref) && a.changedByStudent === true,
      ).length,
    };
    return {
      result: {
        ok: true,
        data: { state: "filled", alreadyFilled: already, counts },
      },
      after: () => {
        k.originals = input.originalValues;
        k.fill = {
          approved: approvedMap,
          notTyped: new Map(notTyped.map((n) => [n.ref, n.reason])),
          alreadyFilled: already,
        };
      },
    };
  });
}

export function recordVerified(
  ctx: RunContext,
  input: { runId: string; readBacks: ReadBack[] },
): Result<
  Extract<RecordFillResult, { state: "verified" }> & {
    counts: Record<string, number>;
  }
> {
  return runCall(ctx, input.runId, (found) => {
    const run = found as Row<"runs">;
    const current = currentBrowserPage(ctx, run);
    if (!current.ok) return { result: current.result };
    const page = current.page;
    if (page.state === "planned")
      return { result: fail("RUN_STATE_INVALID", runMessages.notFilled) };
    if (page.state === "verified")
      return {
        result: fail("RUN_STATE_INVALID", runMessages.verifiedTwice),
      };
    const k = keptFor(run.id, page);
    if (k === null || k.fill === null)
      return { result: fail("RUN_STATE_INVALID", runMessages.notKept) };
    const planned = new Set(k.page.plan.map((a) => a.ref));
    const stray = input.readBacks.find((r) => !planned.has(r.ref));
    if (stray !== undefined)
      return {
        result: fail("INVALID_INPUT", runMessages.readBackRef(stray.ref)),
      };
    const results = outcomes(k.page, k.fill, input.readBacks);
    const failedRules: string[] = [];
    for (const c of ruleChecks(k.page, k.fill, results)) {
      noteReadBack(ctx.db, c.ruleId, c.success, ctx.now);
      if (!c.success && !failedRules.includes(c.ruleId))
        failedRules.push(c.ruleId);
    }
    writeResults(ctx, run.id, page.page_index, results);
    updatePage(ctx.db, {
      ...page,
      state: "verified",
      verified_at: toTimestamp(ctx.now),
    });
    touch(ctx, run);
    const counts: Record<string, number> = {
      ok: 0,
      flagged: 0,
      readback_mismatch: 0,
      not_checked: 0,
      failed: 0,
      skipped: 0,
      rules_disabled: failedRules.length,
    };
    for (const r of results) counts[r.outcome] = (counts[r.outcome] ?? 0) + 1;
    return {
      result: {
        ok: true,
        data: {
          state: "verified",
          review: reviewList(k.page, k.fill, results, failedRules),
          counts,
        },
      },
    };
  });
}

function writeResults(
  ctx: RunContext,
  runId: string,
  pageIndex: number,
  results: readonly FieldResult[],
): void {
  for (const r of results)
    setFieldResult(
      ctx.db,
      { runId, pageIndex, ref: r.ref },
      r.decidedBy,
      r.outcome,
    );
}

// ---------- undo_page and close_run (business-logic-model.md 3.4) ----------

export function undoPage(
  ctx: RunContext,
  input: { runId: string },
): Result<UndoPageResult> {
  return runCall(ctx, input.runId, (found) => {
    const run = found as Row<"runs">;
    if (run.mode === "fill_sheet")
      return { result: fail("RUN_STATE_INVALID", runMessages.fillSheet) };
    const page = lastPage(ctx.db, run.id);
    if (page === undefined || page.state === "closed")
      return { result: fail("RUN_STATE_INVALID", runMessages.earlierPage) };
    if (page.state === "planned")
      return {
        result: fail("RUN_STATE_INVALID", runMessages.nothingToUndo),
      };
    const k = keptFor(run.id, page);
    if (k === null || k.originals === null)
      return { result: fail("RUN_STATE_INVALID", runMessages.notKept) };
    const restore = k.originals;
    clearFieldResults(ctx.db, run.id, page.page_index);
    updatePage(ctx.db, {
      ...page,
      state: "planned",
      filled_at: null,
      verified_at: null,
    });
    touch(ctx, run);
    return {
      result: { ok: true, data: { restore, state: "planned" } },
      after: () => {
        k.originals = null;
        k.fill = null;
      },
    };
  });
}

export function closeRun(
  ctx: RunContext,
  input: { runId: string; reason: "next_page" | "done" | "abandoned" },
): Result<CloseRunResult & { counts: Record<string, number> }> {
  return runCall(ctx, input.runId, (found) => {
    const run = found as Row<"runs">;
    const ts = toTimestamp(ctx.now);
    const page = lastPage(ctx.db, run.id);
    const open = page !== undefined && page.state !== "closed" ? page : null;
    if (input.reason !== "abandoned") {
      if (open === null)
        return { result: fail("RUN_STATE_INVALID", runMessages.pageClosed) };
      const sheet = run.mode === "fill_sheet";
      if (sheet && open.state !== "planned")
        return {
          result: fail("RUN_STATE_INVALID", runMessages.sheetNotPlanned),
        };
      if (!sheet && open.state !== "verified")
        return { result: fail("RUN_STATE_INVALID", runMessages.notVerified) };
      if (sheet) {
        const k = keptFor(run.id, open);
        if (k === null)
          return { result: fail("RUN_STATE_INVALID", runMessages.notKept) };
        writeResults(ctx, run.id, open.page_index, sheetOutcomes(k.page));
      }
    }
    const reason: RunCloseReason = input.reason;
    if (open !== null)
      updatePage(ctx.db, {
        ...open,
        state: "closed",
        closed_at: ts,
        close_reason: reason,
      });
    const runClosed = input.reason !== "next_page";
    updateBy(ctx.db, "runs", "id", {
      ...run,
      last_activity_at: ts,
      closed_at: runClosed ? ts : null,
      close_reason: runClosed ? (input.reason as "done" | "abandoned") : null,
    });
    return {
      result: {
        ok: true,
        data: {
          closed: true,
          runClosed,
          counts: { pages: pageCount(ctx.db, run.id) },
        },
      },
      after: () => kept.delete(run.id),
    };
  });
}
