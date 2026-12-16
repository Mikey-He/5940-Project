// Repository (U1 plan step 10): P2, P11, the index list, migrations, transactions and run helpers
// (BR-DB-3 to BR-DB-6, BR-MIG-1 to BR-MIG-6, BR-DEL-1 to BR-DEL-5, BR-VAL-6).
import {
  existsSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  DELETE_ORDER,
  MIGRATIONS,
  RowInvalidError,
  SchemaTooNewError,
  SchemaTooOldError,
  StoredRowInvalidError,
  TransactionUseError,
  all,
  close,
  closeRuns,
  count,
  deleteAll,
  disableRule,
  enabledRule,
  failRule,
  insert,
  isBusy,
  migrate,
  newestRules,
  open,
  openReadOnly,
  openRuns,
  schemaVersion,
  vacuum,
  withRead,
  withWrite,
  type Db,
} from "../src/db.js";
import { TABLE_NAMES, newId, type Row } from "../src/core/schema.js";
import { INSERT_ORDER, datasetArb, type Dataset } from "./arbitraries.js";
import { PROPERTY_TIMEOUT_MS, check } from "./pbt.js";

// Tests here create and copy SQLite files, which can take several seconds on the Windows runners
// while other files run in parallel (CI run 49723668833). This file allows 20 s per test; every
// other file keeps Vitest's 5 s default, so a test that becomes slow elsewhere still fails.
vi.setConfig({ testTimeout: 20_000 });

const TS = "2026-12-15T20:09:00Z";
const LATER = "2026-12-16T21:00:00Z";

function memoryDb(): Db {
  const db = open(":memory:");
  migrate(db);
  return db;
}

function insertDataset(db: Db, data: Dataset): void {
  withWrite(db, () => {
    for (const table of INSERT_ORDER) {
      for (const row of data[table]) insert(db, table, row as never);
    }
  });
}

const run = (over: Partial<Row<"runs">> = {}): Row<"runs"> => ({
  id: newId("run"),
  mode: "browser",
  owner_pid: 4242,
  owner_instance: newId("server"),
  started_at: TS,
  last_activity_at: TS,
  closed_at: null,
  close_reason: null,
  ...over,
});

const page = (
  runId: string,
  pageIndex: number,
  over: Partial<Row<"run_pages">> = {},
): Row<"run_pages"> => ({
  run_id: runId,
  page_index: pageIndex,
  page_fingerprint: "pf_0123456789abcdef",
  url_host: "jobs.example.com",
  state: "planned",
  field_count: 6,
  planned_at: TS,
  filled_at: null,
  verified_at: null,
  closed_at: null,
  close_reason: null,
  ...over,
});

let db: Db;
beforeEach(() => {
  db = memoryDb();
});
afterEach(() => {
  close(db);
});

