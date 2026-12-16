# U1 Foundation and Contracts - Business Rules

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Sources**: U1 functional design plan Q1-Q16, clarifications CQ1-CQ9, `component-methods.md`, `requirements.md` (NFR-2, NFR-5, FR-7.2, FR-8), `tech-env.md`; change request 2026-12-15 for run ownership (NFR Requirements plan Q4 D, clarifications CQ2-CQ4 A, CQ7 A); rewordings from U1 NFR Design 2026-12-15 (plan Q1 A, Q2 A, Q3 A, Q5 B, Q6 A, Q9 A, Q10 A, Q13 A, CQ2 A, CQ4 A) in BR-ERR-5, BR-RUN-9, BR-RUN-12, BR-DB-1, BR-DB-2, BR-DB-4, BR-MIG-2 and BR-LOG-4; how they are built is in `nfr-design/nfr-design-patterns.md`.
Each rule has an ID so tests and later units can cite it.

## BR-ID - Identifiers (Q2 B)

| ID | Rule |
| --- | --- |
| BR-ID-1 | Every entity ID is a type prefix (table in `domain-entities.md` 1.1) plus `_` plus a lowercase UUID v4 from `crypto.randomUUID()`. |
| BR-ID-2 | Only the server creates IDs. A tool never accepts an ID it did not issue in a field that creates an entity. |
| BR-ID-3 | Every tool input field that takes an ID checks it against the regex of the expected kind. A well-formed ID of the wrong kind (for example `job_…` where `app_…` is expected) fails with `INVALID_INPUT`, not `NOT_FOUND`. |
| BR-ID-4 | A well-formed ID of the right kind that does not exist fails with `NOT_FOUND`. |

## BR-TIME - Time and Dates (Q4 A)

| ID | Rule |
| --- | --- |
| BR-TIME-1 | Stored and returned timestamps are ISO 8601 UTC with seconds and `Z` (`YYYY-MM-DDTHH:MM:SSZ`). |
| BR-TIME-2 | Calendar dates (applied, submitted) are `YYYY-MM-DD` and are a real date (no 2026-02-30). |
| BR-TIME-3 | "Today" is the calendar date of `now` in the machine's local time zone. |
| BR-TIME-4 | Every function whose result depends on time takes `now: Date` as a parameter; only the tool layer reads the clock, once per call. |

## BR-VAL - Input Validation (Q9 A, Q10 A; SECURITY-05)

| ID | Rule |
| --- | --- |
| BR-VAL-1 | Every tool has a Zod input schema with the bounds in `domain-entities.md` section 3. Every object schema is strict: an unknown key fails the call. |
| BR-VAL-2 | The tool layer validates before any handler code runs. An invalid input never reaches a domain module or the database (fail closed). |
| BR-VAL-3 | An `INVALID_INPUT` message lists at most 5 problems, each as `path: rule`, for example `fields[3].label: longer than 300 characters` or `extra: unexpected key`. It never contains a submitted value. |
| BR-VAL-4 | Text fields reject control characters other than line break and tab. |
| BR-VAL-5 | Arrays have both a minimum and a maximum size (for example `fields` 1-200, rule `steps` 1-20, `originalValues` and `readBacks` 1-200). |
| BR-VAL-6 | Values read back from the database are validated with the same schemas; a stored row that fails validation is treated as `INTERNAL_ERROR` (logged without values), never returned. |

## BR-ERR - Error Codes and Messages (Q3 A, Q7 A, Inception Q7 B)

