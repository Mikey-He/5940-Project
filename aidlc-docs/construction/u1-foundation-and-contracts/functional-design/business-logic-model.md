# U1 Foundation and Contracts - Business Logic Model

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Scope**: how the shared foundation behaves: server startup and shutdown, the tool call pipeline, the global error handler, fingerprints, the run state machine contract, migrations, delete-all, logging and the spike. Rule IDs (BR-…) refer to `business-rules.md`; types refer to `domain-entities.md`. Technology-specific choices (library versions, file layout details) belong to NFR Design and Code Generation.

## 1. Server Startup

1. Read `JOBAPP_DB`. If it is missing or empty, write a clear message to standard error and exit (BR-DB-1).
2. Check that `JOBAPP_DB` is an absolute path to a `.db` file (BR-DB-1). Create the data folder if needed with owner-only permissions, tighten existing files (BR-DB-2), and open the logger on `jobapp.log` next to the database (BR-LOG-3).
3. Open the database and set the pragmas (BR-DB-5). Create this server's instance ID (`srv_`) and note its own PID; both are stored as the owner of every run this server creates (BR-RUN-10).
4. Read `PRAGMA user_version`. If it is newer than the code knows, log and exit (BR-MIG-4). Otherwise apply each pending migration in its own transaction (BR-MIG-2); on failure, roll back, log and exit (BR-MIG-3).
5. Startup cleanup (BR-RUN-9, section 5.1): close only the open runs whose owner has ended (`session_ended`) or that had no activity for 24 hours (`inactive`). Runs of another live session stay open.
6. Check the label tables: each (profile section, label) pair maps to at most one key and each section heading to at most one section; if not, log and exit (BR-LBL-5).
7. Install the process-level error handlers (BR-TOOL-4) and the shutdown triggers (section 1.1).
8. Register all 29 tools through the wrapper (BR-TOOL-1, BR-TOOL-2); tools whose unit is not built return `NOT_IMPLEMENTED` (BR-ERR-4).
9. Connect the MCP stdio transport and log `server_started` with the schema version.

Any failure in steps 1-8 stops the server before it accepts a tool call (fail closed). The one exception is step 5 when the database stays busy past the timeout: cleanup is skipped with a `warn` line and the server starts, because the next start repeats it and skipping never closes a live run (BR-RUN-9, NFR Design Q2 A).

## 1.1 Server Shutdown (BR-RUN-12)

1. Triggers: the MCP transport closes (Claude Code closes standard input; this is the usual signal on Windows) or the process receives `SIGINT`, `SIGTERM` or `SIGHUP` (the terminal window was closed; NFR Design Q5 B). Whichever comes first starts the shutdown; later triggers do nothing. A 3-second timer forces the exit if anything hangs (U1-CONC-3).
2. Stop accepting tool calls. In one transaction, close this server's own open runs (pages and runs) as abandoned with `close_reason = "session_ended"`. Runs owned by another instance are never touched.
3. Clear the kept originals (BR-MEM-2), log `server_stopped` with the number of runs closed, and exit with code 0.
4. If the transaction fails (for example the database stays busy past the timeout, BR-DB-6), log the failure and exit anyway; startup cleanup in a later session closes those runs.

A crash (`uncaughtException`, `unhandledRejection`) follows BR-TOOL-4 instead: log and exit without writing; startup cleanup is the safety net.

## 2. Tool Call Pipeline

```mermaid
sequenceDiagram
    participant C as Claude
    participant W as C4 tool wrapper
    participant H as Unit handler
    participant R as C14 repository
    participant L as C15 logger
    C->>W: call tool with input
    W->>W: strict schema check and ID kind check
    alt input invalid
        W-->>C: isError true, INVALID_INPUT, field paths only
    else input valid
        W->>W: read now once
        W->>H: handler with input and now
        H->>R: parameterized queries in a transaction
        R-->>H: rows validated by schema
        alt expected failure
            H-->>W: Result ok false with code
        else success
            H-->>W: Result ok true with data
        end
        W-->>C: structuredContent plus JSON text, isError true when ok is false
    end
    W->>L: tool, outcome, durationMs
```

