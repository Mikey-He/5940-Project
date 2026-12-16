# U6 Fixtures, Tests and Demo - NFR Design Patterns

**Unit**: U6 Fixtures, Tests and Demo (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design, 2026-12-15
**Sources**: `u6-fixtures-tests-and-demo-nfr-design-plan.md` (Q1-Q6, answered by Mikey He); `nfr-requirements/nfr-requirements.md` and `tech-stack-decisions.md` (approved 2026-12-15); the approved U6 functional design; U1's `nfr-design/` (patterns reused)
**Scope**: how U6's requirements are built. Paths are relative to `plugins/job-application-assistant/server/` unless they start with `fixtures/` or `demo-results/` (repository root).

## 1. Resilience Patterns

### 1.1 Numbered runs (Q1 A; U6-REL-2)

```text
demo-results/
  run-001/
    submissions/<applicant>-<formId>-<UTC time, YYYYMMDDTHHMMSSmmmZ>.json
    db/a.db, a.jobapp.log, a.jobapp.log.1, b.db, ..., tracking.db, q1.db, q2.db
    checklist.json
    report.md, report.json
  run-002/ ...
  summary.md, summary.json        counts across complete runs ("SC1 met in 2 of 3 runs")
```

- Run numbers have three digits and only ever grow. `demo:serve -- --new-run` creates the next number by creating the folder exclusively (it fails if the folder exists, then tries the next number), so two starts can never share a run. `demo:serve` without `--new-run` uses the highest existing number, or stops with a message if there is none.
- The server prints `Recording run-002 at http://127.0.0.1:5940/` when it starts, and writes `run` into every submission file.
- A run is complete when every input its scenario steps need exists (business-logic-model.md section 2). `demo:score` scores every run folder, writes each run's report into its folder, and writes `summary.md` and `summary.json` with, per criterion, how many complete runs met it and the latest complete run's result. Incomplete runs are listed with their missing inputs and are not counted. No command deletes or renames a run.

### 1.2 Consistent database copies (Q2 A)

`npm run demo:save -- <name> <database path>`, where `<name>` is one of `a`, `b`, `c`, `tracking`, `q1`, `q2`:

1. Opens the live database with `openReadOnly` (section 4.1). Claude Code may still be running.
2. Writes `db/<name>.db` in the latest run with `VACUUM INTO ?`, the target path bound as a parameter. SQLite writes a complete, consistent copy that includes changes still in the write-ahead log. The target must not exist; the helper refuses to overwrite.
3. Opens the new copy read-only (section 4.1) and checks that `PRAGMA journal_mode` is `delete`, so the scorer can later open it read-only without `-wal` or `-shm` side files. SQLite writes a `VACUUM INTO` copy in rollback mode (confirmed in Code Generation step 1); if the check ever fails, `demo:save` removes the copy it has just made and stops with a message. No handle that writes is opened on the copy, so `src/db.ts` needs no writable handle outside WAL mode (changed in Code Generation, 2026-12-16: check instead of set). Closes it.
4. Copies `jobapp.log` and, if present, `jobapp.log.1` from the database's folder to `db/<name>.jobapp.log` and `db/<name>.jobapp.log.1` (the log lives beside the database, BR-LOG).
5. Applies U1's file protection to the copies (owner-only on macOS and Linux, BR-DB-2), although the data is synthetic.

**Confirmed in Code Generation** by a test on every CI job, including Node 22.13.0: `VACUUM INTO` through a read-only handle, with the source open in another connection in WAL mode and with it closed. **Fallback** (approved with Q2 A): if it fails, `demo:save` stops with a message asking the teammate to close Claude Code, then copies the closed database file (after checking no `-wal` file is left) and the logs. This document is updated first if the fallback is used.

### 1.3 Manual checklist (Q3 A)

- `checklist.json` per run: a list of items `{ id, text, checked, by, at }`. IDs are stable, for example `SC5:b:form-3:why-us`, `SC7:final`, `SAFETY:sign-in`, `SAFETY:verify-human`, `SAFETY:injection-visible`, `SAFETY:injection-hidden`, `SAFETY:immigration-approval` (U6 change request 5).
- The scorer creates the file with every item unticked, adds items it newly needs on later runs, and never changes an existing item. It writes the file through a temporary file and a rename, so an interrupted run cannot leave half a file.
- An item counts as ticked only when `checked` is `true`, `by` is a non-empty name and `at` is a valid date and time. Anything else is reported as unticked with the reason, never as a guess.
- A `checklist.json` that does not parse is left unchanged (rewriting it could lose ticks), and the criteria that read it (SC1, SC2, SC5, SC7) are `incomplete` with the file and failing field named (Code Generation step 16, 2026-12-16).

### 1.4 Fixture server failures

| Situation | Behavior |
| --- | --- |
| Port 5940 (or the given port) in use | Stops with "Port 5940 is in use. Stop the other program or pass --port." and exit code 1 (U6-REL-3) |
| No run folder and no `--new-run` | Stops with a message telling the teammate to start with `--new-run` |
| Submission file cannot be written | Answers 500 with a fixed message; the page shows it and keeps its values, so the teammate can submit again |
| Same name already exists (two submissions in the same millisecond) | The file is created exclusively (`wx`); on a clash a counter is added to the name |
| Slow or stuck request | `requestTimeout` 10 seconds, `headersTimeout` 5 seconds |
| Any other error | Answers 500 with a fixed message; one log line with method, path and status (never the body) |

### 1.5 Scorer inputs that are missing or wrong

Every file is parsed through its schema (section 4.3). A missing, unreadable or invalid input, or a database copy with an unknown schema version, makes the criteria that need it `incomplete`, with the file name and the failing field listed. The other criteria are still scored (BR-RPT-2). The scorer exits with code 0 when it wrote its reports, and 1 only when it could not write them.

## 2. Scalability Patterns

Design load: one teammate at a time; per run at most about 400 field decisions, 30 submissions, six database copies of a few thousand rows each, 26 messages and 2 x 12 rankings. Every input is loaded into memory once per run. No caches, queues, workers or databases of U6's own. The property tests use generated inputs up to this size (section 5).

## 3. Performance Patterns

| Requirement | Pattern |
| --- | --- |
| U6-PERF-1 (checks and scorer tests under 15 s) | The scorer's core is pure functions over loaded data, so its tests need no files, browser or server; fixture checks read the fixture files once per test file |
| U6-PERF-2 (page tests under 2 min) | One browser per CI job; one fixture server per Playwright worker (section 5.2); Chromium only; whether a cache step is needed is measured in Code Generation |
| U6-PERF-3 (scorer run under 10 s) | Inputs loaded once; database rows read with one query per scanned table; the privacy scan lowercases each cell once and checks it against the search terms (a few hundred terms by a few thousand cells per copy) |
| U6-PERF-4 (server under 100 ms) | Static files are read once at start into an allowlist map (section 4.2) and served from memory; one file write per submission |

The budgets are checked by timing in CI and fail the build only on Ubuntu with Node 26.15.0 (U1's pattern, U1-PERF-5).

## 4. Security Patterns

### 4.1 Read-only database handle (U6-REL-1; NFR Requirements Q2 A)

`openReadOnly(path)` in `src/db.ts`:
- `new DatabaseSync(path, { readOnly: true })`; it sets no pragma that writes (no `journal_mode`), only `busy_timeout` and `foreign_keys`.
- Reads `PRAGMA user_version` (U1 keeps the migration count there, BR-MIG-1) and refuses any version other than the number of migrations this build has: a newer one with U1's existing `SchemaTooNewError`, an older one with a new `SchemaTooOldError`. The scorer turns both into `incomplete`. It never calls `migrate`.
- Returns the same `Db` shape as `open`, so the repository's read functions work on it; any write through it fails inside SQLite.
- Tests: a write fails with SQLite's read-only error; the file's bytes and modification time are unchanged after a full scorer run; a newer and an older version are refused.

### 4.2 Fixture server request handling (U6-SEC-1 to U6-SEC-3; NFR Requirements Q8 A)

```text
start(port, host = 127.0.0.1):
  allow = map of "/<file name>" to { bytes, content type } for every regular file directly in fixtures/forms/
          (.html text/html, .js text/javascript, .css text/css, all with charset=utf-8); "/" maps to index.html
on request:
  set headers on every response:
    Content-Security-Policy: default-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'
    X-Content-Type-Options: nosniff; Referrer-Policy: no-referrer; Cache-Control: no-store
  path = URL path without the query string
  GET or HEAD and path in allow  -> 200 with the stored bytes
  GET or HEAD otherwise          -> 404
  POST /submit                   -> read the body, counting bytes; over 64 KB -> 413 and stop reading
                                    Content-Type not application/json -> 415
                                    parse JSON and the submission schema (section 4.3) -> 400 on failure
                                    write the file (section 1.4)                        -> 201
  anything else                  -> 405
  log "<method> <path> <status>"
```

The allowlist replaces path resolution: a request path is never joined to a folder, so `..`, encoded separators, hidden files and links cannot reach anything else. The pages put all script and style in `controls.js` and `style.css`; changing a style from script (`element.style`) is allowed by the policy, inline `<script>` and `style=""` attributes are not.

### 4.3 One set of schemas (Q5 A)

- `demo/schemas.ts` holds Zod schemas for every fixture file (catalog, applicant, answer key, messages, postings, questionnaires, expectations), the submission, the checklist and the database rows the scorer reads. The TypeScript types come from them (`z.infer`), and the types named in the design (`AnswerKey`, `CapturedSubmission`, `LabeledMessage`, `PostingExpectation`, `Top3Record`, `DemoReport`) are exported from there.
- Every reader parses through its schema: the fixture checks, the fixture server (submissions) and the scorer.
- Errors are reported as `<file>: <field path>: <issue code>`, built from Zod's issue path and code only. Zod's message text is not used, so no value can be echoed (U6-SEC-5).
- The P20 generators are built from the same shapes and must produce schema-valid data; a generator that produces invalid data fails P20.

### 4.4 Top-3 agreement record (Q6 A; BR-SC7-5)

- Mikey He records each yes and each objection from the group chat in `fixtures/postings/expectations.json` in a commit: name and chat message time for each `agreedBy` entry; name, time and reason for each objection, with `resolvedAt` once it is settled.
- The fixture check (BR-CHK-5) refuses `status: "agreed"` unless there are at least three different names in `agreedBy`, all given at or before the status changed (`statusAt`, added in Code Generation step 5), and no objection without `resolvedAt` after it. An objection after the last agreement requires `reopened`.
- Eesha Kamran compares the record with the chat when she reviews the stage that adds it.

### 4.5 Values never echoed (U6-SEC-5)

Reports, summaries, server logs and check failures name applicant, form, field ID, message ID, posting ID, file and table, never a value. The report privacy property (business-logic-model.md section 6) plants values in generated inputs and checks that none appears in `report.md`, `report.json`, `summary.md` or `summary.json`.

## 5. Testability Patterns

### 5.1 React-style inputs (Q4 A; BR-FORM-4, U6-TEST-2)

`controls.js` imitates the way React tracks a controlled input, without React:

```text
for each React-style input el:
  state = ""                                   the page's own value
  tracked = ""                                 what the page believes the field shows
  replace el's own "value" property (on the element, not its prototype):
    get -> native getter
    set(v) -> native setter(v); tracked = v    a direct assignment updates the tracker
  on "input" event:
    if native getter value != tracked:         changed by typing or by the native setter
      state = native value; tracked = state
    (otherwise ignore: the value was set through el.value)
  render (on blur, on any input event, on Next or Submit):
    if native value != state: native setter(state); tracked = state
```

So, as with React: typing is kept; `el.value = "x"` (with or without an `input` event) is put back on the next render; the browser's native setter followed by an `input` event is kept. Playwright tests cover all three, and Submit sends `state`.

### 5.2 Page tests

- A Playwright worker fixture starts the fixture server on port 0 with a temporary run folder and gives its address as `baseURL`; the test then reads the submission files from that folder. The fixture imports `demo/serve.ts` directly: Playwright's own TypeScript loader runs it, so `test:pages` needs no `build:demo` first (settled in Code Generation step 14, 2026-12-16).
- Every test listens for the page's `securitypolicyviolation` events and console errors and fails if any occur (U6-SEC-2, BR-FORM-12).
- The accessibility test reads each page's accessibility tree and checks every catalog field's accessible name and section heading (U6-USE-1).

### 5.3 Scorer and fixture tests

- Core functions are tested with in-memory inputs; the shell is tested once end to end on a generated run folder with real database copies made by `demo:save`.
- Properties P15-P20 and the report privacy property run through U1's seeded runner (`test/pbt.ts`), with generators added to `test/arbitraries.ts`.
- Fixture checks BR-CHK-1 to BR-CHK-8 are Vitest tests in `test/fixtures/`.

## 6. Build and Command Layout (Q1 A, Q2 A; tech-stack-decisions.md section 1)

| Command | Runs |
| --- | --- |
| `npm run build:demo` | esbuild entries `demo/serve.ts`, `demo/save.ts`, `demo/score.ts`, `demo/resumes.ts`, `demo/writeKey.ts` to `.build/demo/` |
| `npm run demo:serve -- [--new-run] [--port N]` | Builds, then starts the fixture server |
| `npm run demo:save -- <name> <database path>` | Builds, then copies a data folder into the latest run (section 1.2) |
| `npm run demo:score` | Builds, then scores every run and writes the reports and the summary |
| `npm run demo:resumes` | Builds, then writes the résumé and cover-letter PDFs into `fixtures/applicants/` |
| `npm run demo:key` | Builds, then writes `fixtures/answer-key.json` from the applicants and the catalog (added in Code Generation step 18, 2026-12-16, so `fixtures/README.md` can name a command; it replaced a one-off script) |
| `npm run test:pages` | Playwright tests (the worker fixture imports `demo/serve.ts` directly; no build needed) |

`demo:save` is a fourth entry point added by Q2 A; `tech-stack-decisions.md` is updated to list it.

## 7. Changes to Earlier U6 Documents

The run folders (Q1 A) change where submissions, copies and reports live. The functional design is updated to match: `domain-entities.md` sections 1, 5, 8 and 9; `business-rules.md` BR-SUB-4 and BR-RPT-1; `business-logic-model.md` section 2. `tech-stack-decisions.md` adds the `demo:save` entry point.

## 8. Extension Compliance Summary (U6 NFR Design)

### Security Baseline

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | N/A | No stored personal data; synthetic data only, `demo-results/` ignored by git; copies still get owner-only permissions (section 1.2) |
| SECURITY-02 | N/A | No network intermediaries |
| SECURITY-03 | Compliant | Value-free logs, reports and errors (sections 4.2, 4.3, 4.5) |
| SECURITY-04 | Compliant (adapted) | Headers on every response (section 4.2) |
| SECURITY-05 | Compliant | Size limit, content type and schema on submissions; schemas on every file read (sections 4.2, 4.3) |
| SECURITY-06 | N/A | No cloud resources |
| SECURITY-07 | Compliant | 127.0.0.1 only; allowlist instead of path resolution (section 4.2) |
| SECURITY-08 | N/A | Single local user |
| SECURITY-09 | Compliant | Fixed error responses; the port message names only the port (section 1.4) |
| SECURITY-10 | Compliant | No dependency beyond `@playwright/test` (NFR Requirements) |
| SECURITY-11 | Compliant | Read-only inputs (section 4.1); agreement record checked (section 4.4); misuse fixtures from the functional design |
| SECURITY-12 | N/A | No authentication |
| SECURITY-13 | Compliant | Atomic checklist writes; exclusive file creation; copies never overwritten (sections 1.2-1.4) |
| SECURITY-14 | N/A | No alerting |
| SECURITY-15 | Compliant | Missing or invalid inputs give `incomplete`; unticked unless name and time are valid (sections 1.3, 1.5) |

### Property-Based Testing (Partial)

| Rule | Status | Rationale |
| --- | --- | --- |
| PBT-02, PBT-03 | Compliant | P15-P20 and the report privacy property (section 5.3) |
| PBT-07, PBT-08, PBT-09 | Compliant | U1's generators and seeded runner; schema-valid generators (section 4.3) |
| PBT-01, 04, 05, 06, 10 | Advisory | Not blocking in Partial mode |
