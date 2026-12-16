// U5 tracker core (C22): status order, the update_status decision, submission and approval,
// the undo target, display status and the tracker list. Pure: every input is a plain value, and
// `now` is passed in (functional design DE 3 to DE 7, BR-TRN, BR-AUTO, BR-STU, BR-SUB, BR-PND,
// BR-UND, BR-NR; nfr-design-patterns.md 2 and 5).
import type {
  DisplayStatus,
  Status,
  TimelineEntry,
  TrackerRow,
} from "../types.js";
import { identityKey } from "./linkKey.js";

/** DE 3: Ranked < In progress < Submitted < Invited < Scheduled < Offer = Rejected. */
export const STATUS_ORDER: Readonly<Record<Status, number>> = {
  ranked: 0,
  in_progress: 1,
  submitted: 2,
  interview_invited: 3,
  interview_scheduled: 4,
  offer: 5,
  rejected: 5,
};

/** DE 3: the statuses of an open application (the company count of BR-AUTO-3). */
export const OPEN_STATUSES: readonly Status[] = [
  "in_progress",
  "submitted",
  "interview_invited",
  "interview_scheduled",
];

export const isOpen = (s: Status): boolean => OPEN_STATUSES.includes(s);

/** True when `a` comes strictly after `b` in the order of DE 3. */
export const isLater = (a: Status, b: Status): boolean =>
  STATUS_ORDER[a] > STATUS_ORDER[b];

/** BR-NR-2: the cutoff when no questionnaire is saved. */
export const DEFAULT_NO_RESPONSE_DAYS = 21;
/** BR-NR-4: the bounds of tracker results. */
export const TABLE_PAGE = 200;
export const TIMELINE_LIMIT = 100;
export const PENDING_LIMIT = 100;

// ---------- update_status (BR-AUTO, BR-STU) ----------

export type CandidateApp = {
  id: string;
  company: string;
  status: Status;
};

/**
 * BR-AUTO-3: the target, the alsoMatches applications, and every open application whose company
 * has the target's identity key, each once, the target first.
 */
export function candidatesOf(
  target: CandidateApp,
  also: readonly CandidateApp[],
  open: readonly CandidateApp[],
): CandidateApp[] {
  const company = identityKey(target.company);
  const out: CandidateApp[] = [];
  const seen = new Set<string>();
  const add = (a: CandidateApp) => {
    if (seen.has(a.id)) return;
    seen.add(a.id);
    out.push(a);
  };
  add(target);
  also.forEach(add);
  open
    .filter((a) => isOpen(a.status) && identityKey(a.company) === company)
    .forEach(add);
  return out;
}

export type MessageDecision =
  | { kind: "no_change" }
  | { kind: "applied" }
  | { kind: "pending"; applicationIds: string[] };

/** BR-AUTO-4 to BR-AUTO-6 and BR-AUTO-8: what a new message proposal does. */
export function decideMessage(
  proposal: { newStatus: Status; confidence: "high" | "low" },
  target: { status: Status; studentEditedAt: string | null },
  candidates: readonly { id: string; status: Status }[],
): MessageDecision {
  const only = candidates.length === 1 ? candidates[0] : undefined;
  if (only !== undefined && only.status === proposal.newStatus)
    return { kind: "no_change" };
  const applied =
    proposal.confidence === "high" &&
    only !== undefined &&
    proposal.newStatus !== "submitted" &&
    !["ranked", "offer", "rejected"].includes(target.status) &&
    isLater(proposal.newStatus, target.status) &&
    target.studentEditedAt === null;
  if (applied) return { kind: "applied" };
  return { kind: "pending", applicationIds: candidates.map((c) => c.id) };
}

export type StudentDecision =
  { kind: "no_change" } | { kind: "applied" } | { kind: "invalid" };

/** BR-TRN-2 to BR-TRN-4, BR-STU-1: the student's own edit. */
export function decideStudent(
  current: Status,
  newStatus: Status,
): StudentDecision {
  if (newStatus === "submitted") return { kind: "invalid" };
  if (newStatus === current) return { kind: "no_change" };
  return { kind: "applied" };
}

// ---------- Submission and approval (BR-SUB, BR-PND) ----------

const DAY_MS = 86_400_000;

/** The UTC calendar date of a time, as YYYY-MM-DD. */
export const utcDate = (t: Date): string => t.toISOString().slice(0, 10);

/** BR-SUB-1: a submission date later than tomorrow (UTC) is refused. */
export function isSubmissionDateAllowed(date: string, now: Date): boolean {
  return date <= utcDate(new Date(now.getTime() + DAY_MS));
}

export type Submission = {
  /** True when the status moves to Submitted (from Ranked or In progress). */
  move: boolean;
  appliedAt: string;
};

/** BR-SUB-1: confirming submission on a date. */
export function submission(current: Status, date: string): Submission {
  return {
    move: current === "ranked" || current === "in_progress",
    appliedAt: date,
  };
}

