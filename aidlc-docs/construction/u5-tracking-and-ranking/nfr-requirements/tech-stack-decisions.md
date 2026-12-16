# U5 Tracking and Ranking - Tech Stack Decisions

**Unit**: U5 Tracking and Ranking (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements
**Sources**: U1, U2 and U4 `tech-stack-decisions.md` (the baselines), U5 NFR Requirements plan Q1-Q7 (Mikey He, 2026-12-16), U5 `nfr-requirements.md`

U5 uses U1's stack unchanged:
- **Runtime**: Node.js 22.13.0 or later (CI on 22.13.0 and 26.15.0), TypeScript, ES modules, and built-in `node:sqlite`.
- **Runtime dependencies**: only `@modelcontextprotocol/sdk` and `zod`.
- **Tooling**: esbuild, Vitest with v8 coverage, fast-check, ESLint and Prettier, all U1's.

U5 adds no package.

## 1. What U5 Uses

| Need | Choice | Rationale | Rejected alternatives |
| --- | --- | --- | --- |
| Link key | Node's built-in `URL` (WHATWG) in a pure function in `server/src/core/` | Parses the scheme, host, port, query and fragment the same way on every system; no dependency | A URL-normalization package (a new dependency); string handling with regular expressions (misses encodings and ports) |
| Message ID for pasted text | `node:crypto` `createHash("sha256")` over the `messageKey` text, in memory | Built in; the same text always gives the same ID; nothing readable is stored (U5-SEC-4) | Storing the text; a weaker or non-cryptographic hash |
| Tracker and fit decisions | Plain TypeScript in `server/src/core/` (C22 and C23 cores): status order, the automatic-or-pending decision, undo target, display status, hard constraints, `evidenceKey`, score, comparison order | Pure and bundled, property-tested without a database (U5-TEST-1, U5-TEST-2) | Decisions inside the SQL queries (harder to test, NFR-5.1) |
| Tracker and ranking storage | U1's tables through `db.ts` helpers in `server/src/store/`; each writing tool takes the write lock before reading, in one transaction | U5-CONC-1, U5-REL-1; no migration | Reading before taking the lock (two sessions would race, Q3) |
| CSV writer | Written by hand in `server/src/core/` (cells, quoting, formula guard) and `node:fs` in the tracker service: the file is opened with the exclusive-create flag (`wx`) and mode `0o600`, and written with a 10-second time limit (an `AbortSignal` timeout). The partial file is removed on any failure. | U1-SEC-10 allows no runtime package; U5-SEC-1, U5-SEC-2, U5-REL-2 | A CSV library at run time (a new runtime dependency) |
| Path checks for the export | `node:path` and `fs.realpath` on the folder. The folder is compared with the plugin's install folder (from the server's own location) and the data folder (from `JOBAPP_DB`). Each parent folder is checked for a `.git` entry, up to the root. | Works with Windows and POSIX paths (U5-COMP-2); links resolved before comparing | Comparing the text of paths without resolving links |
| Tool registration | U1's `tools/registry.ts`: the 11 U5 stubs get their handlers, and the schemas change as the functional design's contract table and the NFR Q2 change say | U1-MAINT-6 (contracts change only through reviewed pull requests) | New tool names |

## 2. Tests and CI

| Need | Choice | Notes |
| --- | --- | --- |
| Coverage thresholds | Vitest v8 per-file thresholds: 80% lines for U5's files, and 90% branches for the decision parts listed in U5-TEST-1 | Q6 A |
| CSV round trip | A small RFC 4180 parser in `server/test/u5/`, written separately from the writer, plus fixed example files in the test folder compared byte for byte | Q5 A; no package |
| Fixture tests | Tests that read `fixtures/messages/` and `fixtures/postings/` and check every expected status, mode, violation and unknown (U5-TEST-5); U6's SC6 scorer test extended for change request 10 | U5-TEST-5 |
| Performance data | U1's performance generator, extended with 2,000 processed messages, 100 open pending proposals and postings of 20,000 characters | U5-SCALE-1, U5-PERF-1, U5-PERF-2 |
| Result sizes | A test that measures the serialized result of each listing tool on the season data and with maximum-length texts | U5-SCALE-2 |
| Two-process test | U1's two-process harness with two real servers: one message at once, one link logged twice, one job ranked twice | U5-TEST-4 |
| File-mode test | Checks `0600` on macOS and Ubuntu; skipped on Windows, where the folder's permissions apply | U5-SEC-1 |
| Property generators | `test/arbitraries.ts` extended with links (with tracking parameters, fragments, `www.`, ports, schemes), message texts, applications, status sequences, proposals, postings, facts with must-haves, and judgements whose quotes are taken from the posting | U5-TEST-2 |
| CI | No new job or step: the U5 tests run in the existing test step on all six jobs and in the nightly run | U1-COMP-1, U1-TEST-3 |

## 3. Changes to Earlier Decisions

| Earlier decision | Change | Recorded in |
| --- | --- | --- |
| U1 contract: `list_applications` returns every application with its whole timeline; `list_pending_updates` returns every open proposal | Bounded results: the table returns at most 200 rows without timelines, with `offset` and `total`; `{ applicationId }` returns one application with its latest 100 changes; pending proposals are capped at 100 with `total` | U5 `domain-entities.md` 5, 7 and 14, `business-rules.md` BR-NR-4, `business-logic-model.md` 3 and 4; U1 `domain-entities.md` 3.5; `component-methods.md`; the U1 changes table in `aidlc-state.md` |
| U5 functional design: the export file's permissions and a stalled write were not specified | BR-CSV-7 (owner-only on macOS and Linux) and BR-CSV-8 (10-second limit, `FILE_MISSING`) | U5 `business-rules.md` |
