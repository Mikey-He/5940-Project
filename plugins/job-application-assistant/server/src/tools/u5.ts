// U5 tool handlers (C22 Tracker Service, C23 Fit Scorer). Each writing handler reads what it
// decides on, calls a pure core and writes inside one withWrite, so a decision and its rows are
// all-or-nothing under the write lock (U5 nfr-design-patterns.md 2). Logs carry only counts
// (section 7, BR-TPV-1); messages name places, never values (BR-TPV-3). Sources: U5
// business-rules.md, domain-entities.md, business-logic-model.md sections 2, 3 and 5.
import { dirname } from "node:path";
import type { z } from "zod";
import type {
  ComparisonRow,
  FitResult,
  PendingProposal,
  Result,
  Status,
  TrackerRow,
  UpdateStatusResult,
} from "../types.js";
import type { toolInputSchemas } from "../core/schema.js";
import {
  all,
  getBy,
  openApplications,
  openPending,
  withRead,
  withWrite,
} from "../db.js";
import { changeStats, latestChangesOf } from "../db.js";
import { writeNewFile, type WriteOptions } from "../files.js";
import { log } from "../log.js";
import { messageIdOf } from "../core/linkKey.js";
import {
  DEFAULT_NO_RESPONSE_DAYS,
  PENDING_LIMIT,
  TIMELINE_LIMIT,
  approval,
  candidatesOf,
  decideMessage,
  decideStudent,
  isSubmissionDateAllowed,
  pageOf,
  submission,
  timelineEntry,
  trackerRows,
  undoTarget,
} from "../core/tracker.js";
import { trackerCsv } from "../core/csv.js";
import {
  comparisonRows,
  evidenceProblem,
  fit,
  latestRankings,
  mustHaveListMatches,
} from "../core/fit.js";
import {
  addPending,
  applicationOfJob,
  changesOf,
  createApplication,
  findApplication,
  getApplication,
  getPending,
  isProcessed,
  keyOf,
  markProcessed,
  recordChange,
  rejectGroup,
  resolvePending,
  saveDetails,
  toProposal,
  toRecord,
  undoChange,
  type AppRow,
} from "../store/tracker.js";
import { addRanking, getJob, rankingsOfJob, saveJob } from "../store/jobs.js";
import {
  QUESTIONNAIRE_MISSING_MESSAGE,
  storedQuestionnaire,
} from "../store/questionnaire.js";
import type { ToolContext } from "./registry.js";

type In<N extends keyof typeof toolInputSchemas> = z.output<
  (typeof toolInputSchemas)[N]
>;

/** The plain messages of the U5 tools; each names a place, never a value (BR-TPV-3). */
export const u5Messages = {
  noApplication: (place: string) => `${place}: no application has this ID.`,
  noJob: (place: string) => `${place}: no saved job has this ID.`,
  noProposal: "proposalId: no pending update has this ID.",
  duplicate:
    "This message was already recorded, so the tracker already has it. Nothing changed.",
  submittedByStudent:
    "newStatus: a submission is recorded with confirm_submission, not update_status.",
  alreadyResolved:
    "proposalId: this pending update was already approved or rejected. Nothing changed.",
  nothingToUndo:
    "applicationId: this application has no status change left to undo.",
  futureDate: "date: the submission date cannot be later than tomorrow.",
  linkTaken:
    "link: this link already belongs to another application in the tracker. Nothing changed.",
  notCsv: "path: the export file name must end in .csv.",
  mustHaves:
    "facts.mustHaves: name each must-have of the questionnaire exactly once.",
  evidence: (place: string) =>
    `${place}: needs a quote copied word for word, as one continuous passage, from the saved posting. Nothing was saved.`,
  repeatedJob: "jobIds: name each job only once.",
};

const fail = <T>(
  code: "NOT_FOUND" | "INVALID_INPUT" | "STATUS_TRANSITION_INVALID",
  message: string,
): Result<T> => ({ ok: false, code, message });

const countsLog = (tool: string, counts: Record<string, number>) =>
  log("info", "tool_counts", { tool, counts });

// ---------- log_application (BR-IDN-2, BR-SCR-5) ----------

