// Lifecycle (U1 plan step 12): JOBAPP_DB check, owner-only files, the startup-cleanup half of P14,
// busy cleanup, shutdown and main() (BR-DB-1, BR-DB-2, BR-RUN-9, BR-RUN-12; U1-USE-2).
import { spawnSync } from "node:child_process";
import {
  chmodSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { PassThrough } from "node:stream";
import { fileURLToPath } from "node:url";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { newId, toTimestamp, type Row } from "../src/core/schema.js";
import { INACTIVE_AFTER_MS } from "../src/core/runOwner.js";
import {
  all,
  close,
  insert,
  migrate,
  open,
  withWrite,
  type Db,
} from "../src/db.js";
import { closeLog, openLog } from "../src/log.js";
import {
  SERVER_NAME,
  SERVER_VERSION,
  STARTUP_SENTENCES,
  checkDbPath,
  createShutdown,
  main,
  prepareFiles,
  processExists,
  startupCleanup,
} from "../src/lifecycle.js";
import { PROPERTY_TIMEOUT_MS, check } from "./pbt.js";

const POSIX = process.platform !== "win32";
const NOW = new Date("2026-12-15T20:00:00Z");

let dir: string;
let lines: Record<string, unknown>[];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "jobapp-life-"));
  lines = [];
  openLog(join(dir, "test.log"), {
    writeStderr: (l) => lines.push(JSON.parse(l) as Record<string, unknown>),
  });
});
afterEach(() => {
  closeLog();
  rmSync(dir, { recursive: true, force: true });
});

const events = () => lines.map((l) => l.event);

const run = (over: Partial<Row<"runs">> = {}): Row<"runs"> => ({
  id: newId("run"),
  mode: "browser",
  owner_pid: 4242,
  owner_instance: newId("server"),
  started_at: toTimestamp(NOW),
  last_activity_at: toTimestamp(NOW),
  closed_at: null,
  close_reason: null,
  ...over,
});

describe("checkDbPath (BR-DB-1, 5.3)", () => {
  it("names the fix when JOBAPP_DB is missing or empty", () => {
    for (const v of [undefined, ""]) {
      expect(checkDbPath(v)).toEqual({
        ok: false,
        code: "INVALID_INPUT",
        message: STARTUP_SENTENCES.dbPathMissing,
      });
    }
  });

  it("refuses relative paths, :memory:, file: URIs, other names and folders", () => {
    mkdirSync(join(dir, "folder.db"));
    for (const v of [
      "jobapp.db",
      "./data/jobapp.db",
      ":memory:",
      "file:jobapp.db",
      "file:///tmp/jobapp.db",
      join(dir, "jobapp.sqlite"),
      join(dir, ".db"),
      join(dir, "folder.db"),
    ]) {
      const r = checkDbPath(v);
      expect(r.ok, v).toBe(false);
      if (!r.ok) expect(r.message).toBe(STARTUP_SENTENCES.dbPathInvalid);
    }
  });

  it("accepts an absolute .db path, existing or not", () => {
    const path = join(dir, "data", "jobapp.db");
    expect(checkDbPath(path)).toEqual({ ok: true, data: path });
    writeFileSync(join(dir, "x.db"), "");
    expect(checkDbPath(join(dir, "x.db")).ok).toBe(true);
  });
});

describe("prepareFiles (BR-DB-2, 5.2)", () => {
  it.runIf(POSIX)("creates the folder 0700 and the database file 0600", () => {
    const dbPath = join(dir, "data", "jobapp.db");
    expect(prepareFiles(dbPath)).toBe(0);
    expect(statSync(dirname(dbPath)).mode & 0o777).toBe(0o700);
    expect(statSync(dbPath).mode & 0o777).toBe(0o600);
    expect(statSync(dbPath).size).toBe(0);
  });

  it.runIf(POSIX)(
    "tightens a wider folder, database and side files and counts them",
    () => {
      const data = join(dir, "data");
      mkdirSync(data);
      chmodSync(data, 0o755);
      const dbPath = join(data, "jobapp.db");
      for (const f of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
        writeFileSync(f, "");
        chmodSync(f, 0o644);
      }
      expect(prepareFiles(dbPath)).toBe(4);
      expect(statSync(data).mode & 0o777).toBe(0o700);
      for (const f of [dbPath, `${dbPath}-wal`, `${dbPath}-shm`]) {
        expect(statSync(f).mode & 0o777).toBe(0o600);
      }
      expect(prepareFiles(dbPath)).toBe(0);
    },
  );

  it.runIf(POSIX)("gives SQLite's side files the database's mode (C4)", () => {
    const dbPath = join(dir, "data", "jobapp.db");
    prepareFiles(dbPath);
    const db = open(dbPath);
    try {
      migrate(db);
      for (const f of [`${dbPath}-wal`, `${dbPath}-shm`]) {
        expect(statSync(f).mode & 0o077).toBe(0);
      }
    } finally {
      close(db);
    }
  });

  it.runIf(POSIX)("fails when the folder path is a file", () => {
    writeFileSync(join(dir, "data"), "");
    expect(() => prepareFiles(join(dir, "data", "jobapp.db"))).toThrow();
  });

  it("only creates the folder on Windows", () => {
    const dbPath = join(dir, "win", "jobapp.db");
    expect(prepareFiles(dbPath, "win32")).toBe(0);
    expect(statSync(dirname(dbPath)).isDirectory()).toBe(true);
    expect(() => statSync(dbPath)).toThrow();
  });
});

