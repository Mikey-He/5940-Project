# U1 Foundation and Contracts - Code Summary

**Unit**: U1 Foundation and Contracts (root of the build order)
**Plan**: `aidlc-docs/construction/plans/u1-foundation-and-contracts-code-generation-plan.md` (steps 1-19)
**Branch**: `u1-foundation-and-contracts`
**Written**: 2026-12-15, Code Generation step 17. Test numbers are from the local run on Windows with Node 24.12.0; CI covers Node 22.13.0 and 26.15.0 on Windows, macOS and Ubuntu.

## 1. What U1 Delivers

- The plugin folder `plugins/job-application-assistant/`: manifest, MCP server entry, five skill stubs and the server package.
- One stdio MCP server, `job-apply`, bundled into the committed file `server/dist/index.js` (U1-COMP-3, U1-MAINT-4).
- All 29 tools registered with their final input schemas. `delete_my_data` is real; the other 28 answer `NOT_IMPLEMENTED` and name the unit that builds them (BR-ERR-4).
- The shared contracts later units build on: types, Zod schemas, ID formats, `Result` and `ErrorCode` (`src/types.ts`, `src/core/schema.ts`).
- The repository: migration 1 with all 15 STRICT tables and their indexes, write and read transactions, row checks on write and read (`src/db.ts`).
- The pure core modules: label matching, fingerprints and run ownership (`src/core/`).
- The logger, the tool layer, startup, cleanup and shutdown.
- Tests: unit, property (P1-P7, P9-P14), two-process, standard-output and performance tests, with shared generators.
- The build script, the dependency check script and the CI and nightly workflows.
- The Chrome plus MCP spike (`spikes/chrome-mcp/`, result in `spike-result.md`): works with limits on Windows and macOS; fallback not triggered.

## 2. Files

### Repository level

| File | Purpose |
| --- | --- |
| `.gitattributes` | LF line endings for every text file; `dist/index.js` files marked `text eol=lf` (step 3) |
| `.gitignore` | Adds `coverage/` and `.build/` (default 3) |
| `.github/workflows/ci.yml` | `test` on 6 jobs (build, bundle check, all tests with coverage); `checks` on Ubuntu with Node 26.15.0 (type check, lint, format, bundle check, dependency check, audit, SBOM, plugin validation) |
| `.github/workflows/nightly.yml` | All tests with 1,000 cases per property on 6 jobs, daily and on demand |
| `spikes/chrome-mcp/` | The spike plugin, fixture page and test script (steps 1-2) |

### Plugin

| File | Purpose |
| --- | --- |
| `.claude-plugin/plugin.json` | Name `job-application-assistant`, version `0.1.0` (default 1) |
| `.mcp.json` | Server `job-apply`: `node ${CLAUDE_PLUGIN_ROOT}/server/dist/index.js`, `JOBAPP_DB=${CLAUDE_PLUGIN_DATA}/jobapp.db` |
| `skills/*/SKILL.md` | Five skills with final front matter; bodies say which unit builds them (Q8 A) |

### Server source (`server/src/`)

| File | Purpose | Main rules |
| --- | --- | --- |
| `types.ts` | Shared types, `Result`, `ErrorCode`, tool names | BR-TOOL-1, BR-ERR |
| `core/schema.ts` | Zod schemas for every type, tool input and table row; ID formats; timestamps | BR-VAL, BR-ID, BR-TIME |
| `core/labels.ts` | Label normalization, synonym and heading tables, `matchProfileKey` | BR-LBL |
| `core/fingerprint.ts` | Control and page fingerprints | BR-FP |
| `core/runOwner.ts` | `ownerStatus`, `closeReasonFor` (pure) | BR-RUN-9, BR-RUN-10 |
| `db.ts` | `open`, `withWrite`, `withRead`, migration 1, row encode and decode, `openRuns`, `closeRuns`, `deleteAll`, `vacuum` | BR-DB, BR-MIG, BR-DEL, BR-VAL-6 |
| `log.ts` | Allowlisted JSON log lines to the log file and standard error, rotation, owner-only log files | BR-LOG |
| `tools/registry.ts` | 29 entries (name, schema, unit, stub flag, sample input, reseed flag, handler); `delete_my_data` | BR-TOOL, BR-DEL, BR-ERR-4 |
| `tools/wrapper.ts` | Low-level SDK handlers, validation gate, value-free `INVALID_INPUT` messages, envelope, `tool_call` log line | BR-TOOL-2 to BR-TOOL-6, BR-MCP, BR-VAL-3 |
| `lifecycle.ts` | `main` (startup steps 1-9), `checkDbPath`, `prepareFiles`, `startupCleanup`, `createShutdown` | BR-DB-1, BR-DB-2, BR-RUN-9, BR-RUN-12 |
| `index.ts` | Calls `main()` only | |