Text alternative:
1. Claude calls a tool. The wrapper checks the input against the tool's strict schema and checks every ID's kind (BR-VAL, BR-ID-3).
2. If the input is invalid, the wrapper returns `INVALID_INPUT` with field paths and rules, never values (BR-VAL-3), with `isError: true`.
3. Otherwise it reads the clock once and calls the unit's handler with the input and `now` (BR-TIME-4).
4. The handler uses the repository, which runs parameterized statements in a transaction and validates rows it reads (BR-DB-3, BR-DB-4, BR-VAL-6).
5. The handler returns a `Result`. The wrapper wraps it as `structuredContent` plus JSON text and sets `isError` when `ok` is false (BR-MCP).
6. The wrapper writes one log line with the tool, outcome and duration (BR-LOG-7).

## 3. Global Error Handling

| Where | What happens | Result to Claude |
| --- | --- | --- |
| Inside a handler (thrown error) | Wrapper catches it; logs `errorName` and `frames`, never the message (BR-LOG-5); any open transaction was rolled back by the repository | `INTERNAL_ERROR` with the fixed generic message (BR-ERR-3) |
| Outside any tool call (`uncaughtException`, `unhandledRejection`) | Log as above; exit with a non-zero code (BR-TOOL-4) | Claude Code reports that the MCP server stopped |
| Logger itself fails | Write the line to standard error instead (BR-LOG-6) | Unchanged |
| Startup failure | Message to standard error; exit before accepting calls | Claude Code reports that the MCP server failed to start |
| Database still busy after the busy timeout (another session is writing) | The transaction is rolled back; nothing is partly written (BR-DB-6) | `INTERNAL_ERROR` with the fixed generic message |
| Startup cleanup blocked past the busy timeout | Rolled back; `warn` logged; the server starts anyway (NFR Design Q2 A) | None |
| Clean shutdown cannot close its own runs | Log the failure; exit with code 0 anyway (BR-RUN-12) | None (the session is ending); the next startup closes the runs |

## 4. Labels and Fingerprints

### 4.1 Section and label key (BR-LBL-3 to BR-LBL-6)

```text
normalizeLabel(text):
  s = NFKC(text), lowercase
  remove a trailing "*", "(required)" or "(optional)"
  replace every non-letter, non-digit character with a space
  collapse runs of spaces, trim
  return s

resolveSection(sectionText):
  h = normalizeLabel(sectionText or ""), then remove one trailing number
  return the profile section whose heading list contains h exactly, else UNCLEAR

matchProfileKey(label, sectionText):
  n = normalizeLabel(label)
  candidates = keys whose label list contains n
  if candidates is empty: return null
  s = resolveSection(sectionText)
  if s is not UNCLEAR:
    return the candidate whose section is s, else null
  if exactly one candidate and its row is not "section needed":
    return it
  return null                                   (shared or generic label, section unclear)

labelKey(field):
  k = matchProfileKey(field.label, field.section)
  if k: return k                                  (never a section index)
  n = normalizeLabel(field.label)
  if n is in the synonym table:
    return "label:" + n + "@" + normalized section heading (empty when missing)
  return "label:" + n
```

Examples: "School *" and "University" both give `education.school`; "End date" under "Work Experience 2" gives `experience.end_date` and under "Education" gives `education.graduation_date`; "End date" with no section gives `null`, so the planner hands it to Claude, and its label key is `label:end date@`; "Favorite color" gives `label:favorite color`.

### 4.2 Control fingerprint

```text
controlFingerprint(field):
  input = { v: 1, type: field.type, role, tag, labelKey: labelKey(field),
            parts, pattern,
            optionCount: (type is select or radio) ? optionCount : null }
  json  = canonical JSON of input (keys sorted, missing values null)
  return "cf_" + first 16 hex characters of SHA-256(json)
```

### 4.3 Page fingerprint

```text
pageFingerprint(pageUrl, fields):
  url = parse(pageUrl); refuse anything but http or https
  host = lowercase(url.host); path = url.path without a trailing "/"
  controls = sort(controlFingerprint(f) for f in fields)      (duplicates kept)
  json = canonical JSON of { v: 1, host, path, controls }
  return "pf_" + first 16 hex characters of SHA-256(json)
```

