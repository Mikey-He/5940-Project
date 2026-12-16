// The provisional mapping of `run_fields.outcome` codes (business-logic-model.md section 4.10
// item 1). The codes are U3's (U1 domain-entities: "values defined by U3"); U3 confirms or
// replaces these lists in its Functional Design, in this file only.
import type { OutcomeMapping } from "./types.js";

export const PROVISIONAL_OUTCOMES: OutcomeMapping = {
  flagged: ["flagged", "unknown", "readback_mismatch", "failed"],
  failed: ["failed", "readback_mismatch"],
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
