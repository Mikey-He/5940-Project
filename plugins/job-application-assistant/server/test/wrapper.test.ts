// Tool wrapper (U1 plan step 11): P9, P4 through the wrapper, value-free INVALID_INPUT messages,
// INTERNAL_ERROR, stopAccepting, one clock read and one log line per call, and the MCP protocol
// path through the SDK's low-level handlers (BR-TOOL-2, BR-TOOL-3, BR-MCP, BR-VAL-2, BR-VAL-3).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import fc from "fast-check";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ERROR_CODES, type Result } from "../src/types.js";
import { TOOL_NAMES, toolInputSchemas } from "../src/core/schema.js";
import { close, migrate, open, type Db } from "../src/db.js";
import { closeLog, openLog } from "../src/log.js";
import {
  toolRegistry,
  type AnyToolEntry,
  type ToolContext,
} from "../src/tools/registry.js";
import {
  INTERNAL_ERROR_MESSAGE,
  UNKNOWN_TOOL_MESSAGE,
  createToolLayer,
  envelope,
  registerAll,
} from "../src/tools/wrapper.js";
import { PROPERTY_TIMEOUT_MS, check, checkAsync } from "./pbt.js";

const MARKER = "Zq7-planted@secret.example";
const RUN = "run_1b4e28ba-2fa1-4d3b-9a7c-2b9f1c6e8d01";

let db: Db;
let dir: string;
let lines: Record<string, unknown>[];
beforeEach(() => {
  db = open(":memory:");
  migrate(db);
  dir = mkdtempSync(join(tmpdir(), "jobapp-wrapper-"));
  lines = [];
  openLog(join(dir, "jobapp.log"), {
    writeStderr: (l) => lines.push(JSON.parse(l) as Record<string, unknown>),
  });
});
afterEach(() => {
  closeLog();
  close(db);
  rmSync(dir, { recursive: true, force: true });
});

const layer = (over: Partial<Parameters<typeof createToolLayer>[0]> = {}) =>
  createToolLayer({ db, clearKeptOriginals: () => undefined, ...over });

/** A test tool built on a real schema, with a handler the test controls. */
function testTool(
  handler: AnyToolEntry["handler"],
  name: "undo_page" | "close_run" = "undo_page",
): AnyToolEntry {
  const base = toolRegistry.find((t) => t.name === name);
  if (base === undefined) throw new Error("missing");
  return { ...base, stub: false, handler } as AnyToolEntry;
}

const message = async (tool: string, args: unknown) =>
  (await layer().callTool(tool, args)).structuredContent.message as string;

describe("P9: the envelope (BR-MCP-1, BR-MCP-2)", () => {
  it("sets isError exactly when ok is false; the text equals the structured content", () => {
    const resultArb: fc.Arbitrary<Result<unknown>> = fc.oneof(
      fc.record({ ok: fc.constant(true as const), data: fc.jsonValue() }),
      fc.record({
        ok: fc.constant(false as const),
        code: fc.constantFrom(...ERROR_CODES),
        message: fc.string(),
      }),
    );
    check(
      fc.property(resultArb, (result) => {
        const out = envelope(result);
        expect(out.isError === true).toBe(!result.ok);
        expect("isError" in out).toBe(!result.ok);
        expect(out.content).toHaveLength(1);
        expect(JSON.parse(out.content[0]?.text ?? "")).toEqual(
          JSON.parse(JSON.stringify(out.structuredContent)),
        );
        expect(out.structuredContent.ok).toBe(result.ok);
      }),
    );
  });
});

