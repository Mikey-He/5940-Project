# AI-DLC State Tracking

## Project Information
- **Project Name**: Job Application Assistant (INFO 5940, Fall 2026)
- **Project Type**: Greenfield
- **Start Date**: 2026-11-24T23:39:26Z
- **Current Stage**: CONSTRUCTION - U6 Fixtures, Tests and Demo - Code Generation (Part 1 plan approved by Mikey He 2026-12-15; Part 2 approved by Mikey He 2026-12-16); pull request from `u6-fixtures-tests-and-demo` to `main` waiting for Mikey He's review (working agreement 4, rule change of 2026-12-16: Eesha Kamran reviews U6 after it is merged). U1 Foundation and Contracts - Code Generation COMPLETE (approved by Mikey He 2026-12-16; checkpoints 3 and 4 reviewed and approved by Eesha Kamran 2026-12-16); pull request from `u1-foundation-and-contracts` to `main`
- **Methodology**: AI-DLC v1.0.1
- **Rule Details Directory**: `.aidlc-rule-details/`
- **Workflow Scope**: Final project - CONSTRUCTION (resumed 2026-12-14). Inception was completed for the mid-semester milestone.
- **Driver**: Mikey He (ch2373) runs Claude Code, records the team's answers and approvals, and commits to `main`

## Workspace State
- **Existing Code**: No
- **Programming Languages**: None yet (planned: TypeScript 5.x on Node.js 22.13+, per `tech-env.md`)
- **Build System**: None yet (planned: npm + esbuild, per `tech-env.md`)
- **Project Structure**: Empty (documentation and AI-DLC rule files only)
- **Reverse Engineering Needed**: No
- **Workspace Root**: C:\github\5940-Project

## Input Documents
- `README.md` - team, problem, LLM rationale, scope, collaboration plan
- `vision.md` - users, MVP features, out-of-scope list, demo success criteria, open questions
- `tech-env.md` - plugin architecture, MCP tools, data locations, security rules, prohibited libraries, test stack

## Code Location Rules
- **Application Code**: Workspace root (NEVER in aidlc-docs/); plugin code goes under `plugins/job-application-assistant/`
- **Documentation**: aidlc-docs/ only
- **Structure patterns**: See code-generation.md Critical Rules

## Extension Configuration
| Extension | Enabled | Decided At |
|---|---|---|
| Security Baseline | Yes | Requirements Analysis |
| Resiliency Baseline | No | Requirements Analysis |
| Property-Based Testing | Yes (Partial: PBT-02, 03, 07, 08, 09 blocking) | Requirements Analysis |

## Construction Working Agreements (set 2026-12-14)
1. Every document update is checked for impact on `inception/requirements/requirements.md` and `inception/user-stories/stories.md`; the driver is told whenever there is an impact.
2. A design decision made during Code Generation is written into the documentation before code generation continues.
3. Question and plan files give a suggestion on a separate "Recommendation:" line under each question and leave every `[Answer]:` blank; the team writes its own answers and reasons.
4. Review rule (changed 2026-12-15 by Mikey He, after U1 checkpoint 4, because Eesha Kamran works in UTC+05:00): Mikey He, as owner, answers the questions and approves each stage gate himself, and every approval in `audit.md` names who gave it. Eesha Kamran reviews each finished stage afterwards, in order, on GitHub; her reviews are recorded when they arrive, and any change she asks for is handled as a change request. Her review is still required before any pull request is merged to `main`. Work stops at each stage gate for Mikey He, not for Eesha Kamran. Before this change, `audit.md` records Eesha Kamran's review for the U1 run-ownership change request, NFR Requirements, NFR Design and Code Generation checkpoints 1 and 2; the first U1 Functional Design approval and the Code Generation plan approval were given by the team ("we").
   - Rule change (agreed by Mikey He and Eesha Kamran in the team's group chat, 2026-12-16 about 07:37 EST, 12:37 UTC; recorded at Mikey He's request): for U6 and every later unit, Mikey He reviews and merges each unit's pull request himself when the unit is complete, and Eesha Kamran reviews the merged unit afterwards on `main`. Anything she finds is fixed in a follow-up commit recorded under her name. U1 was reviewed by Eesha Kamran before merging (checkpoints 1 to 4), so the earlier rule "her review is still required before any pull request is merged to `main`" applies to U1 only.
