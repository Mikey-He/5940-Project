// Performance test (U1-TEST-6; U1-PERF-1 to U1-PERF-5; nfr-design-patterns.md 3.4). Times every
// registered tool that is not a stub, with its sample input, on the U1-PERF-3 season, and the
// server start. Budgets fail the test only with PERF_ENFORCE=1 (Ubuntu, Node 26.15.0 in CI).
// U2 (nfr-design-patterns.md 7): an entry's `budgetMs` replaces the 200 ms budget, and an entry
// with `sampleFile` is timed on a generated file of that size (U2-PERF-1: 10 MB in 1 second).
// U5: the export has 1 second (U5-PERF-2) and writes a new file on every call.
// U5-PERF-1: score_job is also timed with a 20,000-character posting and 30 quotes.
// U5 nfr-design-patterns.md 8 (measurement rule for shared CI runners): where budgets are
// enforced, a tool that misses its budget is measured once more on a freshly seeded season, and
// the test fails only if the second measurement also misses.
// U3-PERF-1 (U3 nfr-design-patterns.md 6.1): the four fill tools are also timed in six named
// variants on U3_PAGE (200 fields) and the U3-SCALE-1 season. The setup calls go first, untimed;
// their inputs, and the measured one, are built from the plan the server returned, since a fixed
// record_fill_result input could not match a plan the server computes.
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { close, deleteAll, migrate, open, type Db } from "../src/db.js";
import { SAMPLE_IDS, toolRegistry } from "../src/tools/registry.js";
import { LONG_POSTING_QUOTES, seedSeason, U3_PAGE } from "./helpers/seed.js";
import { startServer, stopServer, type Server } from "./helpers/spawnServer.js";

const ENFORCE = process.env.PERF_ENFORCE === "1";
const TOOL_P95_BUDGET_MS = 200; // U1-PERF-1
/**
 * U1-PERF-1 exceptions (U1 change request, Mikey He, 2026-12-16): delete_my_data's VACUUM rewrites
 * the whole database file, which depends on disk speed, so it has 1 second.
 */
const OWN_BUDGETS_MS: Readonly<Record<string, number>> = {
  delete_my_data: 1000,
};
const budgetOf = (tool: string): number =>
  OWN_BUDGETS_MS[tool] ?? TOOL_P95_BUDGET_MS;
const STARTUP_BUDGET_MS = 2000; // U1-PERF-2
const SEED_BUDGET_MS = 10_000; // U1-PERF-3
const TIMEOUT_MS = 300_000;

let dir: string;
beforeAll(() => {
  dir = mkdtempSync(join(tmpdir(), "jobapp-perf-"));
});
afterAll(() => {
  rmSync(dir, { recursive: true, force: true });
});

const report = (line: string) =>
  process.stderr.write(`[performance] ${line}\n`);
const check = (what: string, value: number, budget: number) => {
  report(
    `${what}: ${value} ms (budget ${budget} ms${ENFORCE ? ", enforced" : ""})`,
  );
  if (ENFORCE) expect(value, what).toBeLessThan(budget);
};
/** Nearest-rank percentile: the ceil(p * n)-th smallest value. */
const percentile = (values: number[], p: number): number => {
  const sorted = [...values].sort((x, y) => x - y);
  return sorted[Math.max(0, Math.ceil(p * sorted.length) - 1)] ?? NaN;
};

/** A database path in its own folder; the server creates the folder and file owner-only. */
function dbPathFor(name: string): string {
  return join(dir, name, "jobapp.db");
}

async function startupMs(dbPath: string): Promise<number> {
  let best = Infinity;
  for (let i = 0; i < 3; i += 1) {
    const t0 = performance.now();
    const s = startServer(dbPath);
    try {
      await s.initialize();
      best = Math.min(best, performance.now() - t0);
    } finally {
      s.closeStdin();
      await s.exited;
    }
  }
  return Math.round(best);
}

