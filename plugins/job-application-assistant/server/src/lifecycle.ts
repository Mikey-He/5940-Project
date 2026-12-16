// Server lifecycle (U1; BR-DB-1, BR-DB-2, BR-RUN-9, BR-RUN-12, BR-TOOL-4, BR-LBL-5;
// business-logic-model.md sections 1 and 1.1; nfr-design-patterns.md 1.4 to 1.7, 5.2, 5.3, 5.6).
// Startup fails closed with one plain sentence on standard error; shutdown runs once, closes only
// this server's own runs and is bounded by a 3-second timer.
import {
  chmodSync,
  closeSync,
  mkdirSync,
  openSync,
  statSync,
  type Stats,
} from "node:fs";
import { basename, dirname, isAbsolute, join } from "node:path";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import type { Result } from "./types.js";
import { checkTables } from "./core/labels.js";
import {
  SENSITIVE_TABLE_INVALID_MESSAGE,
  checkSensitiveTable,
} from "./core/sensitive.js";
import {
  closeReasonFor,
  ownerStatus,
  type ServerSelf,
} from "./core/runOwner.js";
import { newId, toTimestamp } from "./core/schema.js";
import {
  SchemaTooNewError,
  close,
  closeRuns,
  isBusy,
  migrate,
  open,
  openRuns,
  withWrite,
  type Db,
} from "./db.js";
import { errorMeta, log, openLog } from "./log.js";
import { clearKeptOriginals as clearKeptPages } from "./store/runs.js";
import {
  createToolLayer,
  registerAll,
  type ToolLayer,
} from "./tools/wrapper.js";

/** Must match .claude-plugin/plugin.json (checked by lifecycle.test.ts). */
export const SERVER_NAME = "job-apply";
export const SERVER_VERSION = "0.1.0";

/** U1-USE-2: one fixed sentence per startup failure (nfr-design-patterns.md 5.6). */
export const STARTUP_SENTENCES = {
  dbPathMissing:
    "JOBAPP_DB is not set. Reinstall the plugin or set it in .mcp.json.",
  dbPathInvalid:
    "JOBAPP_DB must be an absolute path to a .db file. Reinstall the plugin or fix it in .mcp.json.",
  folder:
    "The plugin's data folder could not be prepared. Check that your account can write to it, then restart Claude Code.",
  dbOpen:
    "The plugin's database could not be opened. Close other programs that use it, then restart Claude Code.",
  tooNew:
    "The plugin is older than its data. Update the plugin, then restart Claude Code.",
  migration:
    "The plugin's database could not be updated. Restart Claude Code; if it keeps happening, reinstall the plugin.",
  labels: "The plugin's label tables are inconsistent. Reinstall the plugin.",
  // U2 NFR Design 4.3: the sensitive phrase lists are checked right after the label tables.
  sensitive: SENSITIVE_TABLE_INVALID_MESSAGE,
  other:
    "The plugin could not start. Restart Claude Code; if it keeps happening, reinstall the plugin.",
} as const;

export const SHUTDOWN_TIMEOUT_MS = 3000;

// ---------- Step 1: JOBAPP_DB (BR-DB-1, 5.3) ----------

const statOrUndefined = (path: string): Stats | undefined =>
  statSync(path, { throwIfNoEntry: false });

/** The database path from JOBAPP_DB, or the sentence that names the fix. */
export function checkDbPath(value: string | undefined): Result<string> {
  if (value === undefined || value === "") {
    return {
      ok: false,
      code: "INVALID_INPUT",
      message: STARTUP_SENTENCES.dbPathMissing,
    };
  }
  const invalid: Result<string> = {
    ok: false,
    code: "INVALID_INPUT",
    message: STARTUP_SENTENCES.dbPathInvalid,
  };
  if (!isAbsolute(value)) return invalid; // Also refuses :memory: and file: URIs.
  const name = basename(value);
  if (!name.endsWith(".db") || name.length <= 3) return invalid;
  let stats: Stats | undefined;
  try {
    stats = statOrUndefined(value);
  } catch {
    return invalid;
  }
  if (stats?.isDirectory() === true) return invalid;
  return { ok: true, data: value };
}

// ---------- Step 2: owner-only files (BR-DB-2, 5.2) ----------

const wider = (stats: Stats, allowed: number): boolean =>
  (stats.mode & 0o777 & ~allowed) !== 0;

/**
 * On macOS and Linux: creates the folder 0700 and the database file 0600 if missing, and tightens
 * the folder, the database and its -wal and -shm files if wider. Returns how many it tightened.
 * The log files are tightened by openLog. On Windows only the folder is created.
 * Throws if a folder or file cannot be created or tightened (fail closed).
 */
