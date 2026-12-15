# U1 Foundation and Contracts - Logical Components

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design
**Sources**: NFR Design plan Q12 A (module layout), Q13 A (log), Q14 A (scripts), CQ4 A (registry-driven performance test); `nfr-design-patterns.md`; `component-methods.md` (C4, C14, C15, run ownership).
**Paths**: relative to the plugin folder `plugins/job-application-assistant/` unless they start with `.github/` or `.gitattributes` (repository root). There are no queues, caches, circuit breakers or cloud services: the product is one local stdio process per Claude Code session sharing one SQLite file. The only cache is the statement cache inside `db.ts`.

## 1. Component Diagram

```mermaid
flowchart TB
    CC[Claude Code over stdio]
    IDX[src/index.ts]
    LIFE[src/lifecycle.ts]
    WRAP[src/tools/wrapper.ts]
    REG[src/tools/registry.ts]
    OWN[src/core/runOwner.ts]
    SCH[src/core/schema.ts and src/types.ts]
    LBL[src/core/labels.ts]
    FP[src/core/fingerprint.ts]
    DB[src/db.ts]
    LOG[src/log.ts]
    FILE[(Database file shared by all sessions)]
    LOGF[(jobapp.log shared by all sessions)]
    CC --> IDX
    IDX --> LIFE
    LIFE --> DB
    LIFE --> LOG
    LIFE --> OWN
    LIFE --> LBL
    LIFE --> WRAP
    WRAP --> REG
    WRAP --> SCH
    WRAP --> LOG
    REG --> SCH
    REG --> DB
    FP --> LBL
    DB --> SCH
    DB --> FILE
    LOG --> LOGF
```

Text alternative:
- Claude Code starts `index.ts`, which only calls `main()` in `lifecycle.ts`.
- `lifecycle.ts` runs startup and shutdown: it uses `db.ts` (open, migrate, cleanup, close own runs), `log.ts`, `core/runOwner.ts` (owner status), `core/labels.ts` (table check), and builds the MCP tool list through `tools/wrapper.ts`.
- `tools/wrapper.ts` validates input with the schemas from `core/schema.ts`, calls the handler from `tools/registry.ts`, builds the result envelope and logs through `log.ts`.
- `tools/registry.ts` lists all 29 tools; its real handlers (in U1 only `delete_my_data`) call `db.ts`.
- `core/fingerprint.ts` uses `core/labels.ts`; `db.ts` validates stored rows with `core/schema.ts`.
- `db.ts` is the only module that touches the database file; `log.ts` is the only module that writes `jobapp.log`. Every open session runs its own copy of these components against the same two files.

## 2. Server Modules (`server/src`)

