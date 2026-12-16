# U1 Foundation and Contracts - NFR Requirements

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements
**Sources**: `u1-foundation-and-contracts-nfr-requirements-plan.md` (Q1-Q14) and its clarification questions (CQ1-CQ7), the approved U1 functional design (including the run-ownership change request of 2026-12-15), `requirements.md` version 2.2 (NFR-1 to NFR-6), `tech-env.md`, `unit-of-work.md` (Definition of Done).
**Changed in U1 NFR Design (2026-12-15)**: U1-PERF-1 and U1-TEST-6 no longer time `NOT_IMPLEMENTED` stubs; tools join the performance test from `tools/registry.ts` as their units replace stubs, and Build and Test requires all 29 tools to meet the budget (NFR Design plan Q7 C, clarifications CQ1, CQ3, CQ4 A). U1-TEST-1's module list follows the new file layout (Q12 A). U1-CONC-3 includes `SIGHUP` (Q5 B). U1-AVAIL-1 includes an invalid `JOBAPP_DB` (Q10 A). Approved with the NFR Design (CQ2 A).
**Scope**: requirements that U1's own code and U1's CI must meet. Later units inherit the CI gates and add their own NFRs in their NFR Requirements stage. How each requirement is built (patterns, file layout, configuration) belongs to NFR Design; libraries and versions are in `tech-stack-decisions.md`.

Each requirement has an ID (`U1-<area>-<n>`), a measurable target, how it is verified, and its source.

## 1. Performance (NFR-1)

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U1-PERF-1 | Every tool call, measured by `durationMs` in the log (validation, handler, database work and result), takes under 200 ms at the 95th percentile on the U1-PERF-3 data, except `delete_my_data`, which takes under 1 second (U1 change request (Mikey He, 2026-12-16, after the U6 merge): its `VACUUM` rewrites the whole database file so deleted data cannot be recovered, which depends on disk speed; the privacy step stays, and a student deletes their data rarely, so a wait of a second or two is acceptable. Evidence: p95 44 to 219 ms on the enforced Ubuntu job, 92 to 215 ms on macOS, 683 to 3,237 ms on the Windows runners). This covers every registered tool whose handler is built; a `NOT_IMPLEMENTED` stub answers instantly, so it is not timed. In U1 that is `delete_my_data` with its `VACUUM`, measured on freshly seeded data before each call. Each later tool joins when its unit replaces the stub, and Build and Test requires all 29 tools to meet the budget with real handlers (NFR Design Q7 C, CQ3 A, CQ4 A). It applies to a call that does not wait for another process's write lock; a call that waits is bounded by the 2-second busy timeout instead (BR-DB-5, BR-DB-6). | Performance test (U1-TEST-6) | Q1 A, NFR-1.1, NFR-1.2 |
| U1-PERF-2 | Server start, from process start to the answer to the MCP `initialize` request (including migrations, startup cleanup, the label table check and registration of all 29 tools), takes under 2 seconds on a fresh database and on the U1-PERF-3 data. | Performance test (U1-TEST-6) | Q2 A |
| U1-PERF-3 | Performance tests use one heavy job-search season, generated in the test: 500 applications with 5 status changes each, 300 saved jobs with rankings, 200 saved answers, 50 rules, and 1,000 fill runs with 30 fields each. Generating the data takes under 10 seconds. | Performance test setup | Q3 A |
| U1-PERF-4 | Every foreign key column and every column a tool looks up or filters by has an index in migration 1, including open runs (`runs.closed_at`) for startup cleanup and `rules.control_fingerprint`. | Schema test lists indexes; U1-PERF-1 proves them on the U1-PERF-3 data | Q3 A, BR-MIG-6 |
| U1-PERF-5 | The budgets fail the build only on the Ubuntu job with Node 26. The other five jobs run the same test and report their times without failing. Before the demo, a teammate runs the test once on a laptop, and the result is written in the Build and Test summary. | CI configuration; Build and Test summary | CQ5 A |

