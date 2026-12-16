// Run ownership between Claude Code sessions (U1; BR-RUN-9, BR-RUN-10; business-logic-model.md 5.1).
// Pure: the clock and the process check are parameters (BR-TIME-4), so P14 tests it without
// real processes. Used by startup cleanup and shutdown (U1) and by C5's guardRun (U3).
import type { OwnerStatus } from "../types.js";

/** A run with no activity for longer than this is closed as inactive (BR-RUN-9 (b)). */
export const INACTIVE_AFTER_MS = 24 * 60 * 60 * 1000;

export type RunOwner = {
  ownerInstance: string;
  ownerPid: number;
  lastActivityAt: string;
};
export type ServerSelf = { instance: string; pid: number };

export function ownerStatus(
  run: RunOwner,
  self: ServerSelf,
  now: Date,
  processExists: (pid: number) => boolean,
): OwnerStatus {
  if (run.ownerInstance === self.instance) return "OWN";
  // This process reused the PID of a dead owner, so that owner has ended.
  if (run.ownerPid === self.pid) return "ENDED";
  if (!processExists(run.ownerPid)) return "ENDED";
  if (now.getTime() - Date.parse(run.lastActivityAt) > INACTIVE_AFTER_MS)
    return "INACTIVE";
  return "LIVE_OTHER";
}

/** The close reason for a run another server may close, or null when it must stay open. */
export function closeReasonFor(
  status: OwnerStatus,
): "session_ended" | "inactive" | null {
  if (status === "ENDED") return "session_ended";
  if (status === "INACTIVE") return "inactive";
  return null;
}
