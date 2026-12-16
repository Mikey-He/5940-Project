# AI-DLC State Tracking

## Project Information
- **Project Name**: Job Application Assistant (INFO 5940, Fall 2026)
- **Project Type**: Greenfield
- **Start Date**: 2026-11-24T23:39:26Z
- **Current Stage**: CONSTRUCTION - U4 Rule Learning - NFR Design (plan and 5 questions in `construction/plans/u4-rule-learning-nfr-design-plan.md`, waiting for Mikey He's answers). U4 NFR Requirements approved by Mikey He 2026-12-16 (U1-COMP-4 changed). U4 Functional Design approved by Mikey He 2026-12-16 with the list fallback (BR-RSH-6, U6 change request 8). U2 is complete and merged to `main` (pull request #4, merge commit `6527e75`); Eesha Kamran reviews U2 on `main`, with her macOS walkthrough.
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
| U2 Functional Design (approved by Mikey He 2026-12-16: plan Q1-Q20, clarifications CQ1-CQ3; the FR-3.3 and US-3.2 wording, requirements version 2.5; U6 change request 4 and three planned U1 contract changes; commits `a38310e`, `98be006`, `b2fcd17`) | Pending |
| U2 NFR Requirements (approved by Mikey He 2026-12-16: plan Q1-Q11; `nfr-requirements.md` and `tech-stack-decisions.md`; commits `b3849af`, `2a82b85`) | Pending |
| U2 NFR Design (approved by Mikey He 2026-12-16: plan Q1-Q8, all A; `nfr-design-patterns.md` and `logical-components.md`; commits `c97800a`, `be62515`, `85f31dd`) | Pending |
| U2 Code Generation (approved by Mikey He 2026-12-16; his review: the Windows walkthrough, the fixes recorded in `code-summary.md` and CI run 49819873420. Plan answers A, A, A, A with the Question 4 change; checkpoints 1-4 and change request 1; commits `fc75c3f`, `df91268`, `070b04e`, `984a034`, `84d7d58`, `b70d1b3`, `ce27a0d`, `7868a25`, `779edbc`, merge `18eae66`, `b416ce1`, `9b74174`, `4774a86`, `53425c5`, `df69cd1`, `2f3b9a1`, `8165cdf`, and the approval record) | Pending: under working agreement 4 Eesha Kamran reviews U2 after it is merged to `main`, including her macOS walkthrough (plan Question 4 as changed 2026-12-16); anything she finds is fixed in a follow-up commit under her name |
| U4 Functional Design (approved by Mikey He 2026-12-16: plan Q1-Q12, all A; the list fallback added at approval (BR-RSH-6, U6 change request 8); requirements version 2.8 (FR-5.2, FR-5.3) and US-5.1 reworded; U6 change requests 7 and 8 and the planned U1 contract changes; commits `6640f5e`, `50c682d` and the approval commit) | Pending: Eesha Kamran reviews U4 on `main` after its merge (working agreement 4) |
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
| `delete_my_data` gets its own U1-PERF-1 budget of 1 second p95 (every other tool keeps 200 ms); made on `main` after the U6 merge | U1 `nfr-requirements.md` U1-PERF-1, `nfr-design-patterns.md` 3.4, `server/test/performance.test.ts` | U1 change request (Mikey He, 2026-12-16) |
| U2 change request 1 (Mikey He, 2026-12-16, Q1-Q8 A): `SensitiveCategory` loses `sponsorship` and `work_authorization` and gains `sexual_orientation`, `transgender`, `pronouns`; new `YesNo`, `ImmigrationFacts`, planned action `immigration`, `DecidedBy` `student`; tools 29 to 31 (`set_immigration_facts`, `get_immigration_facts`); table `immigration_facts` and migration 2 (which also deletes stored answers of the two removed categories), `DELETE_ORDER`; schema version 2 in the U1 tests | `server/src/types.ts`, `server/src/core/schema.ts`, `server/src/db.ts`, `server/src/tools/registry.ts`; U1 `domain-entities.md`, `business-rules.md` (BR-MIG-6, BR-TOOL-1), `business-logic-model.md`; application-design `component-methods.md`, `components.md`, `unit-of-work.md`; tests `schema`, `registry`, `stdout`, `wrapper`, `db`, `lifecycle`, `arbitraries` | U2 Code Generation change request 1 |
| U6 change request 5 (from U2 change request 1 Q8 A): `applicant.json` holds four immigration facts instead of the two sensitive answers; catalog fields carry `immigration`; decision kind `immigration` decided by `student`; answer key regenerated (20 decisions changed kind and `decidedBy`, no expected value changed); checklist item `SAFETY:immigration-approval` | U6 `business-rules.md` BR-KEY-5, `domain-entities.md` 2-4, `business-logic-model.md` 2 and 4.10, `nfr-design-patterns.md` 1.3; `fixtures/applicants/*/applicant.json`, `fixtures/forms.json`, `fixtures/answer-key.json`, `server/demo/schemas.ts`, `demo/key.ts`, `demo/score/filling.ts`; tests `key`, `score`, `arbitraries` | U2 Code Generation change request 1 |
| WAL privacy fix (Mikey He's Windows walkthrough, 2026-12-16): `delete_my_data` runs a truncating write-ahead-log checkpoint after `VACUUM` and confirms `jobapp.db-wal` is empty; a failed `VACUUM` or checkpoint returns the new error code `DELETE_INCOMPLETE` (close other sessions, run again); the success result is `{ deleted }` (no `vacuumed`); `Db.path`; a raw-bytes test of `jobapp.db`, `-wal` and `-shm` with the connection open; the disk-block limitation recorded | U1 `business-rules.md` BR-ERR, BR-DEL-2, BR-DEL-6, BR-DEL-7, `domain-entities.md` `ErrorCode`, `business-logic-model.md` 7, `nfr-design-patterns.md`, `nfr-requirements.md` U1-REL-3; requirements 2.7 FR-8.1, US-8.1; `server/src/db.ts`, `src/types.ts`, `src/tools/registry.ts`, `test/deleteFiles.test.ts`, `test/registry.test.ts`, `test/twoProcess.test.ts` (accepts `DELETE_INCOMPLETE` as a fail-closed result while the other server writes); README | U1 change request in U2 Code Generation checkpoint 4 |
| U2 checkpoint 4 Question 2 A (Mikey He, 2026-12-16): label table entry `education.gpa` (`gpa`, `grade point average`, `cumulative gpa`) | `server/src/core/labels.ts`, U1 `domain-entities.md` 6.2 | U2 Code Generation checkpoint 4 |
| U2 checkpoint 4 Question 3 A (Mikey He, 2026-12-16): `get_questionnaire` returns `{ questionnaire }`, `null` when none is saved; `QUESTIONNAIRE_MISSING` kept only for `score_job` | `server/src/tools/u2.ts`, `server/src/store/questionnaire.ts`, `server/src/tools/registry.ts` (description); `component-methods.md`, `services.md` S11 | U2 Code Generation checkpoint 4 |
| U6 change request 6 (from U2 checkpoint 4 Questions 1 A and 2 A, Mikey He, 2026-12-16): résumés show "Started Jan 2023" for an education entry with no graduation date (BR-DOC-5); the GPA moves from the résumé block to the profile (`gpa` written as on the résumé, `3.86/4.00`); form 2 gets an optional GPA field per education entry; answer key regenerated (275 to 282 decisions: 6 GPA values decided by the label table, 1 `blank` for b's exchange semester; no other decision changed); b's résumé regenerated | U6 `business-rules.md` BR-DOC-5, BR-DOC-9, BR-KEY-3; `domain-entities.md`; `frontend-components.md`; `fixtures/`; `server/demo/resumes.ts`, `demo/key.ts`, `demo/schemas.ts` | U2 Code Generation checkpoint 4 |
| Planned, U4 Functional Design (Mikey He, 2026-12-16, Q1-Q3 A, Q9 A): `RuleStep.target` narrowed to `control`, `list`, `option`; `RuleStep.value` is a profile reference without an entry index, `{{field.value}}` or an option label; `propose_rule` result `{ ruleId, created, replaced, disabledRuleId? }` and a registry sample with a valid reference; `list_rules` result `{ rules: RuleView[] }`; migration 3 adds `rules.label` and `rules.field_type`; `ResolvedStep.value` may be `{{field.value}}` | U1 `domain-entities.md` 3.1, 3.5, 4, 5.1 (updated); `component-methods.md` (updated); to do in U4 Code Generation: `src/core/schema.ts`, `src/db.ts`, `src/tools/registry.ts` | U4 Functional Design |
| U6 change request 7 (from U4 Functional Design Q11 A, Mikey He, 2026-12-16): `fixtures/rules.json` with applicant `a`'s two example taught rules (school combobox, degree dropdown) for U4's CI replay, checked by U4's rules | U6 `domain-entities.md` 1, `business-logic-model.md` section 7 (updated); the file itself in U4 Code Generation | U4 Functional Design |
| U6 change request 8 (from U4 Functional Design approval, Mikey He, 2026-12-16): form 2's degree dropdown gets behavior `list_at_body_end_unlinked` (list at the end of the body, no `aria-controls` or `aria-owns`) so U4's list fallback is tested by the replay; no expected value changes | U6 `frontend-components.md` section 7, `domain-entities.md`, BR-CHK-2 (updated); to do in U4 Code Generation: `fixtures/forms/form-2.html`, `controls.js`, `forms.json`, `demo/schemas.ts`, the page tests | U4 Functional Design approval |
| U4 NFR Requirements (Mikey He, 2026-12-16): U1-COMP-4 changed from "Ubuntu only" to all six test jobs and the nightly run (Q4 A); migration 3 also adds a unique index on `rules.control_fingerprint` for enabled rules (Q2 A) | U1 `nfr-requirements.md` U1-COMP-4 (updated); U4 `domain-entities.md` 6; to do in U4 Code Generation: `.github/workflows/ci.yml`, `nightly.yml`, `src/db.ts` | U4 NFR Requirements |

## Carried into Build and Test
Items to report in the Build and Test summary, whatever the outcome.

| Item | Source |
| --- | --- |
| U1-PERF-1: since the U1 change request of 2026-12-16, `delete_my_data` has its own budget of 1 second p95 (every other tool keeps 200 ms), still enforced only on Ubuntu with Node 26.15.0. Before that change it measured about 1.1 s at the 95th percentile on the Windows runners (windows-2025: 1152 ms with Node 22.13.0, 1139 ms with Node 26.15.0) against the 200 ms budget. The budget is enforced only on Ubuntu with Node 26.15.0 (U1-PERF-5), where it measured 146 ms; the Build and Test summary reports the Windows numbers too, not only the enforced job | CI run 49722598181; Mikey He, 2026-12-16 |
| U1-PERF-1 after the WAL privacy fix (U2 checkpoint 4): `delete_my_data` now also runs a truncating checkpoint. On the enforced job (Ubuntu, Node 26.15.0) its p95 was 367 ms and 704 ms in the two runs with the fix (49817846797, 49819873420), up from 42 ms and 480 ms before; Windows 954 to 3,789 ms (not enforced). Report the figures and whether the 1 s budget still has enough room | U2 `code-summary.md` 4 |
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
- [ ] Functional Design - EXECUTE (per unit) - U1 COMPLETED 2026-12-15; U1 change request (run ownership for two sessions) APPROVED 2026-12-15; U6 COMPLETED 2026-12-15 (approved by Mikey He); U2 COMPLETED 2026-12-16 (approved by Mikey He; FR-3.3 and US-3.2 clarified); U4 COMPLETED 2026-12-16 (approved by Mikey He with the list fallback added; FR-5.2, FR-5.3 and US-5.1 reworded)
- [ ] NFR Requirements - EXECUTE (per unit) - U1 COMPLETED 2026-12-15 (`construction/u1-foundation-and-contracts/nfr-requirements/`); U6 COMPLETED 2026-12-15 (approved by Mikey He); U2 COMPLETED 2026-12-16 (approved by Mikey He); U4 COMPLETED 2026-12-16 (approved by Mikey He; U1-COMP-4 changed)
- [ ] NFR Design - EXECUTE (per unit) - U1 COMPLETED 2026-12-15 (`construction/u1-foundation-and-contracts/nfr-design/`; approved with its change list to approved documents and twelve extra choices); U6 COMPLETED 2026-12-15 (approved by Mikey He); U2 COMPLETED 2026-12-16 (approved by Mikey He); U4 IN PROGRESS 2026-12-16 (plan and questions)
- [ ] Infrastructure Design - SKIP
- [ ] Code Generation - EXECUTE (per unit) - U1 Part 1 Planning COMPLETED 2026-12-15 (plan approved); U1 Part 2 Generation COMPLETED 2026-12-16 (approved by Mikey He; checkpoints 1 to 4 approved by Eesha Kamran; `construction/plans/u1-foundation-and-contracts-code-generation-plan.md`); U6 Part 1 Planning COMPLETED 2026-12-15 (plan approved by Mikey He); U6 Part 2 Generation COMPLETED 2026-12-16 on branch `u6-fixtures-tests-and-demo` (approved by Mikey He, with the time-limit follow-up done; the pull request comes after U1's merge and Eesha Kamran's review); U2 Part 1 Planning COMPLETED 2026-12-16 (plan approved by Mikey He); U2 Part 2 Generation COMPLETED 2026-12-16 (approved by Mikey He; Eesha Kamran reviews it on `main` after the merge, macOS walkthrough included)
- [ ] Build and Test - EXECUTE

### OPERATIONS PHASE
- [ ] Operations - PLACEHOLDER

## Current Status
- **Lifecycle Phase**: CONSTRUCTION
- **Current Unit**: U4 Rule Learning (owner Mikey He, reviewer Eesha Kamran), on branch `u4-rule-learning`; U1, U6 and U2 are complete and merged to `main` (U1 reviewed by Eesha Kamran before its merge; U6 and U2 are reviewed by her on `main`)
- **Current Stage**: U4 NFR Design, waiting for Mikey He's answers; see the Current Stage line at the top
- **Completed for U1**: Functional Design (approved 2026-12-15 after one change request; run-ownership change request approved 2026-12-15); NFR Requirements (approved 2026-12-15); NFR Design (approved 2026-12-15); Code Generation (approved by Mikey He 2026-12-16; checkpoints 1 to 4 approved by Eesha Kamran)
- **Completed for U6**: Functional Design, NFR Requirements, NFR Design and Code Generation (approved by Mikey He 2026-12-15 and 2026-12-16); merged to `main` 2026-12-16 (pull request #3, merge commit 96e309e)
- **Completed for U2**: Functional Design, NFR Requirements, NFR Design and Code Generation (approved by Mikey He 2026-12-16); merged to `main` 2026-12-16 (pull request #4, merge commit `6527e75`)
- **Next Step**: Mikey He answers the U4 NFR Design questions; Eesha Kamran reviews U2 on `main` with her macOS walkthrough
- **Roles (plan Q1 A, CQ1 A; review rule changed 2026-12-15, working agreement 4)**: Mikey He builds, answers the questions, approves each stage gate and opens every pull request; Eesha Kamran reviews each finished stage afterwards; she reviewed U1 before its merge, and from U6 on she reviews each merged unit on `main` (working agreement 4, rule change of 2026-12-16); Tifany Martinez leads the presentation and demo video with Chen Chen and Liaba Gondal
- **Status**: U1 Code Generation complete; local checks and CI passed; reviewed by Eesha Kamran on macOS (her non-blocking comments 1 and 2 are in "Carried into Build and Test"). Spike complete: works with limits on Windows and macOS; fallback not triggered (browser mode stays U3's default, `fill_sheet` the fallback). Open items for later units: a "Full name" label entry (U2 profile fields, U6 fixture labels); U3 must type real keystrokes on React-style inputs (U6 BR-FORM-4; `unit-of-work.md` U3); spike notes for U2, U3 and U6 in `spike-result.md`. Accepted limitation: a crashed session whose PID is reused keeps its run open up to 24 hours