## 2. Scalability and Capacity

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U1-SCALE-1 | Design load is one student on one laptop, with data up to the U1-PERF-3 volume. There is no horizontal scaling: the server is a local stdio process (NFR-2.1). | Design review | Q3 A, tech-env.md |
| U1-SCALE-2 | Inputs stay bounded by the schemas in `domain-entities.md` section 3 (for example at most 200 fields per page, at most 5,000 characters per value), so no single call can grow without limit. | Property P4 | BR-VAL-5, NFR-2.3 |
| U1-SCALE-3 | The log file stays bounded: it rotates at 5 MB and keeps one old file (at most about 10 MB). | Logger test | BR-LOG-4 |

## 3. Availability and Concurrency (NFR-4.4)

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U1-AVAIL-1 | The server starts in every Claude Code session or fails closed with a clear message on standard error (missing or invalid `JOBAPP_DB`, a database newer than the code, a failed migration, a broken label table). It never accepts a tool call in an unknown state. There is no uptime target beyond this: the product is a local tool and the Resiliency Baseline is not enabled (NFR-3.4). | Startup tests for each failure | BR-DB-1, BR-MIG-3, BR-MIG-4, BR-LBL-5, NFR-2.9 |
| U1-CONC-1 | Two or more sessions may run at once, each with its own server process, on one database file. Writes are serialized by SQLite WAL mode and a 2-second busy timeout; a transaction still blocked after the timeout is rolled back and returns `INTERNAL_ERROR`. Nothing is ever partly written. | Two-process test (U1-TEST-5) | Q4 D, NFR-4.4, BR-DB-5, BR-DB-6 |
| U1-CONC-2 | A session never closes or changes a fill run owned by another live session. Startup cleanup closes only runs whose owner has ended (`session_ended`) or that had no activity for 24 hours (`inactive`). A clean shutdown closes only the server's own open runs. | Property P14; two-process test (U1-TEST-5) | Q4 D, CQ2 A, CQ3 A, CQ4 A, NFR-4.4, BR-RUN-9 to BR-RUN-12 |
| U1-CONC-3 | A clean shutdown (standard input closed, `SIGINT`, `SIGTERM` or `SIGHUP`) finishes its database work and exits within 3 seconds: at most one busy timeout plus the close transaction. | Two-process test (U1-TEST-5) | CQ4 A, BR-RUN-12 |

## 4. Security (NFR-2, Security Baseline)

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U1-SEC-1 | The server makes no network requests and opens no ports. No server source file imports `node:http`, `node:https`, `node:net`, `node:tls`, `node:dgram` or `node:http2`, or uses the global `fetch`. | ESLint restriction in CI (U1-MAINT-2) | NFR-2.1, SECURITY-07 |
| U1-SEC-2 | Every tool input is checked against a strict, bounded Zod schema before any handler code runs; error messages never contain submitted values. | Properties P4, P1; wrapper tests | NFR-2.3, BR-VAL, SECURITY-05 |
| U1-SEC-3 | Only `db.ts` imports `node:sqlite`, and every statement is prepared with parameters. | ESLint restriction in CI; repository tests | NFR-2.3, BR-DB-3, Q10 A |
| U1-SEC-4 | `eval`, implied `eval` and `new Function` do not appear in server source. | ESLint `no-eval`, `no-implied-eval`, `no-new-func` in CI | NFR-2.7, SECURITY-13, Q10 A |
| U1-SEC-5 | Log lines contain only allowlisted keys and never a personal value; unexpected errors log only the error class and up to 5 frames. | Property P10; logger tests | NFR-2.4, BR-LOG, SECURITY-03 |
| U1-SEC-6 | The data folder is owner-only (`0700`), and the database and log files are `0600` on macOS and Linux; on Windows they sit in the user's profile under `CLAUDE_PLUGIN_DATA`. | File permission test on macOS and Ubuntu jobs | NFR-2.2, BR-DB-2, SECURITY-01 |
| U1-SEC-7 | Every dependency in `package.json` has an exact version (no `^` or `~`), and `package-lock.json` is committed; CI installs with `npm ci`. | Dependency check script in CI | NFR-2.8, Q6 A, SECURITY-10 |
| U1-SEC-8 | Every GitHub Action is pinned to a full commit SHA with its version in a comment; runner images use fixed labels (no `-latest`); Node uses exact patch versions in CI. | CI configuration review; a CI check that fails on `@v<n>` tags or `-latest` labels in workflow files | Q6 A, SECURITY-10 |
| U1-SEC-9 | `npm audit --audit-level=high` runs in CI on every pull request: a high or critical advisory in any dependency fails the build; moderate and low are reported. | CI | Q9 A, NFR-2.8, SECURITY-10 |
| U1-SEC-10 | Runtime `dependencies` contain only `@modelcontextprotocol/sdk` and `zod`; everything else is a dev dependency. A CI script fails otherwise. The same script reads esbuild's metafile and fails if a prohibited package from `tech-env.md` is inside the bundle. A new runtime dependency is a contract change that needs Eesha Kamran's review. | Dependency check script in CI | Q11 A, tech-env.md (prohibited list), SECURITY-10 |
| U1-SEC-11 | CI produces a CycloneDX software bill of materials (`npm sbom --sbom-format cyclonedx`) on every pull request and keeps it as a build artifact; it is not committed. | CI artifact present | Q12 A, SECURITY-10 |
| U1-SEC-12 | Error messages are generic, with no stack traces, paths, SQL or library names (`INTERNAL_ERROR` has one fixed message). | Property P4; wrapper tests | NFR-2.9, NFR-6.2, BR-ERR-2, BR-ERR-3, SECURITY-09, SECURITY-15 |

