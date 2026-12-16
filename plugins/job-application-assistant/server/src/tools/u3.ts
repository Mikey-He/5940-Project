// U3 tool handlers (C5 with C10): `plan_fill`, `record_fill_result`, `undo_page` and `close_run`.
// Each is one call into store/runs.ts, which does all database work in one withWrite and changes
// the kept page only after the commit. Log lines carry counts only (nfr-design-patterns.md 7,
// U3-SEC-1): no label, ref, value or reason text.
import type { z } from "zod";
import type {
  CloseRunResult,
  PlanFillResult,
  RecordFillResult,
  Result,
  UndoPageResult,
} from "../types.js";
import type { toolInputSchemas } from "../core/schema.js";
import { log } from "../log.js";
import {
  closeRun,
  planFill,
  recordFilled,
  recordVerified,
  undoPage,
} from "../store/runs.js";
import type { ToolContext } from "./registry.js";

type In<N extends keyof typeof toolInputSchemas> = z.output<
  (typeof toolInputSchemas)[N]
>;

/** Logs the counts of an accepted call and returns its result without them. */
function withoutCounts<T extends { counts: Record<string, number> }>(
  result: Result<T>,
  event: string,
  meta: { tool: string; runId?: string; pageIndex?: number },
): Result<Omit<T, "counts">> {
  if (!result.ok) return result;
  const { counts, ...data } = result.data;
  log("info", event, { ...meta, counts });
  return { ok: true, data };
}

/** `plan_fill` (business-logic-model.md 3.1). */
export function planFillTool(
  input: In<"plan_fill">,
  ctx: ToolContext,
): Result<PlanFillResult> {
  const result = planFill(ctx, input);
  return withoutCounts(result, "fill_planned", {
    tool: "plan_fill",
    ...(result.ok
      ? { runId: result.data.runId, pageIndex: result.data.pageIndex }
      : {}),
  });
}

/** `record_fill_result` (business-logic-model.md 3.2 and 3.3). */
export function recordFillResultTool(
  input: In<"record_fill_result">,
  ctx: ToolContext,
): Result<RecordFillResult> {
  const meta = { tool: "record_fill_result", runId: input.runId };
  if (input.phase === "filled")
    return withoutCounts(
      recordFilled(ctx, {
        runId: input.runId,
        originalValues: input.originalValues ?? [],
        approvedValues: input.approvedValues,
        notTyped: input.notTyped,
      }),
      "fill_recorded",
      meta,
    );
  return withoutCounts(
    recordVerified(ctx, {
      runId: input.runId,
      readBacks: input.readBacks ?? [],
    }),
    "fill_verified",
    meta,
  );
}

/** `undo_page` (U1 BR-RUN-4). */
export function undoPageTool(
  input: In<"undo_page">,
  ctx: ToolContext,
): Result<UndoPageResult> {
  return undoPage(ctx, input);
}

/** `close_run` (business-logic-model.md 3.4). */
export function closeRunTool(
  input: In<"close_run">,
  ctx: ToolContext,
): Result<CloseRunResult> {
  return withoutCounts(closeRun(ctx, input), "run_closed", {
    tool: "close_run",
    runId: input.runId,
  });
}
