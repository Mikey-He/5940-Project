// The copy helper (U6 code generation plan step 13; nfr-design-patterns.md section 1.2).
// SQLite is reached through src/db.ts only (BR-DB-3).
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { close, migrate, open, openReadOnly, type Db } from "../../src/db.js";
import { createRun, type Run } from "../../demo/runs.js";
import { main, saveCopy, SaveError } from "../../demo/save.js";

// Tests here create and copy SQLite files, which can take several seconds on the Windows runners
// while other files run in parallel (CI run 49723668833). This file allows 20 s per test; every
// other file keeps Vitest's 5 s default, so a test that becomes slow elsewhere still fails.
vi.setConfig({ testTimeout: 20_000 });

let dir: string;
let run: Run;
let livePath: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "jaa-save-"));
  run = createRun(join(dir, "demo-results"));
  livePath = join(dir, "data", "jobapp.db");
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** A live database in WAL mode with rows only in the -wal file, and its two logs. */
function live(rows = 50): Db {
  mkdirSync(join(dir, "data"), { recursive: true });
  const db = open(livePath);
  migrate(db);
  db.raw.exec("PRAGMA wal_autocheckpoint = 0");
  db.raw.exec("CREATE TABLE probe (x INTEGER NOT NULL) STRICT");
  const insert = db.raw.prepare("INSERT INTO probe (x) VALUES (?)");
  db.raw.exec("BEGIN");
  for (let i = 0; i < rows; i++) insert.run(i);
  db.raw.exec("COMMIT");
  writeFileSync(join(dir, "data", "jobapp.log"), "log line\n");
  writeFileSync(join(dir, "data", "jobapp.log.1"), "older line\n");
  return db;
}

function probeRows(path: string): number {
  const db = openReadOnly(path);
  try {
    const row = db.raw.prepare("SELECT count(*) AS n FROM probe").get() as {
      n: number;
    };
    return row.n;
  } finally {
    close(db);
  }
}

describe("demo:save (patterns 1.2)", () => {
  it("copies the database while Claude Code still has it open, rows in the log included", () => {
    const db = live();
    try {
      expect(existsSync(`${livePath}-wal`)).toBe(true);
      const result = saveCopy("a", livePath, run);
      db.raw.prepare("INSERT INTO probe (x) VALUES (?)").run(-1);
      expect(result.database).toBe(join(run.path, "db", "a.db"));
    } finally {
      close(db);
    }
    expect(probeRows(join(run.path, "db", "a.db"))).toBe(50);
  });

  it("leaves the copy in rollback journal mode with no side files", () => {
    close(live());
    saveCopy("tracking", livePath, run);
    const copy = join(run.path, "db", "tracking.db");
    const db = openReadOnly(copy);
    try {
      const row = db.raw.prepare("PRAGMA journal_mode").get() as {
        journal_mode: string;
      };
      expect(row.journal_mode).toBe("delete");
    } finally {
      close(db);
    }
    for (const suffix of ["-wal", "-shm", "-journal"])
      expect(existsSync(`${copy}${suffix}`)).toBe(false);
  });

  it("copies both log files beside the database", () => {
    close(live());
    const result = saveCopy("b", livePath, run);
    expect(result.logs.map((p) => p.slice(run.path.length + 4))).toEqual([
      "b.jobapp.log",
      "b.jobapp.log.1",
    ]);
    expect(readFileSync(join(run.path, "db", "b.jobapp.log.1"), "utf8")).toBe(
      "older line\n",
    );
  });

  it("copies only the logs that exist", () => {
    close(live());
    rmSync(join(dir, "data", "jobapp.log.1"));
    expect(saveCopy("c", livePath, run).logs).toHaveLength(1);
  });

  it("refuses to overwrite and leaves the run unchanged", () => {
    close(live());
    saveCopy("q1", livePath, run);
    const before = readdirSync(join(run.path, "db")).sort();
    writeFileSync(join(dir, "data", "jobapp.log"), "changed\n");
    expect(() => saveCopy("q1", livePath, run)).toThrow(SaveError);
    expect(() => saveCopy("q1", livePath, run)).toThrow(/never overwritten/);
    expect(readdirSync(join(run.path, "db")).sort()).toEqual(before);
    expect(readFileSync(join(run.path, "db", "q1.jobapp.log"), "utf8")).toBe(
      "log line\n",
    );
  });

  it("refuses a log copy that would overwrite, before copying the database", () => {
    close(live());
    writeFileSync(join(run.path, "db", "q2.jobapp.log"), "earlier\n");
    expect(() => saveCopy("q2", livePath, run)).toThrow(/q2\.jobapp\.log/);
    expect(existsSync(join(run.path, "db", "q2.db"))).toBe(false);
  });

  it("refuses an unknown name and a missing database", () => {
    close(live());
    expect(() => saveCopy("d", livePath, run)).toThrow(/Usage/);
    expect(() => saveCopy("a", join(dir, "none.db"), run)).toThrow(
      /no database file/,
    );
    expect(readdirSync(join(run.path, "db"))).toEqual([]);
  });

  it.skipIf(process.platform === "win32")(
    "makes the copies owner-only on macOS and Linux (BR-DB-2)",
    () => {
      close(live());
      const result = saveCopy("a", livePath, run);
      for (const file of [result.database, ...result.logs])
        expect(statSync(file).mode & 0o777, file).toBe(0o600);
    },
  );

  it("saves into the latest run from the command line, and exits 1 on misuse", () => {
    close(live());
    const later = createRun(join(dir, "demo-results"));
    expect(main(["a", livePath], join(dir, "demo-results"))).toBe(0);
    expect(existsSync(join(later.path, "db", "a.db"))).toBe(true);
    expect(existsSync(join(run.path, "db", "a.db"))).toBe(false);
    expect(main(["a"], join(dir, "demo-results"))).toBe(1);
    expect(main(["a", livePath, "extra"], join(dir, "demo-results"))).toBe(1);
    expect(main(["a", livePath], join(dir, "empty"))).toBe(1);
  });
});