### Server scripts and configuration

| File | Purpose |
| --- | --- |
| `package.json`, `package-lock.json` | Exact versions; runtime dependencies `@modelcontextprotocol/sdk` 1.32.2 and `zod` 4.6.7 only (default 2) |
| `tsconfig.json`, `eslint.config.mjs`, `.prettierrc.json`, `.prettierignore`, `vitest.config.ts` | Quality gates; 70% line coverage for `src/` and for each U1 module |
| `scripts/build.mjs` | Deterministic esbuild bundle and metafile `.build/meta.json` |
| `scripts/check-deps.mjs`, `scripts/check-deps.d.mts` | Supply-chain check and its types for the test |
| `dist/index.js` | The committed bundle (1.1 MB, LF) |

### Tests (`server/test/`)

| File | What it covers |
| --- | --- |
| `globalSetup.ts`, `pbt.ts` | Seed and run count picked once and printed; `check`, `checkAsync`, `PROPERTY_TIMEOUT_MS` |
| `arbitraries.ts` | Shared generators for every type and table row; `datasetArb` |
| `schema.test.ts` | P1, P3, P4 and schema cases |
| `labels.test.ts` | P5, P12, P13 and the label tables |
| `fingerprint.test.ts` | P6, P7 |
| `runOwner.test.ts` | P14 (`ownerStatus`) |
| `log.test.ts` | P10, rotation, owner-only log files |
| `db.test.ts` | P2, P11, migration, indexes, transactions, busy handling, row checks |
| `registry.test.ts` | 29 tools, samples, descriptions, stub answers, `delete_my_data` |
| `wrapper.test.ts` | P9, P4 through the wrapper, exact messages, an MCP client over an in-memory transport |
| `lifecycle.test.ts` | Startup half of P14, `checkDbPath`, `prepareFiles`, shutdown, `main` |
| `helpers/spawnServer.ts`, `helpers/seed.ts` | Child-process harness; U1-PERF-3 season |
| `stdout.test.ts` | U1-REL-4 and startup failure sentences against the built bundle |
| `twoProcess.test.ts` | U1 part of `business-logic-model.md` 8.1 |
| `performance.test.ts` | U1-PERF-1 to U1-PERF-3 |
| `checkDeps.test.ts` | Each failure case of the dependency check |

## 3. Decisions Taken During Generation

### Defaults kept by the team (plan, 2026-12-15)

1. `plugin.json` name, version `0.1.0`, description and author; MCP server name `job-apply`.
2. Server `package.json`: private ES module, `engines` Node `>=22.13.0`, exact versions, the scripts of `logical-components.md`.
3. `.gitignore` adds `coverage/` and `.build/`; `dist/index.js` stays committed.
4. A "Development" section in the root `README.md`.
5. Library behavior was confirmed in step 4 before code depended on it.

### Findings and changes (all written into the design documents before the code)