## 5. Reliability (NFR-2.9, NFR-3)

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U1-REL-1 | Fail closed everywhere: invalid input, a failed migration, a failed transaction or a busy database leaves no partial write; any exception inside a handler returns `INTERNAL_ERROR`; an exception outside a call logs and exits with a non-zero code. | Wrapper, migration and repository tests; two-process test | NFR-2.9, BR-TOOL-3, BR-TOOL-4, BR-DB-4, BR-DB-6, SECURITY-15 |
| U1-REL-2 | Migrations are forward-only, each in its own transaction with its `user_version` update; a merged migration is never edited. | Migration tests (fresh database, one step at a time, failure in the middle) | BR-MIG |
| U1-REL-3 | `delete_my_data` deletes everything or nothing in one transaction; a failed `VACUUM` or an incomplete write-ahead-log checkpoint is reported as `DELETE_INCOMPLETE`, not hidden; after a reported success no deleted value is readable in `jobapp.db`, `jobapp.db-wal` or `jobapp.db-shm` (U1 change request, WAL privacy fix, 2026-12-16). | Property P11; failure tests; raw-bytes test with the connection still open | FR-8.1, BR-DEL |
| U1-REL-4 | Standard output carries MCP protocol messages only. Logs and Node warnings (for example the `node:sqlite` experimental warning on Node 22) go to standard error. | Test that reads the server's standard output during startup and a tool call and parses every line as a protocol message | BR-MCP-3, BR-LOG-3 |
| U1-REL-5 | After a crash, nothing is written; the next start closes the crashed session's open runs (`session_ended`). | Two-process test (hard kill) | BR-RUN-9, BR-RUN-12 |

## 6. Compatibility (NFR-4)

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U1-COMP-1 | CI runs the full test suite on 6 jobs: Node 22.13.0 (the minimum in NFR-4.1) and Node 26 (the active LTS since October 2026), each on Windows, macOS and Ubuntu. Node 24 is not tested (it left active LTS on October 20, 2026). | CI matrix | Q5 D, NFR-4.1 |
| U1-COMP-2 | Code uses only Node APIs available in Node 22.13.0. Type definitions are those of Node 22, so a newer API fails the type check. | `tsc --noEmit` against `@types/node` 22 | NFR-4.1 |
| U1-COMP-3 | The plugin ships as one bundled file, `server/dist/index.js`, using only the built-in `node:sqlite` module (no native modules). | Dependency check script; bundle check (U1-MAINT-4) | NFR-4.2 |
| U1-COMP-4 | The Playwright replay (added by U4) runs on all six test jobs, next to U6's page tests (Chromium, no retries), and in the nightly run. *(Changed in U4 NFR Requirements Q4 A, Mikey He, 2026-12-16: it said Ubuntu only, chosen before U6 put page tests on every job; students use Windows and macOS, and the list fallback is the part most likely to differ.)* | CI matrix (U4) | Q5 D; U4 NFR Requirements Q4 A |

