// Numbered run folders under demo-results/ (U6 nfr-design-patterns.md section 1.1, U6-REL-2;
// logical component L4). A run number only ever grows: a new run is created exclusively, so two
// starts can never share one, and no function here deletes or renames a run.
import { mkdirSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { repoRoot } from "./paths.js";

export const MAX_RUN = 999;
const RUN_NAME = /^run-(\d{3})$/;

export type Run = { number: number; path: string };

/** No run folder exists yet and `--new-run` was not given. */
export class NoRunError extends Error {
  constructor() {
    super(
      "There is no run folder yet. Start the server with --new-run to create run-001.",
    );
    this.name = "NoRunError";
  }
}

/** All 999 run numbers are used. */
export class RunsFullError extends Error {
  constructor() {
    super(
      `demo-results/ already holds run-${MAX_RUN}; no new run can be created.`,
    );
    this.name = "RunsFullError";
  }
}

export function resultsDir(root: string = repoRoot()): string {
  return join(root, "demo-results");
}

export function runName(n: number): string {
  return `run-${String(n).padStart(3, "0")}`;
}

/** The numbers of the run folders in `dir`, smallest first; other entries are ignored. */
export function runNumbers(dir: string): number[] {
  let names: string[];
  try {
    names = readdirSync(dir, { withFileTypes: true })
      .filter((e) => e.isDirectory())
      .map((e) => e.name);
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === "ENOENT") return [];
    throw err;
  }
  return names
    .map((name) => RUN_NAME.exec(name)?.[1])
    .filter((n): n is string => n !== undefined)
    .map(Number)
    .filter((n) => n >= 1)
    .sort((a, b) => a - b);
}

function prepare(run: Run): Run {
  mkdirSync(join(run.path, "submissions"), { recursive: true });
  mkdirSync(join(run.path, "db"), { recursive: true });
  return run;
}

/**
 * Creates the next run folder. The folder itself is created without `recursive`, so it fails
 * when another start took the number first; the next number is then tried.
 */
export function createRun(dir: string): Run {
  mkdirSync(dir, { recursive: true });
  let next = (runNumbers(dir).at(-1) ?? 0) + 1;
  for (; next <= MAX_RUN; next++) {
    const path = join(dir, runName(next));
    try {
      mkdirSync(path);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "EEXIST") continue;
      throw err;
    }
    return prepare({ number: next, path });
  }
  throw new RunsFullError();
}

/** The run with the highest number; `NoRunError` when there is none. */
export function latestRun(dir: string): Run {
  const last = runNumbers(dir).at(-1);
  if (last === undefined) throw new NoRunError();
  return prepare({ number: last, path: join(dir, runName(last)) });
}