Only the fingerprint and the host are stored (BR-FP-5, `run_pages`); the query string and fragment are dropped before hashing.

## 5. Fill Run State Machine (contract owned by U1, implemented by C5 in U3)

```mermaid
stateDiagram-v2
    [*] --> planned: plan_fill
    planned --> filled: record_fill_result phase filled, originals before typing
    filled --> verified: record_fill_result phase verified, read-backs
    filled --> planned: undo_page
    verified --> planned: undo_page
    verified --> closed: close_run next_page or done
    planned --> closed: close_run abandoned, or next_page or done in fill_sheet mode
    filled --> closed: close_run abandoned
    closed --> [*]
```

Text alternative:
- `plan_fill` creates a page in `planned`.
- Browser mode: phase `filled` (original values, sent before typing) moves `planned` to `filled`; phase `verified` (read-backs) moves `filled` to `verified`.
- `undo_page` from `filled` or `verified` returns the originals, discards them and moves back to `planned`.
- `close_run` with `next_page` or `done` closes a `verified` page; in fill-sheet mode it closes a `planned` page.
- `close_run` with `abandoned` closes the page and the run from any open state.
- Every other call fails with `RUN_STATE_INVALID` (BR-RUN-1).

Typical browser page:
1. `plan_fill` (planned) - Claude resolves `ask_claude`, uploads and answers.
2. Claude reads current values; `record_fill_result` phase `filled` (filled).
3. Claude types the batch and reads every value back; `record_fill_result` phase `verified` returns the review list (verified).
4. Optional `undo_page` (planned) and a new fill, or `close_run` `next_page` / `done`.

Typical fill-sheet page: `plan_fill` with `mode: "fill_sheet"` (planned), Claude shows the fill sheet, the student types the values, `close_run` `next_page` / `done`. The run log records labels, actions and timings; undo and read-back are reported as unavailable (BR-RUN-6).

### 5.1 Run Ownership with Two Sessions (BR-RUN-9 to BR-RUN-14)

Each open Claude Code session starts its own server process, and all of them share one database file (BR-DB-6). A run belongs to the server instance that created it, because only that process holds the run's kept originals.

```text
ownerStatus(run, self, now, processExists):
  if run.owner_instance == self.instance: return OWN
  if run.owner_pid == self.pid: return ENDED          (this process reused a dead owner's PID)
  if not processExists(run.owner_pid): return ENDED
  if now - run.last_activity_at > 24 hours: return INACTIVE
  return LIVE_OTHER

startupCleanup(now):                                 (BR-RUN-9)
  begin transaction
  for each open run:
    s = ownerStatus(run, self, now, processExists)
    if s is ENDED: close the run and its open page as abandoned, close_reason "session_ended"
    if s is INACTIVE: close the run and its open page as abandoned, close_reason "inactive"
  commit; log runs_closed with counts

guardRun(runId, now):                                (before every plan_fill with runId,
                                                      record_fill_result, undo_page, close_run)
  run = load(runId); if missing: discard kept originals for runId, NOT_FOUND     (BR-RUN-14)
  if run is closed: discard kept originals for runId, RUN_STATE_INVALID          (BR-RUN-1, BR-RUN-14)
  s = ownerStatus(run, self, now, processExists)
  if s is LIVE_OTHER: RUN_STATE_INVALID "belongs to another open Claude Code session", nothing changes
  if s is ENDED or INACTIVE: close as in startupCleanup, then RUN_STATE_INVALID "ended with its session"
  otherwise (OWN): apply the state table (BR-RUN) and set last_activity_at = now  (BR-RUN-13)
```

`processExists(pid)` asks the operating system whether a process with that PID exists; a "permission denied" answer counts as "exists". The mechanism is Node's `process.kill(pid, 0)`, which sends no signal: error `ESRCH` means the process does not exist, and any other error counts as "exists" (NFR Design Q4 A, `nfr-design-patterns.md` 1.4). `ownerStatus` is a pure function in `core/runOwner.ts` (U1): `now` and `processExists` are parameters (BR-TIME-4), so it is tested without real processes (P14). `guardRun` is called by C5 (U3).

