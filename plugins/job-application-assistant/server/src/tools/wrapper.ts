// Tool wrapper (C4, U1; BR-TOOL-2, BR-TOOL-3, BR-MCP-1, BR-MCP-2, BR-VAL-2, BR-VAL-3, BR-ERR-3;
// nfr-design-patterns.md 1.8, 5.1, 5.6 and 5.7). The only place tool input is validated: the SDK's
// low-level handlers pass arguments through untouched (C1). Every call: validate, read the clock
// once, run the handler, wrap the Result, log one line. Exceptions become INTERNAL_ERROR.
import { performance } from "node:perf_hooks";
import type { Server } from "@modelcontextprotocol/sdk/server/index.js";
import {
  CallToolRequestSchema,
  ListToolsRequestSchema,
} from "@modelcontextprotocol/sdk/types.js";
import { z } from "zod";
import type { Result } from "../types.js";
import { idOf, newId } from "../core/schema.js";
import type { ServerSelf } from "../core/runOwner.js";
import { errorMeta, log } from "../log.js";
import type { Db } from "../db.js";
import {
  toolRegistry,
  type AnyToolEntry,
  type ToolContext,
} from "./registry.js";

/** BR-ERR-3: the one message INTERNAL_ERROR ever has. */
export const INTERNAL_ERROR_MESSAGE =
  "Something went wrong inside the plugin. Please try again; if it keeps happening, restart Claude Code.";

export const UNKNOWN_TOOL_MESSAGE = "No tool has that name.";

const MAX_PROBLEMS = 5;

// ---------- Envelope (BR-MCP-1, BR-MCP-2) ----------

export type Envelope = {
  content: { type: "text"; text: string }[];
  structuredContent: Record<string, unknown>;
  isError?: true;
};

/** P9: isError exactly when ok is false; the text equals the structured content. */
export function envelope(result: Result<unknown>): Envelope {
  const structured: Record<string, unknown> = result.ok
    ? { ok: true, data: result.data }
    : { ok: false, code: result.code, message: result.message };
  const out: Envelope = {
    content: [{ type: "text", text: JSON.stringify(structured) }],
    structuredContent: structured,
  };
  if (!result.ok) out.isError = true;
  return out;
}

// ---------- INVALID_INPUT messages (BR-VAL-3, 5.7) ----------

const SAFE_KEY = /^[A-Za-z_][A-Za-z0-9_]{0,40}$/;

/** Our own refinement messages (core/schema.ts); any other custom message is not shown. */
const FIXED_RULES = new Set([
  "contains a control character",
  "must be an absolute path",
  "must have 1-50 entries",
  "values must be distinct",
  "a ref is listed twice",
  "required in phase filled",
  "required in phase verified",
  "not allowed in phase filled",
  "not allowed in phase verified",
]);

function formatPath(path: readonly PropertyKey[]): string {
  let out = "";
  for (const part of path) {
    if (typeof part === "number") out += `[${part}]`;
    else if (typeof part === "string" && SAFE_KEY.test(part))
      out += out === "" ? part : `.${part}`;
    else out += "[key]";
  }
  return out === "" ? "(input)" : out;
}

function valueAt(input: unknown, path: readonly PropertyKey[]): unknown {
  let cur: unknown = input;
  for (const part of path) {
    if (cur === null || typeof cur !== "object") return undefined;
    if (!Object.prototype.hasOwnProperty.call(cur, part)) return undefined;
    cur = (cur as Record<PropertyKey, unknown>)[part];
  }
  return cur;
}

function sizeRule(
  kind: "big" | "small",
  origin: unknown,
  limit: unknown,
  inclusive: unknown,
): string {
  const n =
    typeof limit === "number" || typeof limit === "bigint" ? limit : "?";
  if (origin === "string")
    return kind === "big"
      ? `longer than ${n} characters`
      : `shorter than ${n} characters`;
  if (origin === "array" || origin === "set")
    return kind === "big" ? `more than ${n} items` : `fewer than ${n} items`;
  if (origin === "number" || origin === "int" || origin === "bigint") {
    if (inclusive === false)
      return kind === "big" ? `${n} or more` : `${n} or less`;
    return kind === "big" ? `greater than ${n}` : `less than ${n}`;
  }
  return kind === "big" ? "too big" : "too small";
}

function allowedValues(values: unknown): string {
  if (!Array.isArray(values) || values.length === 0 || values.length > 12)
    return "not one of the allowed values";
  const shown = values.map((v) =>
    typeof v === "string" || typeof v === "number" || typeof v === "boolean"
      ? String(v)
      : "?",
  );
  return `must be one of: ${shown.join(", ")}`;
}

/** One `path: rule` problem per Zod issue (unrecognized keys give one per key). */
function problemsOf(issue: z.core.$ZodIssue, input: unknown): string[] {
  const path = issue.path;
  const at = (rule: string, p: readonly PropertyKey[] = path) =>
    `${formatPath(p)}: ${rule}`;
  const raw = issue as unknown as Record<string, unknown>;
  switch (issue.code) {
    case "invalid_type":
      return [
        at(
          valueAt(input, path) === undefined
            ? "required"
            : `expected ${String(raw.expected)}`,
        ),
      ];
    case "too_big":
      return [at(sizeRule("big", raw.origin, raw.maximum, raw.inclusive))];
    case "too_small":
      return [at(sizeRule("small", raw.origin, raw.minimum, raw.inclusive))];
    case "invalid_value":
      return [at(allowedValues(raw.values))];
    case "invalid_format":
      return [
        at(
          raw.format === "regex"
            ? "wrong format"
            : `not a valid ${typeof raw.format === "string" && SAFE_KEY.test(raw.format) ? raw.format : "value"}`,
        ),
      ];
    case "unrecognized_keys": {
      const keys = Array.isArray(raw.keys) ? (raw.keys as unknown[]) : [];
      return keys.map((k) =>
        at("unexpected key", [...path, typeof k === "string" ? k : "?"]),
      );
    }
    case "invalid_union":
      return [at("does not match any allowed form")];
    case "custom":
      return [
        at(FIXED_RULES.has(issue.message) ? issue.message : "not allowed"),
      ];
    default:
      return [at("not valid")];
  }
}

