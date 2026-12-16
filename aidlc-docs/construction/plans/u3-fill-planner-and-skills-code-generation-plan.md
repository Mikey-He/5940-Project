# U3 Fill Planner and Skills - Code Generation Plan

**Unit**: U3 Fill Planner and Skills (owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u3-fill-planner-and-skills`
**Stage**: CONSTRUCTION - Code Generation (Part 1 Planning, then Part 2 Generation)
**Inputs**:
- `construction/u3-fill-planner-and-skills/functional-design/`, `nfr-requirements/` and `nfr-design/`, all approved by Mikey He 2026-12-16. Infrastructure Design is skipped, as in the workflow plan.
- `unit-of-work.md`, `unit-of-work-story-map.md`, `component-methods.md` (C2, C5, C10, C11)
- `requirements.md` (version 2.12) and `stories.md`
- U1, U2, U4, U5 and U6 code on this branch (from `main` at `20e6600`)
- U6 fixtures (`fixtures/forms/`, `fixtures/applicants/`, `fixtures/rules.json`, `fixtures/answer-key.json`) and the demo scorers (`server/demo/score/`)

**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)
**Working rule (Mikey He, 2026-12-16, from U4)**: push at every checkpoint so CI runs. Stop only where his input is needed: these plan questions, the walkthrough on Windows (checkpoint 5), and the completion message.

**This plan is the single source of truth for U3 Code Generation.**
- Steps run in the order below.
- Each step is checked `[x]` in the same interaction in which it is finished.
- A design decision made while generating is written into the design documents before more code (working agreement 2).

## Planning Checklist (Part 1)

- [x] P1. Analyze the unit context. Design artifacts, story map, dependencies, interfaces and the code on `main` read. The unit is ready: Functional Design, NFR Requirements and NFR Design approved by Mikey He 2026-12-16.
- [x] P2. Create this plan with numbered steps, exact paths, story traceability and questions.
- [x] P3. Mikey He answers the questions below. Check the answers for gaps and contradictions.
- [x] P4. Update the plan with the answers. Mikey He approves the whole plan and its step sequence.
- [x] P5. Log the approval in `audit.md` and update `aidlc-state.md` (Part 1 complete).
  - 2026-12-16: Q1 and Q2 answered A by Mikey He; no gap or contradiction. Plan and step sequence approved by Mikey He.

## Unit Context

**Stories** (`unit-of-work-story-map.md`):
- **Primary:** US-2.1 to US-2.5, US-4.2, US-7.1, US-7.2 and US-9.4.
- **Supporting:**
  - US-3.2 (sensitive fields by exact match only) and US-4.3 (save an answer with a scope);
  - US-5.2 (reuse a fix) and US-9.2 (a fix stopped working);
  - US-9.1 (a résumé file changed or moved);
  - US-10.4 (the scorer, change request 12);
  - US-11.1 (log the application) and US-12.4 (compare jobs before filling).

**Dependencies**:
- **U1:** the run tables, `withWrite`, `runOwner.ts`, `lifecycle.ts`, the tool layer, `core/schema.ts`, `types.ts`, `core/labels.ts` and `core/fingerprint.ts`, `log.ts`, and the test harnesses (generators, seed, two-process, performance) and CI.
- **U2:** `core/sensitive.ts` (`classify`, `answerFor`), `core/profile.ts` (`flatten`), `store/profile.ts`, `store/sensitive.ts`, and the answer, immigration and document tools that Claude calls.
- **U4:** `core/rules.ts` (`resolveSteps`, `expectedReadBack`), `core/ruleSafety.ts` (`valuesMatch`, eligibility), `store/rules.ts` (`noteReadBack`), the teach-a-fix skill, and `test/replay/readField.ts` and `executor.ts`.
- **U5:** `log_application`.
- **U6:** the fixture forms and server, the applicants, `rules.json`, the answer key, and the SC1, SC2 and SC4 scorers.

**Interfaces U3 provides**:

| Consumer | Interface |
| --- | --- |
| Claude (fill-application skill) | `plan_fill`, `record_fill_result`, `undo_page`, `close_run`, as changed by the U3 contract table |
| U1 | The real kept-page store behind `clearKeptOriginals`; parts 4 and 5 of the two-process test |
| U4 | `noteReadBack` called in the verified transaction; the teach offer that hands over to teach-a-fix |
| U6 | `run_fields` outcomes with change request 12's codes, read by the SC1, SC2 and SC4 scorers |

**Entities owned**: rows of `runs`, `run_pages` and `run_fields`, and the kept-page store in memory. There is no migration.

**Service boundaries**:
- U3's server code is bundled into `dist/index.js`, which is rebuilt and committed at each checkpoint (U1-MAINT-4).
- `read-back.js` is not bundled: it ships in the skill folder, and its copy is in `SKILL.md`.

## Code Location

| What | Path (under `plugins/job-application-assistant/`) |
| --- | --- |
| Pure cores | `server/src/core/usStates.ts`, `server/src/core/plan.ts`, `server/src/core/review.ts` |
| Run store and kept-page store | `server/src/store/runs.ts` (statements in `server/src/db.ts`, beside U4's and U5's) |
| Tool handlers | `server/src/tools/u3.ts` (registry entries in `server/src/tools/registry.ts`) |
| Skill and script | `skills/fill-application/SKILL.md`, `skills/fill-application/read-back.js` |
| Unit and property tests | `server/test/u3/*.test.ts`, `server/test/u3/arbitraries.ts` |
| Page and replay tests | `server/test/pages/readBack.spec.ts`, `server/test/replay/fill.spec.ts`, `server/test/replay/readField.ts` (extended) |
| U1 files changed | `server/src/types.ts`, `server/src/core/schema.ts`, `server/src/tools/registry.ts`, `server/src/tools/wrapper.ts`, `server/src/lifecycle.ts`, `server/vitest.config.ts`, `server/test/arbitraries.ts`, `server/test/helpers/seed.ts`, `server/test/performance.test.ts`, `server/test/twoProcess.test.ts`, `server/test/registry.test.ts`, `server/test/stdout.test.ts`, `server/test/schema.test.ts` |
| U6 files changed (change request 12) | `server/demo/score/outcomes.ts`, `server/test/demo/score.test.ts` |
| Repository files | root `README.md` |
| Design documents updated with the code | U1 `domain-entities.md`, `component-methods.md`, `business-rules.md` and `nfr-design-patterns.md` 3.4; `inception/application-design/unit-of-work.md` (the file tree) |
| Code summary (markdown only) | `aidlc-docs/construction/u3-fill-planner-and-skills/code/code-summary.md` |

## Defaults Chosen in This Plan

Mikey He may change any of these with his answers.

1. **Local checks at each checkpoint**, as in U1 to U6, on the installed Node 24. CI covers Node 22.13.0 and 26.15.0 on Windows, macOS and Ubuntu. The checks are:
   - `npm ci`, build (bundle committed), `build:demo`;
   - type check, lint, format check;
   - `npm audit`, `check:deps`;
   - `npm run test:coverage`, `npm run test:pages` and `npm run test:replay`.
2. **U1 and U6 changes first** (checkpoint 1). The contract changes and change request 12 come before any U3 handler. The U1 design documents are updated in the same step as the code, and each change is ticked in the U1 changes table of `aidlc-state.md`.
3. **No stubs left**: U3 replaces the last four stubs. The stub test in `registry.test.ts` becomes "no tool is a stub" (BR-ERR-5), and `stdout.test.ts` calls `undo_page` with an unknown run and expects `NOT_FOUND` (an unknown run) instead of `NOT_IMPLEMENTED`. The stub code path in the wrapper stays, covered by a test-only entry.
4. **Skill description**: the fill skill's front matter no longer says "the page open in Chrome". It says Claude opens the address in its own tab (BR-TAB-1), so Claude does not try to use the student's tab.
5. **Budgets**: every U3 tool keeps the 200 ms default (U3-PERF-1).
6. **Commits**: one commit per checkpoint (more if CI needs a fix), with the plan, state and audit updates and the Co-Authored-By line.
7. **Pull request**: opened from `u3-fill-planner-and-skills` into `main` after Mikey He approves U3 Code Generation, and merged with a merge commit after CI passes. Eesha Kamran reviews on `main` afterwards and repeats the walkthrough on macOS (working agreement 4).

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How is the U3 walkthrough (U3-TEST-6) set up on Windows?

A) The same safety rules as the U2, U4 and U5 walkthroughs:
- **Data folder:** first check that the plugin's data folder holds no real data. At the end, "delete all my data", then search the data folder for the walkthrough's values, so it is empty before and after.
- **Forms:** served locally with `npm run demo:serve`. Claude opens each form's `localhost` address in its own tab.
- **Applicants:**
  - Applicants `a` and `b` are set up with the set-up-profile skill from `fixtures/applicants/<id>/`: profile from `resume.pdf`, sensitive answers, the four immigration facts, saved answers, and the résumé and cover letter registered.
  - Between the two applicants, the data is deleted.
  - Nothing is loaded into the database by script.
- **Fixes:** taught during the walkthrough with the teach-a-fix skill, from the review list's offer. `fixtures/rules.json` is not loaded.
- **Script:** Claude writes it into `code-summary.md` at checkpoint 5, following U3-TEST-6, including the permission modes and the NFR-1.1 stopwatch. You record pass or fail and the times per line.

B) As A, but a script loads each applicant's profile and `fixtures/rules.json` into the database, to save setup time

C) Other (please describe after [Answer]: A. Reason: setting up through the skills and teaching fixes live tests the real student flow, and nothing writes the database outside the tools. The data folder must be empty before and after, as in U2, U4 and U5. (Mikey He, 2026-12-16) tag below)

Recommendation: A - it adds no code that writes the database outside the tools, and it rehearses the demo's order: set up, fill, teach, fill again. The scripted fill test (U3-TEST-3) already checks the planner with `rules.json` loaded.

[Answer]:

## Question 2
What happens if the walkthrough shows that Claude in Chrome cannot do something the design relies on? Examples: the page script tool refuses the read-back script, an "Add" control cannot be clicked, or a custom dropdown's value cannot be read.

A) Stop and ask, then fix design first:
- The walkthrough records it as a finding with what was seen.
- I stop with a clarification question in a question file before changing anything, as for U5's finding 1.
- After your answer, the design documents change first, then the code. The changed part is walked through again.
- The fill sheet stays the student's fallback meanwhile.

B) Switch the affected step to the fill sheet in code without asking, and record it

C) Other (please describe after [Answer]: A. Reason: the fill depends on those three abilities, so if one fails the design has to change first, as with U5's finding 1. Stop and ask me, and I will answer quickly. (Mikey He, 2026-12-16) tag below)

Recommendation: A - these are the parts of U3 that only a real browser can prove, and each workaround changes what the student sees. Your decision should come before any code changes.

[Answer]:

## Generation Steps (Part 2)

### Checkpoint 1 - U1 contract changes, U6 change request 12

- [x] Step 1 - `src/types.ts` and `src/core/schema.ts`, the contract changes of U3 `domain-entities.md` 12:
  - `Field.markedSensitive` and `Field.entryHeading`;
  - phase `filled`: `approvedValues` and `notTyped`;
  - `ReadBack.failed` and `ReadBack.long` (each only with `value: null`);
  - the results of `plan_fill`, `record_fill_result` (both phases), `undo_page` and `close_run`, and the `ReviewList` type;
  - the outcome and reason codes.

  Schema tests updated. Stories: US-2.1, US-2.2, US-7.1.
  - Done 2026-12-16: `Field.entryHeading` and `markedSensitive`; `ReadBack.failed` and `long` (only with `value: null`, never both); `ApprovedValue`, `NotTyped`, `FieldOutcome`, `ReasonCode`, `SectionToAdd`, `LabelGroup`, `ReviewList` and the four result types; phase `filled` takes `approvedValues` and `notTyped` (refused in `verified`; a ref may not be both approved and untyped, and an untyped ref has no original). `originalValues` may now be empty, because every planned field can be left untyped (DE 7 updated). The stored `run_fields.outcome` keeps its machine-code format, because U6's tests and saved demo databases read it; U3 writes only the six codes. Generators and schema tests extended (140 pass).
- [x] Step 2 - `src/tools/registry.ts`, `src/tools/wrapper.ts` and `src/lifecycle.ts`:
  - `ToolContext` gains `self` and `processExists`;
  - registry entries may declare `setup` (NFR Design Q1 A);
  - the U3 samples match the new schemas (the stubs stay until step 7).

  Tests updated. U1 design documents updated: `domain-entities.md`, `component-methods.md`, `business-rules.md` (the re-plan transition, BR-MEM extended, the bracket key notation, the outcome codes) and `nfr-design-patterns.md` 3.4 (`setup`).
  - Done 2026-12-16: `ToolContext.self` and `processExists`; `ToolLayerDeps` takes both (lifecycle passes its server and `processExists`; a test that leaves them out gets a fresh `srv_` instance and "every process exists", U1's when-unsure rule); `ToolEntry.setup` (`SetupCall[]`). Two wrapper tests. Documents: U1 `domain-entities.md` (`Field`, `ReadBack`, `ApprovedValue`, `NotTyped`, `record_fill_result`, kept entity, `run_fields.outcome`, key notation), `business-rules.md` (re-plan row, BR-MEM-1), `nfr-design-patterns.md` 3.4 and 5.7; `component-methods.md` (types, results, key notation). Samples unchanged: they already match the new schemas.
- [x] Step 3 - U6 change request 12: `server/demo/score/outcomes.ts` takes the final lists; `test/demo/score.test.ts` covers each code. Story: US-10.4.
  - Done 2026-12-16: `PROVISIONAL_OUTCOMES` renamed `OUTCOMES` with change request 12's lists (`demo/score.ts` and the tests follow); the demo scenario helper writes `flagged` instead of the provisional `unknown`; the score property generates U3's six codes; a new test pins each code to its lists, and that `unknown` is no longer flagged.
  - Checkpoint 1: local checks; the U1 and U6 changes tables ticked; commit and push; CI on all jobs.
  - Local checks 2026-12-16: `npm ci`, build, `build:demo`, typecheck, lint, format check, `npm audit` (0 vulnerabilities), `check:deps`, 1,096 tests passed and 14 skipped with coverage, 37 page tests, 15 replay tests.

### Checkpoint 2 - Pure cores

- [x] Step 4 - `src/core/usStates.ts`: the 50 states and DC, and the symmetric match. Tests and property P-U3-10 (state table part). U3-COMP-2.
- [x] Step 5 - `src/core/plan.ts`, `planPage`:
  - BR-PLN-1's order and BR-PLN-2 to BR-PLN-7;
  - the section kind and entry number from `section` and `entryHeading` (BR-ENT-0 to BR-ENT-3);
  - option matching (BR-OPT);
  - `{{field.value}}` from the profile;
  - reasons, `sectionsToAdd`, and the expected values.

  Example tests (U3-TEST-5: form 3's "School 1" under "Education" gives `fixtures/rules.json`'s fingerprint and entry 0; state codes) and properties P-U3-1 to P-U3-5 and P-U3-10. 90% branch coverage. Stories: US-2.1, US-2.2, US-2.3, US-3.2, US-4.2, US-5.2.
- [x] Step 6 - `src/core/review.ts`:
  - `alreadyFilled` (BR-REF-1);
  - outcomes, including `notTyped`, `failed` and `long` (`domain-entities.md` 8);
  - the review list: groups, `disabledRules`, `teachOffer` with U4's eligibility, `ready`, and BR-APR-9's limits.

  Example tests and properties P-U3-6 and P-U3-7. 90% branch coverage. Stories: US-7.1, US-9.2.
  - `vitest.config.ts`: U3's per-file thresholds (U3-TEST-1). `test/u3/arbitraries.ts` and `test/arbitraries.ts` extended (U3-TEST-2).
  - Checkpoint 2: local checks; bundle rebuilt; commit and push; CI on all jobs.
  - Done 2026-12-16 (steps 4 to 6):
    - `usStates.ts`: 51 entries, `stateCode`, `sameState` (symmetric by construction); 4 tests with P-U3-10's state part.
    - `plan.ts`: `planPage(fields, profile, saved, rules)` returns the plan, the expected values, the reason code of every blank or `ask_claude` field and `sectionsToAdd`; helpers `matchOption`, `needsFieldValue`, `withFieldValue`, `uploadKind`, `headingNumber`, `entryCounts`, `indexedKey`, `REASON_TEXT`. 27 tests with P-U3-1 to P-U3-5 and P-U3-10's option part.
    - `review.ts`: `checkFilled` (3.2 steps 2 to 4), `keptValues`, `alreadyFilled`, `outcomes`, `ruleChecks`, `reviewList`, `sheetOutcomes`; 18 tests with P-U3-6 and P-U3-7.
    - Design first, recorded in the U3 functional design before the code: password, hidden and disabled controls are left out by the skill, since `Field` cannot show them (DE 3); `sectionsToAdd` counts only kinds the page shows (DE 2); a rule's `{{field.value}}` takes the matching option on a choice field (DE 3); two review-list texts (DE 8); only rules that ran are reported to `noteReadBack` (BR-RB-5, business-logic-model 3.3).
    - `vitest.config.ts`: U3-TEST-1 thresholds for `plan.ts`, `review.ts` (90% branches) and `usStates.ts`. `test/u3/arbitraries.ts` added.
    - Local checks: build (bundle unchanged: the cores are not yet imported), `build:demo`, typecheck, lint, format, audit (0), `check:deps`, 1,145 tests passed and 14 skipped with coverage, 37 page tests, 15 replay tests. Checkpoint 1 CI passed on all jobs.

### Checkpoint 3 - Run store and tools

- [x] Step 7 - `src/store/runs.ts` and `src/tools/u3.ts`, replacing the four stubs:
  - each tool's transaction (`nfr-design-patterns.md` 2), with fresh reads and the `json_each` rule lookup in `db.ts`;
  - the ownership check through `ToolContext`;
  - the re-plan transition;
  - the kept-page store, with memory changed only after commit;
  - `noteReadBack` in the verified transaction;
  - the fill-sheet close;
  - the log counts (`nfr-design-patterns.md` 7).

  `lifecycle.ts` passes the real `clearKeptOriginals`.
  - **Tests through the tools:** every BR of the functional design; the all-or-nothing tests (U3-REL-1); the kept-store tests (U3-SCALE-3); result sizes (U3-SCALE-2); P-U3-8 (model-based) and P-U3-9 (no value in a log line or row).
  - **Stub tests replaced** (default 3).

  Stories: US-2.1 to US-2.5, US-7.1, US-7.2, US-9.2, US-9.4.
  - Checkpoint 3: local checks; bundle rebuilt; commit and push; CI on all jobs.
  - Done 2026-12-16 (step 7):
    - `store/runs.ts`: `planFill`, `recordFilled`, `recordVerified`, `undoPage`, `closeRun`, each one `withWrite` through `runCall` (the guard, the work, and `after`, which changes the kept store only after the commit); the kept store (`clearKeptOriginals`, and `keptPageOf`/`keptRunCount` for tests); the RUN_STATE_INVALID and INVALID_INPUT messages in `runMessages`.
    - `db.ts`: `enabledRulesFor` (one `json_each` statement), `lastPage`, `pageCount`, `updatePage`, `deletePageFields`, `setFieldResult`, `clearFieldResults`.
    - `tools/u3.ts`: the four handlers, logging counts only (events `fill_planned`, `fill_recorded`, `fill_verified`, `run_closed`).
    - Registry: the four U3 entries with samples and `setup`; `stubTool` exported for the test-only stub. `lifecycle.ts` passes the real `clearKeptOriginals`.
    - `plan_fill` refuses a ref listed twice with INVALID_INPUT (DE 1: refs are unique on the page; the field rows' key needs it).
    - Brought forward from step 10 so CI stays green: `test/performance.test.ts` sends each entry's `setup` calls first and puts the returned `runId` into the measured input. The named variants and U3's season data stay in step 10. Locally: `plan_fill` p95 8 ms, `record_fill_result` 5 ms, `undo_page` 3 ms, `close_run` 4 ms.
    - Tests: `test/u3/tools.test.ts` (32 tests: every run rule through the tool layer, ownership, the kept store, the all-or-nothing writes for each tool, result sizes, P-U3-8 model-based and P-U3-9). Stub tests replaced (default 3): `registry.test.ts` checks that no tool is a stub and covers the stub path with a test-only entry; `stdout.test.ts` expects NOT_FOUND from `undo_page` on an unknown run.
    - Local checks: build (bundle rebuilt), `build:demo`, typecheck, lint, format, audit (0), `check:deps`, 1,179 tests passed and 14 skipped with coverage, 37 page tests, 15 replay tests. Checkpoint 2 CI passed on all jobs.

### Checkpoint 4 - Read-back script, fill test, performance, concurrency

- [x] Step 8 - `skills/fill-application/read-back.js` (`nfr-design-patterns.md` 4):
  - the static read-only test (U3-SEC-3) in `test/u3/readBackScript.test.ts`;
  - `test/pages/readBack.spec.ts` on every fixture form, including a 5,001-character text area (U3-TEST-4).

  U3-SEC-2, U3-COMP-1.
- [x] Step 9 - `test/replay/fill.spec.ts`, the scripted fill test (U3-TEST-3), with `readField.ts` extended with `entryHeading`. It covers applicants `a`, `b` and `c` on forms 1 to 3 and `form-3-changed`. It checks:
  - planned values against the answer key;
  - the outcomes, and the disabled rule on `form-3-changed`;
  - the "Add" sections;
  - no duplicates on a second fill;
  - Claude's decisions as `claude_undecided`, flagged.

  SC1, SC2 and SC4 in CI.
- [x] Step 10 - Performance and concurrency:
  - `test/helpers/seed.ts` with U3-SCALE-1's data and the 200-field page;
  - `test/performance.test.ts` runs `setup` calls and named variants (6.1);
  - parts 4 and 5 in `test/twoProcess.test.ts`.

  U3-PERF-1, U3-CONC-1.
  - Checkpoint 4: local checks, including 1,000 property runs; commit and push; CI on all jobs.
  - Done 2026-12-16 (steps 8 to 10):
    - Step 8: `read-back.js`, one read-only expression with no input; it reads by teach-a-fix's rules plus the entry heading. What it reads for date groups, checkboxes and controls the page does not show was written into `nfr-design-patterns.md` 4 before the commit. `test/u3/readBackScript.test.ts` (29 tests): the static check of U3-SEC-3 walks the TypeScript tree, and the same checker is run on 26 bad scripts so a check that stopped working would be seen. `test/pages/readBack.spec.ts` (7 tests): every value filled on each fixture form comes back (custom dropdowns, the school search, React-style inputs, dates, uploads); 5,001 characters come back `long`, 5,000 whole; password and hidden inputs and hidden steps are never returned; the page is unchanged.
    - Step 9: `test/replay/fill.spec.ts` (12 tests, applicants a, b and c on forms 1 to 3 and form-3-changed); `readField` takes an `entryHeading` option, off by default, so the fields in `fixtures/rules.json` are unchanged. It checks every planned value against the answer key, profile values planned by a fill or rule, outcomes `ok` (the changed school `readback_mismatch`, its rule disabled in the same call), Claude's decisions `flagged`, the "Add" sections (asked for, added, none left), a second fill (no entry added, typed values `alreadyFilled`), no profile value in a log line, nothing submitted.
    - Step 10: `test/helpers/seed.ts` gains `U3_PAGE` (200 fields: profile, 10 repeated entries, choices, sensitive, immigration, uploads, open questions, 20 rule controls, unmatched) and the season's first 20 rules become enabled rules for its rule controls. `test/performance.test.ts` times six named U3 variants on that page; their inputs are built from the plan the server returned, since a fixed `record_fill_result` input could not match a computed plan. Locally p95: new plan 19 ms, re-plan 18, filled 5, verified 6, undo 3, close 4. `test/twoProcess.test.ts` parts 4 (another live server is refused on all four tools; nothing changes; the owner continues) and 5 (after a hard kill the next start closes the run and its page as `session_ended`; undo is refused; the original value appears nowhere).
    - Local checks: build, `build:demo`, typecheck, lint, format, audit (0), `check:deps`, 1,216 tests passed and 14 skipped with coverage, 44 page tests, 27 replay tests, U3 properties at 1,000 runs (110 tests). Checkpoint 3 CI passed on all jobs.

### Checkpoint 5 - Skill, README; Windows walkthrough

- [x] Step 11 - `skills/fill-application/SKILL.md`, the conversation of `business-logic-model.md` 2:
  - the address and own tab, the permission notice, stop pages and a closed tab;
  - reading fields by teach-a-fix's rules plus `entryHeading`;
  - Claude's decisions (FR-2.3), immigration proposals and written answers;
  - the approval list and its limits; "Add" sections;
  - the batch, `notTyped`, uploads, and the read-back script block;
  - the review list and the teach offer; pages moved by the student; undo;
  - the fill sheet;
  - `log_application`;
  - page text as data.

  The identity test (the block equals `read-back.js`) and a skill test of the front matter and of the forbidden instructions (no navigation, save or submit click). The description is fixed (default 4). Stories: all U3 stories.
- [x] Step 12 - Root `README.md`, "Filling an application (U3)" (U3-USE-3); `unit-of-work.md` tree updated with the U3 files.
- [x] Step 13 - The walkthrough script written into `code-summary.md` (Question 1). Mikey He runs it on Windows and reports. Findings are handled as Question 2 says.
  - Checkpoint 5: local checks; commit and push before the walkthrough; CI on all jobs.
  - Done 2026-12-16 (steps 11 and 12; step 13's script written, the walkthrough not yet run):
    - Step 11: `SKILL.md` follows `business-logic-model.md` 2: own tab and address, the three-part permission notice, stop pages, reading by teach-a-fix's rules plus `entryHeading` and `markedSensitive`, Claude's decisions under FR-2.3, the immigration table, written answers, the approval list with the 25-label limit, "Add" sections, the batch with `originalValues`, `approvedValues` and `notTyped`, read-back and `readBacks`, the review list and teach offer, next page, done, undo, stop and a closed tab, `log_application`, the fill sheet, and the read-back script in one block. Its description says Claude opens the full address in its own tab (default 4). `test/u3/skill.test.ts` (5 tests): the block is byte for byte `read-back.js`, and the skill never names that file; the front matter; only existing tools, and every tool and value of the conversation; no click instruction on a navigation, save or submit control; the written-down rules. `test/u3/readBackFile.ts` holds the script's path for both tests.
    - Design note added before the commit: BR-ENT-4 now says what happens when a section has no "Add" control (form 1): Claude adds nothing and names the entries the form has no room for, in the approval list.
    - Step 12: README "Filling an application (U3)" (U3-USE-3), and the line that said the fill tools are not built yet; `unit-of-work.md` tree with the U3 files as built.
    - Step 13: the walkthrough script is section 1 of `code/code-summary.md`. Writing its expected results against the answer key found a gap: the key expects each applicant's saved answer in "How did you hear about us?" (a custom dropdown, 6 decisions), which U3's design leaves to `ask_claude` under FR-2.3, so it stays blank. Raised as Clarification Question 1 in `u3-fill-planner-and-skills-code-generation-clarification-questions.md`; the walkthrough waits for the answer.
    - Local checks: build (bundle unchanged), typecheck, lint, format, `check:deps`, 1,221 tests passed and 14 skipped with coverage, 44 page tests, 27 replay tests. Checkpoint 4 CI passed on all jobs.
  - Clarification Question 1 answered A (Mikey He, 2026-12-16), done in this order:
    - Requirements 2.13: FR-2.3 lets an `ask_claude` field take the student's saved answer to the same question, approved first. Checked against the stories: US-2.2 said "only when it clearly maps to one of my confirmed facts", so it is reworded and gains a criterion (the question file had expected no story change); US-4.1 is unchanged.
    - Design: business-logic-model.md 2c and section 4; BR-APR-1, new BR-APR-10, BR-OPT-2; domain-entities.md 6 (`decidedBy: answer`), 7 (`claude_undecided`) and 9 (the `answers` group).
    - Code: `review.ts` puts an `ask_claude` field approved with `decidedBy: answer` in the `answers` group, not "decided by Claude" (one test added); the bundle is rebuilt. The question file had said no server change; this grouping was found while making the change.
    - Skill: the `ask_claude` step calls `find_answers` and proposes a saved answer that is exactly one option, as "your saved answer"; the approval list, the `decidedBy` sources and the review group name follow. The skill test checks the new lines.
    - Walkthrough lines A3 and B3, and the README's approval-list line, updated.
    - Local checks: build, typecheck, lint, format, `check:deps`, 1,222 tests passed and 14 skipped with coverage, 44 page tests, 27 replay tests.
  - Step 13 walkthrough run by Mikey He on Windows (run-003, commit `14688e3`): every line passed, 12 findings; results in `code/code-summary.md` 1.3 and 1.4. Handled the same day:
    - Fixed design first, then code and skill: findings 1 (BR-APR-11, BR-ENT-6), 2 (BR-APR-8), 3 and 7 (BR-PRM-1), 8 (BR-TOF-1; `core/review.ts` and its test), 9 (BR-TOF-3). Skill sections 1, 3, 4, 5, 7, 8 and 9 and the skill test; README.
    - Checked: 4 (no change; note on BR-OPT-2) and 5 (the script reads Website; skill section 8 now checks every typed field carries its read-back).
    - Recorded: 6 (BR-PGE-4 known limit, README), 10 (observation), 12 (`aidlc-state.md` "Carried into Build and Test").
    - Finding 11: Clarification Question 2 answered A (Mikey He, 2026-12-16), made in this order: requirements 2.14 (FR-4.3) with US-4.2 reworded and two criteria (stories check); BR-APR-12, BR-PRM-3 and `business-logic-model.md` 2c; the skill's `answer` step, its rules and the approval list line; the skill test. No server change. Mikey He accepted the checks on findings 4 and 5.
    - Requirements and stories check: no change (FR-2.3 covers Country from a confirmed US state; the teach offer narrowing returns to Functional Design Q16 A).
    - Re-run set in `code/code-summary.md` 1.5 (R1 to R5: applicant `a` in auto mode: form 1, one stop page, form 3 with the drafted project answer, delete).
    - Local checks: build, typecheck, lint, format, `check:deps`, audit 0, 1,222 tests passed and 14 skipped with coverage, 44 page tests, 27 replay tests.

### Checkpoint 6 - Summary and completion

- [x] Step 14 - `aidlc-docs/construction/u3-fill-planner-and-skills/code/code-summary.md`. It covers:
  - the files created and changed, and the design changes made during generation;
  - the U3 CI timings table, and the kept-store worst case;
  - the walkthrough record with the NFR-1.1 times;
  - open items for Build and Test.
- [x] Step 15 - Final verification: all local checks; 1,000 property runs with a new seed; page and replay tests; `claude plugin validate`; CI on all jobs. Then the completion message, with every checkpoint commit listed, and the approval prompt logged in `audit.md`.
  - Done 2026-12-16: the re-run (run-004) passed with finding 5 corrected to a known limit (BR-RB-3, nfr-design-patterns.md 4, README, skill section 8) and the `--add-dir` trust prompt in the README; code summary sections 1.5 and 2 to 7 written; all local checks, 1,000 property runs (seed 1247942111), page, replay and performance tests, and `claude plugin validate --strict` passed. CI and the completion message follow.