export type Approval =
  | { kind: "submission"; submission: Submission }
  | { kind: "move" }
  | { kind: "no_change" };

/** BR-PND-2, BR-PND-5, BR-SUB-3: what approving a proposal does to its application. */
export function approval(
  current: Status,
  newStatus: Status,
  sentOn: string | undefined,
  now: Date,
): Approval {
  if (newStatus === "submitted")
    return {
      kind: "submission",
      submission: submission(current, sentOn ?? utcDate(now)),
    };
  if (newStatus === current) return { kind: "no_change" };
  return { kind: "move" };
}

// ---------- Undo (DE 6) ----------

export type ChangeLite = {
  id: string;
  fromStatus: Status | null;
  undoneAt: string | null;
};

/** DE 6: the latest change that is not undone and is not the first entry. Oldest first in. */
export function undoTarget<C extends ChangeLite>(
  changes: readonly C[],
): C | undefined {
  for (let i = changes.length - 1; i >= 0; i--) {
    const c = changes[i]!;
    if (c.undoneAt === null && c.fromStatus !== null) return c;
  }
  return undefined;
}

// ---------- Display status and the tracker list (DE 7) ----------

const dayNumber = (isoDateOrTime: string): number =>
  Math.floor(Date.parse(isoDateOrTime.slice(0, 10)) / DAY_MS);

/** DE 7: No response when Submitted and the last change is at least the cutoff in UTC days old. */
export function displayStatus(
  status: Status,
  lastChangeAt: string,
  cutoffDays: number,
  now: Date,
): DisplayStatus {
  return status === "submitted" &&
    dayNumber(now.toISOString()) - dayNumber(lastChangeAt) >= cutoffDays
    ? "no_response"
    : status;
}

export type AppRecord = {
  id: string;
  company: string;
  role: string;
  link: string | null;
  appliedAt: string | null;
  status: Status;
  createdAt: string;
  updatedAt: string;
};
export type ChangeStats = { lastChangeAt: string; changeCount: number };

/** DE 7 filter: no_response alone; submitted with No response; any other status itself. */
export function matchesFilter(
  status: Status,
  display: DisplayStatus,
  filter: DisplayStatus | undefined,
): boolean {
  if (filter === undefined) return true;
  if (filter === "no_response") return display === "no_response";
  return status === filter;
}

/** DE 7 order: with a date applied newest first, then the rest newest first; ties by ID. */
export function compareRows(
  a: Pick<AppRecord, "id" | "appliedAt" | "createdAt">,
  b: Pick<AppRecord, "id" | "appliedAt" | "createdAt">,
): number {
  if ((a.appliedAt === null) !== (b.appliedAt === null))
    return a.appliedAt === null ? 1 : -1;
  if (
    a.appliedAt !== null &&
    b.appliedAt !== null &&
    a.appliedAt !== b.appliedAt
  )
    return a.appliedAt < b.appliedAt ? 1 : -1;
  if (a.createdAt !== b.createdAt) return a.createdAt < b.createdAt ? 1 : -1;
  return a.id < b.id ? -1 : a.id > b.id ? 1 : 0;
}

/** DE 7: every matching application as a row, in order (the export uses all of them). */
export function trackerRows(
  apps: readonly AppRecord[],
  stats: ReadonlyMap<string, ChangeStats>,
  cutoffDays: number,
  now: Date,
  filter?: DisplayStatus,
): TrackerRow[] {
  return [...apps]
    .sort(compareRows)
    .map((a) => {
      const s = stats.get(a.id) ?? {
        lastChangeAt: a.createdAt,
        changeCount: 0,
      };
      const row: TrackerRow = {
        id: a.id,
        company: a.company,
        role: a.role,
        status: a.status,
        updatedAt: a.updatedAt,
        displayStatus: displayStatus(a.status, s.lastChangeAt, cutoffDays, now),
        lastChangeAt: s.lastChangeAt,
        changeCount: s.changeCount,
      };
      if (a.link !== null) row.link = a.link;
      if (a.appliedAt !== null) row.appliedAt = a.appliedAt;
      return row;
    })
    .filter((r) => matchesFilter(r.status, r.displayStatus, filter));
}

/** BR-NR-4: one page of the table. */
export function pageOf<T>(rows: readonly T[], offset: number): T[] {
  return rows.slice(offset, offset + TABLE_PAGE);
}

/** DE 7: a stored change as the timeline shows it (no message ID). */
export function timelineEntry(c: {
  id: string;
  from_status: Status | null;
  to_status: Status;
  actor: "student" | "auto";
  source_kind: "student" | "message";
  evidence: string | null;
  changed_at: string;
  undone_at: string | null;
}): TimelineEntry {
  return {
    changeId: c.id,
    from: c.from_status,
    to: c.to_status,
    actor: c.actor,
    sourceKind: c.source_kind,
    evidence: c.evidence,
    changedAt: c.changed_at,
    undoneAt: c.undone_at,
  };
}
