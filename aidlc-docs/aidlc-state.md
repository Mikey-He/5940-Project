# AI-DLC State Tracking

## Project Information
- **Project Name**: Job Application Assistant (INFO 5940, Fall 2026)
- **Project Type**: Greenfield
- **Start Date**: 2026-11-24T23:39:26Z
- **Current Stage**: CONSTRUCTION - U2 Profile, Preferences and Answers - Code Generation Part 2 (plan approved by Mikey He 2026-12-16 with answers A, A, A, A; checkpoints 1-3 done and pushed; stopped at checkpoint 3; change request 1 from Mikey He 2026-12-16 (immigration questions proposed from saved facts and approved by the student; sexual orientation and transgender identity as their own categories): impact check done, 8 questions in `construction/plans/u2-profile-preferences-and-answers-change-request-1-questions.md` waiting for his answers; then design first, code, and the stop for his labels and Windows walkthrough); U2 NFR Design approved by Mikey He 2026-12-16; U2 NFR Requirements approved by Mikey He 2026-12-16; U2 Functional Design approved by Mikey He 2026-12-16; U6 Code Generation approved by Mikey He 2026-12-16, Eesha Kamran's review pending; U1 Code Generation at checkpoint 4, waiting for Eesha Kamran's review of checkpoints 3 and 4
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

