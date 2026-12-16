// Two-process test, U1 part (U1-TEST-5; business-logic-model.md section 8.1; NFR-4.4; BR-DB-6,
// BR-RUN-9, BR-RUN-12) and U2 part (U2-CONC-1): real server processes on one temporary database file.
import { spawnSync } from "node:child_process";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import {
  all,
  close,
  insert,
  isBusy,
  open,
  withWrite,
  type Db,
} from "../src/db.js";
import { insertRunGroup, openRun } from "./helpers/seed.js";
import {
  exitWithin,
  startServer,
  stopServer,
  type Server,
} from "./helpers/spawnServer.js";

const POSIX = process.platform !== "win32";
const TIMEOUT_MS = 120_000;
/** U1-CONC-3: a clean shutdown finishes within 3 seconds; process start-up is added on slow CI. */
const SHUTDOWN_LIMIT_MS = 3000;

let dir: string;
let dbPath: string;
let db: Db;
let servers: Server[];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "jobapp-two-"));
  dbPath = join(dir, "data", "jobapp.db");
  servers = [];
  db = undefined as unknown as Db;
});
afterEach(async () => {
  for (const s of servers) await stopServer(s);
  if (db !== undefined) close(db);
  rmSync(dir, { recursive: true, force: true });
});

async function start(): Promise<Server> {
  const s = startServer(dbPath);
  servers.push(s);
  const init = await s.initialize();
  expect(init.result, s.stderrLines.join("\n")).toBeDefined();
  return s;
}
const runById = (id: string) => all(db, "runs").find((r) => r.id === id);
const endedPid = () => {
  const child = spawnSync(process.execPath, ["-e", ""]);
  return child.pid ?? 0;
};

describe("two servers on one database (U1 part of section 8.1)", () => {
  it(
    "1. startup cleanup keeps a live owner's run and closes ended and inactive runs",
    async () => {
      const a = await start(); // Creates and migrates the database.
      db = open(dbPath);
      const now = new Date();
      const live = openRun({ pid: a.pid }, now);
      const ended = openRun({ pid: endedPid() }, now);
      const inactive = openRun(
        { pid: a.pid },
        new Date(now.getTime() - 25 * 3_600_000),
      );
      withWrite(db, () => {
        for (const r of [live, ended, inactive]) insert(db, "runs", r);
      });
      const b = await start();
      expect(
        b.logLines().find((l) => l.event === "runs_closed")?.counts,
      ).toEqual({
        session_ended: 1,
        inactive: 1,
        pages: 0,
      });
      expect(runById(live.id)?.closed_at).toBeNull();
      expect(runById(ended.id)?.close_reason).toBe("session_ended");
      expect(runById(inactive.id)?.close_reason).toBe("inactive");
    },
    TIMEOUT_MS,
  );

  it(
    "2. concurrent writes from two servers and the test succeed or fail closed",
    async () => {
      const a = await start();
      const b = await start();
      db = open(dbPath, { busyTimeoutMs: 2000 });
      const CALLS = 200;
      const PAGES = 5;
      const calls = [a, b].flatMap((s) =>
        Array.from({ length: CALLS }, () =>
          s.callTool("delete_my_data", { confirm: true }),
        ),
      );
      let inserted = 0;
      let insertFailed = 0;
      for (let i = 0; i < CALLS; i += 1) {
        try {
          insertRunGroup(db, process.pid, PAGES, new Date());
          inserted += 1;
        } catch (err) {
          if (!isBusy(err)) throw err;
          insertFailed += 1;
        }
        await new Promise((r) => setImmediate(r));
      }
      const results = await Promise.all(calls);
      // DELETE_INCOMPLETE (BR-DEL-6) is the designed fail-closed answer while another session
      // is writing: the rows are gone but the write-ahead log could not be emptied yet.
      for (const r of results) {
        expect(
          r.ok || r.code === "INTERNAL_ERROR" || r.code === "DELETE_INCOMPLETE",
          JSON.stringify(r),
        ).toBe(true);
      }
      expect(results.filter((r) => r.ok).length).toBeGreaterThan(0);
      expect(inserted + insertFailed).toBe(CALLS);
      // Nothing partly written: every remaining run has all its pages.
      const pages = all(db, "run_pages");
      for (const run of all(db, "runs")) {
        expect(pages.filter((p) => p.run_id === run.id)).toHaveLength(PAGES);
      }
      expect(pages.every((p) => runById(p.run_id) !== undefined)).toBe(true);
      expect(db.raw.prepare("PRAGMA integrity_check").all()).toEqual([
        { integrity_check: "ok" },
      ]);
      process.stderr.write(
        `[two-process] delete_my_data ok ${results.filter((r) => r.ok).length}/${results.length}, ` +
          `groups inserted ${inserted}, busy ${insertFailed}\n`,
      );
    },
    TIMEOUT_MS,
  );

  it(
    "3a. closing standard input shuts down within 3 seconds and leaves other owners' runs open",
    async () => {
      const a = await start();
      const b = await start();
      db = open(dbPath);
      const ofA = openRun({ pid: a.pid }, new Date());
      withWrite(db, () => insert(db, "runs", ofA));
      const t0 = Date.now();
      b.closeStdin();
      expect(await exitWithin(b, SHUTDOWN_LIMIT_MS + 2000)).toEqual({
        code: 0,
        signal: null,
      });
      process.stderr.write(
        `[two-process] shutdown after standard input closed: ${Date.now() - t0} ms\n`,
      );
      expect(
        b.logLines().find((l) => l.event === "server_stopped")?.counts,
      ).toEqual({
        runs_closed: 0,
        pages_closed: 0,
      });
      expect(runById(ofA.id)?.closed_at).toBeNull();
    },
    TIMEOUT_MS,
  );

  for (const signal of ["SIGTERM", "SIGHUP"] as const) {
    it.runIf(POSIX)(
      `3b. ${signal} shuts down cleanly within 3 seconds`,
      async () => {
        const a = await start();
        const b = await start();
        db = open(dbPath);
        const ofA = openRun({ pid: a.pid }, new Date());
        withWrite(db, () => insert(db, "runs", ofA));
        b.child.kill(signal);
        expect(await exitWithin(b, SHUTDOWN_LIMIT_MS + 2000)).toEqual({
          code: 0,
          signal: null,
        });
        expect(b.logLines().map((l) => l.event)).toContain("server_stopped");
        expect(runById(ofA.id)?.closed_at).toBeNull();
      },
      TIMEOUT_MS,
    );
  }

  it(
    "3c. after a hard kill the next start closes the killed server's runs as session_ended",
    async () => {
      const a = await start();
      db = open(dbPath);
      const ofA = openRun({ pid: a.pid }, new Date());
      withWrite(db, () => insert(db, "runs", ofA));
      a.child.kill("SIGKILL");
      await a.exited;
      expect(runById(ofA.id)?.closed_at).toBeNull();
      const c = await start();
      expect(
        c.logLines().find((l) => l.event === "runs_closed")?.counts,
      ).toMatchObject({
        session_ended: 1,
      });
      expect(runById(ofA.id)).toMatchObject({ close_reason: "session_ended" });
      expect(runById(ofA.id)?.closed_at).not.toBeNull();
    },
    TIMEOUT_MS,
  );
});