export function logApplication(
  input: In<"log_application">,
  ctx: ToolContext,
): Result<{ applicationId: string; created: boolean }> {
  const result = withWrite(
    ctx.db,
    (): Result<{ applicationId: string; created: boolean }> => {
      const key = keyOf(input.link);
      let app: AppRow | undefined;
      if (input.jobId !== undefined) {
        if (getJob(ctx.db, input.jobId) === undefined)
          return fail("NOT_FOUND", u5Messages.noJob("jobId"));
        app = applicationOfJob(ctx.db, input.jobId);
      }
      app ??= findApplication(ctx.db, key, input.company, input.role);
      if (app === undefined) {
        const created = createApplication(
          ctx.db,
          {
            company: input.company,
            role: input.role,
            link: input.link ?? null,
            jobId: input.jobId ?? null,
            status: "in_progress",
          },
          ctx.now,
        );
        return { ok: true, data: { applicationId: created.id, created: true } };
      }
      if (key !== null && key !== app.link_key) {
        const other = getBy(ctx.db, "applications", "link_key", key);
        if (other !== undefined && other.id !== app.id)
          return fail("INVALID_INPUT", u5Messages.linkTaken);
      }
      const saved = saveDetails(
        ctx.db,
        {
          ...app,
          company: input.company,
          role: input.role,
          link: input.link ?? app.link,
          job_id: app.job_id ?? input.jobId ?? null,
        },
        ctx.now,
      );
      if (saved.status === "ranked")
        recordChange(
          ctx.db,
          saved,
          {
            to: "in_progress",
            actor: "student",
            sourceKind: "student",
            messageId: null,
            evidence: null,
            studentEdited: false,
          },
          ctx.now,
        );
      return { ok: true, data: { applicationId: app.id, created: false } };
    },
  );
  if (result.ok)
    countsLog("log_application", { created: result.data.created ? 1 : 0 });
  return result;
}

// ---------- confirm_submission (BR-SUB-1) ----------

export function confirmSubmission(
  input: In<"confirm_submission">,
  ctx: ToolContext,
): Result<{ status: Status }> {
  if (!isSubmissionDateAllowed(input.date, ctx.now))
    return fail("INVALID_INPUT", u5Messages.futureDate);
  return withWrite(ctx.db, (): Result<{ status: Status }> => {
    const app = getApplication(ctx.db, input.applicationId);
    if (app === undefined)
      return fail("NOT_FOUND", u5Messages.noApplication("applicationId"));
    const s = submission(app.status, input.date);
    if (!s.move) {
      saveDetails(ctx.db, { ...app, applied_at: s.appliedAt }, ctx.now);
      return { ok: true, data: { status: app.status } };
    }
    recordChange(
      ctx.db,
      app,
      {
        to: "submitted",
        actor: "student",
        sourceKind: "student",
        messageId: null,
        evidence: null,
        studentEdited: false,
        appliedAt: s.appliedAt,
      },
      ctx.now,
    );
    return { ok: true, data: { status: "submitted" } };
  });
}

// ---------- update_status (business-logic-model.md 2) ----------