5. Commit lists (Eesha Kamran's U1 review, comment 3, 2026-12-16): from now on every checkpoint summary lists all commits that belong to the checkpoint, including later follow-up commits.

## Eesha Kamran's Reviews (rule 4)
| Item | Status |
| --- | --- |
| U1 Code Generation checkpoint 3 (steps 10-13, commit `d25ea0e`) | Approved by Eesha Kamran 2026-12-16 (macOS 26.5.2, Node.js 26.15.0; 377 tests passed; review in `audit.md`, "U1 Code Generation - Eesha Kamran's Review of Checkpoints 3 and 4") |
| U1 Code Generation checkpoint 4 (steps 14-19, commit `011eb3b`, with follow-ups `0b64f8d` (CI on unit branches, working agreement 4) and `071099b` (log fix for regular files only)) | Approved by Eesha Kamran 2026-12-16, all four commits reviewed together; five non-blocking comments (`audit.md`) |
| U6 Functional Design (approved by Mikey He 2026-12-15; `construction/u6-fixtures-tests-and-demo/functional-design/`, uncommitted) | Pending: under the rule change of 2026-12-16 (working agreement 4) Eesha Kamran reviews U6 after it is merged to `main` |
| U6 NFR Requirements (approved by Mikey He 2026-12-15; `construction/u6-fixtures-tests-and-demo/nfr-requirements/`, uncommitted). Includes changes to U1 material made on the U6 branch (list below) | Pending: under the rule change of 2026-12-16 (working agreement 4) Eesha Kamran reviews U6 after it is merged to `main` |
| U6 NFR Design (approved by Mikey He 2026-12-15; `construction/u6-fixtures-tests-and-demo/nfr-design/`). The three U6 design stages are pushed together on `u6-fixtures-tests-and-demo` for her review | Pending: under the rule change of 2026-12-16 (working agreement 4) Eesha Kamran reviews U6 after it is merged to `main` |
| U6 Code Generation plan (approved by Mikey He 2026-12-15, answers B, B, A, A; `construction/plans/u6-fixtures-tests-and-demo-code-generation-plan.md`). Includes the Question 2 B change to U6 Functional Design: BR-CHK-5 changed, BR-SC7-9 added, `Top3Record` in `domain-entities.md`, `business-logic-model.md` 4.8. Committed with checkpoint 1 | Pending: under the rule change of 2026-12-16 (working agreement 4) Eesha Kamran reviews U6 after it is merged to `main` |
| U6 Code Generation checkpoint 1 (steps 1-5: `openReadOnly` and `SchemaTooOldError` in `src/db.ts`, project configuration with `@playwright/test` 1.66.0, the `check:deps` demo check, `demo/schemas.ts` with P20; design details from step 5 in `domain-entities.md` sections 7, 9, 11 and patterns 4.4) | Pending: under the rule change of 2026-12-16 (working agreement 4) Eesha Kamran reviews U6 after it is merged to `main` |
| U6 Code Generation checkpoint 2 (steps 6-11: applicants, résumés and cover letters, fixture pages and catalog, answer key, messages, postings, fixture checks; change request 1 with its questions file and change request 2, including their design changes) | Pending: under the rule change of 2026-12-16 (working agreement 4) Eesha Kamran reviews U6 after it is merged to `main` |
| U6 Code Generation checkpoint 3 (change request 3 with its questions file and design changes: frontend-components.md section 7, BR-FORM-15, BR-KEY-7, the catalog's `behavior` and `dependsOn`; steps 12-14: `demo/runs.ts` and `demo/serve.ts`, `demo/save.ts` with the copy's journal mode checked instead of set (patterns 1.2 step 3), Playwright config, worker fixture and page tests), and the fix from Mikey He's manual check: names on form 2's end-of-body lists, the full State list, the U3 open items in `unit-of-work.md` | Pending: under the rule change of 2026-12-16 (working agreement 4) Eesha Kamran reviews U6 after it is merged to `main` |
| U6 Code Generation checkpoint 4 (steps 15-19: the scorer in `demo/score/`, `demo/score.ts`, `demo/checklist.ts`, `demo/report.ts` with the design details in `business-logic-model.md` section 4.10; the page tests and timed budgets in CI; `README.md`, `fixtures/README.md`, `demo:key`, the code summary; U1 changes: the performance test runs alone and a property time limit; commits `1e5d3cc`, `90fdd1c`, `e4aae05`, `f0df8ab` and the approval follow-up narrowing the time limit) | Pending: under the rule change of 2026-12-16 (working agreement 4) Eesha Kamran reviews U6 after it is merged to `main` |
| Later stages | Added here as each stage is approved by Mikey He |

## U1 Material Changed on the U6 Branch (Mikey He, 2026-12-15)
U6 changes some U1 files on branch `u6-fixtures-tests-and-demo`. U1's pull request must be merged to `main` before U6's, so U6's pull request shows only U6 work plus these U1 changes, and Eesha Kamran reviews these U1 changes as part of U6.

| Change | Where | Stage |
| --- | --- | --- |
| `@playwright/test` arrives with U6, not U4 | `construction/u1-foundation-and-contracts/nfr-requirements/tech-stack-decisions.md` | U6 NFR Requirements |
| `demo/**/*.ts` joins the ESLint rule that keeps `node:sqlite` in `src/db.ts` | `server/eslint.config.mjs` | U6 NFR Requirements; done in U6 Code Generation step 3 |
| New `openReadOnly(path)` and `SchemaTooOldError` | `server/src/db.ts`, tests in `server/test/db.test.ts` | U6 NFR Requirements and NFR Design; done in U6 Code Generation step 2 |
| `check:deps` fails if a `demo/` file is a bundle input | `server/scripts/check-deps.mjs`, `check-deps.d.mts`, `test/checkDeps.test.ts` | U6 NFR Requirements; done in U6 Code Generation step 4 |
| Demo build, scripts, `@playwright/test` 1.66.0, `demo/` in type check and coverage, ignore and attribute entries | `server/scripts/build.mjs`, `package.json`, `package-lock.json`, `tsconfig.json`, `vitest.config.ts`, `.gitignore`, `.gitattributes` | U6 Code Generation step 3; the `demo/serve.ts` and `demo/save.ts` build entries added in steps 12 and 13 |
| `boundedInt` and `profileFieldsArb` exported; U6 generators added | `server/test/arbitraries.ts` | U6 Code Generation step 5 |
| The web-link generator no longer makes host labels starting `xn--` (invalid punycode the URL parser refuses; failed P20 on one CI job, seed 1089567682) | `server/test/arbitraries.ts` | U6 Code Generation, CI fix after checkpoint 2 |
| "The generator reaches every table" gets the property time limit (`PROPERTY_TIMEOUT_MS`); it timed out at 6.2 s against the 5 s default on windows-2025 with Node 26.15.0 (CI run 49706795569) | `server/test/db.test.ts` | U6 Code Generation step 15 |
| The performance test runs alone after the other test files (two Vitest projects); the property seed is chosen once for both; recorded in U1 `nfr-design-patterns.md` 3.4 | `server/vitest.config.ts`, `server/test/globalSetup.ts` | U6 Code Generation step 16 (CI run 49719160874 failed U1-PERF-1 under load) |
| `test/db.test.ts`, `test/demo/save.test.ts` and `test/demo/readOnly.test.ts` allow 20 s per test (`vi.setConfig`); every other file keeps Vitest's 5 s default, so a test that becomes slow elsewhere still fails. Two SQLite copy tests timed out on windows-2025 with Node 22.13.0 (CI run 49723668833) while the same files took 1.6-2.5 s in the run before. A project-wide 20 s limit (commit `f0df8ab`) was narrowed to these files at Mikey He's request when he approved U6 Code Generation | `server/test/db.test.ts`, `server/test/demo/save.test.ts`, `server/test/demo/readOnly.test.ts`, `server/vitest.config.ts` | U6 Code Generation step 19 and approval follow-up |
| Fixture files and the scorer's place | `inception/application-design/unit-of-work.md`, `component-methods.md` C18 | U6 Functional Design |
| `delete_my_data` gets its own U1-PERF-1 budget of 1 second p95 (every other tool keeps 200 ms); made on `main` after the U6 merge | U1 `nfr-requirements.md` U1-PERF-1, `nfr-design-patterns.md` 3.4, `server/test/performance.test.ts` | U1 change request (Mikey He, 2026-12-16) |

## Carried into Build and Test
Items to report in the Build and Test summary, whatever the outcome.

| Item | Source |
| --- | --- |
| U1-PERF-1: since the U1 change request of 2026-12-16, `delete_my_data` has its own budget of 1 second p95 (every other tool keeps 200 ms), still enforced only on Ubuntu with Node 26.15.0. Before that change it measured about 1.1 s at the 95th percentile on the Windows runners (windows-2025: 1152 ms with Node 22.13.0, 1139 ms with Node 26.15.0) against the 200 ms budget. The budget is enforced only on Ubuntu with Node 26.15.0 (U1-PERF-5), where it measured 146 ms; the Build and Test summary reports the Windows numbers too, not only the enforced job | CI run 49722598181; Mikey He, 2026-12-16 |
| U1-PERF-1 on macOS (Eesha Kamran's U1 review, comment 1, 2026-12-16): next to the Windows figures above, her Mac (macOS 26.5.2 on Apple silicon, Node.js 26.15.0, disk 96% full, project in iCloud-synced Documents) measured `delete_my_data` at a p95 of 215 ms (max 498 ms) against the 200 ms budget; not enforced on macOS, probably her laptop's storage, worth watching. The U1 pull request's CI (run 49799374624, before the U6 change that runs the performance test alone) failed once on the enforced Ubuntu Node 26 job with p95 200 ms and passed on rerun with 68 ms | `audit.md`, "U1 Code Generation - Eesha Kamran's Review of Checkpoints 3 and 4" |
| Slow-disk timeouts (Eesha Kamran's U1 review, comment 2, 2026-12-16): on a slow, nearly full disk the test "names the server as plugin.json and .mcp.json do" failed once with Vitest's 5-second timeout although it only reads two small files, and her first two `npm test` runs timed out; a slow laptop can fail tests for reasons unrelated to the code. Build and Test notes this with the test instructions | `audit.md`, same entry |

## Execution Plan Summary
- **Total Stages to Execute**: 11
- **Stages to Execute**: Workspace Detection, Requirements Analysis, User Stories, Workflow Planning, Application Design, Units Generation; per unit in Construction: Functional Design, NFR Requirements, NFR Design, Code Generation; then Build and Test
- **Stages to Skip**: Reverse Engineering (greenfield); Infrastructure Design (local plugin, no cloud resources; CI built in Code Generation)

## Stage Progress
### INCEPTION PHASE
- [x] Workspace Detection - COMPLETED
- [x] Reverse Engineering - SKIPPED (greenfield)
- [x] Requirements Analysis - COMPLETED (version 2 approved after change request)
- [x] User Stories - COMPLETED (version 2 approved after change request)
- [x] Workflow Planning - COMPLETED (version 2 approved after change request)
- [x] Application Design - COMPLETED (version 2 approved after change request)
- [x] Units Generation - COMPLETED (version 2 approved after change request)

### CONSTRUCTION PHASE (final project)
- Units (version 2): U1 Foundation and Contracts, U2 Profile, Preferences and Answers, U3 Fill Planner and Skills, U4 Rule Learning, U5 Tracking and Ranking, U6 Fixtures, Tests and Demo. Build order (sequential, CQ2 A, 2026-12-15): U1, U6, U2, U4, U5, U3, then Build and Test. Owner of every unit: Mikey He; reviewer: Eesha Kamran
- [ ] Functional Design - EXECUTE (per unit) - U1 COMPLETED 2026-12-15; U1 change request (run ownership for two sessions) APPROVED 2026-12-15; U6 COMPLETED 2026-12-15 (approved by Mikey He)
- [ ] NFR Requirements - EXECUTE (per unit) - U1 COMPLETED 2026-12-15 (`construction/u1-foundation-and-contracts/nfr-requirements/`); U6 COMPLETED 2026-12-15 (approved by Mikey He)
- [ ] NFR Design - EXECUTE (per unit) - U1 COMPLETED 2026-12-15 (`construction/u1-foundation-and-contracts/nfr-design/`; approved with its change list to approved documents and twelve extra choices); U6 COMPLETED 2026-12-15 (approved by Mikey He)
- [ ] Infrastructure Design - SKIP
- [ ] Code Generation - EXECUTE (per unit) - U1 Part 1 Planning COMPLETED 2026-12-15 (plan approved); U1 Part 2 Generation COMPLETED 2026-12-16 (approved by Mikey He; checkpoints 1 to 4 approved by Eesha Kamran; `construction/plans/u1-foundation-and-contracts-code-generation-plan.md`); U6 Part 1 Planning COMPLETED 2026-12-15 (plan approved by Mikey He); U6 Part 2 Generation COMPLETED 2026-12-16 on branch `u6-fixtures-tests-and-demo` (approved by Mikey He, with the time-limit follow-up done; the pull request comes after U1's merge and Eesha Kamran's review)
- [ ] Build and Test - EXECUTE

### OPERATIONS PHASE
- [ ] Operations - PLACEHOLDER

## Current Status
- **Lifecycle Phase**: CONSTRUCTION
- **Current Unit**: U6 Fixtures, Tests and Demo (owner Mikey He, reviewer Eesha Kamran), on branch `u6-fixtures-tests-and-demo`; U1 Foundation and Contracts complete (Code Generation approved by Mikey He and reviewed by Eesha Kamran, 2026-12-16)
- **Current Stage**: U6 Code Generation Part 2 (`construction/plans/u6-fixtures-tests-and-demo-code-generation-plan.md`, approved by Mikey He 2026-12-15). Generation pushes at every checkpoint and stops for Mikey He after checkpoint 2 (fixture content) and at the end. Checkpoint 1 (steps 1-5) done and pushed. Checkpoint 2 (steps 6-11, with change request 1, fixture page patterns, answers B, A, A, A, and change request 2, realistic résumés and cover letters, both from Mikey He on 2026-12-16) done and pushed; fixture content approved by Mikey He 2026-12-16 with change request 3 (dropdown and search-field behaviors; answers A, A, A, A from Mikey He 2026-12-16). Checkpoint 3 (change request 3, steps 12-14) done and pushed; manual check by Mikey He 2026-12-16 found one fixture bug on form 2 (no names on the end-of-body lists in Claude in Chrome's element tree), fixed design first with a new page test. Steps 15-19 done without stopping (Mikey He's instruction): scorer core and shell, page tests and timed budgets in CI, documentation with `npm run demo:key`, local verification; CI run 49722598181 passed on all 7 jobs. Checkpoint 4 pushed; U6 Code Generation approved by Mikey He 2026-12-16 with one follow-up (the 20 s time limit only in the database test files), done and pushed. Next: U2 Profile, Preferences and Answers, not started; Mikey He will say who answers next (Eesha Kamran may continue the workflow). Each top-3 is proposed by teammates in the group chat and recorded by Mikey He (Q2 B, BR-SC7-9); US-10.5 is checked when both are agreed. U6 Functional Design, NFR Requirements and NFR Design approved by Mikey He 2026-12-15 and pushed for Eesha Kamran's review.
- **Completed for U1**: Functional Design (approved 2026-12-15 after one change request; run-ownership change request approved 2026-12-15); NFR Requirements (approved 2026-12-15); NFR Design (approved 2026-12-15); Code Generation (approved by Mikey He 2026-12-16; checkpoints 1 to 4 approved by Eesha Kamran)
- **Next Step**: U1 merged to `main` (30988fa, pull request #2, 2026-12-16); U6's pull request #3 is open and waits for Mikey He's review before he merges it (Mikey He, 2026-12-16); then U2 resumes change request 1 on `u2-profile-preferences-and-answers`. U6 and later units follow the rule change under working agreement 4
- **Roles (plan Q1 A, CQ1 A; review rule changed 2026-12-15, working agreement 4)**: Mikey He builds, answers the questions, approves each stage gate and opens every pull request; Eesha Kamran reviews each finished stage afterwards; she reviewed U1 before its merge, and from U6 on she reviews each merged unit on `main` (working agreement 4, rule change of 2026-12-16); Tifany Martinez leads the presentation and demo video with Chen Chen and Liaba Gondal
- **Status**: U1 Code Generation complete; local checks and CI passed; reviewed by Eesha Kamran on macOS (her non-blocking comments 1 and 2 are in "Carried into Build and Test"). Spike complete: works with limits on Windows and macOS; fallback not triggered (browser mode stays U3's default, `fill_sheet` the fallback). Open items for later units: a "Full name" label entry (U2 profile fields, U6 fixture labels); U3 must type real keystrokes on React-style inputs (U6 BR-FORM-4; `unit-of-work.md` U3); spike notes for U2, U3 and U6 in `spike-result.md`. Accepted limitation: a crashed session whose PID is reused keeps its run open up to 24 hours
