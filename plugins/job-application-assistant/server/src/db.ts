// Repository (C14, U1; BR-DB-3 to BR-DB-6, BR-MIG-1 to BR-MIG-6, BR-DEL-1 to BR-DEL-5, BR-VAL-6;
// nfr-design-patterns.md 1.1 to 1.3, 3.1 and 3.2). The only module that imports node:sqlite.
// Every statement is a constant string with ? parameters; table and column names come from the
// row schemas in core/schema.ts, never from input. Rows are validated on write and on read.
import { statSync } from "node:fs";
import { DatabaseSync, type StatementSync } from "node:sqlite";
import {
  TABLE_NAMES,
  rowSchemas,
  type Row,
  type TableName,
} from "./core/schema.js";

/** One connection with its statement cache and its own "transaction open" flag (C3). */
export type Db = {
  readonly raw: DatabaseSync;
  /** The database file's path; null in memory (BR-DEL-6 checks its -wal file). */
  readonly path: string | null;
  readonly statements: Map<string, StatementSync>;
  inTransaction: boolean;
};

export type OpenOptions = {
  /** Busy timeout in milliseconds (BR-DB-5: 2000); replaced only by tests. */
  busyTimeoutMs?: number;
};

export const BUSY_TIMEOUT_MS = 2000;

// ---------- Errors (names pass the log's errorName rule; messages never hold values) ----------

/** BR-MIG-4: the data was written by a newer plugin. */
export class SchemaTooNewError extends Error {
  override name = "SchemaTooNewError";
  constructor() {
    super("The plugin is older than its data.");
  }
}

/** U6 patterns 4.1: a read-only open found data not yet migrated to this build's version. */
export class SchemaTooOldError extends Error {
  override name = "SchemaTooOldError";
  constructor() {
    super("The data is older than the plugin and was not migrated.");
  }
}

/** BR-VAL-6: a stored row failed its schema. The message names the table only. */
export class StoredRowInvalidError extends Error {
  override name = "StoredRowInvalidError";
  constructor(readonly table: TableName) {
    super(`A stored ${table} row failed validation.`);
  }
}

/** A row given to the repository failed its schema (a programming error, never input). */
export class RowInvalidError extends Error {
  override name = "RowInvalidError";
  constructor(readonly table: TableName) {
    super(`A ${table} row failed validation before writing.`);
  }
}

/** 1.1: transactions do not nest, and their callbacks are synchronous. */
export class TransactionUseError extends Error {
  override name = "TransactionUseError";
}

/** C2: SQLite's busy error, recognized by its error code, never by its message. */
export function isBusy(err: unknown): boolean {
  if (err === null || typeof err !== "object") return false;
  const code = (err as { errcode?: unknown }).errcode;
  return typeof code === "number" && (code & 0xff) === 5;
}

// ---------- Connection ----------

const fileOf = (dbPath: string): string | null =>
  dbPath === "" || dbPath === ":memory:" ? null : dbPath;

/** Opens the database with the BR-DB-5 pragmas. `:memory:` is allowed here for tests only. */
export function open(dbPath: string, options: OpenOptions = {}): Db {
  const raw = new DatabaseSync(dbPath);
  const timeout = options.busyTimeoutMs ?? BUSY_TIMEOUT_MS;
  if (!Number.isInteger(timeout) || timeout < 0) {
    raw.close();
    throw new RangeError("busyTimeoutMs must be a whole number of 0 or more.");
  }
  try {
    raw.exec("PRAGMA foreign_keys = ON");
    raw.exec(`PRAGMA busy_timeout = ${timeout}`);
    raw.exec("PRAGMA journal_mode = WAL");
  } catch (err) {
    raw.close();
    throw err;
  }
  return {
    raw,
    path: fileOf(dbPath),
    statements: new Map(),
    inTransaction: false,
  };
}

/** Ends the connection and empties its statement cache. */
export function close(db: Db): void {
  db.statements.clear();
  db.raw.close();
}

/** 3.1: one prepared statement per constant SQL text, for the life of the connection. */
function statement(db: Db, sql: string): StatementSync {
  let stmt = db.statements.get(sql);
  if (stmt === undefined) {
    stmt = db.raw.prepare(sql);
    db.statements.set(sql, stmt);
  }
  return stmt;
}

// ---------- Transactions (1.1) ----------

function transaction<T>(db: Db, begin: string, fn: () => T): T {
  if (db.inTransaction) {
    throw new TransactionUseError("Transactions cannot be nested.");
  }
  db.raw.exec(begin);
  db.inTransaction = true;
  let committed = false;
  try {
    const result = fn();
    if (
      result !== null &&
      (typeof result === "object" || typeof result === "function") &&
      typeof (result as { then?: unknown }).then === "function"
    ) {
      throw new TransactionUseError(
        "Transaction callbacks must be synchronous.",
      );
    }
    db.raw.exec("COMMIT");
    committed = true;
    return result;
  } finally {
    db.inTransaction = false;
    if (!committed) {
      try {
        db.raw.exec("ROLLBACK");
      } catch {
        // SQLite already rolled back (for example after a busy COMMIT); nothing is written.
      }
    }
  }
}