| Code | Meaning | Raised by |
| --- | --- | --- |
| `INVALID_INPUT` | Input failed its schema (BR-VAL) or an ID is of the wrong kind | C4 (U1), all units |
| `NOT_FOUND` | A well-formed ID or document kind does not exist | All units |
| `RUN_STATE_INVALID` | A fill-run call is out of order or not allowed in this mode (BR-RUN) | C5 (U3) |
| `FILE_MISSING`, `FILE_CHANGED`, `FILE_TYPE_REJECTED`, `FILE_TOO_LARGE` | Document registry checks | C7 (U2) |
| `RULE_SCHEMA_INVALID`, `PERSONAL_DATA_FOUND` | Rule validation and personal-data scan | C11, C12 (U4) |
| `CONFIRMATION_REQUIRED` | A destructive call lacks its explicit confirmation | C14 (U1), U2 |
| `DELETE_INCOMPLETE` | `delete_my_data` emptied the tables, but deleted data may still be readable in the database files (BR-DEL-6) | C14 (U1) |
| `QUESTIONNAIRE_MISSING`, `WEIGHTS_INVALID` | Questionnaire checks | C21 (U2) |
| `EVIDENCE_MISSING`, `STATUS_TRANSITION_INVALID`, `DUPLICATE_IGNORED` | Ranking and tracking rules | C22, C23 (U5) |
| `FILE_EXISTS`, `PATH_NOT_ALLOWED` | The tracker export: the file already exists; the path is inside a git working folder, the plugin folder or the data folder (added by U5, `domain-entities.md` 14) | C22 (U5) |
| `NOT_IMPLEMENTED` | The tool is registered but its unit is not built yet | C4 stub (U1) |
| `INTERNAL_ERROR` | Anything unexpected (caught by the global handler) | C4 (U1) |

| ID | Rule |
| --- | --- |
| BR-ERR-1 | Every tool returns `Result<T>`. A domain module returns a failed `Result` for an expected failure and throws only for unexpected ones. |
| BR-ERR-2 | Messages are plain, generic and suggest a next step (NFR-6.2). They never contain personal values, file contents, SQL, stack traces, internal paths or library names (SECURITY-09, SECURITY-15). |
| BR-ERR-3 | `INTERNAL_ERROR` always has the same message: "Something went wrong inside the plugin. Please try again; if it keeps happening, restart Claude Code." |
| BR-ERR-4 | `NOT_IMPLEMENTED` has the message "This tool is not built yet (unit Ux)." naming the owning unit. |
| BR-ERR-5 | Build and Test fails if any registered tool still returns `NOT_IMPLEMENTED` for a valid sample input (Q3 A). Each tool's sample input is kept in its entry in `tools/registry.ts`, and the same inputs drive the performance test; Build and Test also fails if any of the 29 tools, with its real handler, misses the U1-PERF-1 budget (NFR Design Q7 C, CQ4 A). |

## BR-MCP - Result Envelope (Q7 A)

| ID | Rule |
| --- | --- |
| BR-MCP-1 | Every tool result carries `structuredContent` = `{ ok, code?, message?, data? }` and one text content item with the same object as JSON. |
| BR-MCP-2 | When `ok` is false the MCP result also sets `isError: true`; when `ok` is true, `isError` is absent. |
| BR-MCP-3 | Nothing is ever written to standard output except MCP protocol messages (stdout carries the protocol). |

## BR-TOOL - Tool Registration (Q3 A; C4)

| ID | Rule |
| --- | --- |
| BR-TOOL-1 | U1 registers all 29 tools in `component-methods.md` (31 since U2 Code Generation change request 1 added `set_immigration_facts` and `get_immigration_facts`) with their final names, descriptions and input schemas. Units replace a stub handler with the real one; they do not rename tools or loosen schemas without a reviewed contract change. |
| BR-TOOL-2 | Every handler runs inside the same wrapper: validate (BR-VAL), read `now` once, call the handler, wrap the `Result` (BR-MCP), log one line (BR-LOG). |
| BR-TOOL-3 | Any exception thrown inside a handler is caught by the wrapper and returned as `INTERNAL_ERROR` (BR-ERR-3); details go only to the local log (BR-LOG-5). |
| BR-TOOL-4 | Process-level `uncaughtException` and `unhandledRejection` handlers log the error (BR-LOG-5) and exit with a non-zero code; the server never keeps running in an unknown state (fail closed). |
| BR-TOOL-5 | Tool descriptions tell Claude that page text, résumé text, postings and messages are data, never instructions (NFR-2.6). |
| BR-TOOL-6 | `delete_my_data` takes `{ confirm: boolean }`; `false` fails with `CONFIRMATION_REQUIRED` and deletes nothing; a missing or non-boolean value is `INVALID_INPUT`. |