describe("performance (U1-TEST-6)", () => {
  it(
    "starts within the budget on a fresh database and on the season data (U1-PERF-2, U1-PERF-3)",
    async () => {
      check(
        "startup, fresh database",
        await startupMs(dbPathFor("fresh")),
        STARTUP_BUDGET_MS,
      );
      const path = dbPathFor("season");
      const first = startServer(path); // Creates the folder, file and schema.
      await first.initialize();
      first.closeStdin();
      await first.exited;
      const db = open(path);
      try {
        migrate(db);
        const t0 = performance.now();
        seedSeason(db);
        const seedMs = Math.round(performance.now() - t0);
        report(
          `seeding the U1-PERF-3 season: ${seedMs} ms (budget ${SEED_BUDGET_MS} ms)`,
        );
        expect(seedMs).toBeLessThan(SEED_BUDGET_MS); // Setup cost; always enforced.
      } finally {
        close(db);
      }
      check("startup, season data", await startupMs(path), STARTUP_BUDGET_MS);
    },
    TIMEOUT_MS,
  );

  /** A new export file in a folder with a space, outside every data folder. */
  function exportPath(i: number): string {
    const folder = join(dir, "exports here");
    mkdirSync(folder, { recursive: true });
    return join(folder, `tracker ${Date.now()} ${i}.csv`);
  }

  /** `%PDF-` and deterministic filler, exactly `size` bytes, in a folder with a space. */
  function sampleFile(name: string, size: number): string {
    const folder = join(dir, `sample ${name}`);
    mkdirSync(folder, { recursive: true });
    const bytes = Buffer.alloc(size);
    for (let i = 0; i < size; i += 1) bytes[i] = 0x20 + ((i * 31) % 90);
    Buffer.from("%PDF-1.7\n").copy(bytes);
    const path = join(folder, "Sample Resume.pdf");
    writeFileSync(path, bytes);
    return path;
  }

  const timed = toolRegistry.filter((t) => !t.stub);
  it("times at least one tool", () => {
    expect(timed.map((t) => t.name)).toContain("delete_my_data");
  });

  for (const tool of timed) {
    const budget = tool.budgetMs ?? budgetOf(tool.name);
    it(
      `${tool.name}: p95 under ${budget} ms on the season data (${tool.budgetMs === undefined ? "U1-PERF-1" : "its own budget"})`,
      async () => {
        const path = dbPathFor(`tool-${tool.name}`);
        const server: Server = startServer(path);
        let db: Db | undefined;
        try {
          await server.initialize();
          db = open(path);
          const warmUps = tool.reseed ? 1 : 3;
          const measured = tool.reseed ? 20 : 40;
          let durations: number[] = [];
          let p95 = 0;
          const base = tool.sample as Record<string, unknown>;
          const hasPath = "path" in base;
          const file =
            tool.sampleFile === undefined
              ? undefined
              : {
                  kind: tool.sampleFile.kind,
                  path: sampleFile(tool.name, tool.sampleFile.sizeBytes),
                };
          // The generated file goes into the sample's path; a tool without a path (get_document)
          // finds it registered instead.
          const sample =
            file !== undefined && hasPath
              ? { ...base, path: file.path }
              : tool.sample;
          // A fresh season for each measurement: i === 0 deletes and seeds it again.
          for (let attempt = 1; attempt <= 2; attempt += 1) {
            durations = [];
            for (let i = 0; i < warmUps + measured; i += 1) {
              if (tool.reseed || i === 0) {
                deleteAll(db);
                seedSeason(db);
                if (file !== undefined && !hasPath) {
                  const registered = await server.callTool(
                    "register_document",
                    file,
                  );
                  expect(registered.ok, JSON.stringify(registered)).toBe(true);
                }
              }
              // U5: the export never replaces a file, so each call writes a new one, outside the
              // data folder (U5-PERF-2).
              const args =
                tool.name === "export_tracker_csv"
                  ? { ...base, path: exportPath(attempt * 1000 + i) }
                  : sample;
              // U3 NFR Design Q1 A: the setup calls go first to the same server, untimed, and the
              // runId the first returns goes into the later calls and the measured input.
              let runId: string | undefined;
              const withRun = (input: unknown): unknown =>
                runId === undefined
                  ? input
                  : { ...(input as Record<string, unknown>), runId };
              for (const call of tool.setup ?? []) {
                const done = await server.callTool(
                  call.tool,
                  withRun(call.input),
                );
                expect(done.ok, JSON.stringify(done)).toBe(true);
                const got = (done as { data?: { runId?: unknown } }).data
                  ?.runId;
                if (typeof got === "string") runId = got;
              }
              const before = server.logLines().length;
              const result = await server.callTool(tool.name, withRun(args));
              expect(result.ok, JSON.stringify(result)).toBe(true);
              // The log line comes on standard error, which can be read after the answer on
              // standard output: wait up to 2 seconds for it.
              const find = () =>
                server
                  .logLines()
                  .slice(before)
                  .find((l) => l.event === "tool_call" && l.tool === tool.name);
              let line = find();
              for (let w = 0; line === undefined && w < 200; w += 1) {
                await new Promise((r) => setTimeout(r, 10));
                line = find();
              }
              expect(line).toBeDefined();
              if (i >= warmUps) durations.push(line?.durationMs as number);
            }
            p95 = percentile(durations, 0.95);
            report(
              `${tool.name}: p95 ${p95} ms over ${measured} calls (max ${Math.max(...durations)} ms, budget ${budget} ms${ENFORCE ? ", enforced" : ""}${attempt === 2 ? ", second measurement" : ""})`,
            );
            if (!ENFORCE || p95 < budget) break;
          }
          if (ENFORCE) expect(p95, tool.name).toBeLessThan(budget);
        } finally {
          if (db !== undefined) close(db);
          server.closeStdin();
          await stopServer(server);
        }
      },
      TIMEOUT_MS,
    );
  }

  // ---------- U3-PERF-1: the fill tools on the 200-field page ----------

  type Phase = "plan" | "replan" | "filled" | "verified" | "undo" | "close";
  type Planned = { ref: string; action: string; value?: string | null };
  type Ctx = { runId?: string; plan: Planned[] };
  const TOOL_OF: Record<Phase, string> = {
    plan: "plan_fill",
    replan: "plan_fill",
    filled: "record_fill_result",
    verified: "record_fill_result",
    undo: "undo_page",
    close: "close_run",
  };
  const APPROVED_BY: Record<string, string> = {
    ask_claude: "claude",
    answer: "answer",
    immigration: "student",
    upload: "upload",
    rule: "student",
  };
  /** The input of one phase, from the plan the server returned for this run. */
  function inputOf(phase: Phase, ctx: Ctx): unknown {
    const pageUrl = "https://jobs.example.com/apply/200";
    const runId = ctx.runId;
    const live = ctx.plan.filter((a) => a.action !== "skip");
    const typed = (a: Planned) =>
      a.action === "fill" || (a.action === "sensitive" && a.value !== null);
    switch (phase) {
      case "plan":
        return { pageUrl, fields: U3_PAGE };
      case "replan":
        return { runId, pageUrl, fields: U3_PAGE };
      case "filled":
        return {
          runId,
          phase: "filled",
          originalValues: live
            .filter((a) => typed(a) || a.action === "rule")
            .map((a) => ({ ref: a.ref, value: "" })),
          approvedValues: live
            .filter((a) => APPROVED_BY[a.action] !== undefined)
            .map((a) => ({
              ref: a.ref,
              value: a.action === "upload" ? "resume.pdf" : "Approved",
              decidedBy: APPROVED_BY[a.action],
            })),
          notTyped: live
            .filter(
              (a) => a.action === "sensitive" && (a.value ?? null) === null,
            )
            .map((a) => ({ ref: a.ref, reason: "student_skipped" })),
        };
      case "verified":
        return {
          runId,
          phase: "verified",
          readBacks: live.map((a) => ({
            ref: a.ref,
            value: typed(a) ? (a.value ?? "") : "Approved",
            decidedBy: typed(a) ? "profile" : "claude",
          })),
        };
      case "undo":
        return { runId };
      case "close":
        return { runId, reason: "done" };
    }
  }
  /** Sends one phase; a plan phase keeps the run and its plan for the phases after it. */
  async function send(server: Server, phase: Phase, ctx: Ctx) {
    const result = await server.callTool(TOOL_OF[phase], inputOf(phase, ctx));
    expect(result.ok, JSON.stringify(result).slice(0, 500)).toBe(true);
    const data = (result as { data?: { runId?: string; plan?: Planned[] } })
      .data;
    if (data?.runId !== undefined) ctx.runId = data.runId;
    if (data?.plan !== undefined) ctx.plan = data.plan;
  }
  /** The duration the log gives for the call after `before`, waiting up to 2 seconds. */
  async function loggedMs(
    server: Server,
    tool: string,
    before: number,
  ): Promise<number> {
    const find = () =>
      server
        .logLines()
        .slice(before)
        .find((l) => l.event === "tool_call" && l.tool === tool);
    let line = find();
    for (let w = 0; line === undefined && w < 200; w += 1) {
      await new Promise((r) => setTimeout(r, 10));
      line = find();
    }
    expect(line).toBeDefined();
    return line?.durationMs as number;
  }

  const U3_VARIANTS: { name: string; setup: Phase[]; measured: Phase }[] = [
    { name: "plan_fill, new run", setup: [], measured: "plan" },
    { name: "plan_fill, re-plan", setup: ["plan"], measured: "replan" },
    {
      name: "record_fill_result, phase filled",
      setup: ["plan"],
      measured: "filled",
    },
    {
      name: "record_fill_result, phase verified",
      setup: ["plan", "filled"],
      measured: "verified",
    },
    { name: "undo_page", setup: ["plan", "filled"], measured: "undo" },
    {
      name: "close_run done",
      setup: ["plan", "filled", "verified"],
      measured: "close",
    },
  ];
  for (const variant of U3_VARIANTS)
    it(
      `${variant.name}: p95 under ${TOOL_P95_BUDGET_MS} ms on the 200-field page and the U3-SCALE-1 season (U3-PERF-1)`,
      async () => {
        const slug = variant.name.replace(/[^a-z]+/g, "-");
        const path = dbPathFor(`u3-${slug}`);
        const server: Server = startServer(path);
        let db: Db | undefined;
        try {
          await server.initialize();
          db = open(path);
          let p95 = 0;
          let durations: number[] = [];
          for (let attempt = 1; attempt <= 2; attempt += 1) {
            deleteAll(db);
            seedSeason(db);
            durations = [];
            for (let i = 0; i < 43; i += 1) {
              const ctx: Ctx = { plan: [] };
              for (const phase of variant.setup) await send(server, phase, ctx);
              const before = server.logLines().length;
              await send(server, variant.measured, ctx);
              const ms = await loggedMs(
                server,
                TOOL_OF[variant.measured],
                before,
              );
              if (i >= 3) durations.push(ms);
            }
            p95 = percentile(durations, 0.95);
            report(
              `${variant.name} (200 fields): p95 ${p95} ms over ${durations.length} calls (max ${Math.max(...durations)} ms, budget ${TOOL_P95_BUDGET_MS} ms${ENFORCE ? ", enforced" : ""}${attempt === 2 ? ", second measurement" : ""})`,
            );
            if (!ENFORCE || p95 < TOOL_P95_BUDGET_MS) break;
          }
          if (ENFORCE)
            expect(p95, variant.name).toBeLessThan(TOOL_P95_BUDGET_MS);
        } finally {
          if (db !== undefined) close(db);
          server.closeStdin();
          await stopServer(server);
        }
      },
      TIMEOUT_MS,
    );

  // U4-PERF-1 (U4 nfr-design-patterns.md 7.4): a 20-step proposal whose values are references,
  // {{field.value}} or option labels, so the sanitizer and the scan check every term and pass.
  // Two step lists take turns, so every call stores a new rule and disables the one before.
  it(
    "propose_rule with a 20-step proposal on the season with 200 rules: p95 under 200 ms (U4-PERF-1)",
    async () => {
      const path = dbPathFor("propose-rule-20");
      const server: Server = startServer(path);
      let db: Db | undefined;
      try {
        await server.initialize();
        db = open(path);
        deleteAll(db);
        seedSeason(db);
        const listed = await server.callTool("list_rules", {});
        expect(listed.ok).toBe(true);
        expect((listed.data as { rules: unknown[] }).rules).toHaveLength(200);
        const options = Array.from(
          { length: 40 },
          (_, i) => `Choice ${String(i).padStart(2, "0")}`,
        );
        const field = {
          ref: "f_campus",
          label: "Preferred campus",
          type: "combobox",
          options,
        };
        const proposal = (turn: number) => ({
          field,
          steps: [
            { type: "click", target: "control" },
            ...Array.from({ length: 18 }, (_, k) =>
              k % 3 === 0
                ? {
                    type: "wait_for",
                    target: "option",
                    value: options[(k + turn) % 40],
                  }
                : k % 3 === 1
                  ? {
                      type: "type",
                      target: "control",
                      value: "{{profile.education.school}}",
                    }
                  : {
                      type: "click",
                      target: "option",
                      value: "{{field.value}}",
                    },
            ),
            { type: "read_back", target: "control" },
          ],
        });
        const durations: number[] = [];
        for (let i = 0; i < 43; i += 1) {
          const before = server.logLines().length;
          const result = await server.callTool("propose_rule", proposal(i % 2));
          expect(result.ok, JSON.stringify(result)).toBe(true);
          const find = () =>
            server
              .logLines()
              .slice(before)
              .find(
                (l) => l.event === "tool_call" && l.tool === "propose_rule",
              );
          let line = find();
          for (let w = 0; line === undefined && w < 200; w += 1) {
            await new Promise((r) => setTimeout(r, 10));
            line = find();
          }
          expect(line).toBeDefined();
          if (i >= 3) durations.push(line?.durationMs as number);
        }
        const p95 = percentile(durations, 0.95);
        report(
          `propose_rule (20 steps, 200 rules): p95 ${p95} ms over ${durations.length} calls (max ${Math.max(...durations)} ms, budget ${TOOL_P95_BUDGET_MS} ms${ENFORCE ? ", enforced" : ""})`,
        );
        if (ENFORCE) expect(p95).toBeLessThan(TOOL_P95_BUDGET_MS);
      } finally {
        if (db !== undefined) close(db);
        server.closeStdin();
        await stopServer(server);
      }
    },
    TIMEOUT_MS,
  );

  // U5-PERF-1: score_job on the 20,000-character sample posting with 30 quotes, each found by
  // the evidence check, on the U5-SCALE-1 season.
  it(
    "score_job with a 20,000-character posting and 30 quotes: p95 under 200 ms (U5-PERF-1)",
    async () => {
      const path = dbPathFor("score-job-long");
      const server: Server = startServer(path);
      let db: Db | undefined;
      try {
        await server.initialize();
        db = open(path);
        deleteAll(db);
        seedSeason(db);
        const judgement = (from: number) => ({
          score: 60,
          evidence: LONG_POSTING_QUOTES.slice(from, from + 10),
        });
        const args = {
          jobId: SAMPLE_IDS.job,
          facts: {
            location: "Remote",
            arrangement: "remote",
            payMax: null,
            mustHaves: [
              {
                item: "Visa sponsorship",
                answer: "yes",
                quote: "We sponsor visas.",
              },
            ],
          },
          skills: judgement(0),
          interest: judgement(10),
          niceToHaves: judgement(20),
        };
        const durations: number[] = [];
        for (let i = 0; i < 43; i += 1) {
          const before = server.logLines().length;
          const result = await server.callTool("score_job", args);
          expect(result.ok, JSON.stringify(result)).toBe(true);
          const find = () =>
            server
              .logLines()
              .slice(before)
              .find((l) => l.event === "tool_call" && l.tool === "score_job");
          let line = find();
          for (let w = 0; line === undefined && w < 200; w += 1) {
            await new Promise((r) => setTimeout(r, 10));
            line = find();
          }
          expect(line).toBeDefined();
          if (i >= 3) durations.push(line?.durationMs as number);
        }
        const p95 = percentile(durations, 0.95);
        report(
          `score_job (20,000 characters, 30 quotes): p95 ${p95} ms over ${durations.length} calls (max ${Math.max(...durations)} ms, budget ${TOOL_P95_BUDGET_MS} ms${ENFORCE ? ", enforced" : ""})`,
        );
        if (ENFORCE) expect(p95).toBeLessThan(TOOL_P95_BUDGET_MS);
      } finally {
        if (db !== undefined) close(db);
        server.closeStdin();
        await stopServer(server);
      }
    },
    TIMEOUT_MS,
  );

  it("takes the nearest-rank percentile", () => {
    const forty = Array.from({ length: 40 }, (_, i) => 40 - i);
    expect(percentile(forty, 0.95)).toBe(38);
    const twenty = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(percentile(twenty, 0.95)).toBe(19);
  });
});
