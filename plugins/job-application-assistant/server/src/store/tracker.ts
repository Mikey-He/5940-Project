// The tracker in the database (C22, U5): applications, status changes, pending proposals and
// processed messages. Every function runs inside the caller's withWrite or withRead (U1
// nfr-design-patterns.md 1.1), so a tool reads what it decides on and writes in one transaction
// under the write lock (U5 nfr-design-patterns.md 2). Sources: U5 domain-entities.md 2 to 7,
// business-rules.md BR-IDN, BR-TRN, BR-AUTO, BR-STU, BR-SUB, BR-PND, BR-UND.
import type { PendingProposal, Status, StatusSource } from "../types.js";
import {
  applicationsWithoutLink,
  changesOf,
  getBy,
  insert,
  openPendingOfMessage,
  updateBy,
  type Db,
} from "../db.js";
import { identityKey, linkKey } from "../core/linkKey.js";
import { newId, toTimestamp, type Row } from "../core/schema.js";
import type { AppRecord } from "../core/tracker.js";

export type AppRow = Row<"applications">;
export type ChangeRow = Row<"status_changes">;
export type PendingRow = Row<"pending_updates">;

/** BR-IDN-1: the key of a link, or null without one. */
export const keyOf = (link: string | undefined | null): string | null =>
  link === undefined || link === null ? null : linkKey(link);

export function getApplication(db: Db, id: string): AppRow | undefined {
  return getBy(db, "applications", "id", id);
}

export function applicationOfJob(db: Db, jobId: string): AppRow | undefined {
  return getBy(db, "applications", "job_id", jobId);
}

/** BR-IDN-2, BR-IDN-4: the same `link_key`, or without a link the same company and role. */
export function findApplication(
  db: Db,
  key: string | null,
  company: string,
  role: string,
): AppRow | undefined {
  if (key !== null) return getBy(db, "applications", "link_key", key);
  const c = identityKey(company);
  const r = identityKey(role);
  return applicationsWithoutLink(db).find(
    (a) => identityKey(a.company) === c && identityKey(a.role) === r,
  );
}

export function toRecord(a: AppRow): AppRecord {
  return {
    id: a.id,
    company: a.company,
    role: a.role,
    link: a.link,
    appliedAt: a.applied_at,
    status: a.status,
    createdAt: a.created_at,
    updatedAt: a.updated_at,
  };
}

export type ChangeKind = {
  to: Status;
  actor: "student" | "auto";
  sourceKind: "student" | "message";
  messageId: string | null;
  evidence: string | null;
  /** DE 3: the student's own edit sets it to now; every other kind to null. */
  studentEdited: boolean;
  /** BR-SUB-1: the date applied, when the change is a submission. */
  appliedAt?: string;
};

/** BR-TRN-5: writes one change row and the application's new status; returns the change ID. */
export function recordChange(
  db: Db,
  app: AppRow,
  kind: ChangeKind,
  now: Date,
): string {
  const at = toTimestamp(now);
  const id = newId("change");
  insert(db, "status_changes", {
    id,
    application_id: app.id,
    from_status: app.status,
    to_status: kind.to,
    actor: kind.actor,
    source_kind: kind.sourceKind,
    message_id: kind.messageId,
    evidence: kind.evidence,
    changed_at: at,
    undone_at: null,
  });
  updateBy(db, "applications", "id", {
    ...app,
    status: kind.to,
    applied_at: kind.appliedAt ?? app.applied_at,
    student_edited_at: kind.studentEdited ? at : null,
    updated_at: at,
  });
  return id;
}