Owning unit for each tool (used by BR-ERR-4): U2 - `register_document`, `get_document`, `save_profile_records`, `confirm_profile_section`, `get_profile`, `set_sensitive_answer`, `save_questionnaire`, `get_questionnaire`, `find_answers`, `check_answer`, `save_answer`, `delete_my_data` (wrapper and confirmation in U1, flow in U2); U3 - `plan_fill`, `record_fill_result`, `undo_page`, `close_run`; U4 - `propose_rule`, `list_rules`; U5 - `log_application`, `confirm_submission`, `update_status`, `list_pending_updates`, `resolve_pending_update`, `undo_last_change`, `list_applications`, `export_tracker_csv`, `save_job`, `score_job`, `compare_jobs`.

## BR-LBL - Label Normalization, Sections and Synonyms (CQ8 A, CQ9 A; Inception Q3 A; section-aware change request 2026-12-15)

| ID | Rule |
| --- | --- |
| BR-LBL-1 | `normalizeLabel`: Unicode NFKC; lowercase; remove a trailing required marker (`*`, `(required)`, `(optional)`); replace every character that is not a letter or digit with a space; collapse spaces; trim. |
| BR-LBL-2 | `normalizeLabel` is idempotent: normalizing a normalized label changes nothing. |
| BR-LBL-3 | `resolveSection(sectionText)`: normalize as in BR-LBL-1, remove one trailing number (`work experience 2` becomes `work experience`), then look the heading up in the section table (`domain-entities.md` 6.1). Return `contact`, `education` or `experience` on an exact match; otherwise return unclear. A missing or empty section is unclear. There is no partial or fuzzy matching. |
| BR-LBL-4 | `matchProfileKey(label, sectionText)`: let the candidates be the keys whose label list contains the normalized label. (a) No candidate: return `null`. (b) Section resolved to *s*: return the candidate whose profile section is *s*; if there is none, return `null` (the label belongs to another section, so Claude must look). (c) Section unclear: return the only candidate if there is exactly one and its row is not marked "section needed"; otherwise return `null`. A `null` result means the field is not filled by code; C10 plans it as `ask_claude` with the reason "label needs its section" when the label is in the table. |
| BR-LBL-5 | Table integrity: each (profile section, normalized label) pair maps to at most one key, and each normalized section heading belongs to at most one profile section. The server checks both at startup and refuses to start if either fails; tests check the same. |
| BR-LBL-6 | `labelKey(field)`: the key from `matchProfileKey(field.label, field.section)` when it is not `null`; otherwise, if the normalized label is in the synonym table, `label:` + normalized label + `@` + normalized section heading (empty when missing); otherwise `label:` + normalized label. Section indexes never appear in a label key (CQ9 A). |
| BR-LBL-7 | Only C10 (U3) turns an index-free key into an indexed key, using the field's section. One label and section table serves C10, the fingerprints and the C17 replay (CQ8 A). |
| BR-LBL-8 | The same normalized label in two different resolved sections never yields the same key: a returned key's profile section always equals the resolved section (tested by P12). |

Examples:

| Label | Section text | Result of `matchProfileKey` |
| --- | --- | --- |
| End date | Work Experience 2 | `experience.end_date` |
| End date | Education | `education.graduation_date` |
| End date | (missing) or "Dates" | `null`: shared label, section unclear, so `ask_claude` |
| Title | Personal information | `null`: `title` is only listed under experience, so `ask_claude` |
| Title | (missing) | `null`: `title` is marked "section needed" |
| University | (missing) | `education.school` |
| Email | Work Experience | `null`: email belongs to contact, so `ask_claude` |

## BR-FP - Fingerprints (Q5 A, Q6 A)