describe("INVALID_INPUT messages (BR-VAL-3)", () => {
  it("names missing keys, wrong types, sizes, enums and unexpected keys", async () => {
    expect(await message("undo_page", {})).toBe(
      "Invalid input: runId: required",
    );
    expect(await message("undo_page", { runId: 5 })).toBe(
      "Invalid input: runId: expected string",
    );
    expect(await message("close_run", { runId: RUN, reason: "later" })).toBe(
      "Invalid input: reason: must be one of: next_page, done, abandoned",
    );
    expect(
      await message("set_sensitive_answer", {
        category: "veteran",
        question: "q".repeat(301),
        answer: "No",
      }),
    ).toBe("Invalid input: question: longer than 300 characters");
    expect(await message("compare_jobs", { jobIds: [] })).toBe(
      "Invalid input: jobIds: fewer than 1 items",
    );
    expect(await message("get_profile", { extra: 1 })).toBe(
      "Invalid input: extra: unexpected key",
    );
    expect(await message("undo_page", { runId: RUN, [MARKER]: 1 })).toBe(
      "Invalid input: [key]: unexpected key",
    );
  });

  it("rejects an ID of the wrong kind (BR-ID-3)", async () => {
    const out = await layer().callTool("undo_page", {
      runId: "app_1b4e28ba-2fa1-4d3b-9a7c-2b9f1c6e8d01",
    });
    expect(out.structuredContent).toMatchObject({
      ok: false,
      code: "INVALID_INPUT",
      message: "Invalid input: runId: wrong format",
    });
  });

  it("shows at most 5 problems and counts the rest", async () => {
    const args = Object.fromEntries(
      Array.from({ length: 8 }, (_, i) => [`k${i}`, 1]),
    );
    const msg = await message("get_profile", args);
    expect(msg.split("; ")).toHaveLength(5);
    expect(msg.endsWith(" (and 3 more)")).toBe(true);
  });

  it("uses only fixed rule texts from refinements", async () => {
    expect(
      await message("record_fill_result", { runId: RUN, phase: "filled" }),
    ).toBe("Invalid input: originalValues: required in phase filled");
    expect(
      await message("save_answer", {
        text: "a\u0007b",
        scope: { kind: "general" },
        question: "Why?",
      }),
    ).toBe("Invalid input: text: contains a control character");
  });

  it(
    "P4 through the wrapper: no submitted value ever appears in the result",
    async () => {
      // A planted value in every place a tool could echo: values, keys, nested lists.
      const planted = fc.oneof(
        fc.constant(MARKER),
        fc.constant(MARKER.repeat(400)),
        fc.constant(`${MARKER}\u0000`),
      );
      const argsArb = fc.dictionary(
        fc.oneof(
          fc.constantFrom("runId", "text", "path", "fields"),
          fc.constant(MARKER),
        ),
        fc.oneof(
          planted,
          fc.array(planted, { maxLength: 3 }),
          fc.record({ [MARKER]: planted }),
        ),
        { maxKeys: 4 },
      );
      await checkAsync(
        fc.asyncProperty(
          fc.constantFrom(...TOOL_NAMES),
          argsArb,
          async (tool, args) => {
            const out = await layer().callTool(tool, args);
            expect(out.content[0]?.text).not.toContain(MARKER);
            expect(JSON.stringify(lines)).not.toContain(MARKER);
          },
        ),
      );
    },
    PROPERTY_TIMEOUT_MS,
  );
});

describe("the wrapper pipeline (BR-TOOL-2, BR-TOOL-3)", () => {
  it("reads the clock once and passes it to the handler", async () => {
    const at = new Date("2026-12-15T20:09:00Z");
    const now = vi.fn(() => at);
    const handler = vi.fn(() => ({ ok: true as const, data: { done: true } }));
    const out = await layer({ now, tools: [testTool(handler)] }).callTool(
      "undo_page",
      { runId: RUN },
    );
    expect(out.structuredContent).toEqual({ ok: true, data: { done: true } });
    expect(now).toHaveBeenCalledTimes(1);
    expect(handler).toHaveBeenCalledWith(
      { runId: RUN },
      expect.objectContaining({ now: at, db }),
    );
  });

  it("never runs the handler for invalid input (BR-VAL-2)", async () => {
    const handler = vi.fn(() => ({ ok: true as const, data: null }));
    await layer({ tools: [testTool(handler)] }).callTool("undo_page", {});
    expect(handler).not.toHaveBeenCalled();
  });

  it("turns any exception into the fixed INTERNAL_ERROR and logs no message", async () => {
    for (const thrown of [
      new TypeError(`bad ${MARKER}`),
      MARKER,
      Promise.reject(new Error(MARKER)),
    ]) {
      const handler = () => {
        if (thrown instanceof Promise) return thrown as never;
        throw thrown;
      };
      const out = await layer({ tools: [testTool(handler)] }).callTool(
        "undo_page",
        { runId: RUN },
      );
      expect(out.isError).toBe(true);
      expect(out.structuredContent).toEqual({
        ok: false,
        code: "INTERNAL_ERROR",
        message: INTERNAL_ERROR_MESSAGE,
      });
    }
    expect(JSON.stringify(lines)).not.toContain(MARKER);
    const failed = lines.filter((l) => l.event === "tool_failed");
    expect(failed.map((l) => l.errorName)).toEqual([
      "TypeError",
      "NonError",
      "Error",
    ]);
  });

  it("logs one tool_call line per call with outcome, duration and run ID", async () => {
    const handler = () => ({ ok: true as const, data: null });
    await layer({ tools: [testTool(handler)] }).callTool("undo_page", {
      runId: RUN,
    });
    const calls = lines.filter((l) => l.event === "tool_call");
    expect(calls).toHaveLength(1);
    expect(calls[0]).toMatchObject({
      level: "info",
      tool: "undo_page",
      runId: RUN,
      outcome: "ok",
    });
    expect(typeof calls[0]?.durationMs).toBe("number");
  });

  it("answers NOT_FOUND for an unknown tool and validates missing arguments as {}", async () => {
    const out = await layer().callTool("no_such_tool", {});
    expect(out.structuredContent).toEqual({
      ok: false,
      code: "NOT_FOUND",
      message: UNKNOWN_TOOL_MESSAGE,
    });
    // A tool that takes no arguments, called with none: the handler sees {} (U5 built
    // list_pending_updates, which this test used until then; U4 list_rules, U2 get_profile).
    const seen: unknown[] = [];
    const emptyTool = {
      ...toolRegistry.find((t) => t.name === "list_rules")!,
      handler: (input: unknown) => {
        seen.push(input);
        return { ok: true as const, data: null };
      },
    } as AnyToolEntry;
    const empty = await layer({ tools: [emptyTool] }).callTool(
      "list_rules",
      undefined,
    );
    expect(empty.structuredContent.ok).toBe(true);
    expect(seen).toEqual([{}]);
    expect(lines.filter((l) => l.event === "tool_call")[0]).not.toHaveProperty(
      "tool",
    );
  });

  it("answers INTERNAL_ERROR to every call after stopAccepting", async () => {
    const handler = vi.fn(() => ({ ok: true as const, data: null }));
    const l = layer({ tools: [testTool(handler)] });
    l.stopAccepting();
    const out = await l.callTool("undo_page", { runId: RUN });
    expect(out.structuredContent).toEqual({
      ok: false,
      code: "INTERNAL_ERROR",
      message: INTERNAL_ERROR_MESSAGE,
    });
    expect(handler).not.toHaveBeenCalled();
  });
});

