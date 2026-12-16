// Performance test (U1-TEST-6; U1-PERF-1 to U1-PERF-5; nfr-design-patterns.md 3.4). Times every
// registered tool that is not a stub, with its sample input, on the U1-PERF-3 season, and the
// server start. Budgets fail the test only with PERF_ENFORCE=1 (Ubuntu, Node 26.15.0 in CI).
// U2 (nfr-design-patterns.md 7): an entry's `budgetMs` replaces the 200 ms budget, and an entry
// with `sampleFile` is timed on a generated file of that size (U2-PERF-1: 10 MB in 1 second).
// U5: the export has 1 second (U5-PERF-2) and writes a new file on every call.
// U5-PERF-1: score_job is also timed with a 20,000-character posting and 30 quotes.
import {
  closeSync,
  fsyncSync,
  mkdirSync,
  mkdtempSync,
  openSync,
  rmSync,
  writeFileSync,
  writeSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { close, deleteAll, migrate, open, type Db } from "../src/db.js";
import { SAMPLE_IDS, toolRegistry } from "../src/tools/registry.js";
import { LONG_POSTING_QUOTES, seedSeason } from "./helpers/seed.js";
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

/**
 * Diagnostic (U5 step 19, not a budget): the time to write and fsync 4 KB in the database's folder,
 * which shows how fast the disk answers an fsync at that moment.
 */
function fsyncProbe(folder: string): number {
  const t0 = performance.now();
  const fd = openSync(join(folder, "fsync-probe"), "w");
  try {
    writeSync(fd, Buffer.alloc(4096, 1));
    fsyncSync(fd);
  } finally {
    closeSync(fd);
  }
  return Math.round(performance.now() - t0);
}

/** Checkpoints the write-ahead log and truncates it; fails the test if another connection blocks it. */
function truncateLog(db: Db): void {
  const row = db.raw.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get() as {
    busy: number;
  };
  expect(row.busy, "the write-ahead log checkpoint after the reseed").toBe(0);
}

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
          const durations: number[] = [];
          const probeFsync: number[] = [];
          const probeRead: number[] = [];
          const durationOf = async (name: string, before: number) => {
            const find = () =>
              server
                .logLines()
                .slice(before)
                .find((l) => l.event === "tool_call" && l.tool === name);
            let line = find();
            for (let w = 0; line === undefined && w < 200; w += 1) {
              await new Promise((r) => setTimeout(r, 10));
              line = find();
            }
            expect(line).toBeDefined();
            return line?.durationMs as number;
          };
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
          for (let i = 0; i < warmUps + measured; i += 1) {
            if (tool.reseed || i === 0) {
              deleteAll(db);
              seedSeason(db);
              // U5 nfr-design-patterns.md 8: the reseed's 10 MB write-ahead log is checkpointed and
              // truncated here, untimed, so the timed call measures only the tool. Not before
              // delete_my_data: truncating the log is part of its own work (BR-DEL-6).
              if (tool.reseed && tool.name !== "delete_my_data")
                truncateLog(db);
              // Diagnostic (U5 step 19): the disk's fsync time, and the server's first call after
              // the test's connection wrote the season (a read, not timed against a budget).
              if (tool.reseed && i >= warmUps) {
                probeFsync.push(fsyncProbe(dirname(path)));
                const readBefore = server.logLines().length;
                const read = await server.callTool("list_pending_updates", {});
                expect(read.ok, JSON.stringify(read)).toBe(true);
                probeRead.push(
                  await durationOf("list_pending_updates", readBefore),
                );
              }
              if (file !== undefined && !hasPath) {
                const registered = await server.callTool(
                  "register_document",
                  file,
                );
                expect(registered.ok, JSON.stringify(registered)).toBe(true);
              }
            }
            const before = server.logLines().length;
            // U5: the export never replaces a file, so each call writes a new one, outside the
            // data folder (U5-PERF-2).
            const args =
              tool.name === "export_tracker_csv"
                ? { ...base, path: exportPath(i) }
                : sample;
            const result = await server.callTool(tool.name, args);
            expect(result.ok, JSON.stringify(result)).toBe(true);
            // The log line comes on standard error, which can be read after the answer on
            // standard output: wait up to 2 seconds for it.
            const ms = await durationOf(tool.name, before);
            if (i >= warmUps) durations.push(ms);
          }
          if (probeFsync.length > 0)
            report(
              `${tool.name} diagnostic: fsync p95 ${percentile(probeFsync, 0.95)} ms (max ${Math.max(...probeFsync)}), first read after the reseed p95 ${percentile(probeRead, 0.95)} ms (max ${Math.max(...probeRead)}), calls ${durations.join(" ")}`,
            );
          const p95 = percentile(durations, 0.95);
          report(
            `${tool.name}: p95 ${p95} ms over ${measured} calls (max ${Math.max(...durations)} ms, budget ${budget} ms${ENFORCE ? ", enforced" : ""})`,
          );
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
