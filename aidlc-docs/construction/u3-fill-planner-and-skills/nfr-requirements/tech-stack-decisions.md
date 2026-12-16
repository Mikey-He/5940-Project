# U3 Fill Planner and Skills - Tech Stack Decisions

**Unit**: U3 Fill Planner and Skills (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements
**Sources**: U1, U2, U4 and U5 `tech-stack-decisions.md` (the baselines), U3 NFR Requirements plan Questions 1-9 (Mikey He, 2026-12-16), U3 `nfr-requirements.md`

U3 uses U1's stack unchanged:
- **Runtime**: Node.js 22.13.0 or later (CI on 22.13.0 and 26.15.0), TypeScript, ES modules, and built-in `node:sqlite`.
- **Runtime dependencies**: only `@modelcontextprotocol/sdk` and `zod`.
- **Tooling**: esbuild, Vitest with v8 coverage, fast-check, ESLint, Prettier and Playwright `@playwright/test` 1.66.0, all already in the project.

U3 adds no package.

## 1. What U3 Uses

| Need | Choice | Rationale | Rejected alternatives |
| --- | --- | --- | --- |
| Planner (C10) | Plain TypeScript in `server/src/core/plan.ts`. It is a pure function of the fields, the flattened profile, the enabled rules and the phrase lists, and it uses U1's `labels.ts` and `fingerprint.ts`, U2's `sensitive.ts` and `profile.ts`, and U4's `rules.ts` and `ruleSafety.ts` | BR-PLN-7 (deterministic); easy to test with properties; follows the `core/` pattern of U2, U4 and U5 | A rules engine or a configuration language (a new dependency, harder to test); planning inside the tool handler (not pure) |
| US state table | A fixed `const` table in `server/src/core/usStates.ts`: 50 states and DC, each code with its full name | U3-COMP-2; fixed data in code, like U2's phrase lists (U2-SEC-4) | A locale or geography package (a new dependency) |
| Outcomes, `alreadyFilled` and the review list | Pure functions in `server/src/core/review.ts`, which compare values with U4's `valuesMatch` | The decision parts get their own file for U3-TEST-1's branch thresholds | Comparing inside the store (mixes database and decisions) |
| Run manager (C5) | `server/src/store/runs.ts`: the run tables through `db.ts` helpers, each call in one transaction under the write lock, after the ownership check. The kept page values sit in a `Map` keyed by run ID in the same module, owned by the process, and are cleared with the originals | U3-CONC-1, U3-REL-1, U3-SCALE-3; the kept values never reach the database | Storing kept values in the database (breaks BR-MEM and U3-SEC-1); a separate cache module (two places to clear) |
| Ownership context | `ToolContext` gains the server's instance ID, its PID and the process check from `lifecycle.ts`, as the functional design's contract table says | BR-OWN-1; U1's `runOwner.ts` is reused unchanged | Reading global state inside the handler (untestable) |
| Tool registration | U1's `tools/registry.ts`: the four U3 stubs get handlers in `server/src/tools/u3.ts`, and the schemas change as the contract table says (`markedSensitive`, `entryHeading`, `approvedValues`, `ReadBack.failed`, the results) | U1-MAINT-6 | New tools (not needed) |
| Read-back script | One fixed plain JavaScript file, `plugins/job-application-assistant/skills/fill-application/read-back.js`. It is a single expression with no imports, run unchanged through Claude in Chrome's page script tool. It uses standard DOM APIs only, and reads controls by the same rules as the fill skill and teach-a-fix | U3-SEC-2, U3-SEC-3, U3-COMP-1. *(NFR Design Q3 A: `SKILL.md` carries an identical copy for Claude, kept equal by a test, because the skill reads no file)* | A script written by Claude per page (cannot be checked); reading values only through the page-reading tool (custom dropdowns not proven) |
| Skills | `skills/fill-application/SKILL.md` rewritten for the functional design; teach-a-fix's field-reading rules referenced, not copied, plus `entryHeading` | One reading for planning and teaching (BR-ENT-0) | A second, different reading (fingerprints would drift) |
| U6 scorer | `demo/score/outcomes.ts` changed to change request 12's lists | Recorded in `aidlc-state.md` | - |

## 2. Tests and CI

| Need | Choice | Notes |
| --- | --- | --- |
| Coverage thresholds | Vitest v8 per-file thresholds: 80% lines for U3's files, and 90% branches for `core/plan.ts` and `core/review.ts` (the decision parts of U3-TEST-1) | Q7 A |
| Properties | `test/arbitraries.ts` extended with pages (numbered and unnumbered entries, choice fields with worded options, sensitive and immigration labels), plans, kept values and read-backs. P-U3-8 drives the four tools against a model of U1's state table, with fast-check's model-based commands | U3-TEST-2 |
| Read-back static check | A Vitest test that reads `read-back.js` as text, parses it with the TypeScript compiler API already in the project, and fails on any forbidden call, assignment or storage access listed in U3-SEC-3 | Q5 A; no new package |
| Read-back page test | A Playwright spec in `server/test/pages/` that types values into every fixture form and checks what `read-back.js` returns | U3-TEST-4 |
| Scripted fill test | A Playwright spec in `server/test/replay/`. It reuses U4's `readField.ts` (extended with `entryHeading`) as the fixed reader and U4's `executor.ts` for rule steps, and calls the U3 handlers in process on a temporary database seeded with each applicant's confirmed profile and `fixtures/rules.json`. It checks against `fixtures/answer-key.json` | U3-TEST-3; same fixture server and settings as the replay (Chromium, no retries) |
| Performance data | U1's performance generator, extended with U3-SCALE-1's 200-field page and its rules; U3's four tools are no longer marked as stubs, so U1-TEST-6 times them | U3-PERF-1 |
| Result sizes | A test that measures the serialized results of `plan_fill` and `record_fill_result` for a 30-field page and at the schema bounds | U3-SCALE-2 |
| Two-process test | U1's harness, parts 4 and 5: a run owned by the other live session is refused; after a hard kill, the next start closes the run as `session_ended` and the originals are gone | U3-CONC-1 |
| CI | No new job or step: the unit tests run in the existing test step, and the page and replay specs in the existing Playwright steps, on all six jobs and in the nightly run | U1-COMP-1, U1-COMP-4 |

## 3. Changes to Earlier Decisions

| Earlier decision | Change | Recorded in |
| --- | --- | --- |
| U3 functional design: `section` was the nearest heading (for example "School 1") | `section` is the `h2` as teach-a-fix reads it; the new `entryHeading` carries the entry heading | U3 `domain-entities.md` 1, 2 and 12; `business-rules.md` BR-ENT-0, BR-ENT-1; `business-logic-model.md` 2; the U1 changes table in `aidlc-state.md` |
| U3 functional design: the read-back script and the list lengths were not fixed | BR-RB-1 names the fixed `read-back.js`, and how Claude matches its results to refs; BR-APR-9 sets the list lengths | U3 `business-rules.md` |
| `unit-of-work.md` tree: `src/plan.ts` and `src/run.ts` | `src/core/plan.ts`, `src/core/usStates.ts`, `src/core/review.ts`, `src/store/runs.ts`, `src/tools/u3.ts`, following U2 to U5's layout. The tree is updated in U3 Code Generation, as for U5 | This document |