export function prepareFiles(
  dbPath: string,
  platform: NodeJS.Platform = process.platform,
): number {
  const dir = dirname(dbPath);
  if (platform === "win32") {
    mkdirSync(dir, { recursive: true });
    return 0;
  }
  let tightened = 0;
  const dirStats = statOrUndefined(dir);
  if (dirStats === undefined) {
    mkdirSync(dir, { recursive: true, mode: 0o700 });
  } else if (!dirStats.isDirectory()) {
    throw new Error("The data folder path is not a folder.");
  } else if (wider(dirStats, 0o700)) {
    chmodSync(dir, 0o700);
    tightened += 1;
  }
  const dbStats = statOrUndefined(dbPath);
  if (dbStats === undefined) {
    try {
      // Created empty and owner-only before SQLite opens it, so the side files get the same mode.
      closeSync(openSync(dbPath, "wx", 0o600));
    } catch (err) {
      if ((err as NodeJS.ErrnoException).code !== "EEXIST") throw err;
      tightened += tightenFile(dbPath); // Another server created it a moment ago.
    }
  } else {
    tightened += tightenFile(dbPath);
  }
  for (const side of [`${dbPath}-wal`, `${dbPath}-shm`]) {
    tightened += tightenFile(side);
  }
  return tightened;
}

function tightenFile(path: string): number {
  const stats = statOrUndefined(path);
  if (stats === undefined || !wider(stats, 0o600)) return 0;
  chmodSync(path, 0o600);
  return 1;
}

// ---------- Owner process detection (1.4) ----------

/** process.kill(pid, 0) sends no signal: ESRCH means gone; any other answer counts as alive. */
export function processExists(pid: number): boolean {
  try {
    process.kill(pid, 0);
    return true;
  } catch (err) {
    return (err as NodeJS.ErrnoException).code !== "ESRCH";
  }
}

// ---------- Step 5: startup cleanup (BR-RUN-9) ----------

export type CleanupCounts = {
  session_ended: number;
  inactive: number;
  pages: number;
};

/**
 * Closes, in one transaction, the open runs whose owner has ended or that had no activity for
 * 24 hours; never a run of this server or of another live session. Returns null when the
 * database stayed busy (logged; the next start repeats it). Other errors are thrown.
 */
export function startupCleanup(
  db: Db,
  self: ServerSelf,
  now: Date,
  exists: (pid: number) => boolean,
): CleanupCounts | null {
  try {
    const counts = withWrite(db, () => {
      const ids = { session_ended: [] as string[], inactive: [] as string[] };
      for (const run of openRuns(db)) {
        const reason = closeReasonFor(
          ownerStatus(
            {
              ownerInstance: run.owner_instance,
              ownerPid: run.owner_pid,
              lastActivityAt: run.last_activity_at,
            },
            self,
            now,
            exists,
          ),
        );
        if (reason !== null) ids[reason].push(run.id);
      }
      const ts = toTimestamp(now);
      const ended = closeRuns(db, ids.session_ended, "session_ended", ts);
      const inactive = closeRuns(db, ids.inactive, "inactive", ts);
      return {
        session_ended: ended.runs,
        inactive: inactive.runs,
        pages: ended.pages + inactive.pages,
      };
    });
    log("info", "runs_closed", { counts });
    return counts;
  } catch (err) {
    if (!isBusy(err)) throw err;
    log("warn", "startup_cleanup_skipped", errorMeta(err));
    return null;
  }
}

// ---------- Shutdown (BR-RUN-12, 1.6) ----------

export type ShutdownTrigger =
  "transport_closed" | "SIGINT" | "SIGTERM" | "SIGHUP";

export type ShutdownDeps = {
  db: Db;
  self: ServerSelf;
  layer: Pick<ToolLayer, "stopAccepting">;
  clearKeptOriginals: () => void;
  now: () => Date;
  exit: (code: number) => void;
};

/** Returns the shutdown function; it runs at most once, whatever triggers it. */
export function createShutdown(
  deps: ShutdownDeps,
): (trigger: ShutdownTrigger) => void {
  let shuttingDown = false;
  return () => {
    if (shuttingDown) return;
    shuttingDown = true;
    setTimeout(() => deps.exit(0), SHUTDOWN_TIMEOUT_MS).unref();
    deps.layer.stopAccepting();
    let closed = { runs: 0, pages: 0 };
    try {
      closed = withWrite(deps.db, () =>
        closeRuns(
          deps.db,
          openRuns(deps.db, deps.self.instance).map((r) => r.id),
          "session_ended",
          toTimestamp(deps.now()),
        ),
      );
    } catch (err) {
      log("warn", "shutdown_close_failed", errorMeta(err));
    }
    deps.clearKeptOriginals();
    log("info", "server_stopped", {
      counts: { runs_closed: closed.runs, pages_closed: closed.pages },
    });
    try {
      close(deps.db);
    } catch {
      // Already closed or failing: nothing more to save; the exit below still happens.
    }
    deps.exit(0);
  };
}

// ---------- main (startup steps 1-9, 1.5) ----------

