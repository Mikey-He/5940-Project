// Shared setup for the U5 handler tests: an in-memory (or file) database behind U1's tool layer,
// a settable clock, the log lines, and helpers that call tools and read rows back.
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { all, close, migrate, open, type Db } from "../../src/db.js";
import { closeLog, openLog } from "../../src/log.js";
import { createToolLayer, type ToolLayer } from "../../src/tools/wrapper.js";
import type { TableName } from "../../src/core/schema.js";

export type Out = {
  ok: boolean;
  code?: string;
  message?: string;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- results are checked field by field
  data?: any;
};

export type Harness = {
  db: Db;
  dir: string;
  lines: string[];
  now: Date;
  call(name: string, args: unknown): Promise<Out>;
  /** Moves the clock forward by whole minutes (each change gets its own time). */
  tick(minutes?: number): void;
  rows<T extends TableName>(table: T): ReturnType<typeof all<T>>;
  /** The parsed log lines of one event. */
  logged(event?: string): Record<string, unknown>[];
  /** Every table's rows as one text, for "unchanged" and "never stored" checks. */
  snapshot(): string;
  end(): void;
};

export const START = new Date("2026-12-16T12:00:00Z");

const TABLES: TableName[] = [
  "applications",
  "status_changes",
  "pending_updates",
  "processed_messages",
  "jobs",
  "rankings",
  "questionnaire",
];

export function harness(options: { file?: boolean } = {}): Harness {
  const dir = mkdtempSync(join(tmpdir(), "jobapp u5 tools "));
  if (options.file === true) mkdirSync(join(dir, "data"));
  const db = open(
    options.file === true ? join(dir, "data", "jobapp.db") : ":memory:",
  );
  migrate(db);
  const lines: string[] = [];
  openLog(join(dir, "jobapp.log"), { writeStderr: (l) => lines.push(l) });
  const h: Harness = {
    db,
    dir,
    lines,
    now: START,
    async call(name, args) {
      const layer: ToolLayer = createToolLayer({
        db,
        clearKeptOriginals: () => undefined,
        now: () => h.now,
      });
      return (await layer.callTool(name, args)).structuredContent as Out;
    },
    tick(minutes = 1) {
      h.now = new Date(h.now.getTime() + minutes * 60_000);
    },
    rows: (table) => all(db, table),
    logged: (event) =>
      lines
        .map((l) => JSON.parse(l) as Record<string, unknown>)
        .filter((l) => event === undefined || l["event"] === event),
    snapshot: () => JSON.stringify(TABLES.map((t) => all(db, t))),
    end() {
      closeLog();
      close(db);
      rmSync(dir, { recursive: true, force: true });
    },
  };
  return h;
}

/** The counts of the latest U5 count line of one tool. */
export function countsOf(h: Harness, tool: string): unknown {
  const line = h
    .logged("tool_counts")
    .filter((l) => l["tool"] === tool)
    .at(-1);
  return line?.["counts"];
}

export const QUESTIONNAIRE = {
  roles: ["Data analyst"],
  industries: ["Healthcare"],
  locations: ["New York, NY", "Boston, MA"],
  arrangements: ["hybrid", "remote"],
  minPay: 70000,
  mustHaves: ["Visa sponsorship"],
  niceToHaves: ["Mentorship"],
  weights: { skills: 0.5, interest: 0.3, niceToHaves: 0.2 },
  noResponseDays: 14,
};