## Eesha Kamran's Reviews (rule 4)
| Item | Status |
| --- | --- |
| U1 Code Generation checkpoint 3 (steps 10-13, commit `d25ea0e`) | Pending |
| U1 Code Generation checkpoint 4 (steps 14-19, commit `011eb3b`, the CI trigger change `0b64f8d` and the log fix `071099b` from the first CI run) | Pending |
| U6 Functional Design (approved by Mikey He 2026-12-15; `construction/u6-fixtures-tests-and-demo/functional-design/`, uncommitted) | Pending |
| U6 NFR Requirements (approved by Mikey He 2026-12-15; `construction/u6-fixtures-tests-and-demo/nfr-requirements/`, uncommitted). Includes changes to U1 material made on the U6 branch (list below) | Pending |
| U6 NFR Design (approved by Mikey He 2026-12-15; `construction/u6-fixtures-tests-and-demo/nfr-design/`). The three U6 design stages are pushed together on `u6-fixtures-tests-and-demo` for her review | Pending |
| U6 Code Generation plan (approved by Mikey He 2026-12-15, answers B, B, A, A; `construction/plans/u6-fixtures-tests-and-demo-code-generation-plan.md`). Includes the Question 2 B change to U6 Functional Design: BR-CHK-5 changed, BR-SC7-9 added, `Top3Record` in `domain-entities.md`, `business-logic-model.md` 4.8. Committed with checkpoint 1 | Pending |
| U6 Code Generation checkpoint 1 (steps 1-5: `openReadOnly` and `SchemaTooOldError` in `src/db.ts`, project configuration with `@playwright/test` 1.66.0, the `check:deps` demo check, `demo/schemas.ts` with P20; design details from step 5 in `domain-entities.md` sections 7, 9, 11 and patterns 4.4) | Pending |
| U6 Code Generation checkpoint 2 (steps 6-11: applicants, résumés and cover letters, fixture pages and catalog, answer key, messages, postings, fixture checks; change request 1 with its questions file and change request 2, including their design changes) | Pending |
| U6 Code Generation checkpoint 3 (change request 3 with its questions file and design changes: frontend-components.md section 7, BR-FORM-15, BR-KEY-7, the catalog's `behavior` and `dependsOn`; steps 12-14: `demo/runs.ts` and `demo/serve.ts`, `demo/save.ts` with the copy's journal mode checked instead of set (patterns 1.2 step 3), Playwright config, worker fixture and page tests), and the fix from Mikey He's manual check: names on form 2's end-of-body lists, the full State list, the U3 open items in `unit-of-work.md` | Pending |
| U6 Code Generation checkpoint 4 (steps 15-19: the scorer in `demo/score/`, `demo/score.ts`, `demo/checklist.ts`, `demo/report.ts` with the design details in `business-logic-model.md` section 4.10; the page tests and timed budgets in CI; `README.md`, `fixtures/README.md`, `demo:key`, the code summary; U1 changes: the performance test runs alone and a property time limit; commits `1e5d3cc`, `90fdd1c`, `e4aae05`, `f0df8ab` and the approval follow-up narrowing the time limit) | Pending |
| U2 Functional Design (approved by Mikey He 2026-12-16: plan Q1-Q20, clarifications CQ1-CQ3; the FR-3.3 and US-3.2 wording, requirements version 2.5; U6 change request 4 and three planned U1 contract changes; commits `a38310e`, `98be006`, `b2fcd17`) | Pending |
| U2 NFR Requirements (approved by Mikey He 2026-12-16: plan Q1-Q11; `nfr-requirements.md` and `tech-stack-decisions.md`; commits `b3849af`, `2a82b85`) | Pending |
| U2 NFR Design (approved by Mikey He 2026-12-16: plan Q1-Q8, all A; `nfr-design-patterns.md` and `logical-components.md`; commits `c97800a`, `be62515`, `85f31dd`) | Pending |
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
| Done in U2 Code Generation step 2 (U2 Functional Design Q5 A): `confirm_profile_section` gets an optional `remove` list of `rec_` IDs | `server/src/core/schema.ts`, U1 `domain-entities.md` 3.5 (updated) | U2 Code Generation |
| Done in U2 Code Generation step 3, answer key regenerated (U2 Functional Design Q1 A, CQ1 A): label table entries `contact.full_name`, `contact.street`, `contact.city`, `contact.state`, `contact.postal_code`, `contact.website` | `server/src/core/labels.ts`, U1 `domain-entities.md` 6.2 open item (updated) | U2 Code Generation |
| Done in U2 Code Generation step 1 (U2 Functional Design Q17 A): `countWords` in `src/core/words.ts`, used by U2 and imported by the U6 scorer instead of its own `wordCount` | `server/src/core/words.ts`, `server/demo/score/normalize.ts` | U2 Code Generation |
| Done in U2 Code Generation step 7 (U2 NFR Design Q4 A): start-up check of the sensitive phrase table after the label table check | `server/src/lifecycle.ts` | U2 Code Generation |
| Done in U2 Code Generation step 4 (U2 NFR Design Q6 A): ESLint ban of `node:fs` in `src` outside `files.ts`, `db.ts`, `log.ts`, `lifecycle.ts` | `server/eslint.config.mjs` | U2 Code Generation |
| Done in U2 Code Generation step 12 (U2 NFR Design Q5 A): registry entries may declare `sampleFile` and `budgetMs`; the performance test generates the file and reads the budget; test data grows to 1,000 answers and 200 profile records; the performance test also waits briefly for a tool's log line, and the registry, wrapper and stdout tests use `list_rules` as their stub | `server/src/tools/registry.ts`, `server/test/performance.test.ts`, `server/test/helpers/seed.ts`, `server/test/registry.test.ts`, `server/test/wrapper.test.ts`, `server/test/stdout.test.ts` | U2 Code Generation |
| Done in U2 Code Generation step 4 (U2 NFR Requirements U2-TEST-1): per-file coverage thresholds for U2's files | `server/vitest.config.ts` | U2 Code Generation |
| Done in U2 Code Generation step 10 (decided there, recorded in U2 `nfr-design-patterns.md` 11 and `logical-components.md`): keyed-row helpers `getBy`, `deleteBy`, `updateBy` and `isUniqueViolation` for U2's stores | `server/src/db.ts` | U2 Code Generation |

## Carried into Build and Test
Items to report in the Build and Test summary, whatever the outcome.

