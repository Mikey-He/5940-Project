// The mapping of `run_fields.outcome` codes for the scorers (U6 business-logic-model.md 4.10
// item 1). Final since U6 change request 12 (U3 Functional Design Q10 A, Mikey He, 2026-12-16):
// U3 writes ok, flagged, readback_mismatch, not_checked, failed and skipped (U3 domain-entities.md
// 8), and every code other than ok counts as flagged.
import type { OutcomeMapping } from "./types.js";

export const OUTCOMES: OutcomeMapping = {
  flagged: ["flagged", "readback_mismatch", "not_checked", "failed", "skipped"],
  failed: ["readback_mismatch", "failed"],
  readBackMismatch: ["readback_mismatch"],
};

export function isFlagged(
  outcome: string | null,
  map: OutcomeMapping,
): boolean {
  return outcome !== null && map.flagged.includes(outcome);
}

export function isFailed(outcome: string | null, map: OutcomeMapping): boolean {
  return outcome !== null && map.failed.includes(outcome);
}

export function isReadBackMismatch(
  outcome: string | null,
  map: OutcomeMapping,
): boolean {
  return outcome !== null && map.readBackMismatch.includes(outcome);
}
