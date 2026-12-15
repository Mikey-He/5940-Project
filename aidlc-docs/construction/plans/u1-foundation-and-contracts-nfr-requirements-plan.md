# U1 Foundation and Contracts - NFR Requirements Plan

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements
**Inputs**: `construction/u1-foundation-and-contracts/functional-design/` (approved 2026-12-15), `requirements.md` version 2.1 (NFR-1 to NFR-6), `tech-env.md`, `unit-of-work.md` (Definition of Done)
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Analysis of the Functional Design (Step 1)

Already fixed and not asked again:
- **Stack**: TypeScript 5.x on Node.js 22.13 or later (ES modules), `@modelcontextprotocol/sdk` over stdio, Zod 3, built-in `node:sqlite`, esbuild to one committed file `server/dist/index.js`, npm with a committed lock file, Vitest, fast-check, Playwright for tests only (`tech-env.md`).
- **Prohibited**: native database modules, browser automation or LLM SDKs inside the plugin, `axios`/`node-fetch`, scraping libraries, `eval` and `new Function`.
- **Security and quality**: no network requests or open ports (NFR-2.1); strict, bounded input schemas (NFR-2.3); value-free logs (NFR-2.4); pinned dependencies, `npm ci` and `npm audit` (NFR-2.8); fail closed (NFR-2.9); at least 70% line coverage (NFR-5.2); `claude plugin validate --strict` (NFR-5.5); Windows and macOS (NFR-4.1).
- **Overall performance target**: a two-page fixture form in under 5 minutes, end to end (NFR-1.1). Most of that time is Claude and the browser; the server's share is not yet budgeted.

Open points for U1, asked below: server performance budgets, data volumes, concurrent sessions, Node and OS test matrix, version pinning in CI, how the plugin validator runs in CI, keeping the committed bundle in sync, the audit threshold, code-quality gates, a runtime dependency allowlist, SBOM, and property-test effort.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
What time budget should the MCP server itself meet for one tool call (validation, database work, response), measured on a teammate's laptop with demo-sized data?

A) Under 200 ms at the 95th percentile for every tool, measured by `durationMs` in the log

B) Under 1 second at the 95th percentile

C) No server budget; only the end-to-end 5-minute target (NFR-1.1)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - a two-page form needs about 10 tool calls, so 200 ms each keeps the server under 1% of the 5-minute budget and makes a slow query visible early.

[Answer]: A. 200 ms per call keeps the server a tiny part of the 5-minute budget and makes a slow query visible right away.

## Question 2
How fast must the server start (migrations, label table check, tool registration) before Claude Code can use it?

A) Under 2 seconds on a fresh or demo-sized database

B) Under 5 seconds

C) No target

D) Other (please describe after [Answer]: tag below)

Recommendation: A - Claude Code starts the server at the beginning of every session, so a slow start is felt every time.

[Answer]: A. The server starts in every session, so a slow start is felt every time.

## Question 3
What data volume should the performance tests use to prove the budgets still hold for a busy job seeker?

A) One student's heavy season: 500 applications with 5 status changes each, 300 saved jobs with rankings, 200 saved answers, 50 rules, 1,000 fill runs with 30 fields each

B) Demo data only (the fixture forms, 20 messages, 10 postings)

C) Other (please describe after [Answer]: tag below)

Recommendation: A - demo data is tiny and would hide a missing index; this volume is still small enough to generate in a test in a few seconds.

[Answer]: A. Demo data is too small to expose a missing index.

## Question 4
What should happen when two Claude Code sessions run at once on the same laptop (two server processes, one database file)?

A) Allowed: SQLite WAL mode with a busy timeout handles one writer at a time; each process keeps its own fill runs and in-memory originals; a write that still times out fails closed with `INTERNAL_ERROR`; a test covers two processes writing at once

B) Refused: the second server finds a lock file and exits with a message to close the other session

C) Not handled; one session at a time is assumed

D) Other (please describe after [Answer]: tag below)

Recommendation: A - students often keep two terminals open, and refusing the second session would break tracking or ranking for no data-safety gain, because SQLite already serializes writes.

[Answer]: D. Allow two sessions as in A, but A conflicts with BR-RUN-9, which we approved last stage. BR-RUN-9 closes every open run at server start, so opening a second terminal would abandon a fill the first session is still working on and break its undo. Each run should record the server process that created it, and startup cleanup should only close runs whose owning process is no longer running. Please update BR-RUN-9 through the workflow and add a test with two processes.

Note: first written as "C"; recorded as D (Other) with the same description per Clarification Question 1 (answer A, 2026-12-15).

## Question 5
Which Node.js versions and operating systems should CI test on?

A) Node 22.13 (the minimum) and Node 24 (current LTS), each on Windows, macOS and Ubuntu (6 jobs); the Playwright replay (added by U4) on Ubuntu only

B) Node 22.13 on Ubuntu only

C) Node 24 on Windows, macOS and Ubuntu

D) Other (please describe after [Answer]: tag below)

Recommendation: A - NFR-4.1 promises Windows and macOS, `node:sqlite` and file permissions behave differently per OS, and testing the minimum and the current LTS catches version gaps.

[Answer]: D. Same as A, but with Node 26 instead of Node 24. Node 26 became the active LTS on October 28, 2026, and Node 24 left active support on October 20, 2026. So we test the minimum 22.13 and the active LTS 26 on Windows, macOS and Ubuntu.

## Question 6
How should versions be pinned (SECURITY-10)?

A) Exact versions (no `^` or `~`) in `package.json` plus the lock file; GitHub Actions pinned to full commit SHAs with the version in a comment; runner images pinned (for example `ubuntu-24.04`, not `ubuntu-latest`); Node pinned to exact patch versions in CI

