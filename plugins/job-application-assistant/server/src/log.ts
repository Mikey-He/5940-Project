// Local log (C15, U1; BR-LOG-1 to BR-LOG-7; nfr-design-patterns.md section 4).
// One JSON object per line, allowlisted keys and checked values only, one synchronous append per
// line to jobapp.log (rotated at 5 MB) and a copy to standard error. Never standard output.
// Logging never throws (BR-LOG-6). openLog sets existing log files owner-only (BR-LOG-3, BR-DB-2).
import { appendFileSync, chmodSync, renameSync, statSync } from "node:fs";
import { ERROR_CODES } from "./types.js";
import { idOf, toTimestamp } from "./core/schema.js";

export type LogLevel = "info" | "warn" | "error";

export type LogMeta = {
  runId?: string;
  pageIndex?: number;
  tool?: string;
  outcome?: string;
  durationMs?: number;
  counts?: Record<string, number>;
  migration?: number;
  errorName?: string;
  frames?: string[];
};

export type LogOptions = {
  /** Rotation size in bytes (default 5 MB, BR-LOG-4). */
  maxBytes?: number;
  /** Standard-error writer; replaced only by tests. */
  writeStderr?: (line: string) => void;
  /** Clock; replaced only by tests. */
  now?: () => Date;
  /** Operating system; replaced only by tests (permissions are tightened except on win32). */
  platform?: NodeJS.Platform;
};

export const MAX_LOG_BYTES = 5 * 1024 * 1024;

const NAME = /^[a-z_]{1,64}$/;
const ERROR_NAME = /^[A-Za-z_$][A-Za-z0-9_$]{0,63}$/;
const FRAME =
  /^[A-Za-z0-9_$.<> -]{1,128}@(?:[A-Za-z0-9_.-]{1,120}\.(?:[cm]?js|ts)|node|unknown)$/;
const LEVELS = new Set<string>(["info", "warn", "error"]);
const OUTCOMES = new Set<string>(["ok", ...ERROR_CODES]);
const RUN_ID = idOf("run");

const defaultStderr = (line: string): void => {
  process.stderr.write(line);
};

type LogState = {
  path: string | null;
  maxBytes: number;
  writeStderr: (line: string) => void;
  now: () => Date;
};

const closedState = (): LogState => ({
  path: null,
  maxBytes: MAX_LOG_BYTES,
  writeStderr: defaultStderr,
  now: () => new Date(),
});

let state: LogState = closedState();

/**
 * Starts writing to `logPath` (next to the database file, BR-LOG-3). On macOS and Linux an existing
 * `jobapp.log` or `jobapp.log.1` with any group or other permission is first set to 0600, and one
 * `permissions_tightened` line is logged (checkpoint 2 review comment 3). A failing check or chmod
 * throws, so startup fails closed (nfr-design-patterns.md 5.2).
 */
export function openLog(logPath: string, options: LogOptions = {}): void {
  const platform = options.platform ?? process.platform;
  const tightened =
    platform === "win32" ? 0 : tightenLogFiles([logPath, `${logPath}.1`]);
  state = {
    path: logPath,
    maxBytes: options.maxBytes ?? MAX_LOG_BYTES,
    writeStderr: options.writeStderr ?? defaultStderr,
    now: options.now ?? (() => new Date()),
  };
  if (tightened > 0) {
    log("warn", "permissions_tightened", { counts: { files: tightened } });
  }
}

/** Sets each existing file with a group or other permission bit to 0600; returns how many. */
function tightenLogFiles(paths: string[]): number {
  let count = 0;
  for (const file of paths) {
    let stats: ReturnType<typeof statSync>;
    try {
      stats = statSync(file);
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code === "ENOENT") continue;
      throw err;
    }
    // Only a regular file is a log file; anything else is left alone (BR-LOG-6 then applies).
    if (stats.isFile() && (Number(stats.mode) & 0o077) !== 0) {
      chmodSync(file, 0o600);
      count += 1;
    }
  }
  return count;
}

/** Stops writing to the file; later lines go to standard error only, as before openLog. */
export function closeLog(): void {
  state = closedState();
}

const isInt = (v: unknown, min: number, max: number): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= min && v <= max;