| Item | Source |
| --- | --- |
| U1-PERF-1: `delete_my_data` measured about 1.1 s at the 95th percentile on the Windows runners (windows-2025: 1152 ms with Node 22.13.0, 1139 ms with Node 26.15.0) against the 200 ms budget. The budget is enforced only on Ubuntu with Node 26.15.0 (U1-PERF-5), where it measured 146 ms; the Build and Test summary reports the Windows numbers too, not only the enforced job | CI run 49722598181; Mikey He, 2026-12-16 |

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
- [ ] Functional Design - EXECUTE (per unit) - U1 COMPLETED 2026-12-15; U1 change request (run ownership for two sessions) APPROVED 2026-12-15; U6 COMPLETED 2026-12-15 (approved by Mikey He); U2 COMPLETED 2026-12-16 (approved by Mikey He; FR-3.3 and US-3.2 clarified)
- [ ] NFR Requirements - EXECUTE (per unit) - U1 COMPLETED 2026-12-15 (`construction/u1-foundation-and-contracts/nfr-requirements/`); U6 COMPLETED 2026-12-15 (approved by Mikey He); U2 COMPLETED 2026-12-16 (approved by Mikey He)
- [ ] NFR Design - EXECUTE (per unit) - U1 COMPLETED 2026-12-15 (`construction/u1-foundation-and-contracts/nfr-design/`; approved with its change list to approved documents and twelve extra choices); U6 COMPLETED 2026-12-15 (approved by Mikey He); U2 COMPLETED 2026-12-16 (approved by Mikey He)
- [ ] Infrastructure Design - SKIP
- [ ] Code Generation - EXECUTE (per unit) - U1 Part 1 Planning COMPLETED 2026-12-15 (plan approved); U1 Part 2 Generation at checkpoint 4 on branch `u1-foundation-and-contracts` (steps 1-18 done, step 19 local verification done; pull request and completion message wait for Eesha Kamran's review) (`construction/plans/u1-foundation-and-contracts-code-generation-plan.md`); U6 Part 1 Planning COMPLETED 2026-12-15 (plan approved by Mikey He); U6 Part 2 Generation COMPLETED 2026-12-16 on branch `u6-fixtures-tests-and-demo` (approved by Mikey He, with the time-limit follow-up done; the pull request comes after U1's merge and Eesha Kamran's review)
- [ ] Build and Test - EXECUTE

### OPERATIONS PHASE
- [ ] Operations - PLACEHOLDER

## Current Status
- **Lifecycle Phase**: CONSTRUCTION
- **Current Unit**: U6 Fixtures, Tests and Demo (owner Mikey He, reviewer Eesha Kamran), on branch `u6-fixtures-tests-and-demo`; U1 Foundation and Contracts waits for Eesha Kamran's review (below)
- **Current Stage**: U6 Code Generation Part 2 (`construction/plans/u6-fixtures-tests-and-demo-code-generation-plan.md`, approved by Mikey He 2026-12-15). Generation pushes at every checkpoint and stops for Mikey He after checkpoint 2 (fixture content) and at the end. Checkpoint 1 (steps 1-5) done and pushed. Checkpoint 2 (steps 6-11, with change request 1, fixture page patterns, answers B, A, A, A, and change request 2, realistic résumés and cover letters, both from Mikey He on 2026-12-16) done and pushed; fixture content approved by Mikey He 2026-12-16 with change request 3 (dropdown and search-field behaviors; answers A, A, A, A from Mikey He 2026-12-16). Checkpoint 3 (change request 3, steps 12-14) done and pushed; manual check by Mikey He 2026-12-16 found one fixture bug on form 2 (no names on the end-of-body lists in Claude in Chrome's element tree), fixed design first with a new page test. Steps 15-19 done without stopping (Mikey He's instruction): scorer core and shell, page tests and timed budgets in CI, documentation with `npm run demo:key`, local verification; CI run 49722598181 passed on all 7 jobs. Checkpoint 4 pushed; U6 Code Generation approved by Mikey He 2026-12-16 with one follow-up (the 20 s time limit only in the database test files), done and pushed. U2 Profile, Preferences and Answers started 2026-12-16 on branch `u2-profile-preferences-and-answers` (from `u6-fixtures-tests-and-demo` at `6c210d2`); Mikey He answers U2's questions. U2 Functional Design plan with 20 questions: `construction/plans/u2-profile-preferences-and-answers-functional-design-plan.md`, answered by Mikey He 2026-12-16; 3 clarification questions in `u2-profile-preferences-and-answers-functional-design-clarification-questions.md`, answered by Mikey He 2026-12-16. Design in `construction/u2-profile-preferences-and-answers/functional-design/`; FR-3.3 and US-3.2 clarified (requirements version 2.5); U6 change request 4 raised (answer key: Full name and five contact fields, made in U2 Code Generation). U2 Functional Design approved by Mikey He 2026-12-16. U2 NFR Requirements plan (`construction/plans/u2-profile-preferences-and-answers-nfr-requirements-plan.md`): inherited U1 requirements listed by ID, 11 questions on what is new for U2, answered by Mikey He 2026-12-16; `construction/u2-profile-preferences-and-answers/nfr-requirements/` written and approved by Mikey He 2026-12-16. U2 NFR Design plan (`construction/plans/u2-profile-preferences-and-answers-nfr-design-plan.md`): reused U1 patterns listed, 8 questions on the new patterns, answered by Mikey He 2026-12-16; `construction/u2-profile-preferences-and-answers/nfr-design/` written and approved by Mikey He 2026-12-16. U2 Code Generation plan (`construction/plans/u2-profile-preferences-and-answers-code-generation-plan.md`): 18 steps in 4 checkpoints, pushed at each for CI; stops only for the plan questions, the Windows walkthrough (checkpoint 3) and the completion message (Mikey He's instruction); plan approved by Mikey He 2026-12-16 (answers A, A, A, A; he labels the sensitive wordings himself at the checkpoint 3 stop); Part 2: checkpoints 1 (steps 1-4), 2 (steps 5-10) and 3 (steps 11-15) done and pushed; waiting for Mikey He's Windows walkthrough (`construction/u2-profile-preferences-and-answers/code/code-summary.md` section 1) and his labels of `server/test/fixtures/sensitive-wordings.json` (section 2) before checkpoint 4. Each top-3 is proposed by teammates in the group chat and recorded by Mikey He (Q2 B, BR-SC7-9); US-10.5 is checked when both are agreed. U6 Functional Design, NFR Requirements and NFR Design approved by Mikey He 2026-12-15 and pushed for Eesha Kamran's review.
- **Completed for U1**: Functional Design (approved 2026-12-15 after one change request; run-ownership change request approved 2026-12-15); NFR Requirements (approved 2026-12-15); NFR Design (approved 2026-12-15)
- **Next Step**: U1 waits for Eesha Kamran's checkpoint 3 review (steps 10-13) and checkpoint 4 review (steps 14-19); if she asks for changes, they are handled as a change request; then the pull request to `main` and the completion message. Meanwhile U6 starts on branch `u6-fixtures-tests-and-demo` (created from `u1-foundation-and-contracts`), in the order U6, U2, U4, U5, U3, then Build and Test Merge order: U1's pull request is merged before U6's, with a merge commit and no squash, so U6's branch is never rebased (U6 Code Generation plan Q3 A) (U1 material changed on the U6 branch, above).
- **Roles (plan Q1 A, CQ1 A; review rule changed 2026-12-15, working agreement 4)**: Mikey He builds, answers the questions, approves each stage gate and opens every pull request; Eesha Kamran reviews each finished stage afterwards and must review before any merge to `main`; Tifany Martinez leads the presentation and demo video with Chen Chen and Liaba Gondal
- **Status**: U1 Code Generation at checkpoint 4; local checks passed. Spike complete: works with limits on Windows and macOS; fallback not triggered (browser mode stays U3's default, `fill_sheet` the fallback). Open items for later units: a "Full name" label entry (U2 profile fields, U6 fixture labels); U3 must type real keystrokes on React-style inputs (U6 BR-FORM-4; `unit-of-work.md` U3); spike notes for U2, U3 and U6 in `spike-result.md`. Accepted limitation: a crashed session whose PID is reused keeps its run open up to 24 hours