/** Work that may write: BEGIN IMMEDIATE waits up to the busy timeout for the write lock. */
export function withWrite<T>(db: Db, fn: () => T): T {
  return transaction(db, "BEGIN IMMEDIATE", fn);
}

/** Several reads that must see one snapshot. */
export function withRead<T>(db: Db, fn: () => T): T {
  return transaction(db, "BEGIN", fn);
}

// ---------- Migrations (1.3, BR-MIG) ----------

export type Migration = (db: Db) => void;

const MIGRATION_1 = `
CREATE TABLE profile_records (
  id TEXT PRIMARY KEY NOT NULL,
  section TEXT NOT NULL,
  fields TEXT NOT NULL,
  confirmed INTEGER NOT NULL,
  dedupe_key TEXT NOT NULL UNIQUE,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX idx_profile_records_section ON profile_records (section);

CREATE TABLE documents (
  kind TEXT PRIMARY KEY NOT NULL,
  id TEXT NOT NULL UNIQUE,
  path TEXT NOT NULL,
  file_name TEXT NOT NULL,
  size_bytes INTEGER NOT NULL,
  sha256 TEXT NOT NULL,
  registered_at TEXT NOT NULL
) STRICT;

CREATE TABLE answers (
  id TEXT PRIMARY KEY NOT NULL,
  question TEXT NOT NULL,
  "text" TEXT NOT NULL,
  scope_kind TEXT NOT NULL,
  scope_value TEXT,
  word_count INTEGER NOT NULL,
  saved_at TEXT NOT NULL
) STRICT;
CREATE INDEX idx_answers_scope ON answers (scope_kind, scope_value);

CREATE TABLE sensitive_answers (
  category TEXT PRIMARY KEY NOT NULL,
  id TEXT NOT NULL UNIQUE,
  question TEXT NOT NULL,
  answer TEXT NOT NULL,
  saved_at TEXT NOT NULL
) STRICT;

CREATE TABLE questionnaire (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  data TEXT NOT NULL,
  saved_at TEXT NOT NULL
) STRICT;

CREATE TABLE rules (
  id TEXT PRIMARY KEY NOT NULL,
  control_fingerprint TEXT NOT NULL,
  steps TEXT NOT NULL,
  enabled INTEGER NOT NULL,
  failures INTEGER NOT NULL,
  created_at TEXT NOT NULL,
  disabled_at TEXT
) STRICT;
CREATE INDEX idx_rules_control_fingerprint ON rules (control_fingerprint);

CREATE TABLE runs (
  id TEXT PRIMARY KEY NOT NULL,
  mode TEXT NOT NULL,
  owner_pid INTEGER NOT NULL,
  owner_instance TEXT NOT NULL,
  started_at TEXT NOT NULL,
  last_activity_at TEXT NOT NULL,
  closed_at TEXT,
  close_reason TEXT
) STRICT;
CREATE INDEX idx_runs_open ON runs (owner_instance) WHERE closed_at IS NULL;

CREATE TABLE run_pages (
  run_id TEXT NOT NULL REFERENCES runs (id),
  page_index INTEGER NOT NULL,
  page_fingerprint TEXT NOT NULL,
  url_host TEXT NOT NULL,
  state TEXT NOT NULL,
  field_count INTEGER NOT NULL,
  planned_at TEXT NOT NULL,
  filled_at TEXT,
  verified_at TEXT,
  closed_at TEXT,
  close_reason TEXT,
  PRIMARY KEY (run_id, page_index)
) STRICT;

CREATE TABLE run_fields (
  run_id TEXT NOT NULL,
  page_index INTEGER NOT NULL,
  ref TEXT NOT NULL,
  label TEXT NOT NULL,
  action TEXT NOT NULL,
  rule_id TEXT REFERENCES rules (id),
  decided_by TEXT,
  outcome TEXT,
  PRIMARY KEY (run_id, page_index, ref),
  FOREIGN KEY (run_id, page_index) REFERENCES run_pages (run_id, page_index)
) STRICT;
CREATE INDEX idx_run_fields_rule_id ON run_fields (rule_id);

CREATE TABLE jobs (
  id TEXT PRIMARY KEY NOT NULL,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  link TEXT,
  link_key TEXT UNIQUE,
  posting_text TEXT NOT NULL,
  saved_at TEXT NOT NULL
) STRICT;

CREATE TABLE rankings (
  id TEXT PRIMARY KEY NOT NULL,
  job_id TEXT NOT NULL REFERENCES jobs (id),
  score INTEGER NOT NULL,
  deal_breakers TEXT NOT NULL,
  unknowns TEXT NOT NULL,
  facts TEXT NOT NULL,
  judgements TEXT NOT NULL,
  weights TEXT NOT NULL,
  ranked_at TEXT NOT NULL
) STRICT;
CREATE INDEX idx_rankings_job_id ON rankings (job_id);

CREATE TABLE applications (
  id TEXT PRIMARY KEY NOT NULL,
  company TEXT NOT NULL,
  role TEXT NOT NULL,
  link TEXT,
  link_key TEXT UNIQUE,
  job_id TEXT UNIQUE REFERENCES jobs (id),
  applied_at TEXT,
  status TEXT NOT NULL,
  student_edited_at TEXT,
  created_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
) STRICT;
CREATE INDEX idx_applications_status ON applications (status);

CREATE TABLE processed_messages (
  message_id TEXT PRIMARY KEY NOT NULL,
  processed_at TEXT NOT NULL,
  outcome TEXT NOT NULL
) STRICT;

CREATE TABLE status_changes (
  id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL REFERENCES applications (id),
  from_status TEXT,
  to_status TEXT NOT NULL,
  actor TEXT NOT NULL,
  source_kind TEXT NOT NULL,
  message_id TEXT REFERENCES processed_messages (message_id),
  evidence TEXT,
  changed_at TEXT NOT NULL,
  undone_at TEXT
) STRICT;
CREATE INDEX idx_status_changes_application_id ON status_changes (application_id);
CREATE INDEX idx_status_changes_message_id ON status_changes (message_id);

CREATE TABLE pending_updates (
  id TEXT PRIMARY KEY NOT NULL,
  application_id TEXT NOT NULL REFERENCES applications (id),
  new_status TEXT NOT NULL,
  evidence TEXT NOT NULL,
  source TEXT NOT NULL,
  confidence TEXT NOT NULL,
  created_at TEXT NOT NULL,
  decision TEXT,
  resolved_at TEXT
) STRICT;
CREATE INDEX idx_pending_updates_application_id ON pending_updates (application_id);
`;

