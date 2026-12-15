# U1 Foundation and Contracts - NFR Design Plan

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design
**Inputs**: `construction/u1-foundation-and-contracts/nfr-requirements/` (approved 2026-12-15), the approved U1 functional design (including the run-ownership change request), `requirements.md` version 2.2, `tech-env.md`, `unit-of-work.md`
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)
**Outputs (step 3 and 4)**: `construction/u1-foundation-and-contracts/nfr-design/nfr-design-patterns.md` and `logical-components.md`

## Analysis of the NFR Requirements (Step 1)

Already fixed and not asked again:
- **Budgets**: 200 ms at the 95th percentile per tool call, 2 seconds to start, on one heavy season of generated data; enforced only on Ubuntu with Node 26.15.0 (U1-PERF-1 to U1-PERF-5).
- **Concurrency**: two or more server processes on one database file; WAL mode, `busy_timeout = 2000`, fail closed with `INTERNAL_ERROR` after the timeout; runs owned by instance ID; startup cleanup by dead owner or 24 hours without activity; clean shutdown closes only its own runs within 3 seconds (U1-CONC-1 to U1-CONC-3, BR-RUN-9 to BR-RUN-14, BR-DB-5, BR-DB-6).
- **Security**: no network modules, strict bounded Zod schemas, only `db.ts` imports `node:sqlite`, parameterized SQL, value-free allowlisted logs, owner-only file permissions, exact pins, `npm audit`, runtime allowlist, SBOM (U1-SEC-1 to U1-SEC-12).
- **Reliability**: fail closed everywhere, forward-only migrations, all-or-nothing delete, protocol-only standard output (U1-REL-1 to U1-REL-5).
- **Stack and CI**: libraries, versions, 6-job matrix, `checks` job and nightly run (`tech-stack-decisions.md`).

Category check (Step 3 of the stage rules):
- **Resilience patterns**: open. How write transactions take the lock, what happens when the database is busy during startup, how the owner process is detected, and how shutdown is coordinated (Questions 1-5).
- **Scalability patterns**: no question. U1-SCALE-1 fixes the design load at one student on one laptop with no horizontal scaling; every input is bounded by its schema (U1-SCALE-2) and the log by rotation (U1-SCALE-3). The only shared resource between processes, the database file, is covered under resilience.
- **Performance patterns**: open. Prepared statement reuse and how the performance test measures the 95th percentile (Questions 6 and 7).
- **Security patterns**: open. Who validates tool input given that the MCP SDK can validate too, file permissions on existing files and the WAL side files, the `JOBAPP_DB` path, and license notices in the bundle (Questions 8-11).
- **Logical components**: open. Module layout inside `server/src`, the shared log file between processes, and the language of the build and CI scripts (Questions 12-14).

Statements about library behavior below (marked "to be confirmed in Code Generation") come from the libraries' documentation and are checked against the pinned versions when the code is written; if one turns out wrong, the design document is updated first (working agreement 2).

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How should a write transaction take the database lock, given that two server processes share one file in WAL mode?

A) Every transaction that may write starts with `BEGIN IMMEDIATE`, so it waits for the write lock up front (up to the 2-second busy timeout) instead of failing later; read-only work uses plain `BEGIN` or no transaction. Migrations read `user_version` inside their `BEGIN IMMEDIATE` transaction, so two servers starting at the same moment cannot both apply migration 1.

B) Plain `BEGIN` (deferred) for all transactions; rely on the busy timeout

C) Other (please describe after [Answer]: tag below)

Recommendation: A - in WAL mode a deferred transaction that reads first and then writes can fail at once with "database is busy" when another process wrote in between, without waiting for the busy timeout; `BEGIN IMMEDIATE` makes BR-DB-6's 2-second wait actually apply, and reading `user_version` inside the lock closes the double-migration race.

[Answer]: A. Taking the write lock up front makes the 2-second wait real and stops two servers from both running migration 1.

## Question 2
What should happen when the database is still busy after the 2-second timeout?

A) No retry in the application. A tool call returns `INTERNAL_ERROR` (BR-DB-6). A migration exits the server (BR-MIG-3). Startup cleanup is different: it logs a `warn` line and the server starts anyway, because cleanup is a safety net that the next start repeats and no run of this new server exists yet. Clean shutdown logs and exits (BR-RUN-12).

B) Same as A, but startup cleanup failing also stops the server (fail closed)

