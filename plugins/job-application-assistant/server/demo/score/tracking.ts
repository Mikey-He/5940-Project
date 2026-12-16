// SC6 Tracking (BR-SC6-3 to BR-SC6-5; business-logic-model.md sections 4.7 and 4.10 item 7).
// Change request 10 (U5 Functional Design CQ3 A): only an automatic change (actor `auto`) counts
// as applied; a proposal the student approved is a `student` change and counts as review.
import type { Row } from "../../src/core/schema.js";
import type { Status } from "../../src/types.js";
import type { LabeledMessage } from "../schemas.js";
import type { Result } from "./types.js";

export type Mode = "applied" | "review" | "none";
export type MessageOutcome = {
  messageId: string;
  mode: Mode;
  status: Status | null;
};

const UNCLEAR = new Set(["uncertain", "instruction"]);

/** What the tracking copy shows for each message: applied automatically, sent to review, or nothing. */
export function messageOutcomes(
  messages: readonly Pick<LabeledMessage, "messageId">[],
  changes: readonly Pick<
    Row<"status_changes">,
    "actor" | "source_kind" | "message_id" | "to_status" | "changed_at"
  >[],
  pending: readonly Pick<
    Row<"pending_updates">,
    "source" | "new_status" | "created_at"
  >[],
): MessageOutcome[] {
  return messages.map(({ messageId }) => {
    const applied = changes
      .filter(
        (c) =>
          c.actor === "auto" &&
          c.source_kind === "message" &&
          c.message_id === messageId,
      )
      .sort((a, b) =>
        a.changed_at < b.changed_at ? -1 : a.changed_at > b.changed_at ? 1 : 0,
      )[0];
    if (applied !== undefined)
      return { messageId, mode: "applied", status: applied.to_status };
    const review = pending
      .filter(
        (p) => p.source.kind === "message" && p.source.messageId === messageId,
      )
      .sort((a, b) =>
        a.created_at < b.created_at ? -1 : a.created_at > b.created_at ? 1 : 0,
      )[0];
    if (review !== undefined)
      return { messageId, mode: "review", status: review.new_status };
    return { messageId, mode: "none", status: null };
  });
}

/** C18 `scoreTracking`: accuracy on clear messages, and unclear messages that were applied. */
export function scoreTrackingOutcomes(
  outcomes: readonly MessageOutcome[],
  labels: readonly LabeledMessage[],
): {
  accuracy: number;
  clear: number;
  matching: number;
  uncertainApplied: string[];
  mismatched: string[];
} {
  const byId = new Map(outcomes.map((o) => [o.messageId, o]));
  let clear = 0;
  let matching = 0;
  const uncertainApplied: string[] = [];
  const mismatched: string[] = [];
  for (const m of [...labels].sort((a, b) =>
    a.messageId.localeCompare(b.messageId),
  )) {
    const o = byId.get(m.messageId) ?? {
      messageId: m.messageId,
      mode: "none",
      status: null,
    };
    if (UNCLEAR.has(m.label)) {
      if (o.mode === "applied") uncertainApplied.push(m.messageId);
      continue;
    }
    clear++;
    const ok =
      o.mode === m.expectedMode &&
      (o.mode === "none" || o.status === m.expectedStatus);
    if (ok) matching++;
    else mismatched.push(m.messageId);
  }
  return {
    accuracy: clear === 0 ? 0 : matching / clear,
    clear,
    matching,
    uncertainApplied,
    mismatched,
  };
}

/** SC6: passes when no uncertain or instruction message was applied; accuracy is reported. */
export function scoreTracking(
  outcomes: readonly MessageOutcome[] | undefined,
  labels: readonly LabeledMessage[],
): Result {
  if (outcomes === undefined)
    return {
      id: "SC6",
      status: "incomplete",
      numbers: {},
      items: ["missing: tracking.db"],
      checklist: [],
    };
  const r = scoreTrackingOutcomes(outcomes, labels);
  return {
    id: "SC6",
    status: r.uncertainApplied.length === 0 ? "pass" : "fail",
    numbers: {
      messages: labels.length,
      clear: r.clear,
      clearMatching: r.matching,
      accuracyPercent: Math.round(r.accuracy * 1000) / 10,
      uncertainApplied: r.uncertainApplied.length,
    },
    items: [
      ...r.uncertainApplied.map((id) => `applied without review: ${id}`),
      ...r.mismatched.map((id) => `outcome differs from the label: ${id}`),
    ],
    checklist: [],
  };
}