/**
 * Migration 2 (U2 Code Generation change request 1, Q2 A): the student's four immigration facts
 * in one row, and no more stored answers for the removed categories `sponsorship` and
 * `work_authorization` (only synthetic test data was ever stored under them).
 */
const MIGRATION_2 = `
CREATE TABLE immigration_facts (
  id INTEGER PRIMARY KEY NOT NULL CHECK (id = 1),
  status TEXT NOT NULL,
  authorized_now TEXT NOT NULL,
  sponsorship_now TEXT NOT NULL,
  sponsorship_future TEXT NOT NULL,
  saved_at TEXT NOT NULL
) STRICT;
DELETE FROM sensitive_answers WHERE category IN ('sponsorship', 'work_authorization');
`;

/**
 * Migration 3 (U4; U4 domain-entities.md 6, nfr-design-patterns.md 2.1): the rule's label and field
 * type, and at most one enabled rule per control (U4-CONC-1). No tool wrote rules before U4, so the
 * UPDATE changes nothing on a real database; it keeps the unique index from ever failing the
 * migration (U1-AVAIL-1). The newest enabled rule of a control (by rowid) stays enabled.
 */
const MIGRATION_3 = `
ALTER TABLE rules ADD COLUMN label TEXT NOT NULL DEFAULT '';
ALTER TABLE rules ADD COLUMN field_type TEXT NOT NULL DEFAULT 'text';
UPDATE rules SET enabled = 0, disabled_at = strftime('%Y-%m-%dT%H:%M:%SZ', 'now')
  WHERE enabled = 1 AND rowid NOT IN (
    SELECT MAX(rowid) FROM rules WHERE enabled = 1 GROUP BY control_fingerprint
  );
CREATE UNIQUE INDEX idx_rules_one_enabled ON rules (control_fingerprint) WHERE enabled = 1;
`;

/** BR-MIG-1: ordered and forward-only. Migration n moves user_version from n - 1 to n. */
export const MIGRATIONS: readonly Migration[] = [
  (db) => {
    db.raw.exec(MIGRATION_1);
  },
  (db) => {
    db.raw.exec(MIGRATION_2);
  },
  (db) => {
    db.raw.exec(MIGRATION_3);
  },
];

function userVersion(db: Db): number {
  const row = statement(db, "PRAGMA user_version").get() as
    { user_version?: unknown } | undefined;
  const v = row?.user_version;
  if (typeof v !== "number" || !Number.isInteger(v) || v < 0) {
    throw new TypeError("user_version is not a whole number.");
  }
  return v;
}