B) Lock file only; Actions by major tag (for example `actions/checkout@v4`); `-latest` runner images

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a lock file alone still lets a moved tag change what CI runs; commit SHAs and exact versions make every build reproducible.

[Answer]: A. Exact pins and commit SHAs make every CI run reproducible.

## Question 7
How should CI run `claude plugin validate --strict` (NFR-5.5)?

A) Install a pinned Claude Code CLI version in CI with `npm ci` from a dev dependency, then run the validator (expected to need no login; confirmed in Code Generation)

B) Run it locally before each pull request and paste the output in the pull request description

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a check that runs on every pull request cannot be forgotten, and a pinned CLI version keeps the result stable; if the validator turns out to need a login, the fallback is option B and the Code Generation step records that decision.

[Answer]: A. A check on every pull request cannot be forgotten. We accept option B as the fallback if the validator needs a login.

## Question 8
`server/dist/index.js` is committed so teammates can install the plugin without `npm install`. How do we keep it in sync with the source?

A) CI rebuilds the bundle and fails if it differs from the committed file; the build is deterministic (fixed esbuild version and options, no timestamps)

B) Rebuild by hand before each pull request; no check

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a stale bundle would demo old code while the tests pass on new code; the check catches that on every pull request.

[Answer]: A. A stale bundle would demo old code while tests pass on new code.

## Question 9
Which `npm audit` findings should fail CI?

A) High or critical in any dependency (`npm audit --audit-level=high`); moderate and low are reported but do not fail

B) Any finding, including low

C) Critical only

D) Other (please describe after [Answer]: tag below)

Recommendation: A - blocks serious issues without failing the build on low-severity advisories in test-only tools we cannot fix ourselves.

[Answer]: A. Block serious issues without failing on low advisories in test-only tools.

## Question 10
Which code-quality gates should CI enforce besides tests and coverage?

A) TypeScript `strict` mode with `tsc --noEmit`; ESLint with the recommended TypeScript rules plus `no-eval`, `no-implied-eval`, `no-new-func` and a rule that only `db.ts` may import `node:sqlite`; Prettier format check

B) TypeScript `strict` mode only

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the lint rules turn three design rules (no `eval` on rule content, NFR-2.7; only the repository touches SQLite, BR-DB-3) into automatic checks instead of review comments.

[Answer]: A. The lint rules turn our no-eval and only-db.ts-touches-SQLite rules into automatic checks.

## Question 11
Should CI enforce which packages may ship inside the bundled server?

A) Yes: runtime `dependencies` may contain only `@modelcontextprotocol/sdk` and `zod`; everything else must be a dev dependency; a CI script fails otherwise, and a new runtime dependency needs Eesha's review as a contract change

B) No; review catches it

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it makes the prohibited-library list in `tech-env.md` enforceable and keeps the bundle small (SECURITY-10, no unused dependencies).

[Answer]: A. It makes our prohibited-library list enforceable.

## Question 12
Should the build produce a software bill of materials (SECURITY-10)?

A) Yes: CI runs `npm sbom --sbom-format cyclonedx` and keeps the file as a build artifact for each pull request; it is not committed

B) No; the lock file is enough for a class project

C) Other (please describe after [Answer]: tag below)

Recommendation: A - SECURITY-10 asks for an SBOM, npm can produce one without a new dependency, and keeping it as a CI artifact adds no files to the repository.

[Answer]: A. npm can produce an SBOM with no new dependency, and it stays out of the repo.

## Question 13
How much effort should each property test spend (PBT-08)?

A) 100 generated cases per property on every pull request, with the seed printed; 1,000 cases in a nightly CI run with a new random seed; a failing seed is added as a fixed regression case

B) 100 cases per property only

C) Other (please describe after [Answer]: tag below)

Recommendation: A - 100 cases keeps pull-request CI fast, and the nightly run with fresh seeds finds rarer cases such as unusual Unicode labels and section headings.

[Answer]: A. 100 cases keeps pull requests fast, and nightly runs with new seeds catch rare cases.

## Question 14
How should coverage be measured for the Definition of Done (at least 70% line coverage, NFR-5.2)?

A) Per unit: line coverage at least 70% for each unit's own modules (for U1: `types.ts`, `core/schema.ts`, `core/fingerprint.ts`, `core/labels.ts`, `db.ts`, `log.ts`, `index.ts` wrapper), plus at least 70% for `server/src` as a whole; stub handlers are excluded until their unit replaces them

B) Only `server/src` as a whole

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a whole-project number can hide an untested unit behind a well-tested one; excluding stubs keeps U1's number honest while U2-U6 are not built.

[Answer]: A. A whole-project number could hide an untested unit.

## NFR Requirements Checklist

- [x] 1. Analyze the approved U1 functional design and the existing NFRs
- [x] 2. Collect answers; check for vague answers and contradictions; create a clarification file if any are found (7 clarification questions answered 2026-12-15; Q4 changes BR-RUN-9, which goes back to Functional Design per CQ7 A before step 3)
- [x] 3. Generate `nfr-requirements.md`: performance, scalability, availability and concurrency, security, reliability, maintainability, testability and usability requirements for U1, each measurable and traced to `requirements.md`
- [x] 4. Generate `tech-stack-decisions.md`: runtime, libraries with exact versions, build, test and CI tools, Node and OS matrix, pinning policy, with rationale and rejected alternatives
- [x] 5. Check impact on `requirements.md` and `stories.md` (working agreement 1)
- [x] 6. Write the extension compliance summary (Security Baseline, PBT Partial)
- [x] 7. Present the completion message and wait for approval (presented 2026-12-15; approved 2026-12-15 with the nine extra choices)