describe("tools/list and tools/call over MCP (C1, 5.1)", () => {
  it("lists 31 strict JSON Schemas and calls through the low-level handlers", async () => {
    const server = new Server(
      { name: "job-apply", version: "0.1.0" },
      { capabilities: { tools: {} } },
    );
    registerAll(server, layer());
    const client = new Client({ name: "test", version: "0.0.0" });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    await client.connect(clientSide);
    try {
      const { tools } = await client.listTools();
      expect(tools.map((t) => t.name)).toEqual([...TOOL_NAMES]);
      for (const t of tools) {
        expect(t.inputSchema.type).toBe("object");
        expect(
          (t.inputSchema as { additionalProperties?: unknown })
            .additionalProperties,
        ).toBe(false);
        expect(t.description?.length ?? 0).toBeGreaterThan(0);
      }
      const bad = await client.callTool({
        name: "undo_page",
        arguments: { runId: MARKER },
      });
      expect(bad.isError).toBe(true);
      expect(JSON.stringify(bad)).not.toContain(MARKER);
      const ok = await client.callTool({
        name: "delete_my_data",
        arguments: { confirm: true },
      });
      expect(ok.isError).toBeUndefined();
      expect(ok.structuredContent).toMatchObject({ ok: true });
    } finally {
      await client.close();
      await server.close();
    }
  });

  it("keeps the listed schemas in step with the validation schemas", () => {
    const listed = layer().listTools();
    expect(listed).toHaveLength(Object.keys(toolInputSchemas).length);
  });
});

describe("the context carries this server and the process check (U3 BR-OWN-1)", () => {
  const RUN = "run_00000000-0000-4000-8000-000000000000";
  it("passes the given server and process check to the handler", async () => {
    const seen: unknown[] = [];
    const exists = (pid: number) => pid === 7;
    const tool = testTool((_input: unknown, context: ToolContext) => {
      seen.push(
        context.self,
        context.processExists(7),
        context.processExists(8),
      );
      return { ok: true as const, data: {} };
    });
    const self = { instance: "srv_x", pid: 42 };
    await layer({ tools: [tool], self, processExists: exists }).callTool(
      "undo_page",
      { runId: RUN },
    );
    expect(seen).toEqual([self, true, false]);
  });

  it("gives one fresh server per layer and assumes processes exist when left out", async () => {
    const seen: { instance: string; pid: number }[] = [];
    const tool = testTool((_input: unknown, context: ToolContext) => {
      seen.push(context.self);
      expect(context.processExists(123_456)).toBe(true);
      return { ok: true as const, data: {} };
    });
    const one = layer({ tools: [tool] });
    await one.callTool("undo_page", { runId: RUN });
    await one.callTool("undo_page", { runId: RUN });
    await layer({ tools: [tool] }).callTool("undo_page", { runId: RUN });
    expect(seen[0]).toEqual(seen[1]);
    expect(seen[0]?.pid).toBe(process.pid);
    expect(seen[0]?.instance).toMatch(/^srv_/);
    expect(seen[2]?.instance).not.toBe(seen[0]?.instance);
  });
});