/** BR-LOG-1, BR-LOG-2: keeps allowlisted keys whose values pass their rule; drops the rest. */
export function sanitize(
  level: unknown,
  event: unknown,
  meta: unknown,
  ts: string,
): Record<string, unknown> {
  const out: Record<string, unknown> = { ts };
  if (typeof level === "string" && LEVELS.has(level)) out.level = level;
  if (typeof event === "string" && NAME.test(event)) out.event = event;
  if (meta === null || typeof meta !== "object") return out;
  const m = meta as Record<string, unknown>;
  const own = (key: string): unknown =>
    Object.prototype.hasOwnProperty.call(m, key) ? m[key] : undefined;

  const runId = own("runId");
  if (typeof runId === "string" && RUN_ID.test(runId)) out.runId = runId;
  const pageIndex = own("pageIndex");
  if (isInt(pageIndex, 0, 999)) out.pageIndex = pageIndex;
  const tool = own("tool");
  if (typeof tool === "string" && NAME.test(tool)) out.tool = tool;
  const outcome = own("outcome");
  if (typeof outcome === "string" && OUTCOMES.has(outcome))
    out.outcome = outcome;
  const durationMs = own("durationMs");
  if (
    typeof durationMs === "number" &&
    Number.isFinite(durationMs) &&
    durationMs >= 0
  ) {
    out.durationMs = Math.round(durationMs);
  }
  const counts = own("counts");
  if (counts !== null && typeof counts === "object" && !Array.isArray(counts)) {
    const entries = Object.entries(counts);
    if (
      entries.length <= 20 &&
      entries.every(
        ([k, v]) =>
          NAME.test(k) &&
          isInt(v, Number.MIN_SAFE_INTEGER, Number.MAX_SAFE_INTEGER),
      )
    ) {
      out.counts = Object.fromEntries(entries);
    }
  }
  const migration = own("migration");
  if (isInt(migration, 0, 1000)) out.migration = migration;
  const errorName = own("errorName");
  if (typeof errorName === "string" && ERROR_NAME.test(errorName))
    out.errorName = errorName;
  const frames = own("frames");
  if (
    Array.isArray(frames) &&
    frames.length <= 5 &&
    frames.every((f) => typeof f === "string" && FRAME.test(f))
  ) {
    out.frames = [...(frames as string[])];
  }
  return out;
}

/** Writes one log line. Never throws (BR-LOG-6). */
export function log(level: LogLevel, event: string, meta: LogMeta = {}): void {
  let line: string;
  try {
    line = `${JSON.stringify(sanitize(level, event, meta, toTimestamp(state.now())))}\n`;
  } catch {
    return;
  }
  if (state.path !== null) {
    try {
      rotateIfFull(state.path, state.maxBytes);
      appendFileSync(state.path, line, { mode: 0o600 });
    } catch {
      // Falls through: the line still reaches standard error below (BR-LOG-6).
    }
  }
  try {
    state.writeStderr(line);
  } catch {
    // Nowhere left to write; a logging failure never fails a tool call.
  }
}

function rotateIfFull(path: string, maxBytes: number): void {
  let size: number;
  try {
    size = statSync(path).size;
  } catch {
    return; // No file yet.
  }
  if (size < maxBytes) return;
  try {
    renameSync(path, `${path}.1`);
  } catch {
    // Another process rotated at the same moment, or the rename failed: ignored (BR-LOG-4).
  }
}

const FRAME_LINE = /^\s*at (?:(.+?) \()?(.+?)(?::\d+:\d+)?\)?$/;

const CODE_FILE = /^[A-Za-z0-9_.-]{1,120}\.(?:[cm]?js|ts)$/;

/** The base name of a frame's code file, `node` for Node's own frames, else `unknown`. */
function frameFile(location: string): string {
  if (location.startsWith("node:")) return "node";
  const parts = location.split(/[\\/]/);
  const name = parts[parts.length - 1] ?? "";
  return CODE_FILE.test(name) ? name : "unknown";
}

/**
 * BR-LOG-5: `errorName` and up to 5 `frames` (function and file names) of a thrown value. The
 * message is never read into the result: frames are parsed only after the exact `name: message`
 * header is removed, so text inside a message can never become a frame.
 */
export function errorMeta(err: unknown): {
  errorName: string;
  frames: string[];
} {
  if (!(err instanceof Error)) return { errorName: "NonError", frames: [] };
  const errorName =
    typeof err.name === "string" && ERROR_NAME.test(err.name)
      ? err.name
      : "Error";
  const stack = typeof err.stack === "string" ? err.stack : "";
  const header =
    err.message === ""
      ? String(err.name)
      : `${String(err.name)}: ${err.message}`;
  if (!stack.startsWith(`${header}\n`)) return { errorName, frames: [] };
  const frames: string[] = [];
  for (const raw of stack.slice(header.length + 1).split("\n")) {
    if (frames.length === 5) break;
    const match = FRAME_LINE.exec(raw);
    if (match === null) continue;
    const fn = (match[1] ?? "<anonymous>")
      .replace(/[^A-Za-z0-9_$.<> -]/g, "_")
      .slice(0, 128);
    const frame = `${fn === "" ? "<anonymous>" : fn}@${frameFile(match[2] ?? "")}`;
    if (FRAME.test(frame)) frames.push(frame);
  }
  return { errorName, frames };
}