## 7. Maintainability (NFR-5)

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U1-MAINT-1 | TypeScript `strict` mode; `tsc --noEmit` passes with no errors. | CI | Q10 A |
| U1-MAINT-2 | ESLint passes with the recommended TypeScript rules plus `no-eval`, `no-implied-eval`, `no-new-func`, a restriction that only `db.ts` imports `node:sqlite`, and the network restriction of U1-SEC-1. | CI | Q10 A, NFR-2.1, NFR-2.7, BR-DB-3 |
| U1-MAINT-3 | Prettier format check passes. | CI | Q10 A |
| U1-MAINT-4 | The committed `server/dist/index.js` equals a fresh build: CI rebuilds it and fails on any difference. The build is deterministic (exact esbuild version and fixed options, no timestamps, no source paths that differ by machine), and the bundle is stored with LF line endings on every operating system (`.gitattributes`). | CI bundle check | Q8 A |
| U1-MAINT-5 | `claude plugin validate --strict` passes in CI, using a pinned Claude Code CLI installed with `npm ci` as a dev dependency. If the validator turns out to need a login in CI, the fallback is to run it locally before each pull request and paste the output in the pull request; Code Generation records which one is used: CI runs it directly; no login is needed (step 4, 2026-12-15; `nfr-design-patterns.md` section 10 C6). | CI, or pull request description under the fallback | Q7 A, NFR-5.5 |
| U1-MAINT-6 | Contracts change only through reviewed pull requests: tool names, input schemas, the `ErrorCode` list and runtime dependencies (BR-TOOL-1, U1-SEC-10). | Pull request review by Eesha Kamran | BR-TOOL-1, Q11 A |

## 8. Testability (NFR-5, Property-Based Testing Partial)

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U1-TEST-1 | Line coverage is at least 70% for U1's own modules (`core/schema.ts`, `core/fingerprint.ts`, `core/labels.ts`, `core/runOwner.ts`, `db.ts`, `log.ts`, `lifecycle.ts`, `tools/wrapper.ts`, `tools/registry.ts`, and `tools/jsonSchema.ts` if it exists), and at least 70% for `server/src` as a whole. Type-only files and the one-call entry `index.ts` have no lines worth counting (NFR Design Q12 A). Stub handlers are excluded until their unit replaces them. CI enforces both thresholds. | Coverage report in CI | Q14 A, NFR-5.2, Definition of Done 2 |
| U1-TEST-2 | Every property test runs 100 generated cases on every pull request, with the seed printed on every run (`PBT_SEED` replays it) and shrinking on. | CI log shows the seed | Q13 A, BR-PBT-3, PBT-08 |
| U1-TEST-3 | A nightly CI run executes every property with 1,000 cases and a new random seed on all 6 matrix jobs. A failing seed is added as a fixed regression test. A flaky property failure is investigated, not retried away. | Scheduled CI workflow | Q13 A, CQ6 A, PBT-08 |
| U1-TEST-4 | Properties P1 to P14 (`business-logic-model.md` section 8) are implemented with fast-check and the shared generators in `server/test/arbitraries.ts`. | Tests exist and pass | PBT-02, PBT-03, PBT-07, PBT-09, BR-PBT |
| U1-TEST-5 | The two-process test (`business-logic-model.md` section 8.1, U1 part) runs on all 6 jobs on every pull request: real server processes, one temporary database file. U3 adds its part when C5 is built. | CI | Q4 D, NFR-4.4 |
| U1-TEST-6 | The performance test measures U1-PERF-1 and U1-PERF-2 on the U1-PERF-3 data on every job and enforces them as in U1-PERF-5. It times every tool in `tools/registry.ts` that is not marked as a stub, using the entry's sample input, so a tool joins without editing the test; method in `nfr-design-patterns.md` 3.4 (NFR Design Q7 C, CQ3 A, CQ4 A). | CI | Q1 A, Q2 A, Q3 A, CQ5 A |
| U1-TEST-7 | Example-based tests cover the fixed cases in the functional design (for example "School" versus "University", the generic `INTERNAL_ERROR` message, each startup failure). | Tests exist and pass | PBT-10 (advisory), NFR-5.1 |