/** BR-VAL-3: at most 5 problems, never a submitted value. */
export function invalidInputMessage(
  issues: readonly z.core.$ZodIssue[],
  input: unknown,
): string {
  const problems = issues.flatMap((i) => problemsOf(i, input));
  const shown = problems.slice(0, MAX_PROBLEMS).join("; ");
  const more = problems.length - MAX_PROBLEMS;
  return `Invalid input: ${shown}${more > 0 ? ` (and ${more} more)` : ""}`;
}

// ---------- The tool layer ----------

export type ToolLayerDeps = {
  db: Db;
  clearKeptOriginals: () => void;
  /** This server (U3 BR-OWN-1); tests get a fresh instance when they leave it out. */
  self?: ServerSelf;
  /**
   * U1's process check; lifecycle passes the real one. When left out (tests), every process is
   * taken to exist, the same "when unsure, it exists" rule (U1 nfr-design-patterns.md 1.4).
   */
  processExists?: (pid: number) => boolean;
  /** Clock; replaced only by tests. */
  now?: () => Date;
  /** Tool list; replaced only by tests. */
  tools?: readonly AnyToolEntry[];
};

export type ListedTool = {
  name: string;
  description: string;
  inputSchema: Record<string, unknown> & { type: "object" };
};

export type ToolLayer = {
  listTools(): ListedTool[];
  callTool(name: string, args: unknown): Promise<Envelope>;
  /** After this, every call answers INTERNAL_ERROR (shutdown, 1.6). */
  stopAccepting(): void;
};

const RUN_ID = idOf("run");

function runIdOf(input: unknown): string | undefined {
  const v = valueAt(input, ["runId"]);
  return typeof v === "string" && RUN_ID.test(v) ? v : undefined;
}

const INTERNAL: Result<never> = {
  ok: false,
  code: "INTERNAL_ERROR",
  message: INTERNAL_ERROR_MESSAGE,
};

export function createToolLayer(deps: ToolLayerDeps): ToolLayer {
  const tools = deps.tools ?? toolRegistry;
  const now = deps.now ?? (() => new Date());
  const self: ServerSelf = deps.self ?? {
    instance: newId("server"),
    pid: process.pid,
  };
  const processExists = deps.processExists ?? (() => true);
  const byName = new Map<string, AnyToolEntry>(tools.map((t) => [t.name, t]));
  // JSON Schemas are built once, from the same Zod schemas the wrapper validates with (5.1, C7).
  const listed: ListedTool[] = tools.map((t) => ({
    name: t.name,
    description: t.description,
    inputSchema: z.toJSONSchema(t.input, {
      target: "draft-7",
      io: "input",
    }) as ListedTool["inputSchema"],
  }));
  let accepting = true;

  async function run(
    entry: AnyToolEntry | undefined,
    args: unknown,
  ): Promise<{ result: Result<unknown>; runId?: string }> {
    if (!accepting) return { result: INTERNAL };
    if (entry === undefined) {
      return {
        result: { ok: false, code: "NOT_FOUND", message: UNKNOWN_TOOL_MESSAGE },
      };
    }
    const input = args ?? {};
    const parsed = entry.input.safeParse(input);
    if (!parsed.success) {
      return {
        result: {
          ok: false,
          code: "INVALID_INPUT",
          message: invalidInputMessage(parsed.error.issues, input),
        },
      };
    }
    const runId = runIdOf(parsed.data);
    const context: ToolContext = {
      now: now(),
      db: deps.db,
      clearKeptOriginals: deps.clearKeptOriginals,
      self,
      processExists,
    };
    try {
      const handler = entry.handler as (
        input: unknown,
        context: ToolContext,
      ) => Result<unknown> | Promise<Result<unknown>>;
      const result = await handler(parsed.data, context);
      return runId === undefined ? { result } : { result, runId };
    } catch (err) {
      // BR-TOOL-3: details only to the local log, as errorName and frames (BR-LOG-5).
      log("error", "tool_failed", { tool: entry.name, ...errorMeta(err) });
      return runId === undefined
        ? { result: INTERNAL }
        : { result: INTERNAL, runId };
    }
  }

  return {
    listTools: () => listed,
    async callTool(name, args) {
      const started = performance.now();
      const entry = byName.get(name);
      const { result, runId } = await run(entry, args);
      const out = envelope(result);
      log(result.ok ? "info" : "warn", "tool_call", {
        ...(entry === undefined ? {} : { tool: entry.name }),
        ...(runId === undefined ? {} : { runId }),
        outcome: result.ok ? "ok" : result.code,
        durationMs: performance.now() - started,
      });
      return out;
    },
    stopAccepting() {
      accepting = false;
    },
  };
}

/** Registers tools/list and tools/call on the SDK's low-level server (C1). */
export function registerAll(server: Server, layer: ToolLayer): void {
  server.setRequestHandler(ListToolsRequestSchema, () => ({
    tools: layer.listTools(),
  }));
  server.setRequestHandler(CallToolRequestSchema, (request) =>
    layer.callTool(request.params.name, request.params.arguments),
  );
}