Why both the PID and the 24-hour rule: after a crash or a reboot, the operating system can give the dead owner's PID to an unrelated program, so the PID check alone could keep a dead run open forever. The 24-hour rule closes such a run within a day, and a real fill never goes 24 hours without a tool call (CQ2 A).

Accepted limitation (checkpoint 2 review comment 2, team decision 2026-12-15): if a Claude Code session crashes and its PID is later reused by an unrelated program, `ownerStatus` cannot tell that program from the owner and returns `LIVE_OTHER`, so the dead session's run stays open for up to 24 hours after its last activity. During that time another session cannot continue, undo or close it (`RUN_STATE_INVALID`, "belongs to another open Claude Code session"); the student can start a new fill. The next server start or `guardRun` call after the 24 hours closes it as `inactive`. No data is lost or changed by the wait. Telling the programs apart (for example by process start time) needs platform-specific code and is not worth it for this edge case.

```mermaid
sequenceDiagram
    participant A as Server A in session 1
    participant D as Shared database file
    participant B as Server B in session 2
    A->>D: plan_fill creates run R owned by A
    A->>D: record_fill_result phase filled, originals kept in A memory
    B->>D: startup cleanup reads open runs
    D-->>B: R has a live owner, left open
    B->>D: undo_page on run R
    D-->>B: owner of R is A
    B-->>B: RUN_STATE_INVALID, nothing changes
    A->>D: undo_page on run R
    A-->>A: originals returned from A memory, page back to planned
    A->>D: clean shutdown closes runs owned by A
```

Text alternative:
1. Session 1's server A creates run R and records the page's original values before typing; the originals stay in A's memory.
2. Session 2 starts server B. Its startup cleanup sees that R's owner A is still running and active, so R stays open.
3. In session 2, Claude calls `undo_page` on R. B is not the owner, so the call fails with `RUN_STATE_INVALID` and the message "This run belongs to another open Claude Code session; continue it there." Nothing changes.
4. In session 1, `undo_page` on R works: A returns the originals and the page goes back to `planned`.
5. When session 1 ends cleanly, A closes its own open runs as `session_ended`; B's runs are not touched.

## 6. Migrations

```text
loop:
  begin immediate transaction                    (waits for the write lock, NFR Design Q1 A)
    v = PRAGMA user_version                      (read inside the lock, so two starting servers never both migrate)
    if v > latest: rollback, log, exit           (BR-MIG-4)
    if v == latest: commit, stop
    run migration v+1
    PRAGMA user_version = v+1
  commit, or rollback + log + exit on error      (BR-MIG-2, BR-MIG-3)
```

Migration 1 (U1) creates all 15 tables and their indexes (`domain-entities.md` section 5). Later units append migrations 2, 3, … in reviewed pull requests. Migration 2 (U2 Code Generation change request 1) creates `immigration_facts` and deletes `sensitive_answers` rows of the removed categories `sponsorship` and `work_authorization`.

## 7. Delete All My Data

1. The tool receives `{ confirm: true }` (otherwise `CONFIRMATION_REQUIRED`, BR-TOOL-6).
2. One transaction deletes every row, child tables first (`run_fields`, `run_pages`, `runs`, `rankings`, `status_changes`, `pending_updates`, `applications`, `jobs`, `processed_messages`, `rules`, `answers`, `sensitive_answers`, `documents`, `profile_records`, `questionnaire`), counting rows per table. On any error, roll back: nothing is deleted.
3. Clear the kept originals in memory.
4. Run `VACUUM`. If it fails, the rows are still gone; log `vacuum_failed` and return `DELETE_INCOMPLETE` (BR-DEL-6).
5. Run `PRAGMA wal_checkpoint(TRUNCATE)` and confirm the `-wal` file is 0 bytes or absent. If the checkpoint is busy or the file is not empty (another session holds a read open), log `wal_checkpoint_incomplete` and return `DELETE_INCOMPLETE`: the student closes other sessions and asks again (BR-DEL-6; U1 change request, WAL privacy fix, 2026-12-16).
6. Return the counts per table. The log file and schema stay (BR-DEL-4). Old physical disk blocks are outside the plugin's control (BR-DEL-7).

The conversational confirmation with the student is U2's skill flow (US-8.1); U1 provides the guarded tool and `deleteAll`.