export function updateStatus(
  input: In<"update_status">,
  ctx: ToolContext,
): Result<UpdateStatusResult> {
  const source = input.source;
  // DE 4: the text is hashed here and not kept (BR-TPV-2).
  const messageId = source.kind === "message" ? messageIdOf(source) : null;
  let candidates = 0;
  const result = withWrite(ctx.db, (): Result<UpdateStatusResult> => {
    if (messageId !== null && isProcessed(ctx.db, messageId))
      return {
        ok: false,
        code: "DUPLICATE_IGNORED",
        message: u5Messages.duplicate,
      };
    const target = getApplication(ctx.db, input.applicationId);
    if (target === undefined)
      return fail("NOT_FOUND", u5Messages.noApplication("applicationId"));
    if (source.kind === "student" || messageId === null) {
      const d = decideStudent(target.status, input.newStatus);
      if (d.kind === "invalid")
        return fail("STATUS_TRANSITION_INVALID", u5Messages.submittedByStudent);
      if (d.kind === "no_change")
        return { ok: true, data: { outcome: "no_change" } };
      const undoId = recordChange(
        ctx.db,
        target,
        {
          to: input.newStatus,
          actor: "student",
          sourceKind: "student",
          messageId: null,
          evidence: input.evidence,
          studentEdited: true,
        },
        ctx.now,
      );
      return { ok: true, data: { outcome: "applied", undoId } };
    }
    const also: AppRow[] = [];
    for (const [i, id] of (input.alsoMatches ?? []).entries()) {
      const a = getApplication(ctx.db, id);
      if (a === undefined)
        return fail("NOT_FOUND", u5Messages.noApplication(`alsoMatches[${i}]`));
      also.push(a);
    }
    const found = candidatesOf(target, also, openApplications(ctx.db));
    candidates = found.length;
    const d = decideMessage(
      input,
      { status: target.status, studentEditedAt: target.student_edited_at },
      found,
    );
    markProcessed(ctx.db, messageId, d.kind, ctx.now);
    if (d.kind === "no_change")
      return { ok: true, data: { outcome: "no_change" } };
    if (d.kind === "applied") {
      const undoId = recordChange(
        ctx.db,
        target,
        {
          to: input.newStatus,
          actor: "auto",
          sourceKind: "message",
          messageId,
          evidence: input.evidence,
          studentEdited: false,
        },
        ctx.now,
      );
      return { ok: true, data: { outcome: "applied", undoId } };
    }
    const pendingIds = addPending(
      ctx.db,
      d.applicationIds,
      {
        newStatus: input.newStatus,
        evidence: input.evidence,
        source: {
          kind: "message",
          messageId,
          ...(source.sentOn === undefined ? {} : { sentOn: source.sentOn }),
        },
        confidence: input.confidence,
      },
      ctx.now,
    );
    return { ok: true, data: { outcome: "pending", pendingIds } };
  });
  if (result.ok)
    countsLog("update_status", {
      [result.data.outcome]: 1,
      ...(messageId === null ? {} : { candidates }),
    });
  return result;
}

// ---------- Pending proposals (BR-PND) ----------

export function listPendingUpdates(
  _input: In<"list_pending_updates">,
  ctx: ToolContext,
): Result<{ proposals: PendingProposal[]; total: number }> {
  const { rows, total } = withRead(ctx.db, () =>
    openPending(ctx.db, PENDING_LIMIT),
  );
  const proposals = rows.map(toProposal);
  countsLog("list_pending_updates", { returned: proposals.length, total });
  return { ok: true, data: { proposals, total } };
}

export function resolvePendingUpdate(
  input: In<"resolve_pending_update">,
  ctx: ToolContext,
): Result<{ status: Status }> {
  let groupRejected = 0;
  const result = withWrite(ctx.db, (): Result<{ status: Status }> => {
    const row = getPending(ctx.db, input.proposalId);
    if (row === undefined) return fail("NOT_FOUND", u5Messages.noProposal);
    if (row.decision !== null)
      return fail("STATUS_TRANSITION_INVALID", u5Messages.alreadyResolved);
    const app = getApplication(ctx.db, row.application_id);
    if (app === undefined)
      return fail("NOT_FOUND", u5Messages.noApplication("applicationId"));
    resolvePending(ctx.db, row, input.decision, ctx.now);
    if (input.decision === "reject")
      return { ok: true, data: { status: app.status } };
    groupRejected = rejectGroup(ctx.db, row, ctx.now);
    const messageId =
      row.source.kind === "message" ? row.source.messageId : null;
    const sentOn =
      row.source.kind === "message" ? row.source.sentOn : undefined;
    const a = approval(app.status, row.new_status, sentOn, ctx.now);
    const change = {
      actor: "student" as const,
      sourceKind:
        messageId === null ? ("student" as const) : ("message" as const),
      messageId,
      evidence: row.evidence,
      studentEdited: false,
    };
    if (a.kind === "no_change")
      return { ok: true, data: { status: app.status } };
    if (a.kind === "move") {
      recordChange(ctx.db, app, { ...change, to: row.new_status }, ctx.now);
      return { ok: true, data: { status: row.new_status } };
    }
    if (!a.submission.move) {
      saveDetails(
        ctx.db,
        { ...app, applied_at: a.submission.appliedAt },
        ctx.now,
      );
      return { ok: true, data: { status: app.status } };
    }
    recordChange(
      ctx.db,
      app,
      { ...change, to: "submitted", appliedAt: a.submission.appliedAt },
      ctx.now,
    );
    return { ok: true, data: { status: "submitted" } };
  });
  if (result.ok)
    countsLog("resolve_pending_update", {
      [input.decision === "approve" ? "approved" : "rejected"]: 1,
      group_rejected: groupRejected,
    });
  return result;
}