## 9. Usability (NFR-6)

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U1-USE-1 | Every error a student can see is plain and suggests a next step; the messages fixed in the functional design are used word for word (for example the message for a run owned by another session). | Wrapper and run tests compare exact messages | NFR-6.2, BR-ERR, BR-RUN-11 |
| U1-USE-2 | A startup failure prints one plain sentence to standard error that names the fix (for example "JOBAPP_DB is not set. Reinstall the plugin or set it in .mcp.json."), without a stack trace. | Startup tests | NFR-6.2, BR-DB-1 |

## 10. Requirements Traceability

| Requirement | Covered by |
| --- | --- |
| NFR-1.1, NFR-1.2 | U1-PERF-1 to U1-PERF-5 (the server's share of the 5-minute target) |
| NFR-2.1 to NFR-2.9 | U1-SEC-1 to U1-SEC-12, U1-REL-1 |
| NFR-3.4 | U1-AVAIL-1 (no resiliency extension) |
| NFR-4.1 to NFR-4.3 | U1-COMP-1 to U1-COMP-4 |
| NFR-4.4 | U1-CONC-1 to U1-CONC-3, U1-TEST-5 |
| NFR-5.1 to NFR-5.5 | U1-MAINT-1 to U1-MAINT-6, U1-TEST-1 to U1-TEST-7 |
| NFR-6.2 | U1-USE-1, U1-USE-2, U1-SEC-12 |

## 11. Extension Compliance Summary (U1 NFR Requirements)

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | Compliant (adapted) | Local store with owner-only permissions (U1-SEC-6); no data in transit from the server (U1-SEC-1) |
| SECURITY-02 | N/A | No network intermediaries |
| SECURITY-03 | Compliant (adapted) | Structured, allowlisted, value-free logs to a local file (U1-SEC-5) |
| SECURITY-04 | N/A | No web application or HTTP endpoints |
| SECURITY-05 | Compliant | Strict, bounded schemas on every tool; parameterized SQL only (U1-SEC-2, U1-SEC-3) |
| SECURITY-06 | N/A | No cloud resources or IAM policies |
| SECURITY-07 | Compliant | No ports, no network calls, enforced by lint (U1-SEC-1) |
| SECURITY-08 | N/A | Single local user over stdio; cross-session run access refused by ownership (U1-CONC-2) |
| SECURITY-09 | Compliant | Generic messages, no stack traces or paths (U1-SEC-12) |
| SECURITY-10 | Compliant | Exact pins and lock file (U1-SEC-7), pinned Actions, runners and Node (U1-SEC-8), `npm audit` (U1-SEC-9), no unused or unvetted runtime dependencies (U1-SEC-10), SBOM (U1-SEC-11), npm registry only |
| SECURITY-11 | Compliant | Security-critical code isolated (validation, SQL, logging, run ownership); misuse cases covered by tests (U1-TEST-4, U1-TEST-5) |
| SECURITY-12 | N/A | No authentication or credentials in the product |
| SECURITY-13 | Compliant | No `eval` or `new Function` (U1-SEC-4); stored JSON validated on read (BR-VAL-6); bundle checked against the committed file (U1-MAINT-4) |
| SECURITY-14 | N/A | Local single-user tool; no alerting service |
| SECURITY-15 | Compliant | Fail closed on every path, global handler (U1-REL-1, U1-AVAIL-1) |
| PBT-02 | Compliant | Round-trip properties P1, P2 required (U1-TEST-4) |
| PBT-03 | Compliant | Invariant properties P3 to P14 required (U1-TEST-4) |
| PBT-07 | Compliant | Shared generators with edge cases (U1-TEST-4, BR-PBT-1) |
| PBT-08 | Compliant | Shrinking on, seed printed on every run, nightly fresh seeds, failing seeds kept, no silent retries (U1-TEST-2, U1-TEST-3) |
| PBT-09 | Compliant | fast-check with Vitest (`tech-stack-decisions.md`) |
| PBT-01, 04, 05, 06, 10 | Advisory (Partial mode) | Idempotency (P5), the model-based run test (P8) and example tests (U1-TEST-7) are planned but not blocking |

No blocking findings.