| Module | Responsibility | Public functions (outline) | Depends on | NFRs and rules |
| --- | --- | --- | --- | --- |
| `index.ts` | Entry point of the bundle; no logic | calls `main()` | `lifecycle.ts` | U1-AVAIL-1 |
| `lifecycle.ts` (new, Q12 A) | Startup steps 1-9, startup cleanup, shutdown coordinator with its run-once guard and 3-second timer, process error handlers, `processExists`, `JOBAPP_DB` check, file permission setup | `main(): Promise<void>`; `checkDbPath(value: string \| undefined): Result<string>`; `prepareFiles(dbPath): void`; `startupCleanup(db, self, now, processExists): Counts`; `shutdown(trigger): void`; `processExists(pid: number): boolean` | `db.ts`, `log.ts`, `core/runOwner.ts`, `core/labels.ts`, `tools/wrapper.ts`, SDK stdio transport | U1-PERF-2, U1-AVAIL-1, U1-CONC-2, U1-CONC-3, U1-SEC-6, U1-REL-5, U1-USE-2; BR-DB-1, BR-DB-2, BR-RUN-9, BR-RUN-12, BR-TOOL-4 |
| `tools/wrapper.ts` (new, Q12 A) | The single validation gate and the pipeline of BR-TOOL-2: strict schema and ID kind check, `INVALID_INPUT` built from issue paths, one clock read, handler call, envelope (`structuredContent`, JSON text, `isError`), `INTERNAL_ERROR` on any exception, one log line with `durationMs`; registers `tools/list` and `tools/call` with the SDK without SDK-side validation; refuses calls after shutdown starts | `registerAll(server, registry, deps): void`; `callTool(entry, rawInput, deps): Promise<ToolResult>`; `stopAccepting(): void` | `core/schema.ts`, `log.ts`, `tools/registry.ts`, SDK server | U1-SEC-2, U1-SEC-12, U1-REL-1, U1-USE-1; BR-VAL, BR-MCP, BR-TOOL-2, BR-TOOL-3 |
| `tools/registry.ts` (new, Q12 A, CQ4 A) | The table of all 29 tools: name, description (BR-TOOL-5), input schema, owning unit, stub flag, one valid sample input, reseed flag for the performance test, handler. U1 fills every entry; stubs return `NOT_IMPLEMENTED` naming the unit (BR-ERR-4); `delete_my_data` is real. Later units replace a stub here and clear its flag | `toolRegistry: readonly ToolEntry[]` with `ToolEntry = { name, description, input, unit, stub, sample, reseed, handler }` | `core/schema.ts`, `db.ts` (for `delete_my_data`) | U1-TEST-6 (3.4 of the patterns), U1-MAINT-6; BR-TOOL-1, BR-TOOL-6, BR-ERR-4, BR-ERR-5 |
| `tools/jsonSchema.ts` - **not created** (Code Generation step 4, 2026-12-15: Zod 4's `z.toJSONSchema` with `target: "draft-7"` covers our schemas; `nfr-design-patterns.md` section 10 C7). `tools/wrapper.ts` calls `z.toJSONSchema` directly | - | - | `zod` | U1-SEC-2 |
| `types.ts` | Shared TypeScript types (`Result`, `ErrorCode`, fill, tracking and ranking types) | types only | none | U1-COMP-2 |
| `core/schema.ts` | Zod schemas with bounds (`domain-entities.md` section 3), ID regexes per kind | schemas and `idOf(kind)` regexes | `zod`, `types.ts` | U1-SEC-2, U1-SCALE-2 |
| `core/labels.ts` | Label normalization, section and synonym tables, table check | `normalizeLabel`, `resolveSection`, `matchProfileKey`, `labelKey`, `checkTables` | none | BR-LBL |
| `core/fingerprint.ts` | Control and page fingerprints | `controlFingerprint`, `pageFingerprint` | `core/labels.ts`, `node:crypto` | BR-FP |
| `core/runOwner.ts` | Pure owner classification | `ownerStatus(run, self, now, processExists)` | none | U1-CONC-2; BR-RUN-9, BR-RUN-10; P14 |
| `db.ts` (C14) | The only importer of `node:sqlite`: open with pragmas, statement cache, `withWrite` (`BEGIN IMMEDIATE`) and `withRead`, migrations under the lock, typed parameterized helpers, rows validated on read, `deleteAll` then `VACUUM`, run helpers for cleanup and shutdown | `open(dbPath): Db`; `migrate(db): void`; `withWrite<T>(db, fn: () => T): T`; `withRead<T>(db, fn: () => T): T`; `openRuns(db)`; `closeRuns(db, ids, reason, now): Counts`; `deleteAll(db): Record<string, number>`; `vacuum(db): boolean`; `close(db): void`; table helpers per `component-methods.md` | `node:sqlite`, `core/schema.ts` | U1-PERF-1, U1-PERF-4, U1-CONC-1, U1-SEC-3, U1-REL-1 to U1-REL-3; BR-DB, BR-MIG, BR-DEL |
| `log.ts` (C15) | Allowlist sanitizer; one synchronous append per line to the shared `jobapp.log` with mode `0600`; `openLog` tightens an existing `jobapp.log` and `jobapp.log.1` to `0600` on macOS and Linux; size check and rotation before each write; copy of every line to standard error; error records as `errorName` and `frames` only | `openLog(logPath): void`; `log(level, event, meta): void`; `errorMeta(e: unknown): { errorName, frames }` | `node:fs` | U1-SEC-5, U1-SCALE-3, U1-REL-4; BR-LOG |

The kept-originals store (BR-MEM) is built by C5 in U3 (`run.ts`); U1's shutdown and `delete_my_data` clear it through a `clearKeptOriginals()` hook that the registry passes in, which does nothing until U3 provides it.

## 3. Test Components (`server/test`)

| Component | Responsibility | NFRs |
| --- | --- | --- |
| `arbitraries.ts` | Shared fast-check generators for every shared type, section headings and shared labels (BR-PBT-1) | U1-TEST-4, PBT-07 |
| `pbt.ts` | One fast-check configuration: seed from `PBT_SEED` or random, `numRuns` from `PBT_RUNS` (100 default, 1,000 nightly), shrinking on | U1-TEST-2, U1-TEST-3, PBT-08 |
| `globalSetup.ts` | Vitest global setup: picks the seed and run count once per run, prints them from the main process on every run (Vitest hides a passing worker's console output) and hands them to `pbt.ts` (added in Code Generation step 6) | U1-TEST-2, PBT-08 |
| `helpers/spawnServer.ts` | Starts the built bundle as a child process with a chosen `JOBAPP_DB`; MCP client over stdio; collects standard error; closes standard input, sends a signal or kills the process; checks that every standard-output line is a protocol message | U1-TEST-5, U1-TEST-6, U1-REL-4 |
| `helpers/seed.ts` | Generates the U1-PERF-3 season through `db.ts` in one transaction (under 10 seconds) and seeds owner-specific runs for the two-process test | U1-PERF-3, U1-TEST-5 |
| `*.test.ts` for each module | Example and property tests (P1-P14), including the JSON Schema property against `z.toJSONSchema` output (section 10 C7 of the patterns) | U1-TEST-1, U1-TEST-4, U1-TEST-7 |
| `twoProcess.test.ts` | The U1 part of `business-logic-model.md` section 8.1 | U1-TEST-5, U1-CONC-1 to U1-CONC-3 |
| `performance.test.ts` | Registry-driven timing of every non-stub tool, reseeding where flagged, and startup time; enforces budgets only with `PERF_ENFORCE=1` | U1-TEST-6, U1-PERF-1, U1-PERF-2, U1-PERF-5 |

Coverage (U1-TEST-1) counts `core/schema.ts`, `core/fingerprint.ts`, `core/labels.ts`, `core/runOwner.ts`, `db.ts`, `log.ts`, `lifecycle.ts`, `tools/wrapper.ts` and `tools/registry.ts` (its stub handlers are run by `registry.test.ts`, so none is excluded; changed in step 11), and `tools/jsonSchema.ts` when it exists; `index.ts` holds one call and `types.ts` only types.

## 4. Build, CI and Configuration Components

| Component | Responsibility | NFRs |
| --- | --- | --- |
| `server/scripts/build.mjs` | One esbuild call with the fixed options of `nfr-design-patterns.md` section 7; writes `dist/index.js` and the metafile `.build/meta.json` (ignored by git) | U1-MAINT-4, U1-COMP-3 |
| `server/scripts/check-deps.mjs` | Exact versions; runtime allowlist; prohibited packages in the metafile; Actions pinned by SHA, no `-latest` runners, exact Node versions in workflow files | U1-SEC-7, U1-SEC-8, U1-SEC-10 |
| `server/package.json` scripts | `build`, `typecheck`, `lint`, `format:check`, `test`, `test:coverage`, `check:deps` | U1-MAINT-1 to U1-MAINT-3 |
| `server/tsconfig.json` | `strict`, `module` and `moduleResolution` `NodeNext`, `noEmit` for the check, Node 22 types | U1-MAINT-1, U1-COMP-2 |
| `server/eslint.config.mjs` | Rules of `nfr-design-patterns.md` 5.4 | U1-MAINT-2, U1-SEC-1, U1-SEC-3, U1-SEC-4 |
| `server/vitest.config.ts` | Coverage thresholds per U1 module and for `src` (70% lines), stub exclusion | U1-TEST-1 |
| `.gitattributes` (repository root) | `server/dist/index.js` stored with LF line endings | U1-MAINT-4 |
| `.github/workflows/ci.yml` | `test` (6 jobs) and `checks` (Ubuntu, Node 26.15.0) as in `tech-stack-decisions.md` section 4 | U1-COMP-1, U1-SEC-9, U1-SEC-11, U1-MAINT-5 |
| `.github/workflows/nightly.yml` | Property tests with 1,000 runs and a new seed on all 6 jobs | U1-TEST-3 |

## 5. Shared Resources Between Sessions

| Resource | Shared by | Protection |
| --- | --- | --- |
| Database file and its `-wal` and `-shm` files | Every server process (one per Claude Code session) | WAL mode, `BEGIN IMMEDIATE`, 2-second busy timeout, fail closed; run ownership by instance ID; owner-only permissions |
| `jobapp.log` and `jobapp.log.1` | Every server process | One synchronous append per line; size check before each write; owner-only permissions |
| Kept originals | Never shared: each process holds only its own runs' originals in memory | BR-MEM, BR-RUN-10 |