C) Same as A, plus one automatic retry of a tool call's transaction before `INTERNAL_ERROR`

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the busy timeout already waits 2 seconds, a retry would double the worst case for little gain, and refusing to start because another session is busy writing would turn a harmless delay into a broken session. Skipping cleanup never closes a live run, so it cannot violate U1-CONC-2.

[Answer]: A. A retry doubles the worst case for little gain, and refusing to start because another session is busy would break a working session.

## Question 3
Should database work inside a transaction be allowed to `await`?

A) No. `node:sqlite` is synchronous, and the transaction helper accepts only a synchronous function: if the function returns a Promise, the helper rolls back and throws. A handler may do asynchronous work (for example reading a file in U2) before or after its transaction, never inside it. Because Node handles signals and the next tool call only between synchronous tasks, a shutdown or a second tool call can never land in the middle of a transaction.

B) Allow `async` functions inside transactions and guard with a lock in the wrapper

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it makes one process's transactions atomic by construction, so the wrapper needs no lock and parallel tool calls from Claude simply run one after the other.

[Answer]: A. Synchronous transactions are atomic by construction, so no extra lock is needed.

## Question 4
How should `processExists(pid)` ask the operating system whether a run's owner still exists (`business-logic-model.md` 5.1)?

A) `process.kill(pid, 0)`, which sends no signal: no error means the process exists; error `ESRCH` means it does not; `EPERM` or any other error counts as "exists" (the 24-hour rule still closes such a run). Works the same way on Windows, macOS and Linux (to be confirmed by the two-process test on all 6 CI jobs).

B) Start `tasklist` on Windows or `ps` on macOS and Linux and parse the output

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it is built into Node, needs no child process, takes microseconds, and the "when unsure, it exists" choice can only keep a run open longer, never close a live one.

[Answer]: A. Built into Node and fast, and "when unsure, it exists" can only keep a run open longer, never close a live one.

## Question 5
How should clean shutdown be coordinated (BR-RUN-12, U1-CONC-3)?

A) One shutdown routine that runs at most once, whichever trigger comes first (transport closed, `SIGINT`, `SIGTERM`). It first stops accepting tool calls, then closes this server's own runs in one `BEGIN IMMEDIATE` transaction, clears kept originals, logs and exits with code 0. A 3-second timer (which does not keep the process alive on its own) forces exit if anything hangs.

B) Same as A, and also `SIGHUP` as a trigger (sent when the terminal window running Claude Code is closed; on Windows Node raises it when the console closes). This adds `SIGHUP` to BR-RUN-12, so the functional design is updated first.

C) Other (please describe after [Answer]: tag below)

Recommendation: B - closing the terminal window is a common way students end a session; without `SIGHUP` those runs stay open until the next start (still safe, but the run history is wrong until then, which CQ4 A wanted to avoid). It is one more trigger for the same routine.

[Answer]: B. Students often just close the terminal window, and we want the run history correct right away, which was our CQ4 goal.

## Question 6
How should the repository reuse prepared statements (U1-PERF-1)?

A) Each SQL string is prepared once per connection and kept in a cache (a `Map` from SQL text to statement) inside `db.ts`; the cache is emptied when the connection closes. BR-DB-4's "statements are finalized in `finally`" is reworded to "transactions are always ended in `finally`; prepared statements live as long as the connection".

B) Prepare every statement on each call and release it in `finally` (as BR-DB-4 is written now)

C) Other (please describe after [Answer]: tag below)

Recommendation: A - SQL text is always a constant in code (BR-DB-3), so the cache is small and fixed in size, and preparing once saves work on every call. Option A changes the wording of an approved rule, so BR-DB-4 is updated as part of this stage.

[Answer]: A. Our SQL strings are constants, so a small cache is safe and saves work on every call.

## Question 7
How should the performance test compute the 95th percentile per tool (U1-TEST-6)?

A) Start the built server as a child process on the U1-PERF-3 data; per tool, send 3 warm-up calls, then 40 measured calls with valid sample inputs; read `durationMs` from the server's log lines; take the 95th percentile by nearest rank (the 38th of 40 sorted values). Startup time is measured from process start to the `initialize` answer, best of 3 starts.

B) Call the handlers in the same process (no MCP, no child process) and time them with `performance.now()`

C) Other (please describe after [Answer]: tag below)

Recommendation: A - U1-PERF-1 is defined on `durationMs` in the log, so the test reads exactly that number; 40 calls make the nearest-rank 95th percentile meaningful while keeping all 29 tools under about a minute; warm-up calls keep one-time costs (first prepare, JIT) out of the result.

