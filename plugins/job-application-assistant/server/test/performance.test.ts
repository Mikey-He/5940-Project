// Performance test (U1-TEST-6; U1-PERF-1 to U1-PERF-5; nfr-design-patterns.md 3.4). Times every
// registered tool that is not a stub, with its sample input, on the U1-PERF-3 season, and the
// server start. Budgets fail the test only with PERF_ENFORCE=1 (Ubuntu, Node 26.15.0 in CI).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { close, deleteAll, migrate, open, type Db } from "../src/db.js";
import { toolRegistry } from "../src/tools/registry.js";
import { seedSeason } from "./helpers/seed.js";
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

  const timed = toolRegistry.filter((t) => !t.stub);
  it("times at least one tool", () => {
    expect(timed.map((t) => t.name)).toContain("delete_my_data");
  });

  for (const tool of timed) {
    it(
      `${tool.name}: p95 under ${budgetOf(tool.name)} ms on the season data (U1-PERF-1)`,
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
          for (let i = 0; i < warmUps + measured; i += 1) {
            if (tool.reseed || i === 0) {
              deleteAll(db);
              seedSeason(db);
            }
            const before = server.logLines().length;
            const result = await server.callTool(tool.name, tool.sample);
            expect(result.ok, JSON.stringify(result)).toBe(true);
            const line = server
              .logLines()
              .slice(before)
              .find((l) => l.event === "tool_call" && l.tool === tool.name);
            expect(line).toBeDefined();
            if (i >= warmUps) durations.push(line?.durationMs as number);
          }
          const p95 = percentile(durations, 0.95);
          report(
            `${tool.name}: p95 ${p95} ms over ${measured} calls (max ${Math.max(...durations)} ms; budget ${budgetOf(tool.name)} ms${ENFORCE ? "" : ", not enforced"})`,
          );
          if (ENFORCE) expect(p95, tool.name).toBeLessThan(budgetOf(tool.name));
        } finally {
          if (db !== undefined) close(db);
          server.closeStdin();
          await stopServer(server);
        }
      },
      TIMEOUT_MS,
    );
  }

  it("takes the nearest-rank percentile", () => {
    const forty = Array.from({ length: 40 }, (_, i) => 40 - i);
    expect(percentile(forty, 0.95)).toBe(38);
    const twenty = Array.from({ length: 20 }, (_, i) => i + 1);
    expect(percentile(twenty, 0.95)).toBe(19);
  });
});