## 8. Testable Properties (PBT-01, for Code Generation)

| # | Property | Kind | Rules |
| --- | --- | --- | --- |
| P1 | For every shared type, a generated valid value survives `schema.parse(JSON.parse(JSON.stringify(x)))` unchanged | Round-trip (PBT-02) | BR-VAL |
| P2 | For every table, writing a generated entity through the repository and reading it back (in-memory SQLite) gives the same entity | Round-trip (PBT-02) | BR-DB, BR-VAL-6 |
| P3 | A new ID of each kind matches its own regex and no other kind's regex | Invariant (PBT-03) | BR-ID |
| P4 | Values outside any bound (generated just over each limit) are rejected, and the error message never contains the submitted value | Invariant (PBT-03) | BR-VAL-1, BR-VAL-3 |
| P5 | `normalizeLabel` is idempotent; adding case changes, extra spaces, punctuation or a trailing `*` to a label or a section heading, or a trailing number to a heading, does not change the label key | Invariant (PBT-03), idempotency (advisory PBT-04) | BR-LBL-1 to BR-LBL-3 |
| P6 | Within one resolved section, every synonym of a key gives the same control fingerprint; changing the field type gives a different one; the output always matches `^cf_[0-9a-f]{16}$` | Invariant (PBT-03) | BR-FP-1 to BR-FP-4 |
| P7 | Shuffling fields, or adding a query string or fragment, does not change the page fingerprint | Invariant (PBT-03) | BR-FP-5, BR-FP-6 |
| P8 | For random sequences of run calls, the page is always in a state allowed by BR-RUN; `undo_page` returns exactly the originals last sent; a `fill_sheet` run never reaches `filled` | Invariant (PBT-03), model-based (advisory PBT-06) | BR-RUN |
| P9 | For every `Result`, the envelope has `isError` exactly when `ok` is false, and the text equals the structured content | Invariant (PBT-03) | BR-MCP |
| P10 | For any metadata object, a written log line contains only allowlisted keys and never a planted marker value | Invariant (PBT-03) | BR-LOG-1, BR-LOG-2 |
| P11 | After inserting generated rows into every table, `deleteAll` leaves every table empty and reports exactly the inserted counts | Invariant (PBT-03) | BR-DEL |
| P12 | For any label in the synonym table and any two different resolved sections, `matchProfileKey` never returns the same key for both; any returned key's section equals the resolved section; the control fingerprints of the two fields differ | Invariant (PBT-03) | BR-LBL-4, BR-LBL-8, BR-FP-4 |
| P13 | For any shared or "section needed" label with a generated unclear section (missing, empty or an unknown heading), `matchProfileKey` returns `null` | Invariant (PBT-03) | BR-LBL-4 |
| P14 | For generated runs, servers, times and process-existence answers, `ownerStatus` returns `OWN` exactly when the instance IDs are equal; startup cleanup never closes a run whose status is `OWN` or `LIVE_OTHER`; it always closes a run whose owner PID does not exist or equals the checking server's PID with a different instance, and every run with more than 24 hours since its last activity that is not `OWN`; the close reason is `session_ended` for an ended owner and `inactive` otherwise | Invariant (PBT-03) | BR-RUN-9, BR-RUN-10 |

Generators come from `server/test/arbitraries.ts` (BR-PBT-1), with shrinking on and a printed seed (BR-PBT-3). Example-based tests still cover fixed cases such as "School" versus "University" and the generic `INTERNAL_ERROR` message (advisory PBT-10).

### 8.1 Two-Process Test (NFR Q4 D)

An integration test starts real server processes over stdio on one temporary database file (not `:memory:`). It runs on every CI job.

U1 part (built with U1; runs are seeded through the repository, because C5 is built in U3):
1. Seed an open run owned by live process A; start server B: the run stays open. Seed a run owned by a PID that does not exist and one whose `last_activity_at` is 25 hours old with a live owner; after B starts, they are closed as `session_ended` and `inactive`.
2. A and B write at the same time (for example 200 inserts each): every call either succeeds or fails closed with `INTERNAL_ERROR`; nothing is partly written and `PRAGMA integrity_check` passes (BR-DB-6).
3. Close B's standard input: B closes only its own open runs as `session_ended` and exits with code 0 (BR-RUN-12). Kill A hard: the next server start closes A's runs as `session_ended`.

