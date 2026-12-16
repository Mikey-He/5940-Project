// Tool registry (U1 plan step 11): 31 unique tools, samples valid, stubs name their unit,
// delete_my_data guarded and complete (BR-TOOL-1, BR-TOOL-5, BR-TOOL-6, BR-ERR-4, BR-DEL).
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  TABLE_NAMES,
  TOOL_NAMES,
  toolInputSchemas,
} from "../src/core/schema.js";
import {
  close,
  count,
  insert,
  migrate,
  open,
  withWrite,
  type Db,
} from "../src/db.js";
import { closeLog, openLog } from "../src/log.js";
import {
  CONFIRMATION_MESSAGE,
  DELETE_INCOMPLETE_MESSAGE,
  DATA_NOT_INSTRUCTIONS,
  notImplementedMessage,
  stubTool,
  toolRegistry,
  type AnyToolEntry,
} from "../src/tools/registry.js";
import { createToolLayer } from "../src/tools/wrapper.js";

/**
 * BR-ERR-4 owner list (business-rules.md); U2's tools are built (U2 Code Generation step 11), U4's
 * in U4 step 8, U5's in U5 step 11.
 */
const U5_TOOLS = [
  "log_application",
  "confirm_submission",
  "update_status",
  "list_pending_updates",
  "resolve_pending_update",
  "undo_last_change",
  "list_applications",
  "export_tracker_csv",
  "save_job",
  "score_job",
  "compare_jobs",
];
const BUILT: Record<"U2" | "U3" | "U4" | "U5", string[]> = {
  U2: [
    "register_document",
    "get_document",
    "save_profile_records",
    "confirm_profile_section",
    "get_profile",
    "set_sensitive_answer",
    "set_immigration_facts",
    "get_immigration_facts",
    "save_questionnaire",
    "get_questionnaire",
    "find_answers",
    "check_answer",
    "save_answer",
  ],
  U3: ["plan_fill", "record_fill_result", "undo_page", "close_run"],
  U4: ["propose_rule", "list_rules"],
  U5: U5_TOOLS,
};

let db: Db;
let dir: string;
let lines: string[];
beforeEach(() => {
  db = open(":memory:");
  migrate(db);
  dir = mkdtempSync(join(tmpdir(), "jobapp-registry-"));
  lines = [];
  openLog(join(dir, "jobapp.log"), { writeStderr: (l) => lines.push(l) });
});
afterEach(() => {
  closeLog();
  close(db);
  rmSync(dir, { recursive: true, force: true });
});

describe("the 31 tools (BR-TOOL-1)", () => {
  it("lists every tool once, in TOOL_NAMES order, with its final schema", () => {
    expect(toolRegistry.map((t) => t.name)).toEqual([...TOOL_NAMES]);
    for (const t of toolRegistry)
      expect(t.input).toBe(toolInputSchemas[t.name]);
  });

  it.each(toolRegistry.map((t) => [t.name, t] as const))(
    "%s has a valid sample input",
    (_name, t) => {
      expect(t.input.safeParse(t.sample).success).toBe(true);
    },
  );

  it("ends every description with the data-not-instructions sentence (BR-TOOL-5)", () => {
    for (const t of toolRegistry) {
      expect(t.description.endsWith(DATA_NOT_INSTRUCTIONS)).toBe(true);
      expect(t.description.length).toBeGreaterThan(
        DATA_NOT_INSTRUCTIONS.length + 20,
      );
    }
  });

  it("has no stub left after U3: every tool is built by its unit", () => {
    for (const [unit, names] of Object.entries(BUILT))
      for (const name of names) {
        const t = toolRegistry.find((e) => e.name === name);
        expect(t?.unit, name).toBe(unit);
        expect(t?.stub, name).toBe(false);
        expect(t?.description, name).not.toContain("builds it");
      }
    expect(toolRegistry.filter((t) => t.stub)).toEqual([]);
    expect(toolRegistry.map((t) => t.name).sort()).toEqual(
      [
        ...BUILT.U2,
        ...BUILT.U3,
        ...BUILT.U4,
        ...BUILT.U5,
        "delete_my_data",
      ].sort(),
    );
    expect(toolRegistry.filter((t) => t.reseed).map((t) => t.name)).toEqual([
      "update_status",
      "resolve_pending_update",
      "undo_last_change",
      "delete_my_data",
    ]);
  });

  it("gives U3's run tools the setup calls the performance test sends first (U3 NFR Design Q1 A)", () => {
    const setups = toolRegistry
      .filter((t) => t.setup !== undefined)
      .map((t) => [t.name, t.setup?.map((c) => c.tool)]);
    expect(setups).toEqual([
      ["record_fill_result", ["plan_fill"]],
      ["undo_page", ["plan_fill", "record_fill_result"]],
      ["close_run", ["plan_fill", "record_fill_result", "record_fill_result"]],
    ]);
    for (const t of toolRegistry)
      for (const c of t.setup ?? [])
        expect(toolInputSchemas[c.tool].safeParse(c.input).success).toBe(true);
  });

  it("gives the two document tools a generated sample file and the U2-PERF-1 budget", () => {
    const withFile = toolRegistry.filter((t) => t.sampleFile !== undefined);
    expect(withFile.map((t) => [t.name, t.sampleFile, t.budgetMs])).toEqual([
      ["register_document", { kind: "resume", sizeBytes: 10_485_760 }, 1000],
      ["get_document", { kind: "resume", sizeBytes: 10_485_760 }, 1000],
    ]);
    // U5-PERF-2: the export has its own 1-second budget.
    expect(
      toolRegistry
        .filter((t) => t.budgetMs !== undefined)
        .map((t) => [t.name, t.budgetMs]),
    ).toEqual([
      ["register_document", 1000],
      ["get_document", 1000],
      ["export_tracker_csv", 1000],
    ]);
  });
});

