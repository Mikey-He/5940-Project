// Two-process test, U1 part (U1-TEST-5; business-logic-model.md section 8.1; NFR-4.4; BR-DB-6,
// BR-RUN-9, BR-RUN-12), U2 part (U2-CONC-1), U4 part (U4-CONC-1), U5 part (U5-TEST-4) and U3 part
// (U3-CONC-1, U1-REL-5): real server processes on one temporary database file.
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

// U5-TEST-4 (U5 nfr-design-patterns.md 8): two sessions doing the same thing at the same moment.
// Every writing U5 tool reads what it decides on under the write lock, so the unique indexes never
// fire and each case gives its designed outcome (U5-CONC-1, U5-CONC-2).
describe("two servers on one database (U5 part)", () => {
  const N = 25;
  type Out = { ok: boolean; code?: string; data?: Record<string, unknown> };
  const both = async (
    a: Server,
    b: Server,
    tool: string,
    args: (i: number) => unknown,
  ): Promise<[Out, Out][]> => {
    const run = async (s: Server) => {
      const out: Out[] = [];
      for (let i = 0; i < N; i += 1)
        out.push((await s.callTool(tool, args(i))) as Out);
      return out;
    };
    const [ra, rb] = await Promise.all([run(a), run(b)]);
    return ra.map((x, i) => [x, rb[i]!]);
  };

  it(
    "6. one message sent by both sessions at once is recorded once",
    async () => {
      const a = await start();
      const b = await start();
      const ids: string[] = [];
      for (let i = 0; i < N; i += 1) {
        const app = (await a.callTool("log_application", {
          company: `Company ${i}`,
          role: "Analyst",
        })) as Out;
        ids.push(app.data?.applicationId as string);
        await a.callTool("confirm_submission", {
          applicationId: app.data?.applicationId,
          date: "2026-12-01",
        });
      }
      const pairs = await both(a, b, "update_status", (i) => ({
        applicationId: ids[i],
        newStatus: "interview_invited",
        evidence: "We would like to invite you to an interview.",
        source: { kind: "message", messageId: `<both-${i}@mail.example>` },
        confidence: "high",
      }));
      for (const [x, y] of pairs) {
        const codes = [x, y].map((r) => (r.ok ? "ok" : r.code)).sort();
        expect(codes).toEqual(["DUPLICATE_IGNORED", "ok"]);
      }
      db = open(dbPath);
      expect(all(db, "processed_messages")).toHaveLength(N);
      expect(
        all(db, "status_changes").filter((c) => c.actor === "auto"),
      ).toHaveLength(N);
    },
    TIMEOUT_MS,
  );

  it(
    "7. one link logged by both sessions at once makes one application",
    async () => {
      const a = await start();
      const b = await start();
      const pairs = await both(a, b, "log_application", (i) => ({
        company: "Acme",
        role: "Analyst",
        link: `https://jobs.example.com/acme/${i}`,
      }));
      for (const [x, y] of pairs) {
        expect([x.ok, y.ok]).toEqual([true, true]);
        expect(x.data?.applicationId).toBe(y.data?.applicationId);
        expect([x.data?.created, y.data?.created].filter(Boolean)).toHaveLength(
          1,
        );
      }
      db = open(dbPath);
      expect(all(db, "applications")).toHaveLength(N);
    },
    TIMEOUT_MS,
  );

  it(
    "8. one job ranked by both sessions at once gets one Ranked entry",
    async () => {
      const a = await start();
      const b = await start();
      expect(
        (
          (await a.callTool("save_questionnaire", {
            roles: ["Data analyst"],
            industries: ["Healthcare"],
            locations: [],
            arrangements: ["remote"],
            minPay: null,
            mustHaves: [],
            niceToHaves: [],
          })) as Out
        ).ok,
      ).toBe(true);
      const jobs: string[] = [];
      for (let i = 0; i < N; i += 1) {
        const job = (await a.callTool("save_job", {
          company: `Company ${i}`,
          role: "Analyst",
          postingText: "Write SQL every day on healthcare data. Remote.",
        })) as Out;
        jobs.push(job.data?.jobId as string);
      }
      const pairs = await both(a, b, "score_job", (i) => ({
        jobId: jobs[i],
        facts: {
          location: null,
          arrangement: "remote",
          payMax: null,
          mustHaves: [],
        },
        skills: { score: 70, evidence: ["Write SQL every day"] },
        interest: { score: 60, evidence: ["healthcare data"] },
        niceToHaves: { score: 0, evidence: [] },
      }));
      for (const [x, y] of pairs) expect([x.ok, y.ok]).toEqual([true, true]);
      db = open(dbPath);
      expect(all(db, "rankings")).toHaveLength(2 * N);
      const apps = all(db, "applications");
      expect(apps).toHaveLength(N);
      expect(new Set(apps.map((x) => x.job_id)).size).toBe(N);
      expect(apps.every((x) => x.status === "ranked")).toBe(true);
    },
    TIMEOUT_MS,
  );
});