export type MainOptions = {
  env?: NodeJS.ProcessEnv;
  stdin?: NodeJS.ReadableStream;
  stdout?: NodeJS.WritableStream;
  writeStderr?: (text: string) => void;
  exit?: (code: number) => void;
  platform?: NodeJS.Platform;
  now?: () => Date;
  processExists?: (pid: number) => boolean;
  /** Discards this process's kept pages (BR-MEM-2); the real store is U3's `store/runs.ts`. */
  clearKeptOriginals?: () => void;
  /** Install the process-level crash handlers and signal listeners (off in unit tests). */
  installProcessHandlers?: boolean;
};

/** Starts the server. Resolves once the transport is connected, or after a startup failure. */
export async function main(options: MainOptions = {}): Promise<void> {
  const env = options.env ?? process.env;
  const writeStderr =
    options.writeStderr ??
    ((text: string) => {
      process.stderr.write(text);
    });
  const exit = options.exit ?? ((code: number) => process.exit(code));
  const platform = options.platform ?? process.platform;
  const now = options.now ?? (() => new Date());
  const exists = options.processExists ?? processExists;
  const clearKeptOriginals = options.clearKeptOriginals ?? clearKeptPages;
  const install = options.installProcessHandlers ?? true;

  let db: Db | undefined;
  const fail = (sentence: string, err?: unknown): void => {
    if (err !== undefined) log("error", "startup_failed", errorMeta(err));
    if (db !== undefined) {
      try {
        close(db);
      } catch {
        // Closing is best effort on the way out.
      }
    }
    writeStderr(`${sentence}\n`);
    exit(1);
  };

  // 1. JOBAPP_DB.
  const checked = checkDbPath(env.JOBAPP_DB);
  if (!checked.ok) return fail(checked.message);
  const dbPath = checked.data;

  // 2. Owner-only folder and files; the logger.
  try {
    const tightened = prepareFiles(dbPath, platform);
    openLog(join(dirname(dbPath), "jobapp.log"), { platform });
    if (tightened > 0) {
      log("warn", "permissions_tightened", { counts: { files: tightened } });
    }
  } catch (err) {
    return fail(STARTUP_SENTENCES.folder, err);
  }

  // 3. Database, instance ID and PID.
  try {
    db = open(dbPath);
  } catch (err) {
    return fail(STARTUP_SENTENCES.dbOpen, err);
  }
  const self: ServerSelf = { instance: newId("server"), pid: process.pid };

  // 4. Migrations.
  let version: number;
  try {
    version = migrate(db);
  } catch (err) {
    return fail(
      err instanceof SchemaTooNewError
        ? STARTUP_SENTENCES.tooNew
        : STARTUP_SENTENCES.migration,
      err,
    );
  }

  try {
    // 5. Startup cleanup (a busy database is logged and skipped inside).
    startupCleanup(db, self, now(), exists);

    // 6. Label tables (BR-LBL-5).
    if (checkTables().length > 0) {
      return fail(STARTUP_SENTENCES.labels, new Error("label tables"));
    }

    // 6a. Sensitive phrase lists, fail closed (U2-SEC-4; U2 nfr-design-patterns.md 4.3).
    if (checkSensitiveTable().length > 0) {
      return fail(STARTUP_SENTENCES.sensitive, new Error("sensitive table"));
    }

    // 8. Tool list through the wrapper.
    const layer = createToolLayer({
      db,
      clearKeptOriginals,
      now,
      self,
      processExists: exists,
    });
    const server = new Server(
      { name: SERVER_NAME, version: SERVER_VERSION },
      { capabilities: { tools: {} } },
    );
    registerAll(server, layer);
    server.onerror = (err) => log("warn", "protocol_error", errorMeta(err));

    // 7. Crash handlers and shutdown triggers.
    const shutdown = createShutdown({
      db,
      self,
      layer,
      clearKeptOriginals,
      now,
      exit,
    });
    const stdin = options.stdin ?? process.stdin;
    stdin.on("end", () => shutdown("transport_closed")); // C11
    stdin.on("close", () => shutdown("transport_closed"));
    server.onclose = () => shutdown("transport_closed");
    if (install) {
      for (const signal of ["SIGINT", "SIGTERM", "SIGHUP"] as const) {
        process.on(signal, () => shutdown(signal));
      }
      const crash = (err: unknown) => {
        // BR-TOOL-4: log and exit without touching the database.
        log("error", "server_crashed", errorMeta(err));
        exit(1);
      };
      process.on("uncaughtException", crash);
      process.on("unhandledRejection", crash);
    }

    // 9. Connect and report.
    await server.connect(
      new StdioServerTransport(
        stdin as NodeJS.ReadStream,
        (options.stdout ?? process.stdout) as NodeJS.WriteStream,
      ),
    );
    log("info", "server_started", { migration: version });
  } catch (err) {
    return fail(STARTUP_SENTENCES.other, err);
  }
}
