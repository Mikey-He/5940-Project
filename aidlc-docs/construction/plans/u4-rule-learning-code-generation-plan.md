# U4 Rule Learning - Code Generation Plan

**Unit**: U4 Rule Learning (owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u4-rule-learning`
**Stage**: CONSTRUCTION - Code Generation (Part 1 Planning, then Part 2 Generation)
**Inputs**:
- `construction/u4-rule-learning/functional-design/`, `nfr-requirements/` and `nfr-design/`, all approved by Mikey He 2026-12-16. Infrastructure Design is skipped, as in the workflow plan.
- `unit-of-work.md`, `unit-of-work-story-map.md`, `component-methods.md` (C11, C12, C17)
- `requirements.md` (version 2.8) and `stories.md`
- U1 and U2 code on this branch
- U6 fixtures and page tests

**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)
**Working rule (Mikey He, 2026-12-16)**: push at every checkpoint so CI runs. Stop only where his input is needed: these plan questions, the teach-a-fix walkthrough on Windows (checkpoint 4), and the completion message.

**This plan is the single source of truth for U4 Code Generation.**
- Steps run in the order below.
- Each step is checked `[x]` in the same interaction in which it is finished.
- A design decision made while generating is written into the design documents before more code (working agreement 2).

## Planning Checklist (Part 1)

- [x] P1. Analyze the unit context. Design artifacts, story map, dependencies and interfaces read. The unit is ready: Functional Design, NFR Requirements and NFR Design approved by Mikey He 2026-12-16.
- [x] P2. Create this plan with numbered steps, exact paths, story traceability and questions.
- [x] P3. Mikey He answers the questions below. Check the answers for gaps and contradictions.
- [x] P4. Update the plan with the answers. Mikey He approves the whole plan and its step sequence.
- [x] P5. Log the approval in `audit.md` and update `aidlc-state.md` (Part 1 complete).

## Unit Context

**Stories** (`unit-of-work-story-map.md`): U4 is primary for US-5.1, US-5.2, US-9.2 and US-10.3. US-5.2 and US-9.2 are finished with U3 (rule use in `plan_fill`, read-back in `record_fill_result`). U4 delivers their parts: `ruleFor`, `resolveSteps`, `valuesMatch`, `noteReadBack` and the replay.

**Dependencies**:
- U1: `db.ts`, the tool layer, `core/schema.ts`, `core/fingerprint.ts`, `core/labels.ts`, tests and CI.
- U2: `classify` from `core/sensitive.ts`, `flatten` from `core/profile.ts`, and the profile and answer stores.
- U6: fixture pages, the per-worker fixture server, `fixtures/applicants`, the answer key, `test/pages/fill.ts`.

**Interfaces U4 provides**:

| Consumer | Interface |
| --- | --- |
| Claude (teach-a-fix skill) | `propose_rule`, `list_rules` |
| U3 | `enabledFor` (C11 `ruleFor`), `resolveSteps`, `valuesMatch`, `noteReadBack`, and the time-limit constants for the fill-application skill |
| U6 | `fixtures/rules.json` (change request 7); form 2's unlinked degree dropdown (change request 8) |

**Entities owned**: rows of `rules`. Migration 3 adds `label`, `field_type` and the partial unique index.

**Service boundaries**: U4's server code is bundled into `dist/index.js`, which is rebuilt and committed at each checkpoint (U1-MAINT-4). The executor and the replay are test code and are not bundled.

## Code Location

| What | Path (under `plugins/job-application-assistant/`) |
| --- | --- |
| Pure cores | `server/src/core/rules.ts`, `server/src/core/ruleSafety.ts` |
| Database functions | `server/src/store/rules.ts` |
| Tool handlers | `server/src/tools/u4.ts` (registry entries in `server/src/tools/registry.ts`) |
| Skill | `skills/teach-a-fix/SKILL.md` |
| Unit and property tests | `server/test/u4/*.test.ts` |
| Executor and replay | `server/test/replay/executor.ts`, `readField.ts`, `executor.spec.ts`, `replay.spec.ts` |
| U1 files changed | `server/src/types.ts`, `core/schema.ts`, `db.ts` (migration 3), `tools/registry.ts`, `server/vitest.config.ts`, `server/playwright.config.ts`, `test/arbitraries.ts`, `test/helpers/seed.ts`, `test/performance.test.ts`, `test/twoProcess.test.ts`, `test/db.test.ts`, `.github/workflows/ci.yml`, `.github/workflows/nightly.yml`, `server/dist/index.js` |
| U6 files changed (change requests 7 and 8) | `fixtures/rules.json` (new), `fixtures/forms/form-2.html`, `fixtures/forms/controls.js`, `fixtures/forms.json`, `server/demo/schemas.ts`, `server/demo/checks.ts` (if the behavior check needs it), page tests in `server/test/pages/` |
| Code summary (markdown only) | `aidlc-docs/construction/u4-rule-learning/code/code-summary.md` |

## Defaults Chosen in This Plan

Mikey He may change any of these with his answers.

1. **Local checks at each checkpoint**, as in U1, U6 and U2, on the installed Node 24: `npm ci`, build (bundle committed), `build:demo`, type check, lint, format check, `npm audit`, `check:deps`, `npm run test:coverage`, and `npm run test:pages` (from checkpoint 3 this includes the replay). CI covers Node 22.13.0 and 26.15.0 on Windows, macOS and Ubuntu.
2. **U1 and U6 changes first** (checkpoint 1). The contract changes, migration 3 and change request 8 come before any U4 handler. Each is recorded in the U1 or U6 changes table of `aidlc-state.md` with its file and step.
3. **Commits**: one commit per checkpoint (more if CI needs a fix), with the plan, state and audit updates and the Co-Authored-By line.
4. **Pull request**: opened from `u4-rule-learning` into `main` after Mikey He approves U4 Code Generation. It is merged with a merge commit after CI passes. Eesha Kamran reviews on `main` afterwards (working agreement 4).

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How does the replay read a page field (label, type, structure), so that its fingerprint equals the one Claude's reading gives? This is an open item of the functional design (`business-logic-model.md` section 8).

A) Write the reading rules down once and follow them in both places:
- `server/test/replay/readField.ts` reads a field from the page with Playwright. It uses the control's ARIA role and accessible name, its tag, its parts (for example an input with a separate list button) and, for selects and radio groups, the option count, exactly as U1's `Field` and BR-FP define them.
- The teach-a-fix skill gives Claude the same rules in words, for the field it sends to `propose_rule`.
- The `field` objects in `fixtures/rules.json` are produced by `readField.ts`.
- In the walkthrough Claude shows the field it sends, and Mikey He compares it with the file. A difference is a finding, fixed in the rules or the skill.

B) The replay takes each field from `fixtures/forms.json` instead of reading the page, so only Claude reads pages

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the fingerprint only works if Claude and the replay read a control the same way. Reading the real page in CI is the only way to catch a page change that would also change Claude's reading. B would test the catalog, not the page.

[Answer]: A. Use the recommendation. Write the field-reading rules down once; the replay uses them in code, the skill gives them to Claude in words, and my walkthrough compares the field Claude read with the file. If Claude and the replay read a control differently, the fingerprints won't match and the replay proves nothing. (Mikey He, 2026-12-16)

## Question 2
How is the replay's time counted in CI? U6-PERF-2 budgets "Chromium download and page tests" at under 2 minutes on the enforcing job, and the replay adds about 3 applicants × 6 forms of page work.

A) A separate CI step, "Rule replay and executor tests, timed", with its own budget of 90 seconds. Like every other budget, it is enforced only on the Ubuntu job with Node 26 and reported on the others. The page-test step keeps its 2 minutes unchanged. `npm run test:pages` runs only U6's project, and a new `npm run test:replay` runs U4's.

B) Both in one step under U6-PERF-2's 2 minutes

C) No time budget for the replay

D) Other (please describe after [Answer]: tag below)

Recommendation: A - U6's budget stays honest, and the replay gets a budget of its own, so a slow rule or a stuck wait shows up as a slow step. The 90 seconds is a first figure; checkpoint 3's CI times are reported, and you can change it then.

[Answer]: A. Use the recommendation: a separate timed replay step with a 90-second budget, enforced only on Ubuntu with Node 26. Adjust it at checkpoint 3 if the real times show it's wrong, and tell me. (Mikey He, 2026-12-16)

## Question 3
How is the teach-a-fix walkthrough (U4-TEST-5) set up on Windows?

A) The same safety rules as U2's walkthrough:
- **Data folder:** first check that the plugin's data folder holds no real data, and finish with "delete all my data", so the folder is empty before and after. A temporary data folder was not possible in U2.
- **Profile:** applicant `a`'s profile is set up with the set-up-profile skill, as the demo will do.
- **Pages:** the fixture pages are served with `npm run demo:serve` on 127.0.0.1:5940 and opened in Claude in Chrome. Nothing is submitted.
- **Script:** Claude writes it into `code-summary.md` at checkpoint 4:
  1. Teach the school combobox on form 3 and the degree dropdown on form 2, "on request".
  2. Compare the shown steps and field with `fixtures/rules.json`.
  3. Check three refusals: a sensitive field, a personal value typed literally, and a failed read-back.
  4. Check `list_rules`.
  5. Re-teach the school field, and check that the old rule is disabled.
  6. Open `form-3-changed`; the school rule's read-back fails and the rule is disabled. This is the U3 path, so here the replay covers it and the walkthrough only reads `list_rules`.
- You record pass or fail per line.

B) As A, but a script loads applicant `a`'s profile into the database directly, to save the setup time

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it adds no code that writes the database outside the tools. It also rehearses the demo order: set up first, then teach. Setting up applicant `a` alone takes a few minutes.

[Answer]: A. Use the recommendation: check the data folder first, set up applicant a with the set-up-profile skill, serve the pages with npm run demo:serve, use Claude in Chrome without submitting anything, and finish with "delete all my data". At the end I will also search the data folder for applicant a's values, as I did for U2. (Mikey He, 2026-12-16)

## Generation Steps (Part 2)

### Checkpoint 1 - U1 contract changes, migration 3, U6 change request 8

- [x] Step 1 - `src/types.ts` and `src/core/schema.ts`:
  - `StepTarget` is `control`, `list` or `option`.
  - `RuleStep.value` is text 0-300; its kinds are checked by C12.
  - The rule row gains `label` and `field_type`.
  - The `propose_rule` result is `{ ruleId, created, replaced, disabledRuleId? }`, and the `list_rules` result is `{ rules: RuleView[] }`.
  - Schema tests updated.

  U1 contract change. Story: US-5.1.
  - Done 2026-12-16: `StepTarget` and `StepTargetSchema`; `RuleStep` and `ResolvedStep` take only the three targets; `Rule` and the `rules` row gain `label` and `fieldType`/`field_type`; `RuleView`. The result shapes are built by U4's handlers (step 8). Schema tests: the sample uses `{{profile.contact.country}}` and a read-back; a new test refuses any other target; the bound cases use `control`.
- [x] Step 2 - `src/db.ts`: migration 3 (`nfr-design-patterns.md` 2.1), schema version 3, and the row schema for `rules`. Migration tests:
  - fresh database and upgrade from 2;
  - the duplicate-enabled clean-up;
  - the partial index refusing a second enabled rule;
  - a disabled duplicate allowed.

  U4-CONC-1, U1-REL-2.
  - Done 2026-12-16: migration 3 as in `nfr-design-patterns.md` 2.1 (the clean-up keeps the newest enabled rule by rowid; `disabled_at` from SQLite's clock in the timestamp format). Rule helpers in `db.ts` (`enabledRule`, `disableRule`, `failRule`, `newestRules`), recorded in `nfr-design-patterns.md` 9 first. Tests: upgrade from version 2 with duplicates; the index refuses a second enabled rule and allows disabled ones; the helpers; the index list; version 3 everywhere (`lifecycle.test.ts` logs migration 3). The shared dataset generator keeps one enabled rule per control.
- [x] Step 3 - `src/tools/registry.ts`: the `propose_rule` sample uses a valid reference and targets. The stubs stay until step 8.
  - Done 2026-12-16: the sample has a `type` step with `{{profile.contact.country}}` and a `read_back` step.
- [x] Step 4 - U6 change request 8:
  - `fixtures/forms/controls.js`: the end-of-body list without `aria-controls` when the control asks for it.
  - `fixtures/forms/form-2.html`: the degree dropdown.
  - `fixtures/forms.json`: behavior `list_at_body_end_unlinked`.
  - `demo/schemas.ts`: `BehaviorSchema`.
  - The fixture checks (BR-CHK-2) and a page test showing the degree list has no link and is still filled correctly by `fill.ts`.
  - No answer-key value changes.

  US-10.3.
  - Done 2026-12-16: `controls.js` (`list_at_body_end_unlinked`: the same list at the end of the body, never named by the button), form 2's degree, `forms.json`, `BehaviorSchema`; `behaviors.spec.ts` accepts either behavior on form 2, checks the degree is the only unlinked dropdown, and opens it in entries 1 and 2 (listbox last in body, no `aria-controls` or `aria-owns`, one listbox, an option chosen). The fixture checks pass and `demo:key` writes an unchanged answer key (282 decisions).
  - Checkpoint 1: local checks; U1 and U6 changes tables updated; commit and push; CI on all jobs.

### Checkpoint 2 - Cores, store and tools

- [x] Step 5 - `src/core/rules.ts` (C12):
  - `RuleStepInputSchema` with the allowed shapes (domain-entities 4) and the reference syntax;
  - `parseReference`, `resolveSteps`;
  - `STEP_LIMIT_MS`, `RULE_LIMIT_MS`, `LIST_SETTLE_MS`.

  Example tests and properties P-U4-1, P-U4-2 and P-U4-6. Stories: US-5.1, US-5.2.

  Done 2026-12-16: the allowed shapes are a table checked by `checkSteps` after U1's `RuleStepSchema` (no second schema), with `valueKind`, `resolveSteps`, `expectedReadBack` and `entryIndexOf`. Tests: `test/u4/rules.test.ts`.
- [x] Step 6 - `src/core/ruleSafety.ts` (C12): `checkEligible` (BR-ELG, with U2's `classify`), `sanitize`, `scanTerms`, `scanPersonalData` and `valuesMatch` (month-date formats).
  - Example tests, including every immigration, demographic and ambiguous wording of U2's labeled list refused as a rule field (U4-SEC-4).
  - Properties P-U4-3 (scan part), P-U4-4 and P-U4-7.
  - 90% branch coverage.

  Stories: US-5.1, US-9.2.

  Done 2026-12-16: also `checkOptionLabels` (BR-STV-3) and `termsFor`, which U6's SC3 scorer now imports (recorded in `nfr-design-patterns.md` 3 first). Branch coverage 96.9%. Tests: `test/u4/ruleSafety.test.ts`.
- [x] Step 7 - `src/store/rules.ts` (C11): `enabledFor`, `disable`, `insertRule`, `noteReadBack` (one conditional statement) and `listRules`, plus store tests. US-9.2, U4-REL-2.

  Done 2026-12-16: `disable` and `insertRule` became one `replaceRule`, which also keeps an identical enabled rule (BR-LIFE-2); `scanSources` reads the profile and answers (recorded in `logical-components.md` first). Store tests are in `test/u4/tools.test.ts`.
- [x] Step 8 - `src/tools/u4.ts` and registry entries replacing the stubs, with `budgetMs` 200:
  - `propose_rule` in one `withWrite` (`nfr-design-patterns.md` 2.2), and `list_rules`.
  - Handler tests for BR-RSH, BR-STV, BR-ELG, BR-SAN, BR-SCN and BR-LIFE.
  - Properties P-U4-3 (through the tool), P-U4-5 and P-U4-8.
  - The all-or-nothing test with a temporary trigger (Question 3 of NFR Design).
  - `vitest.config.ts`: U4's per-file thresholds.

  Stories: US-5.1, US-9.2.

  Done 2026-12-16: both tools use the default 200 ms budget; the registry and wrapper tests now use a U5 stub as their example. Tests: `test/u4/tools.test.ts` and `test/u4/arbitraries.ts`. Thresholds: 80% lines for `tools/u4.ts` and `core/rules.ts` (`store/*.ts` already had 80%), and 80% lines with 90% branches for `core/ruleSafety.ts`.
  - Checkpoint 2: local checks; bundle rebuilt; commit and push; CI on all jobs.

### Checkpoint 3 - Executor, example rules, replay, performance and concurrency

- [x] Step 9 - `test/replay/readField.ts` (Question 1) and `test/replay/executor.ts`:
  - `executeRule` with the wall-clock limits passed as parameters (`nfr-design-patterns.md` 4.2);
  - `findList` with the fallback and the 250 ms second look (section 5).

  Done 2026-12-16: the reading rules and the meaning of each step were written into `nfr-design-patterns.md` 6.1 and 6.2 first. The read-back leaves the field before reading. That exposed a gap in `form-3-changed`: a rule that types the whole school name kept its value, so the changed control did not break the taught rule. U6 change request 9 fixes it (on that form only Enter chooses); it is recorded in `aidlc-state.md` and U6 BR-FORM-10, has a page test, and Mikey He confirms it at checkpoint 4.
- [x] Step 10 - `test/replay/executor.spec.ts`:
  - the fallback cases on `setContent` pages (no new list; two lists opening 100 ms apart; one new beside one open);
  - the time-limit cases with short limits;
  - the constants test against the defaults.

  BR-RPL-7, U4-PERF-2.

  Done 2026-12-16: 10 tests, also the `aria-controls` and `aria-owns` lists, `{{field.value}}` without a value, and a native select.
- [x] Step 11 - `fixtures/rules.json` (U6 change request 7): applicant `a`'s school and degree rules, with fields taken by `readField.ts` and steps written by hand. A unit test checks BR-RPL-1: schema, shapes, eligibility, scan against `a`, `b` and `c`, and no sanitizer replacement.

  Done 2026-12-16: the fields were read with `readField.ts` on form 3 and form 2; the test is `test/u4/exampleRules.test.ts`, the schema is in `test/replay/exampleRules.ts`, and U6's fixture check (BR-CHK-1) lists the file.
- [x] Step 12 - `test/replay/replay.spec.ts` (C17):
  - applicants `a`, `b` and `c` on every fixture form (BR-RPL-2 to BR-RPL-4);
  - `form-3-changed` with C11 on a temporary database (BR-RPL-5);
  - a check that no submission was captured;
  - `test-results/replay-report.jsonl` (BR-RPL-6; one line per field, see `nfr-design-patterns.md` 6).

  `playwright.config.ts` gets the `pages` and `replay` projects. `ci.yml` and `nightly.yml` run the replay as Question 2 decides. Stories: US-10.3, US-9.2. SC4 in CI.

  Done 2026-12-16: 17 rule-filled fields pass for the three applicants (the degree only through the fallback), and on `form-3-changed` the school rule fails and is disabled. A test also checks that `readField` still reads the two fields in `fixtures/rules.json`. Nightly installs Chromium for the replay. Locally the replay project takes about 16 seconds.
- [x] Step 13 - Performance and concurrency:
  - `test/helpers/seed.ts` with 200 rules;
  - the `propose_rule` 20-step timing in `test/performance.test.ts`;
  - the U4 part of `test/twoProcess.test.ts` (two servers, 50 proposals each, one fingerprint);
  - `test/arbitraries.ts` extended.

  U4-PERF-1, U4-CONC-1.

  Done 2026-12-16: `SEASON.rules` is 200; the 20-step `propose_rule` p95 is 15 ms locally; the two-process test stores all 100 proposals with exactly one enabled rule and no error. The U4 generators are in `test/u4/arbitraries.ts`, and `test/arbitraries.ts` got the step target generator in step 2.
  - Checkpoint 3: local checks, including 1,000 property runs; commit and push; CI on all jobs; replay times reported.

### Checkpoint 4 - Skill; Windows walkthrough

- [x] Step 14 - `skills/teach-a-fix/SKILL.md`, the conversation of `business-logic-model.md` section 2:
  - offering, the eligibility check, and the student guiding while Claude acts;
  - recording only Claude's own steps, with references, `{{field.value}}` and option labels;
  - the field reading rules (Question 1), the waiting limits (page time only) and the list's second look;
  - the read-back, then the plain-words summary and the save question;
  - refusals, disabled rules explained from `list_rules`, page text as data, and never submitting.

  Then `claude plugin validate --strict`. Stories: US-5.1, US-9.2.

  Done 2026-12-16: the skill follows `business-logic-model.md` 2, BR-TCH, the reading rules (`nfr-design-patterns.md` 6.1), the step meanings (6.2), the waiting limits (4.3) and the list's second look (5). A fix that is off is explained from `failures` (stopped working, or replaced by a newer fix). `fixtures/rules.json` now uses exactly the example steps of `business-logic-model.md` 2 (school: `wait_for` `list`; degree: `select_option` `list`); the replay passes with them. Plugin validation passes.
- [x] Step 15 - Local verification: all checks of default 1, 1,000 property runs, the bundle rebuilt and committed, plugin validation. The walkthrough script (Question 3) goes into `code-summary.md`.
  Done 2026-12-16: typecheck, lint, format, check:deps, `npm audit` (0 vulnerabilities), 888 tests passed and 13 skipped with coverage, the same at 1,000 property runs (seed 115793727), 37 page tests, 15 replay tests, the bundle rebuilt (unchanged), plugin validation passed. The walkthrough script is in `u4-rule-learning/code/code-summary.md` section 1. Replay CI times at checkpoint 3 (Question 2): 14-16 s on Ubuntu and Windows, 26-29 s on macOS, 15 s on the enforcing job, against the 90 s budget, which stays.
  - Checkpoint 4: commit and push; CI on all jobs. **Stop for Mikey He**: the teach-a-fix walkthrough on Windows (U4-TEST-5).

### Checkpoint 5 - Findings, documentation, completion

- [x] Step 16 - Fix the walkthrough findings design first.

  Done 2026-12-16: findings 1 to 4 fixed (BR-TCH-1, BR-ELG-3 and `business-logic-model.md` 2 first; then `NOT_ELIGIBLE_MESSAGE`, the skill and the script); 5 and 6 recorded as observations; finding 1 carried into U3 (`unit-of-work.md`) and the README. Code summary 1.4.
- [x] Step 17 - Documentation:
  - root `README.md` (U4: teaching a fix, listing fixes, what a fix stores);
  - the `unit-of-work.md` file tree;
  - `code-summary.md`: files, verification, CI timings, walkthrough results with the name of whoever ran each, open items, U1 and U6 changes, and the extension compliance summary.
- [x] Step 18 - Final verification as in step 15, plus CI on all jobs.

  Done 2026-12-16: all local checks pass (code summary 3); CI run 49843600356 for the checkpoint 5 commit passed on all 7 jobs.
  - Checkpoint 5: commit and push; completion message for Mikey He's approval. Eesha Kamran's macOS walkthrough runs on `main` after the merge (working agreement 4).

## Story Traceability

| Story | Steps | Checked when |
| --- | --- | --- |
| US-5.1 Teach the plugin a fix once | 1, 5, 6, 8, 14 | Handler tests, properties P-U4-1 to P-U4-4, and the walkthrough |
| US-5.2 Reuse my personal fix on the same control | 5, 7, 11, 12 | The replay for `a`, `b` and `c` (the fill itself is U3's) |
| US-9.2 A fix stopped working | 6, 7, 8, 12, 14 | P-U4-5, the replay on `form-3-changed`, and `list_rules` in the walkthrough |
| US-10.3 CI checks for every change | 4, 10, 12, 13 | The replay and executor tests on all six jobs and nightly |

## Extension Rules Checked in This Stage

- **Security Baseline:** SECURITY-03, 05, 09, 10, 11, 13 and 15 at every checkpoint, with the compliance summary in `code-summary.md`.
- **Property-Based Testing:** PBT-02, 03, 07, 08 and 09, through properties P-U4-1 to P-U4-8 with fast-check and the shared generators.

## Approval

Approved by Mikey He 2026-12-16 with answers A, A, A (`audit.md`, 2026-12-16T14:59:13Z). He asked for checkpoints 1 to 3 without stopping, and a stop at checkpoint 4 for his walkthrough.

Code Generation approved by Mikey He 2026-12-16 ("Approve & Continue"). His review: the Windows walkthrough, the four fixes in the teach-a-fix skill and the checkpoint 5 CI run (49843600356). Eesha Kamran reviews U4 on `main` after the merge and repeats the walkthrough on macOS (working agreement 4). At its end he also searches the data folder for applicant `a`'s values, as for U2 (added to the script).