// ---------- undo_last_change (BR-UND) ----------

export function undoLastChange(
  input: In<"undo_last_change">,
  ctx: ToolContext,
): Result<{ status: Status }> {
  const result = withWrite(ctx.db, (): Result<{ status: Status }> => {
    const app = getApplication(ctx.db, input.applicationId);
    if (app === undefined)
      return fail("NOT_FOUND", u5Messages.noApplication("applicationId"));
    const target = undoTarget(
      changesOf(ctx.db, app.id).map((row) => ({
        id: row.id,
        fromStatus: row.from_status,
        undoneAt: row.undone_at,
        row,
      })),
    );
    if (target === undefined)
      return fail("STATUS_TRANSITION_INVALID", u5Messages.nothingToUndo);
    return {
      ok: true,
      data: { status: undoChange(ctx.db, app, target.row, ctx.now) },
    };
  });
  if (result.ok) countsLog("undo_last_change", { undone: 1 });
  return result;
}

// ---------- list_applications and the export (DE 7, DE 8) ----------

/** One consistent read of everything the tracker list needs (nfr-design-patterns.md 5). */
function trackerSnapshot(ctx: ToolContext, only?: AppRow) {
  const apps = only === undefined ? all(ctx.db, "applications") : [only];
  return {
    apps: apps.map(toRecord),
    stats: changeStats(ctx.db),
    cutoff:
      storedQuestionnaire(ctx.db)?.noResponseDays ?? DEFAULT_NO_RESPONSE_DAYS,
  };
}

export function listApplications(
  input: In<"list_applications">,
  ctx: ToolContext,
): Result<{ applications: TrackerRow[]; total: number }> {
  const result = withRead(
    ctx.db,
    (): Result<{ applications: TrackerRow[]; total: number }> => {
      if (input.applicationId !== undefined) {
        const app = getApplication(ctx.db, input.applicationId);
        if (app === undefined)
          return fail("NOT_FOUND", u5Messages.noApplication("applicationId"));
        const s = trackerSnapshot(ctx, app);
        const [row] = trackerRows(s.apps, s.stats, s.cutoff, ctx.now);
        const timeline = latestChangesOf(ctx.db, app.id, TIMELINE_LIMIT).map(
          timelineEntry,
        );
        return {
          ok: true,
          data: { applications: [{ ...row!, timeline }], total: 1 },
        };
      }
      const s = trackerSnapshot(ctx);
      const rows = trackerRows(
        s.apps,
        s.stats,
        s.cutoff,
        ctx.now,
        input.status,
      );
      return {
        ok: true,
        data: {
          applications: pageOf(rows, input.offset ?? 0),
          total: rows.length,
        },
      };
    },
  );
  if (result.ok)
    countsLog("list_applications", {
      returned: result.data.applications.length,
      total: result.data.total,
    });
  return result;
}

/**
 * nfr-design-patterns.md 3: the plugin folder is CLAUDE_PLUGIN_ROOT, or the folder that holds
 * server/dist/index.js when the server runs from it.
 */
export function pluginRootOf(
  env: Readonly<Record<string, string | undefined>>,
  script: string | undefined,
): string | null {
  const root = env["CLAUDE_PLUGIN_ROOT"];
  if (root !== undefined && root !== "") return root;
  if (script === undefined) return null;
  const parts = script.split(/[\\/]/);
  const n = parts.length;
  return n >= 4 &&
    parts[n - 1] === "index.js" &&
    parts[n - 2] === "dist" &&
    parts[n - 3] === "server"
    ? dirname(dirname(dirname(script)))
    : null;
}