| Ref | Decision | Where recorded |
| --- | --- | --- |
| CQ1 | Zod 4.6.7 instead of Zod 3, because every Zod 3 release has GHSA-mrhx-c7xc-m3w5 | `tech-env.md`, `tech-stack-decisions.md`, `requirements.md` 2.3 |
| C1 | The wrapper uses the SDK's low-level `tools/list` and `tools/call` handlers, so it owns validation and messages | `nfr-design-patterns.md` 10 |
| C2, C3 | Busy is `(errcode & 0xff) === 5`; `db.ts` keeps its own transaction flag, because `isTransaction` needs Node 22.16 | `nfr-design-patterns.md` 10 |
| C4, C5 | WAL side-file modes and `SIGHUP` are checked by the macOS and Ubuntu jobs; Windows cannot observe them | `nfr-design-patterns.md` 10 |
| C6 | `claude plugin validate --strict` runs in CI without a login | `nfr-design-patterns.md` 10, U1-MAINT-5 |
| C7, C9 | `z.toJSONSchema` (draft 7, input) for `tools/list`; Zod 4 issue codes mapped to value-free messages | `nfr-design-patterns.md` 5.7, 10 |
| C8 | Build metafile at `server/.build/meta.json` | `nfr-design-patterns.md` 7, 10 |
| C10 | Action SHAs and runner labels `ubuntu-26.04`, `windows-2025`, `macos-26` | `tech-stack-decisions.md` 4 |
| C11 | The SDK's stdio transport ignores the end of standard input, so `lifecycle.ts` listens for it | `nfr-design-patterns.md` 1.6, 10 |
| Review 2, comment 2 | A reused PID keeps a crashed session's run open up to 24 hours: accepted limitation | BR-RUN-9, `business-logic-model.md` 5.1 |
| Review 2, comment 3 | An existing `jobapp.log` and `jobapp.log.1` are made owner-only when the log opens | BR-LOG-3, `nfr-design-patterns.md` 4 |
| Review 2, comment 4 | Every CI test job builds the bundle and compares it; a build after `npm ci --ignore-scripts` is byte-identical | `nfr-design-patterns.md` 7 |
| Step 13 | The property tests that build a database per run get a 120-second limit for the nightly 1,000 runs | `test/pbt.ts`, plan step 13 |
| Step 14 | U1's two-process writes are `delete_my_data` calls plus test-process inserts; a server closing its own runs is checked end to end only from U3 | `business-logic-model.md` 8.1, `nfr-design-patterns.md` 6 |
| Spike | Works with limits; fallback not triggered; notes for U2, U3 and U6 | `spike-result.md`, `requirements.md` 2.4 |

### Open items handed to later units

- "Full name" has no entry in the label table (review 2, comment 1): U2 profile fields and U6 fixture labels decide it (`domain-entities.md` 6.2).
- Spike notes for later units: about six permission prompts per site, read-back needs JavaScript, fresh-machine setup (`spike-result.md`).
- P8 (run state machine, model-based) is U3's property; U3 also adds its part of the two-process test.
- Build and Test requires all 29 tools to meet U1-PERF-1 with real handlers.

## 4. Traceability

### Business rules to code and tests

| Rules | Code | Tests |
| --- | --- | --- |
| BR-VAL, BR-ID, BR-TIME | `core/schema.ts` | `schema.test.ts` (P1, P3, P4) |
| BR-LBL | `core/labels.ts` | `labels.test.ts` (P5, P12, P13) |
| BR-FP | `core/fingerprint.ts` | `fingerprint.test.ts` (P6, P7) |
| BR-RUN-9, BR-RUN-10 | `core/runOwner.ts`, `lifecycle.ts` | `runOwner.test.ts`, `lifecycle.test.ts` (P14), `twoProcess.test.ts` |
| BR-RUN-12 | `lifecycle.ts` | `lifecycle.test.ts`, `twoProcess.test.ts` |
| BR-DB, BR-MIG, BR-VAL-6 | `db.ts` | `db.test.ts` (P2), `twoProcess.test.ts` |
| BR-DEL | `db.ts`, `tools/registry.ts` | `db.test.ts` (P11), `registry.test.ts` |
| BR-LOG | `log.ts` | `log.test.ts` (P10), `stdout.test.ts` |
| BR-TOOL, BR-MCP, BR-ERR | `tools/registry.ts`, `tools/wrapper.ts` | `registry.test.ts`, `wrapper.test.ts` (P9) |
| BR-DB-1, BR-DB-2 | `lifecycle.ts` | `lifecycle.test.ts`, `stdout.test.ts` |
| BR-SPIKE | `spikes/chrome-mcp/` | `spike-result.md` (Runs 1 and 2) |

### U1 NFRs to code and checks

| NFRs | Implemented by | Checked by |
| --- | --- | --- |
| U1-PERF-1 to U1-PERF-5 | Indexes in migration 1; `helpers/seed.ts` | `performance.test.ts`; `PERF_ENFORCE=1` on Ubuntu with Node 26.15.0 |
| U1-CONC-1 to U1-CONC-3 | WAL, busy timeout, `withWrite`, run ownership, shutdown | `twoProcess.test.ts`, `lifecycle.test.ts`, P14 |
| U1-REL-4, U1-AVAIL-1 | `log.ts`, `lifecycle.ts` | `stdout.test.ts` |
| U1-SEC-1 to U1-SEC-6, U1-SEC-12 | Owner-only files, validation gate, value-free messages, lint bans | `lifecycle.test.ts`, `log.test.ts`, `wrapper.test.ts`, ESLint |
| U1-SEC-7 to U1-SEC-11 | Exact pins, `check-deps.mjs`, workflow pins, audit, SBOM | `checkDeps.test.ts`, CI `checks` |
| U1-COMP-1 to U1-COMP-3 | `engines`, `@types/node` 22, one bundle with `node:sqlite` | CI matrix, `check-deps.mjs` |
| U1-MAINT-1 to U1-MAINT-6 | Type check, lint, format, deterministic build, plugin validation | CI `checks`, bundle check on every job |
| U1-TEST-1 to U1-TEST-6 | Coverage thresholds, seeded properties, nightly workflow, integration tests | `vitest.config.ts`, CI, `nightly.yml` |