How the U1 part is built (Code Generation step 14, 2026-12-15): in U1 the only tool that writes is `delete_my_data`, and a server's instance ID is random and never written out, so a test cannot seed runs that a running server owns. Item 2 therefore has A and B each call `delete_my_data` 200 times while the test process, as a third writer, inserts 200 groups (one run with 5 pages each, one transaction per group); afterwards every remaining run has all 5 pages and `PRAGMA integrity_check` returns `ok`. Item 3 checks that B's shutdown leaves every run of another owner open, logs `server_stopped` and exits with code 0 within 3 seconds; that a server closes its own runs is tested in `lifecycle.test.ts` (`createShutdown`) until U3's part creates runs through `plan_fill` and checks it end to end.

U3 part (added when C5 is built, through the real tools):
4. A plans a page and sends phase `filled`; B calls `record_fill_result`, `undo_page`, `close_run` and `plan_fill` with A's `runId`: each fails with `RUN_STATE_INVALID` and the run is unchanged (BR-RUN-11).
5. A calls `undo_page`: it returns exactly A's originals (BR-RUN-4).

## 9. Chrome plus MCP Spike (first step of Code Generation)

1. Build a hello-world plugin with one MCP tool (for example `echo`) and the same `.mcp.json` pattern as the real plugin.
2. Start `claude --plugin-dir <spike folder> --chrome` on Windows and on macOS.
3. In one session, ask Claude to read a local fixture page with Claude in Chrome and then call the MCP tool with what it read.
4. Record: tools visible together (yes or no), both used in one turn (yes or no), any permission prompts or limits, Claude Code and Chrome extension versions.
5. Decide: works, works with limits, or fails; write `spike-result.md` and update `aidlc-state.md` (BR-SPIKE-2). If it fails, U3's fill skill defaults to `fill_sheet` mode (BR-SPIKE-3).

## 10. Traceability

| Decision | Where it is applied |
| --- | --- |
| Q1 A, CQ1-CQ3 (roles, sequential order, README) | `unit-of-work.md`, `unit-of-work-dependency.md`, `README.md`, `aidlc-state.md` |
| Q2 B | BR-ID, `domain-entities.md` 1.1 |
| Q3 A | BR-ERR-4, BR-ERR-5, BR-TOOL-1 |
| Q4 A | BR-TIME |
| Q5 A, CQ8 A, CQ9 A | BR-LBL, BR-FP-1 to BR-FP-4, `domain-entities.md` section 6 |
| Change request 2026-12-15 (shared labels resolved by section) | BR-LBL-3 to BR-LBL-8, BR-FP-4, BR-FP-8, `domain-entities.md` 6.1 and 6.2, P12, P13 |
| Q6 A | BR-FP-5 to BR-FP-9 |
| Q7 A | BR-MCP |
| Q8 C, CQ4-CQ7 | BR-RUN, BR-MEM, section 5; stories US-7.2 and US-9.4 (new acceptance criteria) |
| Change request 2026-12-15 (run ownership for two sessions; NFR Q4 D, NFR CQ2-CQ4 A, NFR CQ7 A) | BR-RUN-9 to BR-RUN-14, BR-MEM-1, BR-MEM-2, BR-DB-6, BR-DEL-3, section 1 step 3 and 5, section 1.1, section 3, section 5.1, P14, section 8.1, `domain-entities.md` 1.1, 3.1, 4 and 5 (`runs` owner columns) |
| Q9 A, Q10 A | BR-VAL |
| Q11 A | BR-DB-1, BR-DB-2 |
| Q12 A | BR-MIG |
| Q13 A | BR-DEL |
| Q14 A | BR-LOG-4 |
| Q15 A | BR-PBT |
| Q16 A | BR-SPIKE, section 9 |
| U1 NFR Design 2026-12-15 (plan Q1 A, Q2 A, Q4 A, Q5 B, Q9 A, Q10 A) | Section 1 steps 2, 7 and the exception after step 9, section 1.1 triggers, section 3 (startup cleanup row), section 5.1 (`processExists`), section 6 |