export async function exportTrackerCsv(
  input: In<"export_tracker_csv">,
  ctx: ToolContext,
  options: WriteOptions = {},
): Promise<Result<{ path: string; rows: number }>> {
  if (!input.path.toLowerCase().endsWith(".csv"))
    return fail("INVALID_INPUT", u5Messages.notCsv);
  const rows = withRead(ctx.db, () => {
    const s = trackerSnapshot(ctx);
    return trackerRows(s.apps, s.stats, s.cutoff, ctx.now, input.status);
  });
  const forbidden = [
    pluginRootOf(process.env, process.argv[1]),
    ctx.db.path === null ? null : dirname(ctx.db.path),
  ].filter((f): f is string => f !== null);
  const written = await writeNewFile(input.path, trackerCsv(rows), {
    forbidden,
    refuseInsideGit: true,
    ...options,
  });
  if (!written.ok) return written;
  countsLog("export_tracker_csv", { rows: rows.length });
  return { ok: true, data: { path: input.path, rows: rows.length } };
}

// ---------- Ranking (C23) ----------

export function saveJobTool(
  input: In<"save_job">,
  ctx: ToolContext,
): Result<{ jobId: string; created: boolean }> {
  const data = withWrite(ctx.db, () => saveJob(ctx.db, input, ctx.now));
  countsLog("save_job", { created: data.created ? 1 : 0 });
  return { ok: true, data };
}

export function scoreJob(
  input: In<"score_job">,
  ctx: ToolContext,
): Result<FitResult> {
  const { questionnaire, job } = withRead(ctx.db, () => ({
    questionnaire: storedQuestionnaire(ctx.db),
    job: getJob(ctx.db, input.jobId),
  }));
  if (questionnaire === null)
    return {
      ok: false,
      code: "QUESTIONNAIRE_MISSING",
      message: QUESTIONNAIRE_MISSING_MESSAGE,
    };
  if (job === undefined) return fail("NOT_FOUND", u5Messages.noJob("jobId"));
  if (!mustHaveListMatches(questionnaire, input.facts.mustHaves))
    return fail("INVALID_INPUT", u5Messages.mustHaves);
  const judgements = {
    skills: input.skills,
    interest: input.interest,
    niceToHaves: input.niceToHaves,
  };
  const place = evidenceProblem(
    job.posting_text,
    questionnaire,
    input.facts,
    judgements,
  );
  if (place !== null)
    return {
      ok: false,
      code: "EVIDENCE_MISSING",
      message: u5Messages.evidence(place),
    };
  const r = fit(questionnaire, input.facts, judgements);
  const saved = withWrite(ctx.db, (): Result<FitResult> => {
    const current = getJob(ctx.db, input.jobId);
    if (current === undefined)
      return fail("NOT_FOUND", u5Messages.noJob("jobId"));
    addRanking(
      ctx.db,
      current,
      { ...r, facts: input.facts, judgements },
      ctx.now,
    );
    return {
      ok: true,
      data: {
        score: r.score,
        dealBreakers: r.dealBreakers,
        unknowns: r.unknowns,
      },
    };
  });
  if (saved.ok)
    countsLog("score_job", {
      deal_breakers: r.dealBreakers.length,
      unknowns: r.unknowns.length,
    });
  return saved;
}

export function compareJobs(
  input: In<"compare_jobs">,
  ctx: ToolContext,
): Result<{ jobs: ComparisonRow[] }> {
  if (new Set(input.jobIds).size !== input.jobIds.length)
    return fail("INVALID_INPUT", u5Messages.repeatedJob);
  const result = withRead(ctx.db, (): Result<{ jobs: ComparisonRow[] }> => {
    const jobs = [];
    for (const [i, id] of input.jobIds.entries()) {
      const job = getJob(ctx.db, id);
      if (job === undefined)
        return fail("NOT_FOUND", u5Messages.noJob(`jobIds[${i}]`));
      jobs.push(job);
    }
    const latest = latestRankings(
      jobs.flatMap((j) => rankingsOfJob(ctx.db, j.id)),
    );
    return {
      ok: true,
      data: {
        jobs: comparisonRows(
          jobs.map((j) => ({
            id: j.id,
            company: j.company,
            role: j.role,
            link: j.link,
          })),
          latest,
        ),
      },
    };
  });
  if (result.ok)
    countsLog("compare_jobs", { returned: result.data.jobs.length });
  return result;
}