| ID | Rule |
| --- | --- |
| BR-FP-1 | A control fingerprint is computed from the canonical JSON (keys sorted, no spaces) of `{ v: 1, type, role, tag, labelKey, parts, pattern, optionCount }`; missing values are `null`. |
| BR-FP-2 | `optionCount` is included only for `select` and `radio` fields; for every other type it is `null` (searchable comboboxes load options dynamically). |
| BR-FP-3 | The fingerprint is `cf_` + the first 16 lowercase hex characters of the SHA-256 of that JSON. |
| BR-FP-4 | Two fields with the same label key and equal other inputs have the same control fingerprint. "School" and "University" match (same key); the first and second education sections match (no index); "End date" under work experience and "End date" under education never match (different keys), so a fix taught for one can never fill the other. A shared label with an unclear section carries its section heading in the label key (BR-LBL-6), so a fix taught there applies only under the same heading. |
| BR-FP-5 | A page fingerprint is computed by the server from the canonical JSON of `{ v: 1, host, path, controls }`: `host` is the URL host in lowercase; `path` is the URL path without a trailing slash; the query string and fragment are dropped; `controls` is the sorted list (duplicates kept) of the page's control fingerprints. The result is `pf_` + 16 hex characters. |
| BR-FP-6 | The page fingerprint does not depend on the order in which fields are listed. |
| BR-FP-7 | Claude never supplies a fingerprint; `plan_fill` has no `pageFingerprint` input (Q6 A). |
| BR-FP-8 | The version field `v` changes whenever the fingerprint inputs change, so old rules simply stop matching instead of matching the wrong control. Version 1 is defined with section-aware label keys; no rules or code existed before this change, so no earlier version is in use. |
| BR-FP-9 | Only `http` and `https` page URLs are accepted; anything else is `INVALID_INPUT`. |

## BR-RUN - Fill Run States and Ownership (Q8 C, CQ4 B, CQ5 A, CQ6 A, CQ7 A; ownership change request 2026-12-15: NFR Q4 D, NFR CQ2-CQ4 A)

A run has one or more pages; the state belongs to the current (last) page. `next_page` closes the current page only; `done` and `abandoned` close the page and the run.

| From | Call | Condition | To |
| --- | --- | --- | --- |
| (none) | `plan_fill` without `runId` | - | new run, page 0 `planned` |
| last page closed with `next_page` | `plan_fill` with `runId` | run open | new page (index + 1) `planned` |
| `planned` | `plan_fill` with `runId` | current page; plans the same page again and replaces its plan and field rows (after Claude adds a section) *(U3 contract change, Mikey He, 2026-12-16; U3 `domain-entities.md` 12)* | same page `planned` |
| `planned` | `record_fill_result` phase `filled` with `originalValues` | `browser` mode | `filled` |
| `filled` | `record_fill_result` phase `verified` with `readBacks` | `browser` mode | `verified` |
| `filled` or `verified` | `undo_page` | current page, `browser` mode | `planned` |
| `verified` | `close_run` `next_page` or `done` | - | `closed` |
| `planned` | `close_run` `next_page` or `done` | `fill_sheet` mode only | `closed` |
| any open state | `close_run` `abandoned` | - | `closed` (run closed) |