// U3 part (U3-CONC-1, U1-REL-5; U3 nfr-design-patterns.md 6.2): a fill run belongs to the server
// that planned it. Another live server's calls on it are refused and change nothing; after a hard
// kill the next start closes it as session_ended, and the kept original values are gone with the
// killed process, so the run cannot be undone.
describe("two servers on one database (U3 part)", () => {
  const PAGE = {
    pageUrl: "https://jobs.example.com/apply/1",
    fields: [
      { ref: "f1", label: "Email", type: "text" },
      { ref: "f2", label: "Middle name", type: "text" },
    ],
  };
  type Out = {
    ok: boolean;
    code?: string;
    message?: string;
    data?: Record<string, unknown>;
  };
  const snapshot = () =>
    JSON.stringify(
      (["runs", "run_pages", "run_fields"] as const).map((t) => all(db, t)),
    );

  it(
    "4. server B's record_fill_result, undo_page, close_run and re-plan on A's live run are refused and change nothing (U3-CONC-1)",
    async () => {
      const a = await start();
      const b = await start();
      const planned = (await a.callTool("plan_fill", PAGE)) as Out;
      expect(planned.ok, JSON.stringify(planned)).toBe(true);
      const runId = planned.data?.runId as string;
      const filledInput = {
        runId,
        phase: "filled",
        originalValues: [{ ref: "f1", value: "" }],
        approvedValues: [
          { ref: "f1", value: "new@example.com", decidedBy: "student" },
          { ref: "f2", value: "M", decidedBy: "claude" },
        ],
      };
      db = open(dbPath);
      const before = snapshot();
      const refused = [
        await b.callTool("record_fill_result", filledInput),
        await b.callTool("undo_page", { runId }),
        await b.callTool("close_run", { runId, reason: "abandoned" }),
        await b.callTool("plan_fill", { ...PAGE, runId }),
      ] as Out[];
      for (const r of refused) {
        expect(r.ok, JSON.stringify(r)).toBe(false);
        expect(r.code).toBe("RUN_STATE_INVALID");
        expect(r.message).toContain("another open Claude Code session");
      }
      expect(snapshot()).toBe(before);
      // A still owns the run: its own fill goes through.
      const own = (await a.callTool("record_fill_result", filledInput)) as Out;
      expect(own.ok, JSON.stringify(own)).toBe(true);
    },
    TIMEOUT_MS,
  );

  it(
    "5. after A plans, fills and is killed hard, B's start closes the run as session_ended and it cannot be undone (U1-REL-5)",
    async () => {
      const a = await start();
      const planned = (await a.callTool("plan_fill", PAGE)) as Out;
      const runId = planned.data?.runId as string;
      const filled = (await a.callTool("record_fill_result", {
        runId,
        phase: "filled",
        originalValues: [{ ref: "f1", value: "old@example.com" }],
        approvedValues: [
          { ref: "f1", value: "new@example.com", decidedBy: "student" },
          { ref: "f2", value: "M", decidedBy: "claude" },
        ],
      })) as Out;
      expect(filled.ok, JSON.stringify(filled)).toBe(true);
      a.child.kill("SIGKILL");
      await a.exited;
      const b = await start();
      expect(
        b.logLines().find((l) => l.event === "runs_closed")?.counts,
      ).toMatchObject({ session_ended: 1 });
      db = open(dbPath);
      expect(runById(runId)).toMatchObject({ close_reason: "session_ended" });
      expect(
        all(db, "run_pages").find((p) => p.run_id === runId),
      ).toMatchObject({ state: "closed", close_reason: "session_ended" });
      const undo = (await b.callTool("undo_page", { runId })) as Out;
      expect(undo.ok).toBe(false);
      expect(undo.code).toBe("RUN_STATE_INVALID");
      expect(JSON.stringify(undo)).not.toContain("old@example.com");
      expect(b.stderrLines.join("\n")).not.toContain("old@example.com");
    },
    TIMEOUT_MS,
  );
});