describe("processExists (1.4)", () => {
  it("is true for this process and false for one that has ended", () => {
    expect(processExists(process.pid)).toBe(true);
    const child = spawnSync(process.execPath, ["-e", ""]);
    expect(child.pid).toBeGreaterThan(0);
    expect(processExists(child.pid ?? 0)).toBe(false);
  });
});

describe("startupCleanup (BR-RUN-9; the startup half of P14)", () => {
  type Spec = {
    mine: boolean;
    pid: "self" | "dead" | "alive";
    idleHours: number;
    closed: boolean;
  };
  const specArb: fc.Arbitrary<Spec> = fc.record({
    mine: fc.boolean(),
    pid: fc.constantFrom("self" as const, "dead" as const, "alive" as const),
    idleHours: fc.oneof(
      fc.integer({ min: 0, max: 72 }),
      fc.constantFrom(24, 25),
    ),
    closed: fc.boolean(),
  });

  it(
    "closes exactly the ended and inactive runs, with their reasons",
    () => {
      const self = { instance: newId("server"), pid: 100 };
      const ALIVE = 200;
      const DEAD = 300;
      check(
        fc.property(fc.array(specArb, { maxLength: 8 }), (specs) => {
          const db = open(":memory:");
          try {
            migrate(db);
            const rows = specs.map((s) =>
              run({
                owner_instance: s.mine ? self.instance : newId("server"),
                owner_pid:
                  s.pid === "self" ? self.pid : s.pid === "dead" ? DEAD : ALIVE,
                last_activity_at: toTimestamp(
                  new Date(NOW.getTime() - s.idleHours * 3_600_000),
                ),
                closed_at: s.closed ? toTimestamp(NOW) : null,
                close_reason: s.closed ? "done" : null,
              }),
            );
            withWrite(db, () => {
              for (const r of rows) {
                insert(db, "runs", r);
                insert(db, "run_pages", {
                  run_id: r.id,
                  page_index: 0,
                  page_fingerprint: "pf_0123456789abcdef",
                  url_host: "jobs.example.com",
                  state: r.closed_at === null ? "filled" : "closed",
                  field_count: 1,
                  planned_at: r.started_at,
                  filled_at: null,
                  verified_at: null,
                  closed_at: r.closed_at,
                  close_reason: r.closed_at === null ? null : "done",
                });
              }
            });
            const counts = startupCleanup(db, self, NOW, (pid) => pid !== DEAD);
            const after = new Map(all(db, "runs").map((r) => [r.id, r]));
            let ended = 0;
            let inactive = 0;
            specs.forEach((s, i) => {
              const before = rows[i] as Row<"runs">;
              const r = after.get(before.id);
              if (s.closed) {
                expect(r).toEqual(before); // Already closed: untouched.
                return;
              }
              const idleMs = s.idleHours * 3_600_000;
              let expected: "session_ended" | "inactive" | null;
              if (s.mine) expected = null;
              else if (s.pid !== "alive") expected = "session_ended";
              else if (idleMs > INACTIVE_AFTER_MS) expected = "inactive";
              else expected = null;
              expect(r?.close_reason ?? null).toBe(expected);
              if (expected === "session_ended") ended += 1;
              if (expected === "inactive") inactive += 1;
            });
            expect(counts).toEqual({
              session_ended: ended,
              inactive,
              pages: ended + inactive,
            });
          } finally {
            close(db);
          }
        }),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );

  it("logs and skips when the database stays busy, writing nothing", () => {
    const path = join(dir, "jobapp.db");
    const a = open(path);
    const b = open(path, { busyTimeoutMs: 50 });
    try {
      migrate(a);
      withWrite(a, () => insert(a, "runs", run({ owner_pid: 999_999 })));
      a.raw.exec("BEGIN IMMEDIATE");
      const self = { instance: newId("server"), pid: process.pid };
      expect(startupCleanup(b, self, NOW, () => false)).toBeNull();
      expect(events()).toContain("startup_cleanup_skipped");
      a.raw.exec("ROLLBACK");
      expect(all(b, "runs")[0]?.closed_at).toBeNull();
    } finally {
      close(b);
      close(a);
    }
  });

  it("throws errors other than busy", () => {
    const db = open(":memory:"); // Not migrated: the runs table is missing.
    try {
      expect(() =>
        startupCleanup(
          db,
          { instance: newId("server"), pid: 1 },
          NOW,
          () => true,
        ),
      ).toThrow();
    } finally {
      close(db);
    }
  });
});

describe("shutdown (BR-RUN-12, 1.6)", () => {
  let db: Db;
  beforeEach(() => {
    db = open(":memory:");
    migrate(db);
  });

  it("runs once and closes only this server's open runs", () => {
    const self = { instance: newId("server"), pid: process.pid };
    const mine = run({ owner_instance: self.instance });
    const theirs = run();
    withWrite(db, () => {
      insert(db, "runs", mine);
      insert(db, "runs", theirs);
    });
    const exit = vi.fn();
    const stopAccepting = vi.fn();
    const clear = vi.fn();
    const shutdown = createShutdown({
      db,
      self,
      layer: { stopAccepting },
      clearKeptOriginals: clear,
      now: () => NOW,
      exit,
    });
    // Read the result before shutdown closes the connection.
    const spy = vi.spyOn(db.raw, "close");
    let rows: Row<"runs">[] = [];
    spy.mockImplementation(() => {
      rows = all(db, "runs");
      spy.mockRestore();
      db.raw.close();
    });
    shutdown("SIGTERM");
    shutdown("transport_closed");
    expect(exit).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledWith(0);
    expect(stopAccepting).toHaveBeenCalledTimes(1);
    expect(clear).toHaveBeenCalledTimes(1);
    expect(rows.find((r) => r.id === mine.id)).toMatchObject({
      closed_at: toTimestamp(NOW),
      close_reason: "session_ended",
    });
    expect(rows.find((r) => r.id === theirs.id)?.closed_at).toBeNull();
    expect(lines.find((l) => l.event === "server_stopped")?.counts).toEqual({
      runs_closed: 1,
      pages_closed: 0,
    });
  });

  it("logs a failed close and still exits", () => {
    close(db); // Every later database call fails.
    const exit = vi.fn();
    createShutdown({
      db,
      self: { instance: newId("server"), pid: process.pid },
      layer: { stopAccepting: vi.fn() },
      clearKeptOriginals: vi.fn(),
      now: () => NOW,
      exit,
    })("SIGHUP");
    expect(events()).toContain("shutdown_close_failed");
    expect(exit).toHaveBeenCalledWith(0);
  });
});

describe("main (startup steps 1-9, U1-USE-2)", () => {
  type Started = {
    stderr: string[];
    exit: ReturnType<typeof vi.fn>;
    stdin: PassThrough;
    stdout: PassThrough;
  };
  async function start(env: NodeJS.ProcessEnv): Promise<Started> {
    const stderr: string[] = [];
    const exit = vi.fn();
    const stdin = new PassThrough();
    const stdout = new PassThrough();
    closeLog();
    await main({
      env,
      stdin,
      stdout,
      writeStderr: (t) => stderr.push(t),
      exit,
      installProcessHandlers: false,
      now: () => NOW,
    });
    return { stderr, exit, stdin, stdout };
  }
  const sentences = (s: Started) => s.stderr.filter((t) => !t.startsWith("{"));

  it("prints one sentence and exits 1 when JOBAPP_DB is missing or invalid", async () => {
    for (const [env, sentence] of [
      [{}, STARTUP_SENTENCES.dbPathMissing],
      [{ JOBAPP_DB: "jobapp.db" }, STARTUP_SENTENCES.dbPathInvalid],
    ] as const) {
      const s = await start(env);
      expect(sentences(s)).toEqual([`${sentence}\n`]);
      expect(s.exit).toHaveBeenCalledWith(1);
      expect(s.stdout.read()).toBeNull();
    }
  });

  it("refuses data from a newer plugin", async () => {
    const dbPath = join(dir, "newer", "jobapp.db");
    mkdirSync(dirname(dbPath));
    const db = open(dbPath);
    db.raw.exec("PRAGMA user_version = 99");
    close(db);
    const s = await start({ JOBAPP_DB: dbPath });
    expect(sentences(s)).toEqual([`${STARTUP_SENTENCES.tooNew}\n`]);
    expect(s.exit).toHaveBeenCalledWith(1);
  });

  it("starts, logs server_started, and shuts down when standard input ends", async () => {
    const dbPath = join(dir, "ok", "jobapp.db");
    const s = await start({ JOBAPP_DB: dbPath });
    expect(s.exit).not.toHaveBeenCalled();
    const log = readFileSync(join(dir, "ok", "jobapp.log"), "utf8");
    expect(log).toContain('"event":"server_started","migration":3');
    expect(log).toContain('"event":"runs_closed"');
    s.stdin.end();
    await vi.waitFor(() => expect(s.exit).toHaveBeenCalledWith(0));
    expect(readFileSync(join(dir, "ok", "jobapp.log"), "utf8")).toContain(
      '"event":"server_stopped"',
    );
    expect(s.stdout.read()).toBeNull(); // Nothing but protocol messages, and none were asked for.
  });

  it("names the server as plugin.json and .mcp.json do", () => {
    const root = fileURLToPath(new URL("../../", import.meta.url));
    const plugin = JSON.parse(
      readFileSync(join(root, ".claude-plugin", "plugin.json"), "utf8"),
    ) as { version: string };
    const mcp = JSON.parse(readFileSync(join(root, ".mcp.json"), "utf8")) as {
      mcpServers: Record<string, unknown>;
    };
    expect(SERVER_VERSION).toBe(plugin.version);
    expect(Object.keys(mcp.mcpServers)).toEqual([SERVER_NAME]);
  });
});