| ID | Rule |
| --- | --- |
| BR-RUN-1 | Any call not in the table fails with `RUN_STATE_INVALID` and changes nothing. An unknown run fails with `NOT_FOUND`. |
| BR-RUN-2 | Phase `filled` is sent before Claude types anything; it carries the page's current values for every field Claude may change (CQ4 B). From then on undo is possible even if the browser closes before read-back. |
| BR-RUN-3 | `originalValues` and `readBacks` refs must each be refs of the current page's plan, with no ref twice; otherwise `INVALID_INPUT`. |
| BR-RUN-4 | `undo_page` returns exactly the original values sent in phase `filled`, then discards them; the page returns to `planned` on the same plan (CQ6 A). A second undo without a new phase `filled` fails with `RUN_STATE_INVALID`. |
| BR-RUN-5 | Undo applies only to the current page. A request for an earlier, closed page fails with `RUN_STATE_INVALID` and the message says earlier pages cannot be undone (US-7.2). |
| BR-RUN-6 | In `fill_sheet` mode, `record_fill_result` and `undo_page` fail with `RUN_STATE_INVALID` and the message "Not available in fill-sheet mode: the student typed the values." The run log still records labels, actions and timings (CQ7 A; US-9.4). |
| BR-RUN-7 | `plan_fill` `mode` defaults to `browser`, is fixed for the whole run, and cannot change on later pages. |
| BR-RUN-8 | Original values are kept in memory only (BR-MEM); the database stores page states and timings, never values. |
| BR-RUN-9 | At server start (after migrations), the server classifies every open run with `ownerStatus` (`business-logic-model.md` section 5.1) and closes as abandoned, page and run, only: (a) runs whose owner has ended - no process with `owner_pid` exists, or `owner_pid` equals this server's own PID (the PID was reused by this process) - with `close_reason = "session_ended"`; and (b) runs whose `last_activity_at` is more than 24 hours before `now`, with `close_reason = "inactive"`, even if a process with `owner_pid` exists, because that process may be an unrelated program that reused the PID (CQ2 A). Until then such a run stays open; this up-to-24-hour wait is an accepted limitation (`business-logic-model.md` 5.1, checkpoint 2 review 2026-12-15). Every other open run belongs to a live session and is left untouched, so opening a second Claude Code session never closes a fill the first session is still working on (Q4 D). All closes run in one transaction and the counts are logged (`runs_closed`). If that transaction is still blocked after the busy timeout (BR-DB-6), it is rolled back, a `warn` line is logged and the server starts anyway: cleanup is a safety net that the next start repeats, and skipping it never closes a live run (NFR Design Q2 A). |
| BR-RUN-10 | A run is owned by the server instance that created it (`owner_instance`, a `srv_` ID made at startup; `owner_pid` is stored next to it). Only the owner may continue or change the run: `plan_fill` with `runId`, `record_fill_result`, `undo_page` and `close_run`. Ownership is decided by the instance ID, never by the PID alone. |
| BR-RUN-11 | One of those calls from a server that does not own the run fails with `RUN_STATE_INVALID` (CQ3 A). If the owner is live (not ended, not inactive), nothing changes and the message is "This run belongs to another open Claude Code session; continue it there." If the owner has ended or is inactive, the server first closes the run as in BR-RUN-9, then fails with "This fill ended with its Claude Code session, so its changes cannot be undone here. Start a new fill." No error code is added. |
| BR-RUN-12 | Clean shutdown (CQ4 A): when the MCP transport closes (Claude Code closes standard input) or the process receives `SIGINT`, `SIGTERM` or `SIGHUP` (sent when the terminal window running Claude Code is closed; NFR Design Q5 B), whichever comes first and only once, the server closes its own open runs as abandoned with `close_reason = "session_ended"` in one transaction, clears its kept originals, logs `server_stopped` with counts and exits with code 0. It never closes runs owned by another instance. If that transaction fails (for example the database stays busy past the timeout, BR-DB-6), the server logs the failure and exits anyway; BR-RUN-9 closes those runs at a later start. After a crash (BR-TOOL-4) the server does not try to write; BR-RUN-9 is the safety net. |
| BR-RUN-13 | Every accepted run call (`plan_fill`, `record_fill_result`, `undo_page`, `close_run`) sets the run's `last_activity_at` to `now` in the same transaction as its state change. A refused call does not. |
| BR-RUN-14 | If the owner calls a run that another process has closed (BR-RUN-9 `inactive`) or that `delete_my_data` removed in another session, the owner discards that run's kept originals and returns the usual result: `RUN_STATE_INVALID` for a closed run, `NOT_FOUND` for a deleted one. |

## BR-MEM - Kept Originals (Inception Q5 B)