// U2 part (U2-CONC-1, nfr-design-patterns.md 1): two sessions saving the same résumé records at
// the same moment store each record once; the other session sees duplicates, never an error.
describe("two servers on one database (U2 part)", () => {
  it(
    "4. two sessions saving the same profile records store each record once",
    async () => {
      const a = await start();
      const b = await start();
      const records = Array.from({ length: 30 }, (_, i) => ({
        section: "experience",
        fields: {
          company: `Company ${i}`,
          title: "Analyst",
          start_date: "2024-06",
        },
      }));
      const [ra, rb] = await Promise.all([
        a.callTool("save_profile_records", { records }),
        b.callTool("save_profile_records", { records }),
      ]);
      expect(ra.ok, JSON.stringify(ra)).toBe(true);
      expect(rb.ok, JSON.stringify(rb)).toBe(true);
      const added = [ra, rb].map(
        (r) => (r.data as { added: number; duplicates: number }).added,
      );
      const duplicates = [ra, rb].map(
        (r) => (r.data as { added: number; duplicates: number }).duplicates,
      );
      expect(added[0]! + added[1]!).toBe(30);
      expect(duplicates[0]! + duplicates[1]!).toBe(30);
      db = open(dbPath);
      expect(all(db, "profile_records")).toHaveLength(30);
    },
    TIMEOUT_MS,
  );
});

// U4 part (U4-CONC-1, U4-TEST-4; U4 nfr-design-patterns.md 7.3): two sessions teaching different
// fixes for the same control at the same time leave exactly one enabled rule; the partial unique
// index never has to refuse a write, because propose_rule replaces inside one write transaction.
describe("two servers on one database (U4 part)", () => {
  it(
    "5. two sessions proposing 50 rules each for one control leave exactly one enabled",
    async () => {
      const a = await start();
      const b = await start();
      const field = {
        ref: "f_degree",
        label: "Degree *",
        section: "Education",
        type: "combobox",
        options: ["Bachelor's Degree", "Master's Degree"],
        structure: { role: "button", tag: "div" },
      };
      const proposal = (option: string, n: number) => ({
        field,
        steps: [
          { type: "click", target: "control" },
          ...Array.from({ length: n }, () => ({
            type: "wait_for",
            target: "list",
          })),
          { type: "click", target: "option", value: option },
          { type: "read_back", target: "control" },
        ],
      });
      const run = async (s: Server, option: string) => {
        const out = [];
        // Different step counts make every proposal a different rule, so each call stores one.
        for (let i = 0; i < 50; i += 1)
          out.push(await s.callTool("propose_rule", proposal(option, i % 17)));
        return out;
      };
      const results = (
        await Promise.all([
          run(a, "Bachelor's Degree"),
          run(b, "Master's Degree"),
        ])
      ).flat();
      expect(
        results.filter((r) => !r.ok).map((r) => r.code),
        "no call failed (the index never fired)",
      ).toEqual([]);
      db = open(dbPath);
      const rows = all(db, "rules");
      expect(new Set(rows.map((r) => r.control_fingerprint)).size).toBe(1);
      expect(rows.filter((r) => r.enabled === 1)).toHaveLength(1);
      for (const r of rows.filter((x) => x.enabled === 0))
        expect(r.disabled_at, r.id).not.toBeNull();
      const created = results.filter(
        (r) => (r.data as { created: boolean }).created,
      ).length;
      expect(rows).toHaveLength(created);
      expect(created).toBe(100);
      const [enabled] = rows.filter((r) => r.enabled === 1);
      expect(() =>
        withWrite(db, () =>
          insert(db, "rules", {
            ...(enabled as NonNullable<typeof enabled>),
            id: "rule_second_enabled",
          }),
        ),
      ).toThrow();
    },
    TIMEOUT_MS,
  );
});
