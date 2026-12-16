// Standard output carries protocol messages only (U1-REL-4, BR-MCP-3, BR-LOG-3), and a startup
// failure prints one fixed sentence and exits 1 (U1-AVAIL-1, BR-DB-1). Runs the built bundle.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { close, open } from "../src/db.js";
import { STARTUP_SENTENCES } from "../src/lifecycle.js";
import {
  exitWithin,
  startServer,
  stopServer,
  type Server,
} from "./helpers/spawnServer.js";

const TIMEOUT_MS = 30_000;
let dir: string;
let servers: Server[];
beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), "jobapp-stdout-"));
  servers = [];
});
afterEach(async () => {
  for (const s of servers) await stopServer(s);
  rmSync(dir, { recursive: true, force: true });
});
const start = (dbPath: string | undefined) => {
  const s = startServer(dbPath);
  servers.push(s);
  return s;
};

describe("standard output (U1-REL-4)", () => {
  it(
    "holds only JSON-RPC messages through startup, tool calls and shutdown",
    async () => {
      const s = start(join(dir, "data", "jobapp.db"));
      const init = await s.initialize();
      expect(init.result).toMatchObject({ serverInfo: { name: "job-apply" } });
      const list = await s.request("tools/list");
      expect((list.result as { tools: unknown[] }).tools).toHaveLength(31);
      // A run tool on an unknown run (U3 built the last stubs; U3 Code Generation default 3).
      expect(
        (
          await s.callTool("undo_page", {
            runId: "run_00000000-0000-4000-8000-000000000000",
          })
        ).code,
      ).toBe("NOT_FOUND");
      expect((await s.callTool("list_rules", {})).ok).toBe(true);
      expect((await s.callTool("list_rules", { extra: 1 })).code).toBe(
        "INVALID_INPUT",
      );
      expect((await s.callTool("no_such_tool", {})).code).toBe("NOT_FOUND");
      expect((await s.callTool("delete_my_data", { confirm: true })).ok).toBe(
        true,
      );
      s.closeStdin();
      expect(await exitWithin(s, 5000)).toEqual({ code: 0, signal: null });

      expect(s.stdoutLines.length).toBeGreaterThanOrEqual(6);
      for (const line of s.stdoutLines) {
        const msg = JSON.parse(line) as { jsonrpc?: string };
        expect(msg.jsonrpc, line).toBe("2.0");
      }
      // Logs and Node's warnings go to standard error.
      const events = s.logLines().map((l) => l.event);
      expect(events).toEqual(
        expect.arrayContaining([
          "server_started",
          "tool_call",
          "server_stopped",
        ]),
      );
      for (const line of s.stderrLines.filter((l) => l.startsWith("{"))) {
        expect(() => JSON.parse(line) as unknown).not.toThrow();
      }
    },
    TIMEOUT_MS,
  );
});

describe("startup failures (U1-AVAIL-1)", () => {
  const expectFailure = async (s: Server, sentence: string) => {
    expect(await exitWithin(s, 10_000)).toEqual({ code: 1, signal: null });
    expect(s.stdoutLines).toEqual([]);
    const sentences = s.stderrLines.filter(
      (l) =>
        l.length > 0 &&
        !l.startsWith("{") &&
        !l.includes("Warning") &&
        !l.includes("--trace-warnings"),
    );
    expect(sentences).toEqual([sentence]);
  };

  it(
    "prints one sentence when JOBAPP_DB is missing",
    async () => {
      await expectFailure(start(undefined), STARTUP_SENTENCES.dbPathMissing);
    },
    TIMEOUT_MS,
  );

  it(
    "prints one sentence when JOBAPP_DB is not an absolute .db path",
    async () => {
      await expectFailure(start("jobapp.db"), STARTUP_SENTENCES.dbPathInvalid);
    },
    TIMEOUT_MS,
  );

  it(
    "prints one sentence when the data comes from a newer plugin",
    async () => {
      const dbPath = join(dir, "newer", "jobapp.db");
      mkdirSync(join(dir, "newer"));
      const db = open(dbPath);
      db.raw.exec("PRAGMA user_version = 99");
      close(db);
      await expectFailure(start(dbPath), STARTUP_SENTENCES.tooNew);
    },
    TIMEOUT_MS,
  );
});