### Stories supported

U1 is primary for no story and owns no acceptance criteria. It supports US-1.1 to US-1.5, US-2.1, US-3.1, US-4.1, US-5.1, US-7.1, US-8.1, US-9.4 (through the spike) and US-10.3. Each is checked when its primary unit finishes. `delete_my_data` already meets the behavior of US-8.1 and FR-8.1: everything is deleted only after confirmation, and registered files on disk are not touched.

## 5. Test Results (local, step 19)

| Check | Result |
| --- | --- |
| Test files | 13 passed |
| Tests | 367 passed, 9 skipped on Windows (file modes, `SIGTERM`, `SIGHUP`, WAL side files; they run on macOS and Ubuntu) |
| Line coverage | 92% of `src/`; every U1 module above 70% (`lifecycle.ts` lowest at 73% on Windows) |
| Performance on Windows | Start 136 ms fresh, 120 ms on the season data (budget 2,000 ms); `delete_my_data` p95 132 ms (budget 200 ms); seeding 0.3 s (budget 10 s) |
| Two-process | 400 of 400 concurrent deletes ok, 200 groups inserted, `integrity_check` ok; shutdown 13 ms after standard input closed |

## 6. Extension Compliance

### Security Baseline

| Rule | Status | How |
| --- | --- | --- |
| SECURITY-01 | Compliant (adapted) | Owner-only data folder, database, WAL side files and log files on macOS and Linux, tightened at every start |
| SECURITY-02 | N/A | No network intermediaries |
| SECURITY-03 | Compliant (adapted) | Allowlisted JSON log lines with bounded rotation, never on standard output |
| SECURITY-04 | N/A | No web application or HTTP endpoint |
| SECURITY-05 | Compliant | One validation gate with strict bounded schemas; value-free messages; parameterized SQL only |
| SECURITY-06 | N/A | No cloud resources |
| SECURITY-07 | Compliant | No network modules or `fetch` in `src/` (ESLint) |
| SECURITY-08 | N/A | Single local user over stdio; run ownership refuses cross-session changes |
| SECURITY-09 | Compliant | Fixed generic messages; no stack traces, paths or library names to Claude or on standard output |
| SECURITY-10 | Compliant | Exact pins and lock file, SHA-pinned Actions, fixed runners and Node versions, runtime allowlist, prohibited-package bundle check, `npm audit`, SBOM |
| SECURITY-11 | Compliant | Security-critical code isolated in `tools/wrapper.ts`, `db.ts`, `log.ts` and `core/runOwner.ts`, with misuse tests |
| SECURITY-12 | N/A | No authentication or credentials in the product |
| SECURITY-13 | Compliant | No `eval` or `new Function`; stored JSON validated on read; the bundle is rebuilt and compared in CI |
| SECURITY-14 | N/A | Local single-user tool; no alerting service |
| SECURITY-15 | Compliant | Fails closed on every path; transactions ended in `finally`; global handlers; shutdown bounded at 3 seconds |

### Property-Based Testing (Partial mode)

| Rule | Status | How |
| --- | --- | --- |
| PBT-02 | Compliant | Round trips P1 (schemas) and P2 (repository) |
| PBT-03 | Compliant | Invariants P3-P7 and P9-P14 in U1; P8 is U3's |
| PBT-07 | Compliant | Shared generators in `test/arbitraries.ts`; heavy data in `test/helpers/seed.ts` |
| PBT-08 | Compliant | Seed printed on every run and replayable with `PBT_SEED`; shrinking on; nightly 1,000 runs |
| PBT-09 | Compliant | fast-check 4.11.0 with Vitest 5.1.2 |
| PBT-01, 04, 05, 06, 10 | Advisory | Not blocking in Partial mode; P5 covers idempotency |
