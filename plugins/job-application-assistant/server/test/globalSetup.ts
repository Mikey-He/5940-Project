// Chooses the property-test seed once per test run and prints it from the main process, so it is
// shown on every run, passing or failing (BR-PBT-3). Test files read it with inject() (test/pbt.ts).
import type { TestProject } from "vitest/node";

declare module "vitest" {
  export interface ProvidedContext {
    pbtSeed: number;
    pbtRuns: number;
  }
}

function readInt(name: string, fallback: () => number): number {
  const raw = process.env[name];
  if (raw === undefined || raw.trim() === "") return fallback();
  const value = Number(raw);
  if (!Number.isSafeInteger(value))
    throw new Error(`${name} must be an integer`);
  return value;
}

// Chosen once per test run: with two Vitest projects (vitest.config.ts) this setup runs once per
// project, and both must get the same seed.
const SEED = readInt("PBT_SEED", () => Math.floor(Math.random() * 2 ** 31));
const RUNS = readInt("PBT_RUNS", () => 100);
let printed = false;

export default function setup(project: TestProject): void {
  project.provide("pbtSeed", SEED);
  project.provide("pbtRuns", RUNS);
  if (printed) return;
  printed = true;
  console.log(
    `[pbt] seed ${SEED}, runs ${RUNS} (replay with PBT_SEED=${SEED})`,
  );
}
