// U6 Code Generation step 1: the library behavior the demo copy helper relies on (U6
// nfr-design-patterns.md 1.2 and 4.1), confirmed on every CI job (Node 22.13.0 and 26.15.0 on
// three operating systems). Tests may not import node:sqlite (BR-DB-3), so SQLite is reached
// through src/db.ts: `open` for the live database (WAL mode) and `openReadOnly` for the source.
import { existsSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { close, migrate, open, openReadOnly, type Db } from "../../src/db.js";

// Tests here create and copy SQLite files, which can take several seconds on the Windows runners
// while other files run in parallel (CI run 49723668833). This file allows 20 s per test; every
// other file keeps Vitest's 5 s default, so a test that becomes slow elsewhere still fails.
vi.setConfig({ testTimeout: 20_000 });

const ROWS = 300;
let dir: string;

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "jaa-readonly-"));
});
afterEach(() => {
  rmSync(dir, { recursive: true, force: true });
});

/** A live database in WAL mode whose last ROWS rows are only in the -wal file. */
function liveWithUncheckpointedRows(path: string): Db {
  const live = open(path);
  migrate(live);
  live.raw.exec("PRAGMA wal_autocheckpoint = 0");
  live.raw.exec("CREATE TABLE probe (x INTEGER NOT NULL) STRICT");
  const insert = live.raw.prepare("INSERT INTO probe (x) VALUES (?)");
  // One transaction: one commit instead of ROWS commits, each a disk sync that took about 20 ms
  // on the Windows CI runners (the tests timed out there). With automatic checkpoints off, the
  // rows still sit only in the -wal file.
  live.raw.exec("BEGIN");
  for (let i = 0; i < ROWS; i++) insert.run(i);
  live.raw.exec("COMMIT");
  return live;
}

function vacuumInto(source: Db, target: string): void {
  source.raw.prepare("VACUUM INTO ?").run(target);
}

function probeRows(db: Db): number {
  const row = db.raw.prepare("SELECT count(*) AS n FROM probe").get() as {
    n: number;
  };
  return row.n;
}

function journalMode(db: Db): string {
  const row = db.raw.prepare("PRAGMA journal_mode").get() as {
    journal_mode: string;
  };
  return row.journal_mode;
}

const SIDE_FILES = ["-wal", "-shm", "-journal"];

describe("VACUUM INTO through a read-only handle (patterns 1.2)", () => {
  it("copies rows still in the write-ahead log while another connection has the source open", () => {
    const livePath = join(dir, "live.db");
    const live = liveWithUncheckpointedRows(livePath);
    try {
      expect(existsSync(`${livePath}-wal`)).toBe(true);
      const source = openReadOnly(livePath);
      try {
        vacuumInto(source, join(dir, "copy.db"));
      } finally {
        close(source);
      }
      // A write after the copy is not in it.
      live.raw.prepare("INSERT INTO probe (x) VALUES (?)").run(-1);
    } finally {
      close(live);
    }
    const copy = openReadOnly(join(dir, "copy.db"));
    try {
      expect(probeRows(copy)).toBe(ROWS);
    } finally {
      close(copy);
    }
  });

  it("copies a closed source", () => {
    const livePath = join(dir, "live.db");
    close(liveWithUncheckpointedRows(livePath));
    const source = openReadOnly(livePath);
    try {
      vacuumInto(source, join(dir, "copy.db"));
    } finally {
      close(source);
    }
    const copy = openReadOnly(join(dir, "copy.db"));
    try {
      expect(probeRows(copy)).toBe(ROWS);
    } finally {
      close(copy);
    }
  });

  it("writes a copy in rollback journal mode that opens read-only without side files", () => {
    const livePath = join(dir, "live.db");
    const live = liveWithUncheckpointedRows(livePath);
    const copyPath = join(dir, "copy.db");
    try {
      const source = openReadOnly(livePath);
      try {
        vacuumInto(source, copyPath);
      } finally {
        close(source);
      }
    } finally {
      close(live);
    }
    const copy = openReadOnly(copyPath);
    try {
      expect(journalMode(copy)).toBe("delete");
    } finally {
      close(copy);
    }
    for (const suffix of SIDE_FILES) {
      expect(existsSync(`${copyPath}${suffix}`)).toBe(false);
    }
  });

  it("refuses to write over an existing file", () => {
    const livePath = join(dir, "live.db");
    close(liveWithUncheckpointedRows(livePath));
    const copyPath = join(dir, "copy.db");
    const source = openReadOnly(livePath);
    try {
      vacuumInto(source, copyPath);
      expect(() => vacuumInto(source, copyPath)).toThrow();
    } finally {
      close(source);
    }
  });
});