[Answer]: C. Same method as A, but a stub that returns NOT_IMPLEMENTED answers instantly, so timing 29 stubs in U1 would pass for the wrong reason. Each tool joins the performance test when its unit replaces the stub, and Build and Test requires all 29 tools to meet the budget with real handlers.

Note: first written as "D"; recorded as C (Other) with the same description per Clarification Question 1 (answer A, 2026-12-15). Clarification Questions 3 and 4 (answers A) add: U1 times server start and `delete_my_data`, reseeding the data before each measured call; tools join the test automatically from `tools/registry.ts`.

## Question 8
The MCP SDK's high-level `registerTool` can validate tool input with the Zod schema before our wrapper runs, and its error text is not under our control (it may echo a submitted value, which BR-VAL-3 forbids; to be confirmed in Code Generation). Who should validate?

A) Our wrapper only. Register tools so the SDK does not validate or format input errors (the SDK's lower-level request handlers for `tools/list` and `tools/call`, or the high-level API if it can be configured to pass input through unchanged). The wrapper runs the strict Zod schema and formats `INVALID_INPUT` as in BR-VAL-3. The JSON Schema shown to Claude in `tools/list` is generated from the same Zod schema (by the SDK's own converter if it exposes one; otherwise a small converter for the Zod features we use, covered by a property test). Code Generation records which path is used.

B) Let the SDK validate with the high-level API and add a test that its error messages never contain a submitted value

C) Other (please describe after [Answer]: tag below)

Recommendation: A - BR-VAL-2 and BR-VAL-3 make the wrapper the single gate, and one code path for input errors is easier to test (P4) than proving a library's messages stay value-free across versions.

[Answer]: A. One validation gate we control is the only way to guarantee error messages never echo a student's value.

## Question 9
What should the server do with file permissions when the data folder, database or log already exist (BR-DB-2, U1-SEC-6)?

A) On macOS and Linux, at every start: create the folder with `0700` if missing; create the database file with `0600` before SQLite opens it, so SQLite gives its `-wal` and `-shm` side files the same mode; if the folder or any of these files already exists with wider permissions, tighten them (`chmod`) and log a `warn` line with the event only. On Windows, no change (BR-DB-2).

B) Same as A, but refuse to start if permissions are wider than owner-only

C) Set permissions only when creating; never touch existing files

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the WAL side files hold recent personal data too, so they need the same protection; tightening instead of refusing keeps a teammate's demo working after, for example, a copy that reset permissions.

[Answer]: A. The WAL side files hold personal data too, and tightening instead of refusing keeps a teammate's demo working.

## Question 10
Which values of `JOBAPP_DB` should the server accept (BR-DB-1)?

A) Only an absolute path to a file whose name ends in `.db`; anything else (relative path, `:memory:`, a `file:` URI, a folder) fails at start with one plain sentence naming the fix. Tests open `:memory:` through a function parameter, never through `JOBAPP_DB`.

B) Any non-empty value, as BR-DB-1 says now

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a relative path would put personal data in whatever folder Claude Code was started from, and `:memory:` in production would silently lose every application; failing at start with a clear message is the fail-closed choice. Option A adds a sentence to BR-DB-1.

[Answer]: A. A relative path or :memory: in production would put data in the wrong place or lose it silently.

## Question 11
The bundle includes code from `@modelcontextprotocol/sdk` and `zod`, both under the MIT license, which asks that the license notice stays with copies. How should `server/dist/index.js` keep those notices while staying deterministic (U1-MAINT-4)?

A) esbuild `legalComments: "eof"`: the license comments are collected at the end of the bundle, in a fixed order, with no timestamps. `tech-stack-decisions.md` section 3 is reworded from "no legal-comment banners" to "license comments at the end of the file".

B) `legalComments: "none"` and a committed `server/dist/THIRD-PARTY-NOTICES.txt` written by the build script

C) `legalComments: "none"` and no notices

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it keeps the notices inside the one file teammates install, is still byte-for-byte reproducible, and needs no extra script.

[Answer]: A. It keeps the MIT notices inside the one file we ship and stays reproducible.

## Question 12
How should U1's server code be split into files? `unit-of-work.md` lists `index.ts`, `types.ts`, `core/schema.ts`, `core/fingerprint.ts`, `core/labels.ts`, `core/runOwner.ts`, `db.ts` and `log.ts`.

