// Property-test settings (BR-PBT-3; PBT-08). test/globalSetup.ts picks the seed (PBT_SEED when
// set, otherwise random) and the run count (PBT_RUNS: 100 by default, 1000 nightly) once per run
// and prints them, so any failure can be replayed with `PBT_SEED=<seed> npm test`. fast-check
// also prints the seed and path on failure. Shrinking stays on (fast-check's default).
import fc from "fast-check";
import { inject } from "vitest";

export const PBT_SEED = inject("pbtSeed");
export const PBT_RUNS = inject("pbtRuns");

/** Time limit for property tests that build a database per run (1000 runs nightly). */
export const PROPERTY_TIMEOUT_MS = 120_000;

/** fc.assert with the shared seed and run count. */
export function check<Ts extends [unknown, ...unknown[]]>(
  property: fc.IProperty<Ts>,
  params: fc.Parameters<Ts> = {},
): void {
  fc.assert(property, { seed: PBT_SEED, numRuns: PBT_RUNS, ...params });
}

/** fc.assert for asynchronous properties, with the shared seed and run count. */
export async function checkAsync<Ts extends [unknown, ...unknown[]]>(
  property: fc.IAsyncProperty<Ts>,
  params: fc.Parameters<Ts> = {},
): Promise<void> {
  await fc.assert(property, { seed: PBT_SEED, numRuns: PBT_RUNS, ...params });
}