/**
 * BR-MIG-2 to BR-MIG-4: applies each pending migration in its own write transaction, reading
 * user_version inside the lock, so two servers starting together never apply one twice.
 * Returns the schema version reached. Throws SchemaTooNewError for data from a newer plugin.
 */
export function migrate(
  db: Db,
  migrations: readonly Migration[] = MIGRATIONS,
): number {
  const latest = migrations.length;
  for (;;) {
    const reached = withWrite(db, () => {
      const v = userVersion(db);
      if (v > latest) throw new SchemaTooNewError();
      if (v === latest) return v;
      const step = migrations[v];
      if (step === undefined) throw new RangeError("Missing migration.");
      step(db);
      // The version is a whole number from code, never input (BR-DB-3).
      db.raw.exec(`PRAGMA user_version = ${v + 1}`);
      return null;
    });
    if (reached !== null) return reached;
  }
}

/** The schema version stored in the database (for the server_started log line). */
export function schemaVersion(db: Db): number {
  return userVersion(db);
}

/**
 * Opens a database for reading only (U6 nfr-design-patterns.md 4.1, U6-REL-1): used by the demo
 * copy helper and the scorer, never by the plugin server. It sets no pragma that writes, never
 * migrates, does not create a missing file, and refuses a schema version other than this
 * build's: SchemaTooNewError for a newer one, SchemaTooOldError for an older one. Any write
 * through the returned handle fails inside SQLite (SQLITE_READONLY).
 */
export function openReadOnly(dbPath: string, options: OpenOptions = {}): Db {
  const timeout = options.busyTimeoutMs ?? BUSY_TIMEOUT_MS;
  if (!Number.isInteger(timeout) || timeout < 0) {
    throw new RangeError("busyTimeoutMs must be a whole number of 0 or more.");
  }
  const raw = new DatabaseSync(dbPath, { readOnly: true });
  const db: Db = {
    raw,
    path: fileOf(dbPath),
    statements: new Map(),
    inTransaction: false,
  };
  try {
    raw.exec("PRAGMA foreign_keys = ON");
    raw.exec(`PRAGMA busy_timeout = ${timeout}`);
    const v = userVersion(db);
    if (v > MIGRATIONS.length) throw new SchemaTooNewError();
    if (v < MIGRATIONS.length) throw new SchemaTooOldError();
  } catch (err) {
    close(db);
    throw err;
  }
  return db;
}

// ---------- Typed rows (BR-VAL-6) ----------

type SqlValue = string | number | null;

/** Columns stored as JSON text and parsed before validation (domain-entities.md 5.2). */
const JSON_COLUMNS: { readonly [T in TableName]?: readonly string[] } = {
  profile_records: ["fields"],
  questionnaire: ["data"],
  rules: ["steps"],
  rankings: ["deal_breakers", "unknowns", "facts", "judgements", "weights"],
  pending_updates: ["source"],
};

function columnsOf(table: TableName): string[] {
  return Object.keys(rowSchemas[table].shape);
}

const quote = (name: string): string => `"${name}"`;

/** Constant SQL per table, built once from the schema's column names. */
const SQL = Object.fromEntries(
  TABLE_NAMES.map((table) => {
    const cols = columnsOf(table);
    return [
      table,
      {
        insert: `INSERT INTO ${quote(table)} (${cols.map(quote).join(", ")}) VALUES (${cols.map(() => "?").join(", ")})`,
        all: `SELECT ${cols.map(quote).join(", ")} FROM ${quote(table)} ORDER BY rowid`,
        count: `SELECT COUNT(*) AS n FROM ${quote(table)}`,
        deleteAll: `DELETE FROM ${quote(table)}`,
      },
    ];
  }),
) as Record<
  TableName,
  { insert: string; all: string; count: string; deleteAll: string }
>;

/** Validates a row and turns it into column values (JSON columns as text). */
function encode<T extends TableName>(table: T, row: Row<T>): SqlValue[] {
  const parsed = rowSchemas[table].safeParse(row);
  if (!parsed.success) throw new RowInvalidError(table);
  const json: readonly string[] = JSON_COLUMNS[table] ?? [];
  const data = parsed.data as Record<string, unknown>;
  return columnsOf(table).map((col) => {
    const value = data[col];
    if (json.includes(col)) return JSON.stringify(value);
    if (value === undefined || value === null) return null;
    if (typeof value === "string" || typeof value === "number") return value;
    throw new RowInvalidError(table);
  });
}

/** Parses JSON columns and validates a stored row; a failing row is never returned. */
export function decode<T extends TableName>(
  table: T,
  stored: Record<string, unknown>,
): Row<T> {
  const json: readonly string[] = JSON_COLUMNS[table] ?? [];
  const candidate: Record<string, unknown> = {};
  for (const [col, value] of Object.entries(stored)) {
    if (json.includes(col)) {
      if (typeof value !== "string") throw new StoredRowInvalidError(table);
      try {
        candidate[col] = JSON.parse(value) as unknown;
      } catch {
        throw new StoredRowInvalidError(table);
      }
    } else {
      candidate[col] = value;
    }
  }
  const parsed = rowSchemas[table].safeParse(candidate);
  if (!parsed.success) throw new StoredRowInvalidError(table);
  return parsed.data as Row<T>;
}