A) Keep those files and move the wrapper, the tool table and the lifecycle out of `index.ts`: `server/src/tools/wrapper.ts` (validate, read `now`, call, envelope, log), `server/src/tools/registry.ts` (the 29 tool names, descriptions, schemas, owning units and stub handlers), `server/src/lifecycle.ts` (startup steps, startup cleanup, shutdown, process error handlers, `processExists`). `index.ts` only calls `main()`. The coverage list in U1-TEST-1 and the file tree in `unit-of-work.md` are updated to match.

B) Keep everything that is not in `core/`, `db.ts` or `log.ts` inside `index.ts`

C) Other (please describe after [Answer]: tag below)

Recommendation: A - tests can import the wrapper and lifecycle without starting a server (importing `index.ts` has side effects), later units edit only `registry.ts` to replace stubs, and smaller files keep reviews focused for Eesha.

[Answer]: A. Smaller files can be tested without starting a server, and later units only touch registry.ts.

## Question 13
Two or more server processes write to the same `jobapp.log`. How should the logger write and rotate it (BR-LOG-3, BR-LOG-4)?

A) Each line is written with one synchronous append (open in append mode, write, close), so lines from two processes never interleave inside a line. Before each write the logger checks the file size; at 5 MB it renames the file to `jobapp.log.1` and starts a new one. If two processes rotate at the same moment, the worst case is one extra rotation; a rename that fails is ignored (BR-LOG-6). Every line also writes to standard error.

B) Each process keeps its own log file (`jobapp-<pid>.log`), rotated separately

C) A buffered asynchronous write stream per process, flushed on shutdown

D) Other (please describe after [Answer]: tag below)

Recommendation: A - one log file keeps BR-LOG-3 and the 10 MB bound as approved; a synchronous append is simple and fast for one short line per tool call and loses nothing on a crash, while a buffered stream (C) can lose the last lines exactly when they matter.

[Answer]: A. One synchronous append per line never interleaves and loses nothing on a crash.

## Question 14
In which language should the build and CI scripts be written (`build` for esbuild, the dependency check of U1-SEC-7, U1-SEC-8 and U1-SEC-10, the bundle check)?

A) Plain JavaScript ES modules (`scripts/*.mjs`) using only Node built-ins, checked by ESLint and Prettier like the server code

B) TypeScript run through a new dev dependency such as `tsx`

C) TypeScript run with Node's type stripping (needs the `--experimental-strip-types` flag on Node 22.13.0, which prints a warning)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the build script runs on all 6 jobs, including Node 22.13.0, where TypeScript files do not run without a flag; `.mjs` adds no dependency and keeps the allowlist in `tech-stack-decisions.md` unchanged.

[Answer]: A. Plain .mjs runs on Node 22.13 without a flag or a new dependency.

## NFR Design Checklist

- [x] 1. Analyze the approved U1 NFR requirements and tech stack decisions; evaluate the five question categories (resilience, scalability, performance, security, logical components)
- [x] 2. Collect answers; check for vague answers and contradictions; create a clarification file if any are found (14 answers 2026-12-15; 4 clarification questions about Q7 answered 2026-12-15: Q7 recorded as C, approved-document changes made in step 5 and listed in the completion message, U1 times start and `delete_my_data` with reseeding, tools join the performance test from the registry)
- [x] 3. Generate `nfr-design-patterns.md`: resilience patterns (transaction and lock pattern, busy handling, owner detection, startup and shutdown sequence), performance patterns (statement cache, indexes, measurement), security patterns (single validation gate, file permissions, path checks, value-free logging, lint-enforced bans), testability patterns (injected `now` and `processExists`, child-process harness, seeds), and the build and CI patterns, each traced to the U1 NFR IDs
- [x] 4. Generate `logical-components.md`: every U1 module and script with its responsibility, public functions, dependencies and the NFR IDs it satisfies; the CI workflows and test harnesses as components; a component diagram with a text alternative
- [x] 5. Update the documents that the answers change (for example BR-DB-1, BR-DB-4 or BR-RUN-12 in `business-rules.md`, `tech-stack-decisions.md` section 3, the U1-TEST-1 coverage list, the `unit-of-work.md` file tree, `components.md`), and log each change
- [x] 6. Check impact on `requirements.md` and `stories.md` (working agreement 1)
- [x] 7. Write the extension compliance summary (Security Baseline, PBT Partial)
- [x] 8. Present the completion message and wait for approval (presented 2026-12-15; approved 2026-12-15 with the change list and the twelve extra choices)