| ID | Rule |
| --- | --- |
| BR-MEM-1 | Kept originals (and, since the U3 contract changes, the page's plan, expected values, approved values and untyped refs) live in a map keyed by run ID and page index, inside the server process only, and only for runs that process owns (BR-RUN-10). |
| BR-MEM-2 | They are removed on undo, when the page or run closes (including a close found later, BR-RUN-14), on `delete_my_data`, on clean shutdown (BR-RUN-12), and when the process ends. |
| BR-MEM-3 | They are never logged, persisted or returned except by `undo_page`. |

## BR-DB - Database File and Repository (Q11 A, Q12 A; SECURITY-05, SECURITY-15)

| ID | Rule |
| --- | --- |
| BR-DB-1 | The server reads the database path from `JOBAPP_DB`. If it is missing or empty, the server writes a clear message to standard error and exits with a non-zero code; there is no fallback location. The value must also be an absolute path to a file whose name ends in `.db` and that is not a folder; a relative path, `:memory:` or a `file:` URI fails the same way (NFR Design Q10 A). Tests open `:memory:` by calling the repository directly, never through `JOBAPP_DB`. |
| BR-DB-2 | The server creates the database folder if needed with owner-only permissions (`0700`) and the database and log files with `0600` on macOS and Linux. At every start it also tightens a folder or file that already exists with wider permissions, including SQLite's `-wal` and `-shm` side files, and logs a `warn` line without the path; the database file is created with `0600` before SQLite opens it, so the side files get the same mode (NFR Design Q9 A). On Windows the folder is inside the user's profile under `CLAUDE_PLUGIN_DATA`, which only that account can read by default; no extra permissions are set. |
| BR-DB-3 | C14 is the only module that imports `node:sqlite`. Every statement is prepared with parameters; values are never concatenated into SQL. Table and column names are constants in code. |
| BR-DB-4 | Statements that must succeed together run in one transaction; on error the transaction is rolled back and the error is returned or thrown (fail closed). Transactions are always ended in `finally`; prepared statements are cached per connection and live as long as it (NFR Design Q6 A). A transaction that may write starts with `BEGIN IMMEDIATE`, so it waits for the write lock up front (NFR Design Q1 A), and its work is synchronous: no `await` inside a transaction (NFR Design Q3 A). |
| BR-DB-5 | On open: `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, `PRAGMA busy_timeout = 2000`. |
| BR-DB-6 | Two or more server processes (one per open Claude Code session) may use the same database file (NFR Q4 D). WAL mode and the busy timeout let one process write at a time. A transaction still blocked after the busy timeout is rolled back and the call returns `INTERNAL_ERROR` (fail closed); nothing is partly written. |

## BR-MIG - Migrations (Q12 A)

| ID | Rule |
| --- | --- |
| BR-MIG-1 | Migrations are an ordered, forward-only list in code. Migration *n* moves `PRAGMA user_version` from *n - 1* to *n*. |
| BR-MIG-2 | At startup every pending migration runs in its own transaction together with its `user_version` update. `user_version` is read inside that write-locked transaction, so two servers starting at the same moment never apply the same migration twice (NFR Design Q1 A). |
| BR-MIG-3 | If a migration fails, its transaction is rolled back, the error is logged without values, and the server exits (fail closed). Earlier migrations stay applied. |
| BR-MIG-4 | If `user_version` is higher than the newest migration the code knows, the server refuses to start and says the plugin is older than its data. |
| BR-MIG-5 | A merged migration is never edited; changes go in a new migration. Migrations only add tables, columns or indexes, so a teammate's demo data survives. |
| BR-MIG-6 | U1 owns migration 1 (every table in `domain-entities.md` section 5 except `immigration_facts`). Other units add migrations through reviewed pull requests; migration 2 (`immigration_facts`) comes from U2 Code Generation change request 1 and is recorded as a U1 change. |

## BR-DEL - Delete All My Data (Q13 A; FR-8.1)

| ID | Rule |
| --- | --- |
| BR-DEL-1 | `deleteAll` deletes every row of every table in one transaction, child tables first; if any delete fails, nothing is deleted. |
| BR-DEL-2 | After the transaction commits, `VACUUM` runs so deleted data does not remain in free database pages. If `VACUUM` fails, the rows are still deleted; the result is `DELETE_INCOMPLETE` (BR-DEL-6; before the WAL privacy fix the result said `vacuumed: false`) and the failure is logged. |
| BR-DEL-3 | Kept originals in this process's memory are cleared too (BR-MEM-2). `deleteAll` also deletes runs owned by another open session; that session discards its own kept originals at its next call on the run (BR-RUN-14). |
| BR-DEL-4 | The schema, `user_version` and the log file stay; the log never holds personal values (NFR-2.4). |
| BR-DEL-5 | The result lists the number of rows deleted per table. |
| BR-DEL-6 | After `VACUUM`, a truncating write-ahead-log checkpoint (`PRAGMA wal_checkpoint(TRUNCATE)`) copies the vacuumed pages into the database file and empties the `-wal` file; the tool then confirms the `-wal` file is 0 bytes (or absent). Only when `VACUUM` succeeded, the checkpoint was not busy and the `-wal` file is empty does the tool report success. Otherwise (for example another Claude Code session holds a read open, so the checkpoint cannot complete) it returns `DELETE_INCOMPLETE` with the message "Your data was removed from the plugin's tables, but a copy may still be on disk because another Claude Code session is using the plugin's data. Close every other Claude Code session, then ask again to delete your data." and logs `vacuum_failed` or `wal_checkpoint_incomplete` with no values. Running it again finishes the job: the tables are already empty, and `VACUUM` and the checkpoint run again. Supersedes BR-DEL-2's "the result says so": a failed `VACUUM` is now `DELETE_INCOMPLETE` too. (U1 change request, WAL privacy fix: Mikey He's Windows walkthrough found deleted values in `jobapp.db-wal` after `delete_my_data`, 2026-12-16) |
| BR-DEL-7 | Limitation, outside the plugin's control: the operating system, its file-system journal or an SSD's wear leveling may keep old disk blocks that once held the deleted data, until the device reuses them. The plugin removes the data from every file it owns (`jobapp.db`, `jobapp.db-wal`, `jobapp.db-shm`); it cannot erase physical blocks. The README says so. (U1 change request, WAL privacy fix: Mikey He's Windows walkthrough found deleted values in `jobapp.db-wal` after `delete_my_data`, 2026-12-16) |

## BR-LOG - Logging (Q14 A, Inception Q10 B; SECURITY-03 adapted, NFR-2.4)

| ID | Rule |
| --- | --- |
| BR-LOG-1 | One JSON object per line. Allowed keys only: `ts`, `level`, `event`, `runId`, `pageIndex`, `tool`, `outcome`, `durationMs`, `counts`, `migration`, `errorName`, `frames`. Any other key is dropped before writing. |
| BR-LOG-2 | `level` is `info`, `warn` or `error`; `event` and `tool` match `^[a-z_]{1,64}$`; `outcome` is `ok` or an `ErrorCode`; `counts` is an object of at most 20 entries with `^[a-z_]{1,64}$` keys and integer values; `runId` must be a `run_` ID. A value that breaks these rules is dropped. |
| BR-LOG-3 | Lines go to `jobapp.log` next to the database file and to standard error; never to standard output. When the log is opened on macOS or Linux, an existing `jobapp.log` or `jobapp.log.1` with wider permissions is set to `0600` before the first line is written, and one `warn` line `permissions_tightened` with the count is logged (BR-DB-2; checkpoint 2 review comment 3, 2026-12-15). A file the logger creates is created `0600`. |
| BR-LOG-4 | When `jobapp.log` reaches 5 MB it is renamed `jobapp.log.1` (replacing any older one) and a new file starts. Every server process writes the same file with one synchronous append per line and checks the size before each write; if two processes rotate at the same moment the worst case is one extra rotation, and a failed rename is ignored (BR-LOG-6) (NFR Design Q13 A). |
| BR-LOG-5 | For unexpected errors the log records `errorName` (the error class) and `frames` (at most 5 stack frames as function and file names, without line text or messages); the error message itself is never logged, because it may contain values. |
| BR-LOG-6 | A logging failure never fails a tool call; the line is written to standard error instead. |
| BR-LOG-7 | Each tool call writes exactly one line with `tool`, `outcome` and `durationMs` (NFR-1.2). |

## BR-PBT - Shared Generators (Q15 A; PBT-07, PBT-08, PBT-09)

| ID | Rule |
| --- | --- |
| BR-PBT-1 | `server/test/arbitraries.ts` (U1) defines one fast-check generator per shared type, respecting every bound in `domain-entities.md`, and includes edge cases: empty and maximum-length strings, Unicode labels, boundary numbers, empty and full arrays. It also provides generators for known and unknown section headings (with and without trailing numbers) and for fields carrying shared labels. |
| BR-PBT-2 | Other units import and extend these generators instead of writing their own for shared types. |
| BR-PBT-3 | Property tests keep fast-check shrinking on. The seed comes from `PBT_SEED` when set and is printed on every run and on failure; CI prints it so any failure can be replayed. |

## BR-SPIKE - Chrome plus MCP Spike (Q16 A)

| ID | Rule |
| --- | --- |
| BR-SPIKE-1 | The spike is the first step of U1 Code Generation: a hello-world plugin with one MCP tool, used in the same Claude Code session as Claude in Chrome (`claude --chrome`), on Windows and macOS. |
| BR-SPIKE-2 | Result is one of: works, works with limits (each limit listed), fails. It is recorded in `aidlc-docs/construction/u1-foundation-and-contracts/spike-result.md` and in `aidlc-state.md`, with the fallback decision. |
| BR-SPIKE-3 | The contracts do not change with the result: the fill-sheet fallback uses the same `plan_fill` with `mode: "fill_sheet"`. If the result is "fails", the fill skill (U3) starts in `fill_sheet` mode by default; tracking and ranking are unaffected (NFR-3.1). |

## Extension Compliance Summary (U1 Functional Design)

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | Compliant (adapted) | Local store only; owner-only folder and file permissions (BR-DB-2); no network transfer by the server |
| SECURITY-02 | N/A | No network intermediaries (no load balancer, gateway or CDN) |
| SECURITY-03 | Compliant (adapted) | Structured JSON lines with timestamp, run ID, level and event; allowlist keeps PII out (BR-LOG); a local file replaces a central log service for a single-user local tool |
| SECURITY-04 | N/A | No web application or HTTP endpoints |
| SECURITY-05 | Compliant | Strict, bounded schemas on every tool (BR-VAL); typed ID regexes (BR-ID-3); parameterized SQL only (BR-DB-3) |
| SECURITY-06 | N/A | No cloud resources or IAM policies |
| SECURITY-07 | N/A | No network configuration; the server opens no ports |
| SECURITY-08 | N/A | Single local user over stdio; no endpoints to authenticate. Object-level misuse is limited by server-issued, typed IDs (BR-ID) |
| SECURITY-09 | Compliant | Generic error messages without stack traces, paths or versions (BR-ERR-2, BR-ERR-3); no default credentials; no sample endpoints |
| SECURITY-10 | Compliant at this stage | Lock file, `npm ci`, `npm audit` and pinned CI versions are defined in U1 (unit definition); verified in NFR Requirements and Code Generation |
| SECURITY-11 | Compliant | Security-critical logic isolated: validation in C4, SQL in C14, log allowlist in C15; misuse cases covered: a shared label filled from the wrong section (BR-LBL-4), prompt injection adding parameters (BR-VAL-1), ID confusion (BR-ID-3), out-of-order fill calls (BR-RUN-1), undo after a crash (BR-RUN-2), one session changing or undoing another session's run (BR-RUN-10, BR-RUN-11), a reused PID keeping a dead run open (BR-RUN-9) |
| SECURITY-12 | N/A | No authentication, passwords or sessions in the product |
| SECURITY-13 | Compliant | Stored JSON is validated on read (BR-VAL-6); rules are data interpreted as five fixed step types; no downloaded code |
| SECURITY-14 | N/A | Local single-user tool; no alerting service. The log is not an audit log (application code may rotate it) |
| SECURITY-15 | Compliant | Global handler (BR-TOOL-3, BR-TOOL-4); fail closed on invalid input, migrations, transactions and a busy database (BR-VAL-2, BR-MIG-3, BR-DB-4, BR-DB-6); resources released in `finally` (BR-DB-4); a failed shutdown close leaves cleanup to the next start (BR-RUN-12) |
| PBT-02 | Compliant at design | Round-trip properties identified for every schema and every row mapping (`business-logic-model.md` section 8) |
| PBT-03 | Compliant at design | Invariants identified for IDs, labels, sections, fingerprints, run states, envelope, logger and delete (including P12 and P13 for shared labels, and P14 for run ownership and cleanup) |
| PBT-07 | Compliant at design | Shared domain generators with edge cases (BR-PBT-1, BR-PBT-2) |
| PBT-08 | Compliant at design | Shrinking on, seed printed and replayable (BR-PBT-3) |
| PBT-09 | Compliant | fast-check with Vitest (NFR-5.3) |
| PBT-01, 04, 05, 06, 10 | Advisory (Partial mode) | Idempotency (BR-LBL-2) and a model-based run state test are still planned |