/** Inserts one validated row. Runs inside the caller's withWrite (1.1). */
export function insert<T extends TableName>(
  db: Db,
  table: T,
  row: Row<T>,
): void {
  statement(db, SQL[table].insert).run(...encode(table, row));
}

/** Every row of a table, validated, in insertion order. */
export function all<T extends TableName>(db: Db, table: T): Row<T>[] {
  const rows = statement(db, SQL[table].all).all() as Record<string, unknown>[];
  return rows.map((r) => decode(table, r));
}

/** The number of rows in a table. */
export function count(db: Db, table: TableName): number {
  const row = statement(db, SQL[table].count).get() as { n: number };
  return row.n;
}

// ---------- Keyed rows (U2 Code Generation step 10) ----------
// Generic helpers for the stores in src/store/: the key column is a column of the table's row
// schema, checked here, so every statement is still built only from schema names and runs with
// ? parameters. A store calls them inside its own withWrite or withRead (1.1).

function keyColumn<T extends TableName>(table: T, column: string): string {
  if (!columnsOf(table).includes(column)) {
    throw new RowInvalidError(table);
  }
  return quote(column);
}

/** The first row (in insertion order) whose key column equals `value`, validated. */
export function getBy<T extends TableName>(
  db: Db,
  table: T,
  column: keyof Row<T> & string,
  value: string | number,
): Row<T> | undefined {
  const sql = `SELECT ${columnsOf(table).map(quote).join(", ")} FROM ${quote(table)} WHERE ${keyColumn(table, column)} = ? ORDER BY rowid LIMIT 1`;
  const row = statement(db, sql).get(value) as
    Record<string, unknown> | undefined;
  return row === undefined ? undefined : decode(table, row);
}

/** Deletes the rows whose key column equals `value`; returns how many were deleted. */
export function deleteBy<T extends TableName>(
  db: Db,
  table: T,
  column: keyof Row<T> & string,
  value: string | number,
): number {
  const sql = `DELETE FROM ${quote(table)} WHERE ${keyColumn(table, column)} = ?`;
  return Number(statement(db, sql).run(value).changes);
}

/**
 * Writes every column of the validated row into the row whose key column equals the row's own
 * value of that column; returns how many rows changed (0 when there is none).
 */
export function updateBy<T extends TableName>(
  db: Db,
  table: T,
  column: keyof Row<T> & string,
  row: Row<T>,
): number {
  const cols = columnsOf(table);
  const sql = `UPDATE ${quote(table)} SET ${cols.map((c) => `${quote(c)} = ?`).join(", ")} WHERE ${keyColumn(table, column)} = ?`;
  const values = encode(table, row);
  const key = values[cols.indexOf(column)] ?? null;
  return Number(statement(db, sql).run(...values, key).changes);
}

/** SQLite's unique-constraint error (SQLITE_CONSTRAINT_UNIQUE, 2067), by its code (U2-CONC-1). */
export function isUniqueViolation(err: unknown): boolean {
  if (err === null || typeof err !== "object") return false;
  const code = (err as { errcode?: unknown }).errcode;
  return code === 2067 || code === 1555;
}

// ---------- Rules (U4 nfr-design-patterns.md 2.2, 2.3; BR-LIFE-1, BR-LIFE-3) ----------
// Called inside the caller's withWrite or withRead (1.1).

const RULE_COLUMNS = columnsOf("rules").map(quote).join(", ");
const ENABLED_RULE = `SELECT ${RULE_COLUMNS} FROM "rules" WHERE "control_fingerprint" = ? AND "enabled" = 1`;
const DISABLE_RULE = `UPDATE "rules" SET "enabled" = 0, "disabled_at" = ? WHERE "id" = ? AND "enabled" = 1`;
const FAIL_RULE = `UPDATE "rules" SET "failures" = "failures" + 1, "enabled" = 0, "disabled_at" = COALESCE("disabled_at", ?) WHERE "id" = ?`;
const NEWEST_RULES = `SELECT ${RULE_COLUMNS} FROM "rules" ORDER BY "created_at" DESC, rowid DESC LIMIT ?`;

/** The one enabled rule of a control, if any (the partial unique index allows only one). */
export function enabledRule(
  db: Db,
  controlFingerprint: string,
): Row<"rules"> | undefined {
  const row = statement(db, ENABLED_RULE).get(controlFingerprint) as
    Record<string, unknown> | undefined;
  return row === undefined ? undefined : decode("rules", row);
}