/** DE 3: a new application with its first entry (Ranked from ranking, In progress otherwise). */
export function createApplication(
  db: Db,
  fields: {
    company: string;
    role: string;
    link: string | null;
    jobId: string | null;
    status: "ranked" | "in_progress";
  },
  now: Date,
): AppRow {
  const at = toTimestamp(now);
  const app: AppRow = {
    id: newId("application"),
    company: fields.company,
    role: fields.role,
    link: fields.link,
    link_key: keyOf(fields.link),
    job_id: fields.jobId,
    applied_at: null,
    status: fields.status,
    student_edited_at: null,
    created_at: at,
    updated_at: at,
  };
  insert(db, "applications", app);
  insert(db, "status_changes", {
    id: newId("change"),
    application_id: app.id,
    from_status: null,
    to_status: fields.status,
    actor: "student",
    source_kind: "student",
    message_id: null,
    evidence: null,
    changed_at: at,
    undone_at: null,
  });
  return app;
}

/** Writes changed details (company, role, link, job, date applied) without a status change. */
export function saveDetails(db: Db, app: AppRow, now: Date): AppRow {
  const row = {
    ...app,
    link_key: keyOf(app.link),
    updated_at: toTimestamp(now),
  };
  updateBy(db, "applications", "id", row);
  return row;
}

/** DE 6: undoes one change; returns the restored status. */
export function undoChange(
  db: Db,
  app: AppRow,
  change: ChangeRow,
  now: Date,
): Status {
  const at = toTimestamp(now);
  const restored = change.from_status ?? app.status;
  updateBy(db, "status_changes", "id", { ...change, undone_at: at });
  updateBy(db, "applications", "id", {
    ...app,
    status: restored,
    applied_at: change.to_status === "submitted" ? null : app.applied_at,
    student_edited_at: at,
    updated_at: at,
  });
  return restored;
}

export { changesOf };

export function isProcessed(db: Db, messageId: string): boolean {
  return getBy(db, "processed_messages", "message_id", messageId) !== undefined;
}

/** BR-AUTO-7: written once per message, with its outcome, in the decision's transaction. */
export function markProcessed(
  db: Db,
  messageId: string,
  outcome: "applied" | "pending" | "no_change",
  now: Date,
): void {
  insert(db, "processed_messages", {
    message_id: messageId,
    processed_at: toTimestamp(now),
    outcome,
  });
}

/** BR-AUTO-6: one open proposal per candidate, all with the same source; returns their IDs. */
export function addPending(
  db: Db,
  applicationIds: readonly string[],
  proposal: {
    newStatus: Status;
    evidence: string;
    source: StatusSource;
    confidence: "high" | "low";
  },
  now: Date,
): string[] {
  const at = toTimestamp(now);
  return applicationIds.map((applicationId) => {
    const id = newId("proposal");
    insert(db, "pending_updates", {
      id,
      application_id: applicationId,
      new_status: proposal.newStatus,
      evidence: proposal.evidence,
      source: proposal.source,
      confidence: proposal.confidence,
      created_at: at,
      decision: null,
      resolved_at: null,
    });
    return id;
  });
}

export function getPending(db: Db, id: string): PendingRow | undefined {
  return getBy(db, "pending_updates", "id", id);
}

/** BR-PND-1, BR-PND-2: sets the decision and when it was made. */
export function resolvePending(
  db: Db,
  row: PendingRow,
  decision: "approve" | "reject",
  now: Date,
): void {
  updateBy(db, "pending_updates", "id", {
    ...row,
    decision,
    resolved_at: toTimestamp(now),
  });
}

/** BR-PND-3: rejects the other open rows of the approved row's candidate group; returns how many. */
export function rejectGroup(db: Db, approved: PendingRow, now: Date): number {
  if (approved.source.kind !== "message") return 0;
  const others = openPendingOfMessage(db, approved.source.messageId).filter(
    (r) => r.id !== approved.id,
  );
  for (const r of others) resolvePending(db, r, "reject", now);
  return others.length;
}

/** DE 5: a stored row as `list_pending_updates` returns it. */
export function toProposal(r: PendingRow): PendingProposal {
  return {
    id: r.id,
    applicationId: r.application_id,
    newStatus: r.new_status,
    evidence: r.evidence,
    source: r.source,
    confidence: r.confidence,
  };
}