describe("P2: every table round-trips through the repository (BR-DB, BR-VAL-6)", () => {
  it(
    "reads back exactly the generated rows of all 15 tables",
    () => {
      check(
        fc.property(datasetArb(), (data) => {
          const fresh = memoryDb();
          try {
            insertDataset(fresh, data);
            for (const table of TABLE_NAMES) {
              expect(all(fresh, table)).toEqual(data[table]);
            }
          } finally {
            close(fresh);
          }
        }),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  it(
    "the generator reaches every table",
    () => {
      const seen = new Set<string>();
      fc.assert(
        fc.property(datasetArb(), (data) => {
          for (const t of TABLE_NAMES) if (data[t].length > 0) seen.add(t);
        }),
        { numRuns: 200, seed: 1 },
      );
      expect([...seen].sort()).toEqual([...TABLE_NAMES].sort());
    },
    PROPERTY_TIMEOUT_MS,
  );
});

describe("P11: deleteAll empties every table and reports the counts (BR-DEL)", () => {
  it(
    "deletes exactly the inserted rows per table",
    () => {
      check(
        fc.property(datasetArb(), (data) => {
          const fresh = memoryDb();
          try {
            insertDataset(fresh, data);
            const counts = deleteAll(fresh);
            for (const table of TABLE_NAMES) {
              expect(counts[table]).toBe(data[table].length);
              expect(count(fresh, table)).toBe(0);
            }
            expect(schemaVersion(fresh)).toBe(MIGRATIONS.length);
          } finally {
            close(fresh);
          }
        }),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  it("lists every table once, children before parents", () => {
    expect([...DELETE_ORDER].sort()).toEqual([...TABLE_NAMES].sort());
    expect(DELETE_ORDER.indexOf("run_fields")).toBeLessThan(
      DELETE_ORDER.indexOf("run_pages"),
    );
    expect(DELETE_ORDER.indexOf("status_changes")).toBeLessThan(
      DELETE_ORDER.indexOf("processed_messages"),
    );
  });

  it("deletes nothing when one delete fails (BR-DEL-1)", () => {
    withWrite(db, () => {
      insert(db, "questionnaire", {
        id: 1,
        data: {
          roles: [],
          industries: [],
          locations: [],
          arrangements: ["remote"],
          minPay: null,
          mustHaves: [],
          niceToHaves: [],
          weights: { skills: 0.5, interest: 0.3, niceToHaves: 0.2 },
          noResponseDays: 21,
        },
        saved_at: TS,
      });
      insert(db, "runs", run());
    });
    db.raw.exec(
      "CREATE TRIGGER no_delete BEFORE DELETE ON questionnaire BEGIN SELECT RAISE(ABORT, 'blocked'); END",
    );
    expect(() => deleteAll(db)).toThrow();
    expect(count(db, "runs")).toBe(1);
    expect(count(db, "questionnaire")).toBe(1);
  });

  it("VACUUM runs outside a transaction and never throws", () => {
    expect(vacuum(db)).toBe(true);
    expect(withWrite(db, () => vacuum(db))).toBe(false);
    const closed = open(":memory:");
    close(closed);
    expect(vacuum(closed)).toBe(false);
  });
});

describe("migrations 1 to 3 (BR-MIG, U1-PERF-4)", () => {
  it("creates the 16 tables as STRICT tables and sets user_version to 3", () => {
    const tables = db.raw
      .prepare(
        "SELECT name, sql FROM sqlite_master WHERE type = 'table' ORDER BY name",
      )
      .all() as { name: string; sql: string }[];
    expect(tables.map((t) => t.name)).toEqual([...TABLE_NAMES].sort());
    for (const t of tables) expect(t.sql).toMatch(/\)\s*STRICT$/);
    expect(tables).toHaveLength(16);
    expect(MIGRATIONS).toHaveLength(3);
    expect(schemaVersion(db)).toBe(3);
  });

  it("migration 2 adds immigration_facts and drops the removed categories' answers (U2 change request 1)", () => {
    const fresh = open(":memory:");
    try {
      expect(migrate(fresh, MIGRATIONS.slice(0, 1))).toBe(1);
      const add = fresh.raw.prepare(
        "INSERT INTO sensitive_answers (category, id, question, answer, saved_at) VALUES (?, ?, 'Q?', 'A', '2026-12-16T00:00:00Z')",
      );
      for (const category of ["sponsorship", "work_authorization", "veteran"])
        add.run(category, newId("sensitive"));
      expect(migrate(fresh)).toBe(3);
      expect(
        fresh.raw.prepare("SELECT category FROM sensitive_answers").all(),
      ).toEqual([{ category: "veteran" }]);
      expect(count(fresh, "immigration_facts")).toBe(0);
    } finally {
      close(fresh);
    }
  });

  it("creates exactly the index list of nfr-design-patterns.md 3.2", () => {
    const named = db.raw
      .prepare(
        "SELECT name, tbl_name, sql FROM sqlite_master WHERE type = 'index' AND sql IS NOT NULL ORDER BY name",
      )
      .all() as { name: string; tbl_name: string; sql: string }[];
    expect(named.map((i) => `${i.tbl_name}.${i.name}`)).toEqual([
      "answers.idx_answers_scope",
      "applications.idx_applications_status",
      "pending_updates.idx_pending_updates_application_id",
      "profile_records.idx_profile_records_section",
      "rankings.idx_rankings_job_id",
      "rules.idx_rules_control_fingerprint",
      "rules.idx_rules_one_enabled",
      "run_fields.idx_run_fields_rule_id",
      "runs.idx_runs_open",
      "status_changes.idx_status_changes_application_id",
      "status_changes.idx_status_changes_message_id",
    ]);
    expect(named.find((i) => i.name === "idx_runs_open")?.sql).toContain(
      "WHERE closed_at IS NULL",
    );
    expect(named.find((i) => i.name === "idx_rules_one_enabled")?.sql).toMatch(
      /^CREATE UNIQUE INDEX .* WHERE enabled = 1$/,
    );

    // Automatic indexes from primary keys and unique columns, by table and columns.
    const auto: string[] = [];
    for (const table of TABLE_NAMES) {
      const list = db.raw.prepare(`PRAGMA index_list("${table}")`).all() as {
        name: string;
        origin: string;
      }[];
      for (const idx of list.filter((i) => i.origin !== "c")) {
        const cols = (
          db.raw.prepare(`PRAGMA index_info("${idx.name}")`).all() as {
            name: string;
          }[]
        ).map((c) => c.name);
        auto.push(`${table}(${cols.join(",")})`);
      }
    }
    expect(auto.sort()).toEqual(
      [
        "applications(id)",
        "applications(job_id)",
        "applications(link_key)",
        "answers(id)",
        "documents(id)",
        "documents(kind)",
        "jobs(id)",
        "jobs(link_key)",
        "pending_updates(id)",
        "processed_messages(message_id)",
        "profile_records(dedupe_key)",
        "profile_records(id)",
        "rankings(id)",
        "rules(id)",
        "run_fields(run_id,page_index,ref)",
        "run_pages(run_id,page_index)",
        "runs(id)",
        "sensitive_answers(category)",
        "sensitive_answers(id)",
        "status_changes(id)",
      ].sort(),
    );
  });

  it("enforces foreign keys", () => {
    expect(() =>
      withWrite(db, () => insert(db, "run_pages", page(newId("run"), 0))),
    ).toThrow();
    expect(count(db, "run_pages")).toBe(0);
  });

  it("applies nothing on a second run", () => {
    expect(migrate(db)).toBe(3);
    expect(schemaVersion(db)).toBe(3);
  });

  it("refuses data from a newer plugin (BR-MIG-4)", () => {
    db.raw.exec("PRAGMA user_version = 4");
    expect(() => migrate(db)).toThrow(SchemaTooNewError);
    expect(schemaVersion(db)).toBe(4);
  });

  it("rolls back a failing migration and keeps earlier ones (BR-MIG-3)", () => {
    const fresh = open(":memory:");
    try {
      const failing = [
        ...MIGRATIONS,
        (d: Db) => {
          d.raw.exec("CREATE TABLE half_done (x INTEGER) STRICT");
          throw new Error("migration 4 failed");
        },
      ];
      expect(() => migrate(fresh, failing)).toThrow("migration 4 failed");
      expect(schemaVersion(fresh)).toBe(3);
      const half = fresh.raw
        .prepare("SELECT name FROM sqlite_master WHERE name = 'half_done'")
        .all();
      expect(half).toEqual([]);
    } finally {
      close(fresh);
    }
  });
});

const rule = (over: Partial<Row<"rules">> = {}): Row<"rules"> => ({
  id: newId("rule"),
  control_fingerprint: "cf_0123456789abcdef",
  label: "School *",
  field_type: "combobox",
  steps: [
    { type: "type", target: "control", value: "{{profile.education.school}}" },
    { type: "read_back", target: "control" },
  ],
  enabled: 1,
  failures: 0,
  created_at: TS,
  disabled_at: null,
  ...over,
});

describe("migration 3 and the rule helpers (U4 nfr-design-patterns.md 2.1 to 2.3)", () => {
  it("upgrades a version-2 database: new columns with defaults, one enabled rule per control", () => {
    const fresh = open(":memory:");
    try {
      expect(migrate(fresh, MIGRATIONS.slice(0, 2))).toBe(2);
      const add = fresh.raw.prepare(
        'INSERT INTO rules (id, control_fingerprint, steps, enabled, failures, created_at, disabled_at) VALUES (?, ?, \'[{"type":"read_back","target":"control"}]\', ?, 0, ?, NULL)',
      );
      const older = newId("rule");
      const newer = newId("rule");
      const other = newId("rule");
      const off = newId("rule");
      add.run(older, "cf_aaaaaaaaaaaaaaaa", 1, TS);
      add.run(newer, "cf_aaaaaaaaaaaaaaaa", 1, TS);
      add.run(other, "cf_bbbbbbbbbbbbbbbb", 1, TS);
      add.run(off, "cf_aaaaaaaaaaaaaaaa", 0, TS);
      expect(migrate(fresh)).toBe(3);
      const rows = all(fresh, "rules");
      const byId = new Map(rows.map((r) => [r.id, r]));
      expect(rows.every((r) => r.label === "" && r.field_type === "text")).toBe(
        true,
      );
      expect(byId.get(newer)?.enabled).toBe(1);
      expect(byId.get(other)?.enabled).toBe(1);
      expect(byId.get(older)?.enabled).toBe(0);
      expect(byId.get(older)?.disabled_at).toMatch(
        /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\dZ$/,
      );
      expect(byId.get(off)?.disabled_at).toBeNull();
    } finally {
      close(fresh);
    }
  });

  it("refuses a second enabled rule for a control and allows any number of disabled ones", () => {
    withWrite(db, () => insert(db, "rules", rule()));
    expect(() => withWrite(db, () => insert(db, "rules", rule()))).toThrow();
    withWrite(db, () => {
      insert(db, "rules", rule({ enabled: 0, disabled_at: TS }));
      insert(db, "rules", rule({ enabled: 0, disabled_at: TS }));
      insert(db, "rules", rule({ control_fingerprint: "cf_fedcba9876543210" }));
    });
    expect(count(db, "rules")).toBe(4);
  });

  it("finds the enabled rule, disables it once, and counts failed read-backs", () => {
    const r = rule();
    withWrite(db, () => insert(db, "rules", r));
    expect(withRead(db, () => enabledRule(db, r.control_fingerprint))?.id).toBe(
      r.id,
    );
    expect(withRead(db, () => enabledRule(db, "cf_ffffffffffffffff"))).toBe(
      undefined,
    );
    expect(withWrite(db, () => disableRule(db, r.id, LATER))).toBe(true);
    expect(withWrite(db, () => disableRule(db, r.id, TS))).toBe(false);
    expect(withRead(db, () => enabledRule(db, r.control_fingerprint))).toBe(
      undefined,
    );
    expect(withWrite(db, () => failRule(db, r.id, TS))).toBe(1);
    expect(withWrite(db, () => failRule(db, newId("rule"), TS))).toBe(0);
    const [stored] = all(db, "rules");
    expect(stored).toMatchObject({
      enabled: 0,
      failures: 1,
      disabled_at: LATER,
    });
  });

  it("lists the newest rules first, up to the limit", () => {
    const first = rule({ created_at: TS, enabled: 0, disabled_at: TS });
    const second = rule({ created_at: LATER });
    const third = rule({
      created_at: LATER,
      control_fingerprint: "cf_fedcba9876543210",
    });
    withWrite(db, () => {
      for (const r of [first, second, third]) insert(db, "rules", r);
    });
    expect(withRead(db, () => newestRules(db, 10)).map((r) => r.id)).toEqual([
      third.id,
      second.id,
      first.id,
    ]);
    expect(withRead(db, () => newestRules(db, 1))).toHaveLength(1);
  });
});

describe("transactions (1.1, BR-DB-4, BR-DB-6)", () => {
  it("commits a synchronous callback and returns its result", () => {
    const r = run();
    expect(withWrite(db, () => (insert(db, "runs", r), "done"))).toBe("done");
    expect(all(db, "runs")).toEqual([r]);
    expect(withRead(db, () => count(db, "runs"))).toBe(1);
  });

  it("writes nothing when the callback throws", () => {
    expect(() =>
      withWrite(db, () => {
        insert(db, "runs", run());
        throw new Error("stop");
      }),
    ).toThrow("stop");
    expect(count(db, "runs")).toBe(0);
    expect(db.inTransaction).toBe(false);
  });

  it("refuses nesting", () => {
    expect(() => withWrite(db, () => withWrite(db, () => 1))).toThrow(
      TransactionUseError,
    );
    expect(() => withWrite(db, () => withRead(db, () => 1))).toThrow(
      TransactionUseError,
    );
    expect(db.inTransaction).toBe(false);
  });

  it("refuses an asynchronous callback and rolls back what it wrote", () => {
    expect(() =>
      withWrite(db, async () => {
        insert(db, "runs", run());
        await Promise.resolve();
      }),
    ).toThrow(TransactionUseError);
    expect(count(db, "runs")).toBe(0);
  });

  it("rejects an invalid row before writing, naming only the table", () => {
    const bad = run({ owner_pid: 0 });
    let caught: unknown;
    try {
      withWrite(db, () => insert(db, "runs", bad));
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(RowInvalidError);
    expect((caught as Error).message).not.toContain(bad.id);
    expect(count(db, "runs")).toBe(0);
  });
});

describe("rows are validated on read (BR-VAL-6)", () => {
  it("never returns a stored row that breaks its schema", () => {
    const secret = "planted-value@example.com";
    db.raw
      .prepare(
        'INSERT INTO answers (id, question, "text", scope_kind, scope_value, word_count, saved_at) VALUES (?, ?, ?, ?, ?, ?, ?)',
      )
      .run(newId("answer"), secret, "text", "nowhere", null, 1, TS);
    let caught: unknown;
    try {
      all(db, "answers");
    } catch (err) {
      caught = err;
    }
    expect(caught).toBeInstanceOf(StoredRowInvalidError);
    expect((caught as Error).message).not.toContain(secret);
  });

  it("treats unreadable JSON as an invalid row", () => {
    db.raw
      .prepare(
        "INSERT INTO questionnaire (id, data, saved_at) VALUES (1, ?, ?)",
      )
      .run("{not json", TS);
    expect(() => all(db, "questionnaire")).toThrow(StoredRowInvalidError);
  });
});

describe("run helpers (BR-RUN-9, BR-RUN-12)", () => {
  it("lists open runs, optionally of one instance", () => {
    const mine = run();
    const other = run();
    const closed = run({ closed_at: TS, close_reason: "done" });
    withWrite(db, () => {
      for (const r of [mine, other, closed]) insert(db, "runs", r);
    });
    expect(openRuns(db).map((r) => r.id)).toEqual([mine.id, other.id]);
    expect(openRuns(db, mine.owner_instance).map((r) => r.id)).toEqual([
      mine.id,
    ]);
  });

  it("closes runs and their open pages as abandoned with the reason", () => {
    const target = run();
    const untouched = run();
    withWrite(db, () => {
      insert(db, "runs", target);
      insert(db, "runs", untouched);
      insert(
        db,
        "run_pages",
        page(target.id, 0, {
          state: "closed",
          closed_at: TS,
          close_reason: "next_page",
        }),
      );
      insert(db, "run_pages", page(target.id, 1, { state: "filled" }));
      insert(db, "run_pages", page(untouched.id, 0));
    });
    const counts = withWrite(db, () =>
      closeRuns(db, [target.id], "session_ended", LATER),
    );
    expect(counts).toEqual({ runs: 1, pages: 1 });
    const runs = all(db, "runs");
    expect(runs.find((r) => r.id === target.id)).toMatchObject({
      closed_at: LATER,
      close_reason: "session_ended",
    });
    expect(runs.find((r) => r.id === untouched.id)?.closed_at).toBeNull();
    const pages = all(db, "run_pages");
    expect(pages[0]).toMatchObject({
      close_reason: "next_page",
      closed_at: TS,
    });
    expect(pages[1]).toMatchObject({
      state: "closed",
      closed_at: LATER,
      close_reason: "session_ended",
    });
    expect(pages[2]?.state).toBe("planned");
    // A second close changes nothing.
    expect(
      withWrite(db, () => closeRuns(db, [target.id], "inactive", LATER)),
    ).toEqual({ runs: 0, pages: 0 });
  });
});

describe("files and the busy timeout (BR-DB-5, BR-DB-6; C2, C3)", () => {
  let dir: string;
  beforeEach(() => {
    dir = mkdtempSync(join(tmpdir(), "jobapp-db-"));
  });
  afterEach(() => {
    rmSync(dir, { recursive: true, force: true });
  });

  it("opens a file database in WAL mode with foreign keys on", () => {
    const fileDb = open(join(dir, "jobapp.db"));
    try {
      expect(fileDb.raw.prepare("PRAGMA journal_mode").get()).toEqual({
        journal_mode: "wal",
      });
      expect(fileDb.raw.prepare("PRAGMA foreign_keys").get()).toEqual({
        foreign_keys: 1,
      });
      expect(fileDb.raw.prepare("PRAGMA busy_timeout").get()).toEqual({
        timeout: 2000,
      });
    } finally {
      close(fileDb);
    }
  });

  it("fails a blocked write after the timeout with SQLite's busy code, writing nothing", () => {
    const path = join(dir, "jobapp.db");
    const a = open(path);
    const b = open(path, { busyTimeoutMs: 100 });
    try {
      migrate(a);
      a.raw.exec("BEGIN IMMEDIATE");
      let caught: unknown;
      try {
        withWrite(b, () => insert(b, "runs", run()));
      } catch (err) {
        caught = err;
      }
      expect(isBusy(caught)).toBe(true);
      expect(b.inTransaction).toBe(false);
      a.raw.exec("ROLLBACK");
      expect(count(b, "runs")).toBe(0);
    } finally {
      close(b);
      close(a);
    }
  });

  it("recognizes busy errors by code only", () => {
    expect(isBusy({ errcode: 5 })).toBe(true);
    expect(isBusy({ errcode: 517 })).toBe(true); // SQLITE_BUSY_SNAPSHOT
    expect(isBusy({ errcode: 6 })).toBe(false);
    expect(isBusy(new Error("database is locked"))).toBe(false);
    expect(isBusy(null)).toBe(false);
  });

  it("refuses a negative busy timeout", () => {
    expect(() => open(join(dir, "x.db"), { busyTimeoutMs: -1 })).toThrow(
      RangeError,
    );
  });
});

// U6 Code Generation step 2: openReadOnly (U6 nfr-design-patterns.md 4.1, U6-REL-1).
describe("openReadOnly", () => {
  let roDir: string;
  beforeEach(() => {
    roDir = mkdtempSync(join(tmpdir(), "jobapp-ro-"));
  });
  afterEach(() => {
    rmSync(roDir, { recursive: true, force: true });
  });

  /** A closed, migrated database file with one stored setting row. */
  function storedDb(version?: number): string {
    const path = join(roDir, "data.db");
    const db = open(path);
    migrate(db);
    if (version !== undefined) db.raw.exec(`PRAGMA user_version = ${version}`);
    close(db);
    return path;
  }

  it("reads a database of this build's version", () => {
    const db = openReadOnly(storedDb());
    try {
      expect(schemaVersion(db)).toBe(MIGRATIONS.length);
      expect(count(db, "applications")).toBe(0);
    } finally {
      close(db);
    }
  });

  it("refuses every write with SQLite's read-only error", () => {
    const db = openReadOnly(storedDb());
    try {
      let code: unknown;
      try {
        db.raw.exec("CREATE TABLE extra (x INTEGER)");
      } catch (err) {
        code = (err as { errcode?: unknown }).errcode;
      }
      expect(typeof code === "number" && (code & 0xff) === 8).toBe(true); // SQLITE_READONLY
      expect(() => deleteAll(db)).toThrow();
    } finally {
      close(db);
    }
  });

  it("leaves the file's bytes and modification time unchanged", () => {
    const path = storedDb();
    const bytes = readFileSync(path);
    const mtime = statSync(path).mtimeMs;
    const db = openReadOnly(path);
    try {
      for (const table of TABLE_NAMES) all(db, table);
      withRead(db, () => count(db, "runs"));
    } finally {
      close(db);
    }
    expect(readFileSync(path).equals(bytes)).toBe(true);
    expect(statSync(path).mtimeMs).toBe(mtime);
  });

  it("refuses a newer schema version", () => {
    expect(() => openReadOnly(storedDb(MIGRATIONS.length + 1))).toThrow(
      SchemaTooNewError,
    );
  });

  it("refuses an older schema version and never migrates it", () => {
    const path = storedDb(MIGRATIONS.length - 1);
    expect(() => openReadOnly(path)).toThrow(SchemaTooOldError);
    const db = open(path);
    try {
      expect(schemaVersion(db)).toBe(MIGRATIONS.length - 1);
    } finally {
      close(db);
    }
  });

  it("does not create a missing file", () => {
    const path = join(roDir, "missing.db");
    expect(() => openReadOnly(path)).toThrow();
    expect(existsSync(path)).toBe(false);
  });

  it("refuses a negative busy timeout", () => {
    expect(() => openReadOnly(storedDb(), { busyTimeoutMs: -1 })).toThrow(
      RangeError,
    );
  });
});