/** Disables a rule only if it is still enabled; true when this call disabled it. */
export function disableRule(db: Db, id: string, at: string): boolean {
  return Number(statement(db, DISABLE_RULE).run(at, id).changes) > 0;
}

/**
 * A failed read-back (BR-LIFE-3): counts the failure and disables the rule in one statement;
 * `disabled_at` keeps the first time. Returns the number of rows changed (0 for an unknown ID).
 */
export function failRule(db: Db, id: string, at: string): number {
  return Number(statement(db, FAIL_RULE).run(at, id).changes);
}

/** The newest rules first (BR-LIFE history; `list_rules`), at most `limit`. */
export function newestRules(db: Db, limit: number): Row<"rules">[] {
  const rows = statement(db, NEWEST_RULES).all(limit) as Record<
    string,
    unknown
  >[];
  return rows.map((r) => decode("rules", r));
}

// ---------- Runs (BR-RUN-9, BR-RUN-12) ----------

export type RunCloseCause = "session_ended" | "inactive";

const OPEN_RUNS = `SELECT ${columnsOf("runs").map(quote).join(", ")} FROM "runs" WHERE "closed_at" IS NULL ORDER BY rowid`;
const OPEN_RUNS_OF = `SELECT ${columnsOf("runs").map(quote).join(", ")} FROM "runs" WHERE "closed_at" IS NULL AND "owner_instance" = ? ORDER BY rowid`;
const CLOSE_PAGES = `UPDATE "run_pages" SET "state" = 'closed', "closed_at" = ?, "close_reason" = ? WHERE "run_id" = ? AND "state" <> 'closed'`;
const CLOSE_RUN = `UPDATE "runs" SET "closed_at" = ?, "close_reason" = ? WHERE "id" = ? AND "closed_at" IS NULL`;

/** Every open run, or only those of one server instance. */
export function openRuns(db: Db, ownerInstance?: string): Row<"runs">[] {
  const rows = (
    ownerInstance === undefined
      ? statement(db, OPEN_RUNS).all()
      : statement(db, OPEN_RUNS_OF).all(ownerInstance)
  ) as Record<string, unknown>[];
  return rows.map((r) => decode("runs", r));
}

/**
 * Closes the given runs and their open pages as abandoned with `reason` (BR-RUN-9, BR-RUN-12).
 * Runs inside the caller's withWrite. Returns how many runs and pages it closed.
 */
export function closeRuns(
  db: Db,
  runIds: readonly string[],
  reason: RunCloseCause,
  nowTs: string,
): { runs: number; pages: number } {
  let runs = 0;
  let pages = 0;
  for (const id of runIds) {
    pages += Number(statement(db, CLOSE_PAGES).run(nowTs, reason, id).changes);
    runs += Number(statement(db, CLOSE_RUN).run(nowTs, reason, id).changes);
  }
  return { runs, pages };
}

// ---------- Fill runs (U3 nfr-design-patterns.md 2) ----------
// Called inside the caller's withWrite (1.1). Every lookup uses a primary key or an index of
// migration 1; the rule lookup is one cached statement for any number of fingerprints.

const ENABLED_RULES_FOR = `SELECT ${RULE_COLUMNS} FROM "rules" WHERE "enabled" = 1 AND "control_fingerprint" IN (SELECT value FROM json_each(?)) ORDER BY rowid`;
const LAST_PAGE = `SELECT ${columnsOf("run_pages").map(quote).join(", ")} FROM "run_pages" WHERE "run_id" = ? ORDER BY "page_index" DESC LIMIT 1`;
const PAGE_COUNT = `SELECT COUNT(*) AS n FROM "run_pages" WHERE "run_id" = ?`;
const UPDATE_PAGE = `UPDATE "run_pages" SET ${columnsOf("run_pages")
  .map((c) => `${quote(c)} = ?`)
  .join(", ")} WHERE "run_id" = ? AND "page_index" = ?`;
const DELETE_PAGE_FIELDS = `DELETE FROM "run_fields" WHERE "run_id" = ? AND "page_index" = ?`;
const SET_FIELD_RESULT = `UPDATE "run_fields" SET "decided_by" = ?, "outcome" = ? WHERE "run_id" = ? AND "page_index" = ? AND "ref" = ?`;
const CLEAR_FIELD_RESULTS = `UPDATE "run_fields" SET "decided_by" = NULL, "outcome" = NULL WHERE "run_id" = ? AND "page_index" = ?`;

/** The enabled rules whose control fingerprint is one of `fingerprints` (U3 Q2 A: read fresh). */
export function enabledRulesFor(
  db: Db,
  fingerprints: readonly string[],
): Row<"rules">[] {
  const rows = statement(db, ENABLED_RULES_FOR).all(
    JSON.stringify(fingerprints),
  ) as Record<string, unknown>[];
  return rows.map((r) => decode("rules", r));
}

