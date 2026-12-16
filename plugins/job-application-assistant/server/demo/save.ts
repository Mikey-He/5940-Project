// The copy helper, `npm run demo:save -- <name> <database path>` (U6 logical component L5;
// nfr-design-patterns.md section 1.2). It copies a plugin data folder into the latest run while
// Claude Code may still be running: the database through `VACUUM INTO` on a read-only handle,
// then the log files beside it. It never writes to the source and never overwrites a copy.
import {
  chmodSync,
  constants,
  copyFileSync,
  existsSync,
  rmSync,
} from "node:fs";
import { dirname, join } from "node:path";
import { close, openReadOnly } from "../src/db.js";
import { isEntry } from "./cli.js";
import { latestRun, resultsDir, runName, type Run } from "./runs.js";

export const SAVE_NAMES = ["a", "b", "c", "tracking", "q1", "q2"] as const;
export type SaveName = (typeof SAVE_NAMES)[number];
const LOG_FILES = ["jobapp.log", "jobapp.log.1"] as const;
const USAGE = `Usage: npm run demo:save -- <${SAVE_NAMES.join("|")}> <database path>`;

/** A refusal with a message for the teammate; it names files and rules, never data. */
export class SaveError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "SaveError";
  }
}

export type SaveResult = { database: string; logs: string[] };

function isSaveName(name: string): name is SaveName {
  return (SAVE_NAMES as readonly string[]).includes(name);
}

/** Copies one data folder into `run`'s db/ folder (patterns 1.2 steps 1 to 5). */
export function saveCopy(
  name: string,
  dbPath: string,
  run: Run,
  platform: NodeJS.Platform = process.platform,
): SaveResult {
  if (!isSaveName(name)) throw new SaveError(USAGE);
  if (!existsSync(dbPath))
    throw new SaveError(`There is no database file at ${dbPath}.`);
  const dbDir = join(run.path, "db");
  const database = join(dbDir, `${name}.db`);
  const logs = LOG_FILES.map((file) => ({
    from: join(dirname(dbPath), file),
    to: join(dbDir, `${name}.${file}`),
  })).filter((log) => existsSync(log.from));
  // Every target is checked before anything is written, so a refusal leaves the run unchanged.
  for (const target of [database, ...logs.map((log) => log.to)])
    if (existsSync(target))
      throw new SaveError(
        `${target} already exists in ${runName(run.number)}; copies are never overwritten. Start a new run to save again.`,
      );

  // Step 1 and 2: a consistent copy, including changes still in the write-ahead log.
  const source = openReadOnly(dbPath);
  try {
    source.raw.prepare("VACUUM INTO ?").run(database);
  } finally {
    close(source);
  }

  // Step 3: the copy must be in rollback mode, so the scorer opens it without side files.
  const copy = openReadOnly(database);
  let mode: string;
  try {
    const row = copy.raw.prepare("PRAGMA journal_mode").get() as {
      journal_mode: string;
    };
    mode = row.journal_mode;
  } finally {
    close(copy);
  }
  if (mode !== "delete") {
    rmSync(database, { force: true });
    throw new SaveError(
      `The copy of ${name} was not in rollback journal mode and was removed. Close Claude Code and save again.`,
    );
  }

  // Step 4: the logs beside the database.
  for (const log of logs)
    copyFileSync(log.from, log.to, constants.COPYFILE_EXCL);

  // Step 5: owner-only, like U1's own files (BR-DB-2), although the data is synthetic.
  const written = [database, ...logs.map((log) => log.to)];
  if (platform !== "win32") for (const file of written) chmodSync(file, 0o600);
  return { database, logs: logs.map((log) => log.to) };
}

export function main(
  argv: readonly string[],
  dir: string = resultsDir(),
): number {
  try {
    const [name, dbPath, ...rest] = argv;
    if (name === undefined || dbPath === undefined || rest.length > 0)
      throw new SaveError(USAGE);
    const run = latestRun(dir);
    const result = saveCopy(name, dbPath, run);
    console.log(
      `Saved ${name} into ${runName(run.number)}/db/ (database and ${result.logs.length} log file${result.logs.length === 1 ? "" : "s"}).`,
    );
    return 0;
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    return 1;
  }
}

if (isEntry("save")) process.exitCode = main(process.argv.slice(2));
