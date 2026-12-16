# U5 Tracking and Ranking - Code Generation Plan

**Unit**: U5 Tracking and Ranking (owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u5-tracking-and-ranking`
**Stage**: CONSTRUCTION - Code Generation (Part 1 Planning, then Part 2 Generation)
**Inputs**:
- `construction/u5-tracking-and-ranking/functional-design/`, `nfr-requirements/` and `nfr-design/`, all approved by Mikey He 2026-12-16. Infrastructure Design is skipped, as in the workflow plan.
- `unit-of-work.md`, `unit-of-work-story-map.md`, `component-methods.md` (C19, C20, C22, C23)
- `requirements.md` (version 2.10) and `stories.md`
- U1, U2 and U4 code on this branch (from `main` at `d957349`)
- U6 fixtures (`fixtures/messages/`, `fixtures/postings/`) and the demo scorers (`server/demo/score/`)

**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)
**Working rule (Mikey He, 2026-12-16, from U4)**: push at every checkpoint so CI runs. Stop only where his input is needed: these plan questions, the walkthrough on Windows (checkpoint 5), and the completion message.

**This plan is the single source of truth for U5 Code Generation.**
- Steps run in the order below.
- Each step is checked `[x]` in the same interaction in which it is finished.
- A design decision made while generating is written into the design documents before more code (working agreement 2).

## Planning Checklist (Part 1)

- [x] P1. Analyze the unit context. Design artifacts, story map, dependencies and interfaces read. The unit is ready: Functional Design, NFR Requirements and NFR Design approved by Mikey He 2026-12-16.
- [x] P2. Create this plan with numbered steps, exact paths, story traceability and questions.
- [x] P3. Mikey He answers the questions below. Check the answers for gaps and contradictions.
- [x] P4. Update the plan with the answers. Mikey He approves the whole plan and its step sequence.
- [x] P5. Log the approval in `audit.md` and update `aidlc-state.md` (Part 1 complete).
  - 2026-12-16: Q1 and Q2 answered A by Mikey He; no gap or contradiction. Q2's condition (only a test message the checker sent to themselves, never real job emails) goes into the Build and Test instructions and the code summary's open items. Plan and step sequence approved by Mikey He.

## Unit Context

**Stories** (`unit-of-work-story-map.md`): U5 is primary for US-11.1 to US-11.7 and US-12.1 to US-12.4. It also supports US-8.1 (`delete_my_data` already empties U5's tables) and US-10.4 (U6 change request 10 in the SC6 scorer). US-11.7 (Gmail, stretch goal) is a skill path only: the plugin has no mail code.

**Dependencies**:
- U1: `db.ts` (tables, indexes, `withRead`, `withWrite`), the tool layer, `core/schema.ts`, `types.ts`, `log.ts`, tests (generators, seed, two-process harness, performance test) and CI.
- U2: the questionnaire store and `get_profile`, and `files.ts`, which U5 extends with the export write.
- U6: the message, posting and questionnaire fixtures with their expectations, and the SC6 and SC7 scorers.

**Interfaces U5 provides**:

| Consumer | Interface |
| --- | --- |
| Claude (track-applications skill) | `log_application`, `confirm_submission`, `update_status`, `list_pending_updates`, `resolve_pending_update`, `undo_last_change`, `list_applications`, `export_tracker_csv` |
| Claude (rank-this-job skill) | `save_job`, `score_job`, `compare_jobs` |
| U3 | `log_application` after a fill, and `compare_jobs` to pick a job to fill (`business-logic-model.md` 8) |
| U6 | The tracker and ranking data the SC6 and SC7 scorers read; change request 10 in `demo/score/tracking.ts` |

**Entities owned**: rows of `applications`, `status_changes`, `pending_updates`, `processed_messages`, `jobs` and `rankings`. There is no migration.

**Service boundaries**: U5's server code is bundled into `dist/index.js`, which is rebuilt and committed at each checkpoint (U1-MAINT-4). The test parser, the example CSV files and the expected-call table are test code and are not bundled.

## Code Location

| What | Path (under `plugins/job-application-assistant/`) |
| --- | --- |
| Pure cores | `server/src/core/linkKey.ts`, `server/src/core/tracker.ts`, `server/src/core/csv.ts`, `server/src/core/fit.ts` |
| Database functions | `server/src/store/tracker.ts`, `server/src/store/jobs.ts` |
| Export file access | `server/src/files.ts` (U2, extended) |
| Tool handlers | `server/src/tools/u5.ts` (registry entries in `server/src/tools/registry.ts`) |
| Skills | `skills/track-applications/SKILL.md`, `skills/rank-this-job/SKILL.md` |
| Unit, property and fixture tests | `server/test/u5/*.test.ts`, `server/test/u5/arbitraries.ts`, `server/test/u5/csvParse.ts`, `server/test/u5/csv/*.csv`, `server/test/u5/fixtureCalls.ts` |
| U1 files changed | `server/src/types.ts`, `server/src/core/schema.ts`, `server/src/tools/registry.ts`, `server/vitest.config.ts`, `server/test/arbitraries.ts`, `server/test/helpers/seed.ts`, `server/test/performance.test.ts`, `server/test/twoProcess.test.ts`, `server/test/registry.test.ts`, `server/test/wrapper.test.ts`, `server/test/schema.test.ts`, `server/dist/index.js` |
| U6 files changed (change request 10) | `server/demo/score/tracking.ts`, `server/test/demo/score.test.ts` |
| Repository files | `.gitignore` (`*.csv`), root `README.md` |
| Code summary (markdown only) | `aidlc-docs/construction/u5-tracking-and-ranking/code/code-summary.md` |

## Defaults Chosen in This Plan

Mikey He may change any of these with his answers.

1. **Local checks at each checkpoint**, as in U1, U2, U4 and U6, on the installed Node 24: `npm ci`, build (bundle committed), `build:demo`, type check, lint, format check, `npm audit`, `check:deps`, `npm run test:coverage`, `npm run test:pages` and `npm run test:replay`. CI covers Node 22.13.0 and 26.15.0 on Windows, macOS and Ubuntu.
2. **U1 and U6 changes first** (checkpoint 1). The contract changes and change request 10 come before any U5 handler. Each is recorded in the U1 or U6 changes table of `aidlc-state.md` with its file and step.
3. **Registry examples**: the registry and wrapper tests that use U5 stubs as their example of a stub switch to U3 stubs, which remain stubs after U5.
4. **Budgets**: every U5 tool keeps the default 200 ms budget except `export_tracker_csv`, which gets `budgetMs: 1000` (U5-PERF-2), as U2's file tools do.
5. **Commits**: one commit per checkpoint (more if CI needs a fix), with the plan, state and audit updates and the Co-Authored-By line.
6. **Pull request**: opened from `u5-tracking-and-ranking` into `main` after Mikey He approves U5 Code Generation. It is merged with a merge commit after CI passes. Eesha Kamran reviews on `main` afterwards and repeats the walkthrough on macOS (working agreement 4).

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How is the U5 walkthrough (U5-TEST-6) set up on Windows?

A) The same safety rules as the U2 and U4 walkthroughs:
- **Data folder:** first check that the plugin's data folder holds no real data. Finish with "delete all my data", then search the data folder for the walkthrough's values, so the folder is empty before and after.
- **Profile and questionnaire:** applicant `b`'s profile and questionnaire `q2` are set up with the set-up-profile skill, as the demo's step 9 does (U6 change request 11).
- **Messages and postings:** pasted from the fixture files (`fixtures/messages/messages.json`, `fixtures/postings/postings.json`) as the student would paste an email or a posting. Gmail is not used.
- **Export:** to a new folder outside the repository (for example `Documents\u5-walkthrough`), opened in Excel; then one export into the repository, which must be refused. The folder is deleted at the end.
- **Script:** Claude writes it into `code-summary.md` at checkpoint 5, following U5-TEST-6, including the application added by hand with a company name that starts with `=`. You record pass or fail per line.

B) As A, but a script loads the profile and questionnaire into the database directly, to save the setup time

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it adds no code that writes the database outside the tools, and it rehearses the demo order: set up first, then track and rank.

[Answer]: A. Reason: setting up through the skill adds no code that writes the database outside the tools, and it rehearses the demo order. The data folder must be empty before and after, as in U2 and U4. (Mikey He, 2026-12-16)

## Question 2
When is the Gmail path (US-11.7, stretch goal) checked by hand? The functional design (Q19 A) says a teammate with the Gmail connector checks it, and the demo does not depend on it.

A) In Build and Test, not in U5:
- A teammate with the connector asks Claude to check Gmail for replies, using their own mailbox with one test message they sent themselves.
- They confirm three things: the read is read-only, Claude calls `update_status` with the message ID, and nothing else is read or stored.
- The result is recorded in the Build and Test instructions with their name.
- U5's completion does not wait for it. `code-summary.md` lists it as an open item.

B) In U5's walkthrough, before the completion message, by whoever has the connector

C) Not checked by hand; the skill text is reviewed only

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it is a stretch goal that needs a teammate's own mailbox, so it should not block U5. Build and Test is where the team checks the whole plugin together.

[Answer]: A. Reason: Gmail is a stretch goal and must not block U5. Whoever checks it in Build and Test uses only a test message they sent to themselves, never real job emails. (Mikey He, 2026-12-16)

## Generation Steps (Part 2)

### Checkpoint 1 - U1 contract changes, U6 change request 10, `.gitignore`

- [x] Step 1 - `src/types.ts` and `src/core/schema.ts`, the contract changes of U5 `domain-entities.md` 14:
  - the message source with exactly one of `messageId` and `messageText`, and optional `sentOn`;
  - `alsoMatches`;
  - `PostingFacts.mustHaves`;
  - deal-breaker and unknown items up to 300 characters;
  - the `list_applications` input (`{ status?, offset? }` or `{ applicationId }`);
  - the `update_status`, `list_applications`, `list_pending_updates` and `compare_jobs` result types;
  - the error codes `FILE_EXISTS` and `PATH_NOT_ALLOWED` with their plain messages.

  Schema tests updated. U1 contract change. Stories: US-11.3, US-11.5, US-11.6, US-12.3.
  - Done 2026-12-16: `StatusSourceInput` (input) and `StatusSource` (stored, with `sentOn`), `StatusProposalInputSchema` with the `alsoMatches` rules, `PendingProposal`, `UpdateStatusResult`, `TimelineEntry`, `TrackerRow`, `MustHaveFact` and `PostingFacts.mustHaves` (required, each item once), `ComparisonRow`, the 300-character bounds, the `list_applications` input (one object with a refine, so its JSON Schema stays `type: object`), `processed_messages.outcome` as an enum, and the two error codes. Their plain messages come with the export in steps 10 and 11. U6's fixture facts have no must-haves, so `PostingFactsBaseSchema` was split out and `demo/schemas.ts` uses it (recorded in the U1 changes table). Tests: a new `U5 contract changes` block and three new bound cases in `test/schema.test.ts`; generators updated.
- [x] Step 2 - `src/tools/registry.ts`: the U5 samples match the new schemas (the stubs stay until step 11). `test/registry.test.ts` and `test/wrapper.test.ts` use U3 stubs as their stub examples (default 3).
  - Done 2026-12-16: the `score_job` sample has a must-have, the `list_applications` sample an offset, and three U5 descriptions follow the new results. `test/stdout.test.ts` calls the U3 stub `undo_page`. `test/wrapper.test.ts`'s "missing arguments are {}" case now uses a test tool with `list_rules`'s empty schema, because no U3 tool takes no arguments.
- [x] Step 3 - U6 change request 10: `server/demo/score/tracking.ts` counts `applied` only for a change with actor `auto`; an approved proposal counts as `review`. `test/demo/score.test.ts` gains both cases. US-10.4.
  - Done 2026-12-16: `messageOutcomes` counts a message change as applied only when its actor is `auto`; a test shows an approved proposal (a `student` change with the message's ID, the pending row kept) as review, and the same change made automatically as applied.
- [x] Step 4 - `.gitignore`: `*.csv` (NFR-2.5; no fixture is a CSV file).
  - Done 2026-12-16: `*.csv`, with one exception for `server/test/u5/csv/*.csv`, the example files of step 7 (checked with a probe file). Without it the example files could not be committed.
  - Checkpoint 1: local checks; U1 and U6 changes tables updated; commit and push; CI on all jobs.
  - Local checks 2026-12-16: `npm ci`, build, `build:demo`, typecheck, lint, format check, `npm audit` (0 vulnerabilities), `check:deps`, 896 tests passed and 13 skipped with coverage, 37 page tests, 15 replay tests. Commit `146ad9f`; this plan and the state file followed in the next commit.

### Checkpoint 2 - Pure cores

- [x] Step 5 - `src/core/linkKey.ts`: `linkKey` (DE 1), `normalizeText` (NFKC, `toLowerCase()`, Unicode white space; `nfr-design-patterns.md` 6), `identityKey` (DE 2), `messageKey` and `messageIdOf` (DE 4, `node:crypto`). Example tests and properties P-U5-1, P-U5-2 and P-U5-5. Stories: US-11.1, US-11.3, US-12.1.
  - Done 2026-12-16: P-U5-2 does not hold if only one `www.` and one trailing `/` are dropped (`www.www.` hosts, paths ending in `//`), so DE 1 was changed first to drop every leading `www.` and every trailing `/`; DE 2 now says letters keep their combining marks. Tests: `test/u5/linkKey.test.ts`, generators in `test/u5/arbitraries.ts`.
- [x] Step 6 - `src/core/tracker.ts`:
  - the status order and open statuses (DE 3);
  - `decide` for `update_status` (BR-AUTO, BR-STU; `nfr-design-patterns.md` 2);
  - the `confirm_submission` and approval rules (BR-SUB, BR-PND);
  - the undo target (DE 6);
  - `trackerRows`: display status, filter, sort and paging (DE 7, BR-NR).

  Example tests and properties P-U5-6, P-U5-8 (core part) and P-U5-12. 90% branch coverage. Stories: US-11.2, US-11.3, US-11.4, US-11.5.
  - Done 2026-12-16: `candidatesOf`, `decideMessage`, `decideStudent`, `submission`, `approval`, `undoTarget`, `displayStatus`, `trackerRows`, `pageOf` and `timelineEntry`. Tests: `test/u5/tracker.test.ts`. Branch coverage 94%.
- [x] Step 7 - `src/core/csv.ts` (DE 8): headers, cells, quoting, the formula guard, the byte order mark and CRLF. `test/u5/csvParse.ts` (a hand-written RFC 4180 parser) and the byte-for-byte example files in `test/u5/csv/`. Properties P-U5-3 and P-U5-4. 90% branch coverage. Story: US-11.6.
  - Done 2026-12-16: the example files `tracker-example.csv` (six rows: every guard character, quoting, a line break, a cell ending in a space, non-Latin text) and `tracker-empty.csv` were written byte by byte with Python, apart from the writer. `.gitattributes` marks the folder binary, because `* text=auto eol=lf` would otherwise turn their CRLFs into LF. Tests: `test/u5/csv.test.ts`, parser `test/u5/csvParse.ts`.
- [x] Step 8 - `src/core/fit.ts`:
  - `evidenceKey` and the quote check (DE 10);
  - the hard constraints with their deal-breaker and unknown texts (DE 9, DE 12);
  - effective weights and the score (DE 11);
  - comparison rows and order (DE 13).

  Example tests and properties P-U5-9, P-U5-10, P-U5-11 and P-U5-14. 90% branch coverage. Stories: US-12.2, US-12.3, US-12.4.
  - Done 2026-12-16: a yes or no must-have without a quote must be `EVIDENCE_MISSING` (BR-EVD-5), but step 1's schema refused it as `INVALID_INPUT`. The schema now leaves the quote optional, and `evidenceProblem` reports it. The tie between two latest rankings is broken by the larger ID (DE 13 updated first). P-U5-10 checks the deal-breakers against a reference derivation and U6's `violationFlagged`. P-U5-11 cuts quotes at grapheme boundaries. Tests: `test/u5/fit.test.ts`.
  - `vitest.config.ts`: U5's per-file thresholds (U5-TEST-1). `test/u5/arbitraries.ts` and `test/arbitraries.ts` extended (U5-TEST-2).
  - Done 2026-12-16: thresholds as planned; branch coverage `fit.ts` 98.8%, `tracker.ts` 94%, `linkKey.ts` and `csv.ts` 100%. The export path check in `files.ts` gets its 90% in step 10.
  - Checkpoint 2: local checks; bundle rebuilt; commit and push; CI on all jobs.
  - Local checks 2026-12-16: build, `build:demo`, typecheck, lint, format check, `npm audit` (0 vulnerabilities), `check:deps`, 988 tests passed and 13 skipped with coverage (U5 tests also at 1,000 property runs), 37 page tests, 15 replay tests. Checkpoint 1 CI run 49855948276 passed on all jobs.

### Checkpoint 3 - Stores, export file access, tools

- [x] Step 9 - `src/store/tracker.ts` and `src/store/jobs.ts`: the statements of `nfr-design-patterns.md` 2, 4 and 5 (every write inside the caller's `withWrite`; the grouped change-stats query; the lookups without stored keys). Store tests. U5-CONC-1, U5-REL-1.
  - Done 2026-12-16: the statements are in `db.ts` beside U4's (it is the one module that builds SQL); the stores hold the writes. Two cases would have broken a unique index, so the functional design was changed first (BR-SCR-5, DE 13): an entry already linked to another job keeps that job, and a link that belongs to another application is `INVALID_INPUT` naming `link`. The stores are tested through the tools (step 11).
- [x] Step 10 - `src/files.ts`: `writeNewFile` and the export path check (`nfr-design-patterns.md` 3), with `timeoutMs` and the opener as parameters. Tests in `test/u5/export.test.ts`:
  - a stalled write and a write that fails after opening, both leaving no file;
  - an existing file;
  - a folder inside a temporary git repository, the plugin folder and the data folder;
  - Windows paths with spaces;
  - the `0600` mode on macOS and Ubuntu.

  U5-REL-2, U5-SEC-1, U5-SEC-2, U5-COMP-2. Story: US-11.6.
  - Done 2026-12-16: `writeNewFile(path, bytes, { timeoutMs, mode, forbidden, refuseInsideGit, create, remove, platform })` and `isInsideFolder`. A Windows device name (`nul.csv`) is `PATH_NOT_ALLOWED`. Links are resolved before folders are compared, and a `.git` file (worktree) counts like a `.git` folder. The plugin folder is `CLAUDE_PLUGIN_ROOT`, or the folder holding `server/dist/index.js` from the running script's path (the bundle is CommonJS, so `import.meta.url` is not available). Tests: `test/u5/export.test.ts`; `files.ts` branch coverage 92%.
- [x] Step 11 - `src/tools/u5.ts` and the registry entries replacing the 11 stubs. Handler tests for every BR of the functional design, through the tools:
  - outcomes and error codes;
  - result bounds and `total` (BR-NR-4), and the result-size test (U5-SCALE-2);
  - the log counts of `nfr-design-patterns.md` 7, and property P-U5-13 (no text in the log);
  - properties P-U5-7 and P-U5-8 through the tools;
  - the all-or-nothing tests (U5-REL-1);
  - the forced unique-index collisions (U5-CONC-2);
  - a test that a pasted message's text is in neither the database nor the log (U5-SEC-4).

  Stories: US-11.1 to US-11.6, US-12.1 to US-12.4.
  - Done 2026-12-16: tests in `test/u5/trackerTools.test.ts`, `rankingTools.test.ts` and `toolChecks.test.ts` (shared `harness.ts`). Count lines use the event `tool_counts` (U1's name rule refuses digits; NFR Design section 7 updated). U5-CONC-2: under the write lock a unique index cannot fire, so the collision is forced by a second connection committing the row first; each tool then gives the designed outcome (`DUPLICATE_IGNORED`, the existing application, no second Ranked entry). True races are step 13's two-process cases. U5-REL-1 uses TEMP triggers that fail inside each writing tool. Pulled forward from step 13 so CI stays green: the performance test runs every built tool's sample, so the season seed now has the registry's sample application, proposal and job, and each export call writes a new file; every U5 tool is far under budget (`update_status` p95 18 ms, export 16 ms). U2's `store/questionnaire.ts` gains `storedQuestionnaire` (NFR Design section 10).
  - Checkpoint 3: local checks; bundle rebuilt; commit and push; CI on all jobs.
  - Local checks 2026-12-16: build, `build:demo`, typecheck, lint, format check, `npm audit` (0 vulnerabilities), `check:deps`, 1,072 tests passed and 14 skipped with coverage (U5 tests also at 1,000 property runs), 37 page tests, 15 replay tests. Checkpoint 2 CI run 49859020916 passed on all jobs.

### Checkpoint 4 - Fixture tests, performance and concurrency

- [x] Step 12 - `test/u5/fixtureCalls.ts` (NFR Design Q6 A) and `test/u5/fixtures.test.ts` (U5-TEST-5):
  - the expected-call table checked against the fixture labels and expected statuses;
  - all 28 messages replayed in date order, each expected status and mode checked with U6's SC6 scorer (with change request 10);
  - all 26 posting and questionnaire pairs scored with the fixture facts and a test table of must-have answers taken from the posting sentences, each expected violation and unknown checked, and every deal-breaker containing the word U6's SC7 scorer matches.

  Stories: US-11.3, US-12.3. SC6 and SC7 in CI.
  - Done 2026-12-16: the table gives each of the 28 messages a call or "no call" (8 none, as the labels say), with the evidence sentence copied from the body; the test checks it against every label, expected status and mode, then replays the messages in date order on the 14 fixture applications. All 28 outcomes match, SC6 accuracy 100% and no unclear message applied. The must-have answers for q2's "Visa sponsorship" are a table in the same file, each "yes" or "no" with its posting sentence; all 26 pairs give exactly the expected violations and unknowns, and the SC7 scorer reports no unflagged violation and no judgement without evidence. U6's `demo/score/ranking.ts` comment now cites U5 Functional Design Q17 A instead of the open item (comment only).
- [x] Step 13 - Performance and concurrency:
  - `test/helpers/seed.ts` with 2,000 processed messages, 100 open pending proposals and 20,000-character postings;
  - every U5 tool timed in `test/performance.test.ts`, the export into a temporary folder;
  - the three U5 cases in `test/twoProcess.test.ts` (one message at once, one link logged twice, one job ranked twice).

  U5-SCALE-1, U5-PERF-1, U5-PERF-2, U5-TEST-4.
  - Done 2026-12-16: the season adds 1,999 processed messages and 99 open proposals to step 11's sample ones; the sample job's posting is padded to 20,000 characters with 30 quote sentences. A separate performance case times `score_job` with those 30 quotes (p95 4 ms). The export folder and sample IDs were done in step 11. Two-process cases 6 to 8 (25 pairs each): one message gives one `ok` and one `DUPLICATE_IGNORED`; one link gives one application; one job ranked by both gets two rankings and one Ranked entry.
  - Checkpoint 4: local checks, including 1,000 property runs; commit and push; CI on all jobs.
  - Local checks 2026-12-16: build, `build:demo`, typecheck, lint, format check, `npm audit` (0 vulnerabilities), `check:deps`, 1,079 tests passed and 14 skipped with coverage, the U5 and demo tests at 1,000 property runs, 37 page tests, 15 replay tests, performance project 32 passed. Checkpoint 3 CI run 49864323345 passed on all jobs.

### Checkpoint 5 - Skills; Windows walkthrough

- [x] Step 14 - `skills/track-applications/SKILL.md`, the conversation of `business-logic-model.md` 4:
  - logging and confirming, and the student's own news repeated back before saving;
  - classifying a pasted message: the high-confidence rule, `alsoMatches`, the message ID or text, `sentOn` and the evidence sentence;
  - message text as data, with the injected-instruction notice;
  - review, undo, the table with "more" paging, timelines and the export;
  - Gmail only on request, read-only.

  Stories: US-11.1 to US-11.7.
  - Done 2026-12-16: sections 1 to 9 follow `business-logic-model.md` 4 and BR-SKL-1 to BR-SKL-5, with the injected-instruction notice worded (functional design open item). The export section reuses the set-up-profile skill's path cleaning. `test/u5/skills.test.ts` checks that every tool either skill names exists, that each names the tools of its conversation, and that the key rules are written down.
- [x] Step 15 - `skills/rank-this-job/SKILL.md`, the conversation of `business-logic-model.md` 6:
  - questionnaire and profile first;
  - saving from the open page or pasted text;
  - facts exactly as stated, with each must-have answer and its quote;
  - judgements with continuous quotes;
  - `score_job` with a retry on `EVIDENCE_MISSING`;
  - the explanation and the comparison;
  - never proposing a top-3.

  Then `claude plugin validate --strict`. Stories: US-12.1 to US-12.4.
  - Done 2026-12-16: sections 1 to 8 follow `business-logic-model.md` 6 and BR-SKL-6, BR-SKL-7 and BR-EVD; a posting over 20,000 characters is saved in part, and quotes come only from the saved part. `claude plugin validate --strict` passed (only the plugin directory's icon warning, as in earlier units).
- [x] Step 16 - Local verification: all checks of default 1, 1,000 property runs, the bundle rebuilt and committed, plugin validation. The walkthrough script (Question 1) goes into `code-summary.md`.
  - Checkpoint 5: commit and push; CI on all jobs. **Stop for Mikey He**: the walkthrough on Windows (U5-TEST-6).
  - Done 2026-12-16: typecheck, lint, format check, 1,082 tests passed and 14 skipped with coverage, the bundle rebuilt (unchanged since checkpoint 4), plugin validation. The 1,000 property runs, page and replay tests ran at checkpoint 4; no server code changed since. Checkpoint 4 CI run 49865955057 passed on all jobs. The script is `construction/u5-tracking-and-ranking/code/code-summary.md` section 1 (T1 to T23, R1 to R5): the `=` company of the U5 NFR Requirements Q7 addition is the fixture's Quillmoor Insurance entered as `=Quillmoor Insurance`, so message 20 still names two applications in the tracker.

### Checkpoint 6 - Findings, documentation, completion

- [x] Step 17 - Fix the walkthrough findings design first.
  - In progress 2026-12-16: the Windows walkthrough (Mikey He, on `bcb6993`) passed every line; results in `code-summary.md` 1.3, findings in 1.4. Findings 2, 5 and 6 fixed design first (BR-SKL-8, BR-SKL-9, `business-logic-model.md` 4.5 and 4.8, then the skill, its test and the script). Findings 1, 3 and 4 waited for `u5-tracking-and-ranking-code-generation-walkthrough-questions.md`.
  - 2026-12-16: answered by Mikey He (Question 1 A with one change: the résumé is optional; Questions 2 and 3 A). Fixed design first: U5 BR-SKL-6 (the résumé and the claim rule), BR-SKL-7 (optional résumé with a notice), `business-logic-model.md` 6, `logical-components.md`; requirements 2.11, U2 BR-PRO-1, BR-QST-6 and `business-logic-model.md` 2.2 and 2.6; then the rank-this-job and set-up-profile skills and `test/u5/skills.test.ts`. U4's script path corrected (his request). Script: R6 added and section 1.5 lists the Windows re-run. Checks: typecheck, lint, format, 1,084 tests passed with coverage, plugin validation.
  - Done 2026-12-16: Mikey He's Windows re-run (`code-summary.md` 1.5) passed every line, including R6.
- [x] Step 18 - Documentation:
  - root `README.md` (U5): tracking applications, pasting replies, review and undo, exporting (where it may be written), ranking jobs; the location-matching limit and the advice to list every spelling (U5-USE-3);
  - the `unit-of-work.md` file tree;
  - `code-summary.md`: files, verification, CI timings, walkthrough results with the name of whoever ran each, open items (including the Gmail check of Question 2), U1 and U6 changes, and the extension compliance summary.
  - Done 2026-12-16: README sections "Tracking applications (U5)" and "Ranking jobs (U5)" (with the location limit, U5-USE-3, and where the export may be written); the `unit-of-work.md` tree as built; `code-summary.md` sections 2 to 7.
- [x] Step 19 - Final verification as in step 16, plus CI on all jobs.
  - Done 2026-12-16: CI runs 49872988738 and 49879125871 failed the enforced 200 ms on Ubuntu Node 26. The first fix, truncating the write-ahead log after each reseed (`c3fad91`), was wrong. Diagnostic `62dcc3e` (run 49881278800) showed that the slow calls came with slow fsyncs on the runner's disk, not slow server reads. A second fix, timing on one season with a target per call (`c342f0f`), also failed (run 49883197302, `undo_last_change` 236 ms). Per Mikey He's timebox both were reverted for the measurement rule for shared CI runners, design first (`nfr-design-patterns.md` 8): where enforced, a tool that misses its budget is measured once more on a freshly seeded season and fails only if both measurements miss. Product and budgets unchanged; diagnostic removed; open item for Build and Test. Final CI in the audit entry.
  - Checkpoint 6: commit and push; completion message for Mikey He's approval. Eesha Kamran's macOS walkthrough runs on `main` after the merge (working agreement 4).

## Story Traceability

| Story | Steps | Checked when |
| --- | --- | --- |
| US-11.1 Log my applications in one tracker | 5, 9, 11, 14 | P-U5-1, P-U5-2, handler tests, the two-process link case, the walkthrough |
| US-11.2 Confirm that I submitted | 6, 11, 14 | Handler tests, the walkthrough |
| US-11.3 Update a status from a reply | 1, 5, 6, 11, 12, 14 | P-U5-5 to P-U5-7, the 28-message replay, the two-process message case, the walkthrough |
| US-11.4 Review pending updates and undo | 6, 11, 14 | P-U5-8, handler tests, the walkthrough |
| US-11.5 See my tracker | 1, 6, 11, 14 | P-U5-12, result bounds, the walkthrough |
| US-11.6 Export my tracker | 1, 4, 7, 10, 11, 14 | P-U5-3, P-U5-4, example files, export tests, the Excel check |
| US-11.7 Check Gmail for replies (stretch goal) | 14 | The hand check of Question 2 |
| US-12.1 Save a posting to rank | 5, 9, 11, 15 | Handler tests, the walkthrough |
| US-12.2 Get a fit score with evidence | 8, 11, 15 | P-U5-9, P-U5-11, handler tests, the walkthrough |
| US-12.3 See deal-breakers and unknowns | 1, 8, 12, 15 | P-U5-10, the 26-pair fixture test, the walkthrough |
| US-12.4 Compare saved jobs | 8, 11, 15 | P-U5-14, the walkthrough |
| US-10.4 Score the demo (support) | 3, 12 | The SC6 scorer test with change request 10 |

## Extension Rules Checked in This Stage

- **Security Baseline:** SECURITY-03, 05, 09, 10, 11, 13 and 15 at every checkpoint, with the compliance summary in `code-summary.md`.
- **Property-Based Testing:** PBT-02, 03, 07, 08 and 09, through properties P-U5-1 to P-U5-14 with fast-check and the shared generators.

## Approval

Approved by Mikey He 2026-12-16 with answers A, A (`audit.md`, "U5 Code Generation - Answers and Plan Approval by Mikey He"). His review: the order (U1 and U6 changes first, then the pure cores, stores, tools and skills) matches U2 and U4, and the fixture replay puts SC6 and SC7 in CI at every push; the defaults are fine.