/** The run's last page (its current page), if it has any. */
export function lastPage(db: Db, runId: string): Row<"run_pages"> | undefined {
  const row = statement(db, LAST_PAGE).get(runId) as
    Record<string, unknown> | undefined;
  return row === undefined ? undefined : decode("run_pages", row);
}

/** The number of pages of a run. */
export function pageCount(db: Db, runId: string): number {
  const row = statement(db, PAGE_COUNT).get(runId) as { n: number };
  return row.n;
}

/** Writes every column of a validated page row into the page with the same run and index. */
export function updatePage(db: Db, row: Row<"run_pages">): number {
  return Number(
    statement(db, UPDATE_PAGE).run(
      ...encode("run_pages", row),
      row.run_id,
      row.page_index,
    ).changes,
  );
}

/** Deletes a page's field rows (a re-plan replaces them, U3 BR-ENT-5). */
export function deletePageFields(
  db: Db,
  runId: string,
  pageIndex: number,
): number {
  return Number(
    statement(db, DELETE_PAGE_FIELDS).run(runId, pageIndex).changes,
  );
}

/** Sets one field's `decided_by` and `outcome`; both are checked by the run_fields row schema. */
export function setFieldResult(
  db: Db,
  key: { runId: string; pageIndex: number; ref: string },
  decidedBy: Row<"run_fields">["decided_by"],
  outcome: Row<"run_fields">["outcome"],
): number {
  const check = rowSchemas.run_fields.shape;
  if (
    !check.decided_by.safeParse(decidedBy).success ||
    !check.outcome.safeParse(outcome).success
  )
    throw new RowInvalidError("run_fields");
  return Number(
    statement(db, SET_FIELD_RESULT).run(
      decidedBy,
      outcome,
      key.runId,
      key.pageIndex,
      key.ref,
    ).changes,
  );
}

/** Clears the page's decisions and outcomes (undo returns the page to planned, U1 BR-RUN-4). */
export function clearFieldResults(
  db: Db,
  runId: string,
  pageIndex: number,
): number {
  return Number(
    statement(db, CLEAR_FIELD_RESULTS).run(runId, pageIndex).changes,
  );
}

// ---------- Tracker and jobs (U5 nfr-design-patterns.md 2, 4, 5) ----------
// Called inside the caller's withWrite or withRead (1.1). Every lookup uses an index of migration 1.

const cols = (table: TableName) => columnsOf(table).map(quote).join(", ");
const APPS_WITH_STATUS = `SELECT ${cols("applications")} FROM "applications" WHERE "status" IN ('in_progress', 'submitted', 'interview_invited', 'interview_scheduled') ORDER BY rowid`;
const APPS_WITHOUT_LINK = `SELECT ${cols("applications")} FROM "applications" WHERE "link_key" IS NULL ORDER BY rowid`;
const JOBS_WITHOUT_LINK = `SELECT ${cols("jobs")} FROM "jobs" WHERE "link_key" IS NULL ORDER BY rowid`;
const CHANGES_OF = `SELECT ${cols("status_changes")} FROM "status_changes" WHERE "application_id" = ? ORDER BY "changed_at", rowid`;
const LATEST_CHANGES_OF = `SELECT ${cols("status_changes")} FROM "status_changes" WHERE "application_id" = ? ORDER BY "changed_at" DESC, rowid DESC LIMIT ?`;
const CHANGE_STATS = `SELECT "application_id" AS id, MAX("changed_at") AS last, COUNT(*) AS n FROM "status_changes" WHERE "undone_at" IS NULL GROUP BY "application_id"`;
const OPEN_PENDING = `SELECT ${cols("pending_updates")} FROM "pending_updates" WHERE "decision" IS NULL ORDER BY "created_at", rowid LIMIT ?`;
const OPEN_PENDING_COUNT = `SELECT COUNT(*) AS n FROM "pending_updates" WHERE "decision" IS NULL`;
const OPEN_PENDING_OF_MESSAGE = `SELECT ${cols("pending_updates")} FROM "pending_updates" WHERE "decision" IS NULL AND json_extract("source", '$.messageId') = ? ORDER BY rowid`;
const RANKINGS_OF = `SELECT ${cols("rankings")} FROM "rankings" WHERE "job_id" = ? ORDER BY rowid`;
const RANKING_COUNT_OF = `SELECT COUNT(*) AS n FROM "rankings" WHERE "job_id" = ?`;

function rowsOf<T extends TableName>(
  db: Db,
  table: T,
  sql: string,
  ...params: SqlValue[]
): Row<T>[] {
  const rows = statement(db, sql).all(...params) as Record<string, unknown>[];
  return rows.map((r) => decode(table, r));
}

