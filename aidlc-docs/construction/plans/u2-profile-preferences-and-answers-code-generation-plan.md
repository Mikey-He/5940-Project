# U2 Profile, Preferences and Answers - Code Generation Plan

**Unit**: U2 Profile, Preferences and Answers (owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u2-profile-preferences-and-answers`
**Stage**: CONSTRUCTION - Code Generation (Part 1 Planning, then Part 2 Generation)
**Inputs**: `construction/u2-profile-preferences-and-answers/functional-design/`, `nfr-requirements/` and `nfr-design/` (all approved by Mikey He 2026-12-16); `unit-of-work.md`, `unit-of-work-story-map.md`, `components.md`, `component-methods.md`; `requirements.md` (version 2.5), `stories.md`; U1 code on this branch; U6 fixtures (`fixtures/applicants/`, `fixtures/forms/`, `fixtures/answer-key.json`, `demo/key.ts`)
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)
**Working rule (Mikey He, 2026-12-16)**: push at every checkpoint so CI runs, and stop only where his input is needed: these plan questions, the manual setup walkthrough on Windows (checkpoint 3), and the completion message.

**This plan is the single source of truth for U2 Code Generation.** Steps run in the order below; each step is checked `[x]` in the same interaction in which it is finished. A design decision made while generating is written into the design documents before more code (working agreement 2).

## Planning Checklist (Part 1)

- [x] P1. Analyze unit context: design artifacts, story map, dependencies and interfaces read; unit is ready (Functional Design, NFR Requirements and NFR Design approved by Mikey He 2026-12-16)
- [x] P2. Create this plan with numbered steps, exact paths, story traceability and questions
- [x] P3. Mikey He answers the questions below; answers checked for gaps and contradictions
- [x] P4. Plan updated with the answers; Mikey He approves the whole plan and its step sequence
- [x] P5. Approval logged in `audit.md`; `aidlc-state.md` updated (Part 1 complete)

## Unit Context

**Stories** (`unit-of-work-story-map.md`): U2 is primary for US-1.1, 1.2, 1.3, 1.4, 1.5, 3.1, 3.2, 4.1, 4.3, 8.1 and 9.1. It supports US-2.1 to 2.3 and 4.2 (U3) and US-11.5, 12.2, 12.3 (U5).

**Dependencies**: U1 (`db.ts`, `log.ts`, `lifecycle.ts`, `tools/wrapper.ts`, `tools/registry.ts`, `core/schema.ts`, `core/labels.ts`, the tests and CI) and U6 (fixture applicants and résumés, the answer key, the scorer's word count). Merge order stays U1, U6, U2, each with a merge commit.

**Interfaces U2 provides**:

| Consumer | Interface |
| --- | --- |
| U3 | `get_profile` (flattened confirmed profile), `classify` and `answerFor` from `core/sensitive.ts`, `get_document`, `find_answers`, `check_answer`, `save_answer`, the six new label table entries |
| U5 | `get_questionnaire` |
| U6 | `countWords` in `src/core/words.ts`; the regenerated answer key (change request 4) |

**Entities owned**: rows of `profile_records`, `documents`, `answers`, `sensitive_answers`, `questionnaire` (tables created by U1's migration 1; U2 adds no migration).

**Service boundaries**: U2's code is bundled into `dist/index.js`, which therefore changes in this unit (rebuilt and committed at each checkpoint, U1-MAINT-4).

## Code Location

| What | Path (under `plugins/job-application-assistant/`) |
| --- | --- |
| Pure cores | `server/src/core/profile.ts`, `answers.ts`, `sensitive.ts`, `questionnaire.ts`, `words.ts` |
| File access | `server/src/files.ts` |
| Database functions | `server/src/store/profile.ts`, `documents.ts`, `answers.ts`, `sensitive.ts`, `questionnaire.ts` |
| Tool handlers | `server/src/tools/u2.ts` (registry entries in `server/src/tools/registry.ts`) |
| Skill | `skills/set-up-profile/SKILL.md` |
| Tests | `server/test/u2/*.test.ts`, `server/test/fixtures/sensitive-wordings.json` |
| U1 files changed | `server/src/core/schema.ts`, `core/labels.ts`, `lifecycle.ts`, `tools/registry.ts`, `server/eslint.config.mjs`, `server/vitest.config.ts`, `server/test/performance.test.ts`, `test/helpers/seed.ts`, `test/twoProcess.test.ts`, `test/arbitraries.ts`, `server/dist/index.js` |
| U6 files changed (change request 4) | `server/demo/key.ts`, `server/demo/score/normalize.ts`, `fixtures/answer-key.json` |
| Code summary (markdown only) | `aidlc-docs/construction/u2-profile-preferences-and-answers/code/code-summary.md` |

## Defaults Chosen in This Plan

Mikey He may change any of these with his answers.

1. **Local checks at each checkpoint** (as in U1 and U6): `npm ci`, build (bundle committed), `build:demo`, type check, lint, format check, `npm audit`, `check:deps`, `npm run test:coverage`, `npm run test:pages` on the installed Node 24; CI covers Node 22.13.0 and 26.15.0 on Windows, macOS and Ubuntu.
2. **U1 changes first**: the contract and configuration changes U2 needs from U1 (checkpoint 1) are made before any U2 handler, each recorded in the U1 changes table of `aidlc-state.md` with its file and step.
3. **Change request 4 in one step**: the label table entries and the regenerated answer key are made together (step 3), and the fixture checks are rerun in that step, so the key never disagrees with the table on a pushed commit.
4. **Commits**: one commit per checkpoint (more if CI needs a fix), with plan, state and audit updates, and the Co-Authored-By line.
5. **Pull request**: none in this stage; U2's pull request is opened after U1's and U6's are merged and Eesha Kamran has reviewed U2.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
Where does Claude collect the 40 or more sensitive-question wordings from (U2-TEST-4, NFR Requirements Q8 D)?

A) Claude picks public job application pages that need no sign-in (for example a company's own careers page or a public applicant-tracking page for an open role), reads them with the browser, and copies only the question text of sensitive and nearby non-sensitive questions. No form is filled or submitted, no account is created, and only the page's host is recorded as the source. If fewer than 40 distinct wordings are found, Claude adds wordings from public government self-identification forms (for example the U.S. voluntary self-identification forms for disability and veteran status), recorded with their source

B) Mikey He lists the pages in his answer, and Claude collects only from those

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it needs no extra input from you before checkpoint 3, keeps to the public-page rules already agreed (no sign-in, fill nothing, submit nothing), and the labeling, the part that needs human judgment, stays with a teammate (Question 2).

[Answer]: Use the recommendation. Public application pages that need no sign-in, question text only, nothing filled or submitted, only the host recorded, and public U.S. government self-identification forms if that falls short.

## Question 2
When is the wording list labeled? A teammate must label every wording (NFR Requirements Q8 D), and you asked to stop only for these questions, the Windows walkthrough and the completion message.

A) Claude collects the wordings in step 14 and commits the file with every `expected` and `labeledBy` left empty; the unit test checks only labeled entries until then, and fails if fewer than 40 entries are labeled from checkpoint 4 on. You label the file during the checkpoint 3 stop (the same stop as the walkthrough), and Claude makes the test strict and fixes any phrase-list miss in checkpoint 4

B) Eesha Kamran labels the file during her review; the strict test is switched on in a later change

C) Other (please describe after [Answer]: tag below)

Recommendation: A - no extra stop, and U2's completion message can say the strict test passes with human labels; B would leave U2 complete with its security test not yet enforced.

[Answer]: Use the recommendation. I will label the wordings myself during the checkpoint 3 stop, without AI help, because the test checks Claude's phrase list against human judgment. The file records my name as the labeler of each entry.

## Question 3
How is the Windows setup walkthrough (U2-TEST-5, checkpoint 3) run without touching anyone's real data?

A) Claude writes the walkthrough script into `code-summary.md` at checkpoint 3: start a fresh Claude Code session with the plugin loaded from this working copy (`claude --plugin-dir plugins/job-application-assistant`, as in the README). The data folder comes from `CLAUDE_PLUGIN_DATA` in `.mcp.json`, which Claude Code sets; at checkpoint 3 Claude checks whether a `--plugin-dir` session can be pointed at a temporary data folder. If it can, the walkthrough uses one; if not, it checks first that the plugin's data folder holds no real data and ends with the delete confirmation, so the folder is empty before and after. Then, for each fixture applicant `a`, `b`, `c`: drag in the résumé from a copy placed under a folder with spaces named like a OneDrive folder (for example `C:\Users\<you>\OneDrive - Test Folder\resume a.pdf`), review and confirm each section (this is also U6-TEST-4: every value checked against `applicant.json`), register the cover letter, answer the questionnaire and sensitive answers from `applicant.json`; then a re-run, a refused `.txt` file, a moved résumé, and the delete confirmation. You record pass or fail per line; a temporary folder, if used, is deleted afterwards

B) The same script, but run against the normal plugin data folder

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a separate or emptied data folder keeps the walkthrough from mixing with any real profile, and copying the fixture résumés under an OneDrive-style folder tests the quoted path with spaces without needing a real OneDrive account.

[Answer]: Use the recommendation. I'll use copies of the fixture résumés in an OneDrive-style folder with spaces in the path. If a temporary data folder isn't possible, check that the folder holds no real data first and finish the walkthrough with "delete all my data", so the folder is empty before and after.

## Question 4
Eesha Kamran runs the macOS walkthrough (U2-TEST-5). Does U2's completion message wait for it?

A) No. The completion message is presented after checkpoint 4 with the macOS walkthrough listed as pending under Eesha Kamran's name; she runs it as part of her review, and her result is recorded in `code-summary.md` before U2's pull request is merged. Nothing is credited to her before she has run it

B) Yes: the completion message waits until her macOS result is recorded

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it matches the review rule (Eesha reviews each stage afterwards on GitHub, and her review is required before a merge), and the merge, not the completion message, is what her result must gate.

[Answer]: Use the recommendation. The completion message does not wait for Eesha's macOS walkthrough; it is listed as pending under her name and must be recorded before U2's pull request is merged.

**Change (Changed by Mikey He on 2026-12-16 at U2's approval, under working agreement 4 as agreed with Eesha Kamran that morning)**: Eesha Kamran's macOS walkthrough runs after U2 is merged, on `main`, instead of before the merge. Anything she finds is fixed in a follow-up commit recorded under her name.

## Generation Steps (Part 2)

### Checkpoint 1 - U1 changes and change request 4

- [x] Step 1 - `src/core/words.ts`: `countWords` (`/\S+/g`, functional design Q17 A); `demo/score/normalize.ts` imports it instead of its own `wordCount` (the scorer's behavior is unchanged); tests in `test/u2/words.test.ts`. Story: US-4.1, US-4.2 (SC5). Done: the scorer re-exports `countWords` as `wordCount`, and a test checks they are the same function.
- [x] Step 2 - `src/core/schema.ts`: `confirm_profile_section` gets the optional `remove` (1-100 unique `rec_` IDs; an ID may not also be in `edits`); schema tests and the registry sample. U1 contract change. Story: US-1.2. Done: the U1 sample in the schema test now carries `remove`; new tests refuse an empty list, a repeated ID, another ID kind, an ID also in `edits`, and more than 100 IDs.
- [x] Step 3 - Label table and change request 4: `src/core/labels.ts` gets `contact.full_name`, `contact.street`, `contact.city`, `contact.state`, `contact.postal_code`, `contact.website` with the labels of U2 `domain-entities.md` section 10 (bare `address` excluded); `checkTables` and the label tests updated; `demo/key.ts` derives `decidedBy: profile` for these fields where the label matches (a written-out State select stays `claude`); `npm run demo:key` rewrites `fixtures/answer-key.json`; fixture checks (BR-CHK) rerun. Story: US-2.1 (support), US-10.2 (key). Done: `checkTables()` finds no problem; `fixtures/answer-key.json` regenerated (275 decisions): 28 decisions moved from `claude` to `profile` (city 10, street 6, postal code 6, website 3, full name 3); the written-out State selects (forms 1 and 2) and Country stay `claude`. `test/demo/key.test.ts` pinned the old Full name and City behavior and was updated to the new expectations. Fixture checks and the 34 page tests pass.
- [x] Step 4 - `eslint.config.mjs`: `node:fs`, `node:fs/promises`, `fs`, `fs/promises` banned in `src` except `files.ts`, `db.ts`, `log.ts`, `lifecycle.ts` (NFR design 5); `vitest.config.ts`: per-file thresholds for U2's files (80% lines; 90% branches for `core/sensitive.ts`, NFR design 9). U1 configuration change. Done: a probe file in `src` importing `node:fs` is refused and `files.ts` is allowed (probe deleted). Thresholds take effect as the U2 files are added.
  - Checkpoint 1: local checks; U1 changes table updated; commit and push; CI on all jobs.

### Checkpoint 2 - Pure cores, files and stores

- [x] Step 5 - `src/core/profile.ts` (C6): `normalizeKeyText`, `dedupeKey`, `diffKeys`, `flatten` (with derived `contact.full_name`), `checkProfileFields` (dates `YYYY-MM`, no `full_name`); example tests and properties P-U2-1 to P-U2-5 in `test/u2/profile.test.ts`. Stories: US-1.2, US-1.3. Done: 21 tests; the dedupe key is cut at 511 when 512 would split a surrogate pair (recorded in `domain-entities.md` 2.2). The save and confirm plans (`planSave`, `planConfirm`) are pure too.
- [x] Step 6 - `src/core/answers.ts` (C8): `companyKey`, frozen stop words, `contentWords`, `rankAnswers`, `isOld` (6 calendar months, month-end clamping); tests and properties P-U2-6, P-U2-7. Stories: US-4.1, US-4.3. Done: 14 tests. BR-ANS-6 compares the scope exactly as given (recorded in `business-rules.md`).
- [x] Step 7 - `src/core/sensitive.ts` (C9): frozen phrase lists, `classify` (category, `ambiguous`, `sensitive_unknown`, null), `answerFor` (Q13 A option match), `checkSensitiveTable`; `lifecycle.ts` runs the check after `checkTables` and stops with the plain message (U1 change); tests with every fixture form question, properties P-U2-9, P-U2-10, 90% branch coverage. Stories: US-3.1, US-3.2. Done: 14 tests; every fixture form question classified into its category. The option prefix ignores case, and a choice field without known options stays blank (both recorded in `domain-entities.md` 5.4). Branch coverage 95%.
- [x] Step 8 - `src/core/questionnaire.ts` (C21): `checkWeights` (sum 1 within 0.001), `applyQuestionnaireDefaults` (stored values, else 0.5/0.3/0.2 and 21); tests and property P-U2-8. Story: US-1.5. Done: 6 tests.
- [x] Step 9 - `src/files.ts` (C7): `isWindowsDevicePath`, `readDocument` (one pass, one deadline, signature on the first chunk, byte count against `stat`, `fstat` after opening, 64 KB chunks), with injected `timeoutMs` and opener; tests: each refusal, a 50 ms deadline with a never-ending stream, a failing stream, a real named pipe (macOS and Ubuntu), a path swapped between `stat` and `open`, a file over 10 MB not read. Stories: US-1.1, US-1.4, US-9.1. Done: 37 tests (the symbolic-link and named-pipe tests run on macOS and Ubuntu only). The file is opened with `O_NONBLOCK` where available; the device-name check also cuts at a colon and accepts forward slashes (recorded in `nfr-design-patterns.md` 3). `verifyDocument` reports every refusal of `get_document` as FILE_MISSING or FILE_CHANGED.
- [x] Step 10 - `src/store/*.ts`: parameterized functions for U2's tables through `db.ts` helpers, rows validated on read; the `dedupe_key` constraint backstop mapped to a duplicate; tests in `test/u2/store.test.ts`. Done: 16 tests, plus `test/u2/storeBackstop.test.ts` for the unique-index backstop (a mocked `insert`, since SQLite rolls back a trigger's changes with the failed insert). `db.ts` gained keyed-row helpers `getBy`, `deleteBy`, `updateBy`, `isUniqueViolation` (a U1 change decided here, recorded in `nfr-design-patterns.md` 11, `logical-components.md` and the U1 changes table). Each store function is one transaction; confirm edits take a temporary key first so swapped keys never meet the unique index.
  - Checkpoint 2: local checks; commit and push; CI on all jobs.

### Checkpoint 3 - Tools, skill, performance; Windows walkthrough

- [x] Step 11 - `src/tools/u2.ts` and registry entries replacing U1's stubs for the 11 U2 tools (descriptions per BR-TOOL-5, one sample input each, `sampleFile` and `budgetMs` for the two document tools); handler tests for every business rule (BR-PRO, BR-REG, BR-SEN, BR-ANS, BR-QST) and property P-U2-11 (no input value in any log line). Stories: all eleven. Done: `src/tools/u2.ts` (11 handlers) and the registry entries; `test/u2/tools.test.ts` (11 tests through U1's tool layer, P-U2-11 with 20 runs of 13 calls each on the shared seed); registry, wrapper and stdout tests now use `list_rules` as their stub. Two results aligned with the design: `set_sensitive_answer` returns only `{ category }` (business-logic-model 3.5), and `confirm_profile_section` returns `{ confirmed, removed, edited }` (BR-PRO-7 and business-logic-model 3.2 updated first). The store's confirmation refusals now carry U1's `Invalid input: ` prefix.
- [x] Step 12 - Performance and concurrency: registry `sampleFile`/`budgetMs` support in `test/performance.test.ts` (generated 10 MB file, per-entry budget), `test/helpers/seed.ts` with 1,000 answers and 200 profile records, and the U2 part of `test/twoProcess.test.ts` (two sessions saving the same records, U2-CONC-1). U1 test changes. Done: the performance test generates the 10 MB `%PDF-` file in a folder with a space, registers it for `get_document`, reads `budgetMs`, and waits up to 2 seconds for a tool's log line (standard error can arrive after the answer on standard output; this showed once as a missing `confirm_profile_section` line). Local p95: `register_document` 23 ms and `get_document` 21 ms against 1,000 ms; every other U2 tool at most 11 ms; `delete_my_data` 168 ms. Two-process test 4: two sessions saving the same 30 records store 30.
- [x] Step 13 - `skills/set-up-profile/SKILL.md`: the conversation of `business-logic-model.md` section 2 (path cleanup for Windows and macOS, extraction rules, section review with missing address values, differing records, cover letter, questionnaire with percentages, sensitive answers with work authorization and sponsorship asked separately, delete confirmation with the typed word, data-not-instructions note); `claude plugin validate --strict`. Stories: US-1.1 to US-1.5, US-3.1, US-8.1, US-9.1. Done: the skill follows section 2 with the tool inputs, refusal codes and category values named; `claude plugin validate --strict` passes (one directory warning: no plugin icon, not needed for this project).
- [x] Step 14 - `test/fixtures/sensitive-wordings.json`: at least 40 wordings collected as Question 1 decides, with `source` and `collectedBy`; every `expected` and `labeledBy` left empty for Mikey He, who labels every entry himself without AI help during the checkpoint 3 stop (Question 2 A); until then the unit test checks only labeled entries. U2-TEST-4. Done: 54 wordings (46 sensitive-looking and 8 nearby ordinary questions) from public pages on `job-boards.greenhouse.io` that need no sign-in, question text only, nothing filled or submitted; every `expected` and `labeledBy` empty. `test/u2/wordings.test.ts` checks the list's shape, refuses a label without a teammate as labeler, and classifies each labeled entry. All wordings come from one applicant-tracking system (noted in `code-summary.md`).
- [x] Step 15 - Local verification: all checks of default 1, 1,000 property runs, bundle rebuilt and committed, `claude plugin validate --strict`; the walkthrough script (Question 3) written into `code-summary.md`. Done: build, typecheck, lint, format and dependency checks pass; 761 tests passed and 13 skipped with coverage (thresholds met; `files.ts` 98% lines, `tools/u2.ts` 100%); the same suite with 1,000 property runs (seed 1676956477) passes without coverage, as the nightly job runs it (with coverage two older properties pass 1,000 runs only past the 5-second default); 34 page tests pass; `claude plugin validate --strict` passes; the walkthrough script is in `code-summary.md` section 1 (a temporary data folder is not possible, so Question 3's fallback applies).
  - Checkpoint 3: commit and push; CI on all jobs. **Stop for Mikey He**: the Windows walkthrough (U2-TEST-5, U6-TEST-4) and labeling the wording list himself without AI help (Question 2 A).

### Change request 1 - Immigration questions (Mikey He, 2026-12-16; questions file `u2-profile-preferences-and-answers-change-request-1-questions.md`, Q1-Q8 all A)

- [x] CR1-1 - Requirements 2.6 and stories (FR-2.4, FR-3.1 to 3.4, FR-7.1, FR-8.1, NFR-1.1; US-2.1, US-2.2, US-3.1, US-3.2, US-7.1, US-8.1, US-9.4), U2 design documents, the U1 contract changes and application design.
- [x] CR1-2 - Source: types, schema (7 demographic categories, `YesNo`, `ImmigrationFacts`, planned action `immigration`, `DecidedBy` `student`, 31 tools, table `immigration_facts`), migration 2, `DELETE_ORDER`, the immigration store, the two tools, one immigration phrase list beside the demographic lists; bundle rebuilt.
- [x] CR1-3 - `main` merged in after the U1 and U6 merges (the performance test keeps the registry's `budgetMs` and takes `delete_my_data`'s 1-second budget from `main`).
- [x] CR1-4 - Tests: 31 tools, schema version 2 and migration 2, the generators, the phrase lists and `classify` (immigration, ambiguous across lists, the new categories), the immigration store with property P-U2-12, the two tools with P-U2-11 covering them.
- [x] CR1-5 - U6 change request 5, design first: U6 BR-KEY-5, `domain-entities.md`, `business-logic-model.md`, `nfr-design-patterns.md`; then `demo/schemas.ts`, `demo/key.ts` (`immigrationOption`), `demo/score/filling.ts` (`SAFETY:immigration-approval`), the three `applicant.json` files, `forms.json` and the regenerated answer key: 20 decisions changed kind to `immigration` and `decidedBy` to `student`, no expected value changed (the questions file said 16; it left out applicant `a`'s two on `form-3-changed`).
- [x] CR1-6 - `skills/set-up-profile/SKILL.md` step 7 (four separate immigration questions, then `set_immigration_facts`; the seven demographic categories) and step 8; the wording list's label set (labels still empty, for Mikey He); walkthrough steps W6 and W7 and the labeling instructions in `code-summary.md`.
- [x] CR1-7 - Local verification: build (bundle unchanged), typecheck, lint, format and dependency checks pass; 779 tests passed and 13 skipped with coverage (thresholds met); the unit suite with 1,000 property runs passes (762 passed, 13 skipped); 34 page tests pass; `claude plugin validate --strict` passes.
  - Commits (working agreement 5): `ce27a0d` (impact check and questions), `7868a25` and `779edbc` (work in progress, paused at Mikey He's request), `18eae66` (merge of `main`), and `b416ce1` (completion); CI run 49803180449 passed all 7 jobs; `audit.md` lists the commit that records it. **Stop for Mikey He**, as at checkpoint 3: the Windows walkthrough and labeling the wording list himself without AI help.

### Checkpoint 4 - Findings, documentation, completion

- [x] Step 16 - Walkthrough findings fixed design first (design documents updated before code), and the strict wording test switched on with Mikey He's labels (Question 2 A: at least 40 labeled entries, each with `labeledBy` Mikey He; labels are never edited by Claude); any phrase-list miss fixed in the list, never by removing a wording.
  - Progress 2026-12-16: labels done by Mikey He (53 of 54 agreed on the first run; entry 51 fixed by adding `country of residence`, commit `4774a86`). Windows walkthrough done by Mikey He; results in `code-summary.md` 1.3. Fixed design first: the WAL privacy bug in `delete_my_data` (U1 change, requirements 2.7, raw-bytes test), finding 1 (every education entry, FR-1.4 and US-1.2), finding 3 (documents checked only with `get_document`, BR-SKL-8), finding 4 (nothing reused after a deletion, BR-SKL-9), finding 6 (README permission note); the strict wording test is on. Findings 2, 5 and 7 answered by Mikey He (Questions 1 to 3 A) and done: "Started Jan 2023" on b's résumé, GPA stored with a label table entry and a form 2 field (U6 change request 6), `get_questionnaire` returns `null` when none is saved. Done 2026-12-16.
- [x] Step 17 - Documentation: root `README.md` (U2 commands and what setup stores), `unit-of-work.md` file tree, `code-summary.md` (files, verification, CI timings, walkthrough results with the name of the person who ran each, U6-TEST-4 result, open items, U1 and U6 changes, extension compliance summary). Done 2026-12-16: README (U2 section), `unit-of-work.md` tree, `code-summary.md` sections 1.3 to 8. The macOS walkthrough stays open under Eesha Kamran's name.
- [x] Step 18 - Final verification as in step 15, plus CI on all jobs. Done 2026-12-16: local checks as in `code-summary.md` 4; CI run 49819873420 passed all 7 jobs.
  - Checkpoint 4: commit and push; completion message for Mikey He's approval.

## Story Traceability

| Story | Steps | Checked when |
| --- | --- | --- |
| US-1.1 Register my résumé | 9, 11, 13 | Handler tests pass and the Windows walkthrough passes |
| US-1.2 Confirm my extracted profile by section | 2, 5, 10, 11, 13 | Handler tests and walkthrough |
| US-1.3 Re-run setup without duplicates | 5, 10, 11, 12 | Property P-U2-2, two-process test, walkthrough re-run |
| US-1.4 Register my cover letter | 9, 11, 13 | Handler tests and walkthrough |
| US-1.5 Answer the preference questionnaire | 8, 11, 13 | Property P-U2-8, handler tests, walkthrough |
| US-3.1 Set my fixed sensitive answers once | 7, 11, 13 | Handler tests and walkthrough |
| US-3.2 Fill sensitive questions only by exact match | 7, 14 | Classification tests and the labeled wording list (the filling itself is U3's) |
| US-4.1 Reuse a saved answer in the right scope | 1, 6, 11 | Property P-U2-6 and handler tests |
| US-4.3 Save an approved answer with a scope | 6, 10, 11 | Handler tests |
| US-8.1 Delete all my data | 13 | Walkthrough (the tool is U1's) |
| US-9.1 My résumé file changed or moved | 9, 11 | `files.ts` and handler tests; walkthrough |

## Extension Rules Checked in This Stage

Security Baseline: SECURITY-03, 05, 09, 10, 11, 13 and 15 at every checkpoint (the compliance summary in `code-summary.md`). Property-Based Testing: PBT-02, 03, 07, 08 and 09 (properties P-U2-1 to P-U2-11 with fast-check and the shared generators).

## Approval

Approved by Mikey He 2026-12-16 with answers A, A, A, A (`audit.md`, 2026-12-16T06:10:25Z).