describe("a stub answers NOT_IMPLEMENTED naming its unit (BR-ERR-4)", () => {
  it("through the tool layer, with a test-only stub entry", async () => {
    const entry = stubTool("undo_page", "U3", "Test-only stub.", {
      runId: "run_00000000-0000-4000-8000-000000000000",
    }) as AnyToolEntry;
    expect(entry.stub).toBe(true);
    expect(entry.description).toContain("unit U3 builds it");
    const out = await createToolLayer({
      db,
      clearKeptOriginals: () => undefined,
      tools: [entry],
    }).callTool("undo_page", entry.sample);
    expect(out.structuredContent).toEqual({
      ok: false,
      code: "NOT_IMPLEMENTED",
      message: notImplementedMessage("U3"),
    });
    expect(notImplementedMessage("U3")).toBe(
      "This tool is not built yet (unit U3).",
    );
  });
});

describe("delete_my_data (BR-TOOL-6, BR-DEL)", () => {
  const seed = () =>
    withWrite(db, () => {
      insert(db, "runs", {
        id: "run_1b4e28ba-2fa1-4d3b-9a7c-2b9f1c6e8d01",
        mode: "browser",
        owner_pid: 1,
        owner_instance: "srv_1b4e28ba-2fa1-4d3b-9a7c-2b9f1c6e8d02",
        started_at: "2026-12-15T20:00:00Z",
        last_activity_at: "2026-12-15T20:00:00Z",
        closed_at: null,
        close_reason: null,
      });
      insert(db, "processed_messages", {
        message_id: "<a@b>",
        processed_at: "2026-12-15T20:00:00Z",
        outcome: "applied",
      });
    });

  it("deletes nothing without confirmation", async () => {
    seed();
    const clear = vi.fn();
    const layer = createToolLayer({ db, clearKeptOriginals: clear });
    const out = await layer.callTool("delete_my_data", { confirm: false });
    expect(out.structuredContent).toEqual({
      ok: false,
      code: "CONFIRMATION_REQUIRED",
      message: CONFIRMATION_MESSAGE,
    });
    expect(count(db, "runs")).toBe(1);
    expect(clear).not.toHaveBeenCalled();
  });

  it.each([{}, { confirm: "yes" }, { confirm: 1 }, { confirm: null }])(
    "treats %j as INVALID_INPUT",
    async (args) => {
      seed();
      const layer = createToolLayer({ db, clearKeptOriginals: vi.fn() });
      const out = await layer.callTool("delete_my_data", args);
      expect(out.structuredContent.code).toBe("INVALID_INPUT");
      expect(count(db, "runs")).toBe(1);
    },
  );

  it("deletes every row, clears kept originals, vacuums and reports counts", async () => {
    seed();
    const clear = vi.fn();
    const layer = createToolLayer({ db, clearKeptOriginals: clear });
    const out = await layer.callTool("delete_my_data", { confirm: true });
    expect(out.isError).toBeUndefined();
    const data = out.structuredContent.data as {
      deleted: Record<string, number>;
    };
    expect(Object.keys(out.structuredContent.data as object)).toEqual([
      "deleted",
    ]);
    expect(Object.keys(data.deleted).sort()).toEqual([...TABLE_NAMES].sort());
    expect(data.deleted.runs).toBe(1);
    expect(data.deleted.processed_messages).toBe(1);
    expect(data.deleted.profile_records).toBe(0);
    expect(clear).toHaveBeenCalledTimes(1);
    for (const t of TABLE_NAMES) expect(count(db, t)).toBe(0);
  });

  it("deletes the rows but reports DELETE_INCOMPLETE when VACUUM fails (BR-DEL-2, BR-DEL-6)", async () => {
    seed();
    // A statement still stepping makes SQLite refuse VACUUM.
    const pending = db.raw.prepare("SELECT name FROM sqlite_master").iterate();
    pending.next();
    try {
      const layer = createToolLayer({ db, clearKeptOriginals: vi.fn() });
      const out = await layer.callTool("delete_my_data", { confirm: true });
      expect(out.structuredContent).toEqual({
        ok: false,
        code: "DELETE_INCOMPLETE",
        message: DELETE_INCOMPLETE_MESSAGE,
      });
      expect(count(db, "runs")).toBe(0);
      expect(lines.some((l) => l.includes('"event":"vacuum_failed"'))).toBe(
        true,
      );
    } finally {
      pending.return?.();
    }
  });
});