/** Applications with an open status (U5 DE 3: In progress to Interview scheduled). */
export function openApplications(db: Db): Row<"applications">[] {
  return rowsOf(db, "applications", APPS_WITH_STATUS);
}

/** Applications without a link, for the identity match (U5 BR-IDN-2). */
export function applicationsWithoutLink(db: Db): Row<"applications">[] {
  return rowsOf(db, "applications", APPS_WITHOUT_LINK);
}

/** Jobs without a link, for the identity match (U5 BR-IDN-3). */
export function jobsWithoutLink(db: Db): Row<"jobs">[] {
  return rowsOf(db, "jobs", JOBS_WITHOUT_LINK);
}

/** Every status change of one application, oldest first (U5 DE 6). */
export function changesOf(
  db: Db,
  applicationId: string,
): Row<"status_changes">[] {
  return rowsOf(db, "status_changes", CHANGES_OF, applicationId);
}

/** One application's latest `limit` status changes, oldest first (U5 DE 7 timeline). */
export function latestChangesOf(
  db: Db,
  applicationId: string,
  limit: number,
): Row<"status_changes">[] {
  return rowsOf(
    db,
    "status_changes",
    LATEST_CHANGES_OF,
    applicationId,
    limit,
  ).reverse();
}

/** Per application: the last change not undone and the number not undone (U5 DE 7, one query). */
export function changeStats(
  db: Db,
): Map<string, { lastChangeAt: string; changeCount: number }> {
  const rows = statement(db, CHANGE_STATS).all() as {
    id: string;
    last: string;
    n: number;
  }[];
  return new Map(
    rows.map((r) => [r.id, { lastChangeAt: r.last, changeCount: r.n }]),
  );
}

/** The oldest `limit` open proposals and the number of open proposals (U5 DE 5). */
export function openPending(
  db: Db,
  limit: number,
): { rows: Row<"pending_updates">[]; total: number } {
  const total = (statement(db, OPEN_PENDING_COUNT).get() as { n: number }).n;
  return { rows: rowsOf(db, "pending_updates", OPEN_PENDING, limit), total };
}

/** The open proposals of one message: its candidate group (U5 DE 5). */
export function openPendingOfMessage(
  db: Db,
  messageId: string,
): Row<"pending_updates">[] {
  return rowsOf(db, "pending_updates", OPEN_PENDING_OF_MESSAGE, messageId);
}

/** Every ranking of one job, in the order written (U5 DE 13). */
export function rankingsOf(db: Db, jobId: string): Row<"rankings">[] {
  return rowsOf(db, "rankings", RANKINGS_OF, jobId);
}

/** How many rankings one job has (U5 DE 13: the Ranked entry is made on the first). */
export function rankingCount(db: Db, jobId: string): number {
  return (statement(db, RANKING_COUNT_OF).get(jobId) as { n: number }).n;
}

// ---------- Delete all my data (BR-DEL) ----------

/** Child tables first (business-logic-model.md section 7). */
export const DELETE_ORDER: readonly TableName[] = [
  "run_fields",
  "run_pages",
  "runs",
  "rankings",
  "status_changes",
  "pending_updates",
  "applications",
  "jobs",
  "processed_messages",
  "rules",
  "answers",
  "sensitive_answers",
  "immigration_facts",
  "documents",
  "profile_records",
  "questionnaire",
];

/** BR-DEL-1, BR-DEL-5: empties every table in one transaction; returns rows deleted per table. */
export function deleteAll(db: Db): Record<TableName, number> {
  return withWrite(db, () => {
    const counts = {} as Record<TableName, number>;
    for (const table of DELETE_ORDER) {
      counts[table] = Number(statement(db, SQL[table].deleteAll).run().changes);
    }
    return counts;
  });
}

/**
 * BR-DEL-6: a truncating write-ahead-log checkpoint, so deleted data does not stay readable in the
 * -wal file. True only when the checkpoint was not busy and the -wal file is 0 bytes or absent
 * (always true in memory). Never throws.
 */
export function checkpointTruncate(db: Db): boolean {
  if (db.inTransaction) return false;
  try {
    const row = db.raw.prepare("PRAGMA wal_checkpoint(TRUNCATE)").get() as
      { busy: number } | undefined;
    if (row === undefined || row.busy !== 0) return false;
    if (db.path === null) return true;
    try {
      return statSync(`${db.path}-wal`).size === 0;
    } catch (err) {
      return (err as { code?: unknown }).code === "ENOENT";
    }
  } catch {
    return false;
  }
}

/** BR-DEL-2: VACUUM outside any transaction. Returns false (never throws) if it fails. */
export function vacuum(db: Db): boolean {
  if (db.inTransaction) return false;
  try {
    db.raw.exec("VACUUM");
    return true;
  } catch {
    return false;
  }
}
