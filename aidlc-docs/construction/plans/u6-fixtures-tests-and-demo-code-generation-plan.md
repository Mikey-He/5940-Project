# U6 Fixtures, Tests and Demo - Code Generation Plan

**Unit**: U6 Fixtures, Tests and Demo (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - Code Generation (Part 1 Planning, then Part 2 Generation)
**Inputs**: `construction/u6-fixtures-tests-and-demo/functional-design/`, `nfr-requirements/` and `nfr-design/` (all approved by Mikey He 2026-12-15, commit `a51ec97`); `inception/application-design/unit-of-work.md`, `unit-of-work-story-map.md`, `unit-of-work-dependency.md`, `component-methods.md` (C18); `stories.md` US-10.1, 10.2, 10.4, 10.5; `requirements.md` FR-9, SC1-SC7; `tech-env.md`; U1's code on this branch
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

**This plan is the single source of truth for U6 Code Generation.** Steps run in the order below; each step is checked `[x]` in the same interaction in which it is finished. A design decision made while generating is written into the design documents before more code is written (working agreement 2), and every document change is checked for impact on `requirements.md` and `stories.md` (working agreement 1). Under working agreement 4, Mikey He answers the questions and approves; Eesha Kamran reviews each pushed checkpoint afterwards on GitHub.

## Planning Checklist (Part 1)

- [x] P1. Analyze unit context: design artifacts, story map, dependencies and interfaces read; unit is ready (Functional Design, NFR Requirements and NFR Design approved by Mikey He 2026-12-15)
- [x] P2. Create this plan with numbered steps, exact paths, story traceability and questions
- [x] P3. Mikey He answers the questions below; answers checked for gaps and contradictions
- [x] P4. Plan updated with the answers; Mikey He approves the whole plan and its step sequence
- [x] P5. Approval logged in `audit.md`; `aidlc-state.md` updated (Part 1 complete)

## Unit Context

**Stories** (`unit-of-work-story-map.md`): U6 is primary for US-10.1 (fixture forms), US-10.2 (applicants and answer key), US-10.4 (score the demo) and US-10.5 (messages and postings). It supports US-2.1, 2.4, 2.5 (U3), US-10.3 (U4), US-11.3 and US-12.3 (U5). US-10.1, 10.2 and 10.5 are checked `[x]` when their steps finish. US-10.4 needs U2-U5 to produce real results: U6 builds and tests the scorer, and the story is checked when Build and Test runs the scenario and the report shows SC1-SC7.

**Dependencies**: U1 only (`src/db.ts`, `src/types.ts`, `src/core/schema.ts`, `test/pbt.ts`, `test/arbitraries.ts`, the build and CI). U1's pull request is merged to `main` before U6's (`aidlc-state.md`, "U1 Material Changed on the U6 Branch").

**Interfaces U6 provides**:

| Consumer | Interface |
| --- | --- |
| U2 | `fixtures/applicants/` (applicant data, résumé and cover-letter PDFs) |
| U3 | `fixtures/forms/`, `fixtures/forms.json`, `fixtures/answer-key.json`; the fixture server on 127.0.0.1:5940 |
| U4 | The forms and the Playwright setup (`playwright.config.ts`, the worker fixture) for the replay |
| U5 | `fixtures/messages/messages.json`, `fixtures/postings/` |
| Build and Test | `demo:serve`, `demo:save`, `demo:score`; the scenario (business-logic-model.md section 2) |

**Entities owned**: no database table. Fixture files (domain-entities.md sections 2-7) and the run folders in `demo-results/` (git-ignored).

**Service boundaries**: nothing U6 writes is bundled into `dist/index.js`. U6's one change to the plugin's own code is `openReadOnly` and `SchemaTooOldError` in `src/db.ts`, which the plugin server does not call.

## Code Location

| What | Path |
| --- | --- |
| Fixture data and pages | `fixtures/` (repository root) |
| Demo programs and schemas | `plugins/job-application-assistant/server/demo/` |
| Tests | `server/test/fixtures/` (fixture checks), `server/test/demo/` (server, helper, scorer), `server/test/pages/` (Playwright) |
| U1 files changed | `server/src/db.ts`, `server/eslint.config.mjs`, `server/tsconfig.json`, `server/vitest.config.ts`, `server/scripts/build.mjs`, `server/scripts/check-deps.mjs`, `server/package.json`, `server/package-lock.json`, `server/test/arbitraries.ts`, `.gitignore`, `.gitattributes`, `.github/workflows/ci.yml`, root `README.md` |
| New config | `server/playwright.config.ts` |
| Run output (git-ignored) | `demo-results/` (repository root) |
| Code summary (markdown only) | `aidlc-docs/construction/u6-fixtures-tests-and-demo/code/code-summary.md` |

## Defaults Chosen in This Plan

Mikey He may change any of these with his answers.

1. **Local checks**: at each checkpoint, as in U1 (U1 plan Q7 B): `npm ci`, build, `build:demo`, type check, lint, format check, `npm audit`, `check:deps`, `npm run test:coverage` and `npm run test:pages`, on the installed Node 24.12.0; CI covers Node 22.13.0 and 26.15.0 on all three operating systems.
2. **Content authorship**: Claude writes the synthetic content (applicants, résumé text, employers, messages, postings) following BR-DATA; the university list in the searchable school field has about 40 real university names plus each applicant's fictional schools.
3. **Answer key**: `demo/key.ts` derives the `value`, `file` and `sensitive` decisions from `applicant.json` and the catalog; `fixtures/answer-key.json` is written from it once, then the `unknown` and `draft` decisions and notes are added; the BR-CHK-3 check compares the committed file with a fresh derivation.
4. **Library behavior to confirm** before code depends on it (step 1): `DatabaseSync` with `readOnly: true`, `VACUUM INTO` through it, and `PRAGMA journal_mode = DELETE` on the copy, on Node 24.12.0 locally and on Node 22.13.0 and 26.15.0 in CI at checkpoint 1; whether Playwright's test runner can import `demo/serve.ts` directly (otherwise the worker fixture uses the built file). Anything that differs is written into the NFR design first.
5. **Commits**: one commit per checkpoint on `u6-fixtures-tests-and-demo`, including plan, state and audit updates; Co-Authored-By line as in U1.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
Generation has four checkpoints (below). Under working agreement 4, Eesha Kamran reviews afterwards and generation does not wait for her. Where should generation stop for you?

A) Push at every checkpoint so CI runs and Eesha can review, and stop only at the end, for the completion message

B) Push at every checkpoint, and also stop after checkpoint 2 (the fixture content: applicants, forms, messages, postings) for you to look at the content before the server, Playwright tests and scorer are built on it; otherwise stop only at the end

C) Push and stop at every checkpoint

D) Other (please describe after [Answer]: tag below)

Recommendation: B - the fixture content is judgment (realistic forms, believable messages, the deliberately missing fact), and a change there after the scorer and tests exist means redoing tests; the other checkpoints are code that CI checks.

[Answer]: B. The fixture content is where judgment matters: realistic forms, believable messages, the missing fact for applicant b. I want to look at it before the server, the page tests and the scorer are built on top of it. The other checkpoints are code that CI checks, so pushing without stopping is fine there. (Mikey He)

## Question 2
Each questionnaire needs a top-3 proposed and then agreed in the group chat (BR-SC7-5, BR-SC7-6). Who proposes it?

A) Claude writes the postings and also a proposed top-3 per questionnaire with a one-line reason per posting (status `proposed`, `proposedBy` "Claude (draft)"); the team discusses it in the chat

B) Claude writes the postings without any intended order and leaves both top-3 records empty with status `proposed`; you (or a teammate) read the postings and propose each top-3 in the chat; you record it. The fixture check allows an empty top-3 only while the status is `proposed` (this changes BR-CHK-5, which now requires three postings in every record; the business rules are updated first), and Build and Test cannot score SC7 until both are `agreed`

C) Claude writes the postings with an intended order, which becomes the proposed top-3

D) Other (please describe after [Answer]: tag below)

Recommendation: B - SC7 measures whether the plugin's ranking, which Claude produces, agrees with human judgment; a top-3 drafted by Claude would let Claude's view shape the human side and could make agreement look better than it is.

[Answer]: B. SC7 asks whether the plugin's ranking agrees with human judgment. If Claude proposed the top-3, Claude's view would shape both sides and agreement would look better than it really is. I'll ask the teammates working on the video to read the postings and propose each top-3 in our group chat, and I'll record it. (Mikey He)

## Question 3
U6's branch was created from U1's branch, and U1 is merged first. How should U1's pull request be merged so U6's pull request shows only U6 work?

A) Merge U1's pull request with a merge commit (no squash). U6's branch already contains U1's commits, so U6's pull request then shows only U6's commits and the U1 changes listed in `aidlc-state.md`; no history is rewritten

B) Squash U1's pull request; then rebase U6's branch onto `main`, which rewrites U6's history and needs a force push (Eesha's review comments on U6 commits may lose their place)

C) Squash U1, then merge `main` into U6's branch and resolve the duplicates

D) Other (please describe after [Answer]: tag below)

Recommendation: A - nothing is rewritten, Eesha's review comments stay attached to the commits she reviewed, and the U6 pull request diff is exactly what she has not reviewed yet. The repository allows merge commits (checked 2026-12-15), so no setting has to change.

[Answer]: A. Nothing gets rewritten, Eesha's review comments stay on the commits she reviewed, and U6's pull request shows only what she hasn't reviewed yet. (Mikey He)

## Question 4
Before the scorer is built, should someone check the fixture pages with the real tools once?

A) Yes, at checkpoint 3: you start `npm run demo:serve -- --new-run`, open `form-2.html?applicant=a` in Chrome, and ask Claude in Chrome to read the page and fill two fields on page 1 (the React-style inputs). You report whether the labels and sections were read correctly and whether the values survived leaving the field. This is a check of the fixture, not of the plugin; nothing is scored

B) No; the Playwright tests are enough until Build and Test

C) Yes, on all pages and both operating systems (you on Windows, Eesha on macOS)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it is ten minutes, and it shows early whether the React-style inputs behave the way your spike suggested, which decides how much U3 has to do; Playwright cannot tell us how Claude in Chrome sets values.

[Answer]: A. It's ten minutes, and it tells us early whether the React-style inputs behave the way my spike suggested. That decides how much U3 has to handle, and Playwright can't show how Claude in Chrome sets values. (Mikey He)

## Generation Steps (Part 2)

Paths are relative to `plugins/job-application-assistant/server/` unless they start with `fixtures/`, `demo-results/`, `.github/`, `.gitignore`, `.gitattributes`, `README.md` or `aidlc-docs/`.

### Setup and U1 Changes

- [x] Step 1 - Confirm library behavior (default 4): a test in `test/demo/readOnly.test.ts` for `readOnly: true`, `VACUUM INTO ?` through the read-only handle (with the source open in WAL mode in another connection, and closed), `journal_mode = DELETE` on the copy, and reading the copy read-only without side files. Run on Node 24.12.0 now; CI confirms Node 22.13.0 and 26.15.0 at checkpoint 1. If anything fails, the NFR design's fallback (patterns 1.2) is written in first.
  - Step 1 result (Node 24.12.0, 2026-12-15): a read-only handle refuses writes (SQLITE_READONLY); `VACUUM INTO ?` through it copies rows still in the `-wal` file, with the writer open and closed; `user_version` is carried to the copy; the copy is already in rollback (`delete`) journal mode and opens read-only with no side files; SQLite itself refuses an existing target. Because tests may not import `node:sqlite` (BR-DB-3), `test/demo/readOnly.test.ts` reaches SQLite through `src/db.ts` (`open`, and `openReadOnly` from step 2), so steps 1 and 2 were written together. The fallback is not needed unless CI disagrees at checkpoint 1. Open for step 13: `db.ts` has no writable handle that is not WAL, so how `demo:save` does patterns 1.2 step 3 (set or check rollback mode on the copy) is decided and written into the NFR design before `demo/save.ts` is written.
- [x] Step 2 - `src/db.ts`: `openReadOnly(path)` and `SchemaTooOldError` (patterns 4.1), with tests in `test/db.test.ts` (write refused, bytes unchanged, newer and older versions refused). NFR: U6-REL-1.
- [x] Step 3 - Project configuration: `package.json` (scripts `build:demo`, `demo:serve`, `demo:save`, `demo:score`, `demo:resumes`, `test:pages`; `@playwright/test` 1.66.0 exact); `scripts/build.mjs` (demo entries to `.build/demo/`, metafile `.build/demo-meta.json`); `tsconfig.json` (include `demo/`); `eslint.config.mjs` (`demo/**/*.ts` under the `node:sqlite` rule); `vitest.config.ts` (coverage include `demo/`, thresholds 80% scorer files, 70% server and generator); `.gitignore` (`demo-results/`, Playwright output); `.gitattributes` (`fixtures/applicants/**/*.pdf binary`). NFR: U6-COMP-2, U6-TEST-1.
- [x] Step 4 - `scripts/check-deps.mjs`: fail if any `demo/` file is an input of the plugin bundle, with tests in `test/checkDeps.test.ts`. NFR: U6-SEC-4.
- [x] Step 5 - `demo/schemas.ts`: Zod schemas and types for every fixture file, the submission, the checklist and the database rows the scorer reads; value-free error formatting (patterns 4.3); generators in `test/arbitraries.ts`; property P20. NFR: U6-TEST-5.
  - Checkpoint 1: local checks; commit and push; CI confirms step 1 on all six jobs. Eesha Kamran reviews steps 1-5 afterwards.
  - Checkpoint 1 result (2026-12-15, Node 24.12.0): `npm ci`, build (bundle unchanged), `build:demo` (no entry points yet), type check, lint, format check, `check:deps`, `npm audit` (0 vulnerabilities) and `npm run test:coverage` (407 passed, 10 skipped as on U1; `demo/schemas.ts` 99% and `src/db.ts` 97% lines) pass. `test:pages` reports "No tests found" until step 14 adds its config and tests; CI runs it from step 17. Design details written into the documents first during step 5 (working agreement 2): `Top3Record.statusAt` and objection `resolvedAt` (`domain-entities.md` section 7, patterns 4.4), the report's `run` (section 9) and the file shapes, including what the page posts and what the server adds (new section 11). U1 test file `test/arbitraries.ts` now exports `boundedInt` and `profileFieldsArb` for the U6 generators.

### Fixture Content (US-10.1, US-10.2, US-10.5)

- [x] Step 6 - Applicants: `fixtures/applicants/a|b|c/applicant.json` (domain-entities.md section 3, BR-DATA); `demo/pdf.ts` and `demo/resumes.ts` (fixed bytes, uncompressed text); generated `resume.pdf` and `cover-letter.pdf`; tests for byte stability and the text check (U6-REL-4, U6-TEST-4).
  - Redone for change request 2 (Mikey He, 2026-12-16): realistic one-page résumés in three layouts and dated cover letters (BR-DOC-1 to BR-DOC-9); `pdf.ts` now places text, bold text and rules; profile dates are months. Result: six one-page PDFs; 38 tests in `test/demo/resumes.test.ts`.
- [x] Step 7 - Fixture pages: `fixtures/forms/controls.js`, `style.css`, `form-1.html`, `form-2.html`, `form-3.html`, `form-3-changed.html`, `sign-in.html`, `verify-human.html`, `index.html` (frontend-components.md; BR-FORM-1 to BR-FORM-12; React-style tracking, patterns 5.1); `fixtures/forms.json` catalog. Story: US-10.1.
  - Redone for change request 1 (Mikey He, 2026-12-16; answers B, A, A, A): forms 1 and 3 are single-page career sites, form 2 a five-step wizard (frontend-components.md section 6). Result: form-1 26 fields, form-2 26 (31 to 36 decisions per applicant with repeated entries), form-3 and the variant 18 each; smoke-tested in the browser (React-style revert, "Select One" dropdowns, Add with renumbering, month and year dates, Save and Continue, Back, Edit per step on Review, "Paste text instead").
- [x] Step 8 - Answer key: `demo/key.ts` (derivation, default 3) and `fixtures/answer-key.json` (BR-KEY-1 to BR-KEY-6). Story: US-10.2.
  - Redone for both change requests: `blank` for LinkedIn on form 1, `month` comparison for profile dates, degree options derived from the profile degree, repeated work experience on form 2. Result: 272 decisions (was 207); unknowns only b's exchange semester end date on forms 2 and 3; three `blank`.
- [x] Step 9 - Messages: `fixtures/messages/messages.json` with the fixture applications and at least 26 messages (BR-SC6-1, BR-SC6-2). Story: US-10.5 (messages).
  - Result: 14 applications and 28 messages (confirmation, interview invite, rejection, unrelated and uncertain 4 each; interview scheduled and offer 3 each; instruction 2).
- [x] Step 10 - Postings: `fixtures/postings/postings.json` (at least 12), `questionnaires.json` (two), `expectations.json` (expected violations and unknowns; both top-3 records empty with status `proposed`, `proposedBy` and `proposedAt` null, as Question 2 B and BR-SC7-9: teammates propose each top-3 in the group chat and Mikey He records it in a later commit). Story: US-10.5 (postings).
  - Result: 13 postings, questionnaires q1 and q2, 26 expectations (derivation written in domain-entities.md section 7); both top-3 records empty and `proposed`.
- [x] Step 11 - Fixture checks: `test/fixtures/*.test.ts` for BR-CHK-1 to BR-CHK-7, including the top-3 agreement record check under BR-CHK-5 (patterns 4.4: at least three different names before `agreed`, no unresolved objection); BR-CHK-8 is covered by the scorer tests. NFR: U6-TEST-3, U6-SEC-6.
  - Change request 1 (Mikey He, 2026-12-16), received during step 11: the fixture pages follow a single-page career-site pattern (forms 1 and 3) and a five-step wizard (form 2). Design documents updated first (frontend-components.md, BR-FORM-1, 2, 6, 7, 13, 14, BR-KEY-4, domain-entities.md section 2). Steps 7 and 8 are redone after Mikey He answers `u6-fixtures-tests-and-demo-change-request-1-questions.md`; step 11 continues after that.
  - Change request 2 (Mikey He, 2026-12-16): realistic résumés and cover letters; design first (BR-DOC-1 to BR-DOC-9, BR-DATA-7, BR-SC3-2, BR-CHK-7, U6-TEST-4, business-logic-model.md section 5, domain-entities.md sections 3 and 4); steps 6, 7 and 8 redone.
  - Result: `test/fixtures/` schemas, forms, key, messages-postings and data checks (BR-CHK-1 to BR-CHK-7) and `test/demo/checks.test.ts`; `checks.ts` and `fixtures.ts` added to the 70% per-file coverage threshold; `test-results/` added to `.prettierignore` (Playwright's local output, already ignored by git).
  - Change request 3 (Mikey He, 2026-12-16, with his checkpoint 2 approval): dropdown and search-field behaviors; questions in `u6-fixtures-tests-and-demo-change-request-3-questions.md`, then design documents, then the pages, catalog, key and checks, before step 12.
    - Done 2026-12-16 (answers A, A, A, A): design in frontend-components.md section 7, BR-FORM-15, BR-KEY-7, BR-CHK-2, domain-entities.md sections 2 and 4. Form 1: 27 fields (Country added; State depends on it with names written out; Degree abbreviations; school results after 500 ms). Form 2: all eight "Select One" dropdowns list at the end of the body. Forms 3 and 3-changed unchanged. Answer key 275 decisions. Smoke-tested in the browser.
  - Checkpoint 2: local checks; commit and push. Stop for Mikey He to look at the fixture content (Question 1 B). US-10.1 and US-10.2 checked `[x]` once their checks pass; US-10.5 waits for both agreed top-3 records (Question 2 B).

### Fixture Server, Copy Helper and Page Tests

- [x] Step 12 - `demo/runs.ts` and `demo/serve.ts` (patterns 1.1, 1.4, 4.2) with tests in `test/demo/serve.test.ts`: headers, allowlist, path tricks, 64 KB limit, content type, schema failures, exclusive files, busy port, run folders, timing (U6-PERF-4, U6-SEC-1 to U6-SEC-3, U6-REL-3).
- [x] Step 13 - `demo/save.ts` (patterns 1.2) with tests: complete copy while another connection writes, rollback journal mode on the copy (checked, not set: decided 2026-12-16 from the step 1 result and written into patterns 1.2 step 3), logs copied, refusal to overwrite, owner-only permissions on macOS and Linux.
- [x] Step 14 - Playwright: `playwright.config.ts` (Chromium only, retries 0, traces on failure), worker fixture starting the server on port 0, `test/pages/*.spec.ts` for every control, the three React-style cases, form 2's page flow, Submit capture, stop pages, policy-violation and console-error listeners, accessible names and headings (U6-TEST-2, U6-USE-1, U6-SEC-2, U6-COMP-1 for Chromium; current Chrome is covered by the manual check of Question 4 and by Build and Test).
  - Checkpoint 3: local checks; commit and push. Manual page check by Mikey He (Question 4 A): `npm run demo:serve -- --new-run`, `form-2.html?applicant=a` in Chrome, Claude in Chrome reads the page and fills two React-style fields on page 1; Mikey He also tries one of each new dropdown of change request 3 (list at the end of the body, delayed search results, options worded differently, Country then State; added 2026-12-16); result recorded in `audit.md` and, if it changes what U3 must do, in `unit-of-work.md`.
    - Manual check done by Mikey He 2026-12-16 (questions in `u6-fixtures-tests-and-demo-checkpoint-3-manual-check-questions.md`): form 1 passed; React-style inputs as designed (the form-fill tool's values survived); one fixture bug on form 2: the options of the end-of-body lists and the button after a choice had no name in Claude in Chrome's element tree. Fixed design first (frontend-components.md section 7, BR-FORM-15, BR-KEY-7, domain-entities.md section 4): `aria-label` on every option and on the button (updated after each choice); form 2's State offers the 50 states and DC written out (answer key: form 2 State "New York", still 275 decisions). New Playwright tests for every end-of-body list; four open items for U3 in `unit-of-work.md`.

### Scorer (US-10.4)

- [x] Step 15 - Scorer core in `demo/score/` (logical-components.md L10): normalization, pairing, SC1-SC7, counts across runs; unit tests and properties P15-P19 and the report privacy property in `test/demo/`. NFR: U6-TEST-1, U6-TEST-5, U6-SEC-5 (report privacy), U6-PERF-1 (fixture checks and scorer tests under 15 s).
  - Done 2026-12-16: `demo/score/` holds `types.ts`, `outcomes.ts` (the provisional outcome mapping U3 confirms), `normalize.ts`, `pairing.ts`, `filling.ts` (SC1 with the safety items), `learning.ts`, `privacy.ts`, `changedControl.ts`, `drafts.ts`, `tracking.ts`, `ranking.ts` and `summary.ts` (counts across runs; named `summary.ts` so it is not confused with `demo/runs.ts`). The details the rules left open were written into `business-logic-model.md` section 4.10 first. `test/demo/score.test.ts` (69 tests, with P15-P19 and the report privacy property on the scorer's results; step 16 extends it to the written reports) and `test/demo/scenario.ts`. Coverage of `demo/score/` 97% of lines; 2.7 s at 100 property runs, 24 s at 1000.
- [x] Step 16 - Scorer shell: `demo/score.ts`, `demo/checklist.ts`, `demo/report.ts` (patterns 1.3, 1.5, 4.5); an end-to-end test on a generated run folder with copies made by `demo:save`; timing on demo-sized inputs (U6-PERF-3, U6-REL-2, U6-USE-2).
  - Done 2026-12-16: `demo/score.ts` (scores every run folder; reads copies through `openReadOnly` and U1's row schemas; `assembleReport`; a missing `demo-results/` only prints how to start), `demo/checklist.ts` (merge without changing items, atomic writes; an invalid checklist is left unchanged, recorded in patterns 1.3), `demo/report.ts` (Markdown and JSON report, summary, Markdown escaping), `demo/score.ts` in `DEMO_ENTRIES`; C18's method names mapped in `component-methods.md`. `test/demo/scoreShell.test.ts` (9 tests): six databases built through U1's `db.ts`, copied with `saveCopy`, scored twice (SC1-SC6 pass, SC7 fails while the committed top-3 records are empty, BR-SC7-9); ticked items kept; invalid inputs; the report privacy property over `report.md`, `report.json`, `summary.md` and `summary.json`. U6-PERF-3: the end-to-end test (building, copying and scoring twice) takes 0.5 s locally against 10 s. Coverage: `score.ts` 96%, `report.ts` 100%, `checklist.ts` 88% of lines.

### CI, Documentation and Verification

- [x] Step 17 - `.github/workflows/ci.yml`: install Chromium (`--with-deps` on Ubuntu, confirmed on `ubuntu-26.04`), `npm run test:pages`, upload traces on failure; measure the Chromium step against U6-PERF-2 and add a pinned cache Action only if needed (recorded in `tech-stack-decisions.md` first).
  - Done 2026-12-16: two timed steps in the `test` job (fixture checks and scorer tests; Chromium download and page tests), failing above budget only where `PERF_ENFORCE` is 1, and the traces artifact named per job. CI run 49722598181: U6-PERF-1 2-5 s, U6-PERF-2 30-44 s on all six jobs; `--with-deps` works on `ubuntu-26.04`; no cache Action needed (recorded in `tech-stack-decisions.md`).
- [x] Step 18 - Documentation: root `README.md` (demo commands and the page tests in the Development section); `fixtures/README.md` (what each fixture is for, the synthetic-data rules, how a top-3 is recorded); `unit-of-work.md` file tree (`test/pages/`, `playwright.config.ts`, `demo/`); `aidlc-docs/construction/u6-fixtures-tests-and-demo/code/code-summary.md`.
  - Done 2026-12-16: root `README.md` (fixtures and `demo-results/` rows, the U6 commands), `fixtures/README.md`, the `unit-of-work.md` file tree, `code/code-summary.md` with the extension compliance summary. `fixtures/README.md` needed a command to rewrite the answer key, so `npm run demo:key` (`demo/writeKey.ts`, with a test) was added first to the design (patterns section 6); it reproduces the committed key byte for byte.
- [x] Step 19 - Local verification: all local checks of default 1, the property tests with 1000 runs, `claude plugin validate --strict`, the bundle unchanged by U6 (`git diff --exit-code -- dist/index.js` after `npm run build`), no CRLF; the U6-PERF-1 and U6-PERF-2 timings from the last CI run recorded in the code summary; then the completion message.
  - Done 2026-12-16: type check, lint, format, 634 tests with coverage, 1000 property runs (51 s), 34 page tests, bundle unchanged, `check:deps`, `npm audit`, `claude plugin validate --strict`, no CRLF; CI timings in the code summary. The checkpoint 4 CI run (49723668833) timed out two SQLite copy tests on windows-2025 with Node 22.13.0 at Vitest's 5 s default; the unit project allowed 20 s; at Mikey He's request on approval this was narrowed to the three database test files (`test/db.test.ts`, `test/demo/save.test.ts`, `test/demo/readOnly.test.ts`), and every other file keeps the 5 s default (U1 changes table in `aidlc-state.md`).
  - Checkpoint 4 approved by Mikey He 2026-12-16; the Windows `delete_my_data` timing is carried into Build and Test (`aidlc-state.md`).
  - Checkpoint 4: commit and push; completion message for Mikey He's approval. U6's pull request is opened only after U1's is merged with a merge commit, no squash (Question 3 A), and Eesha Kamran has reviewed U6.

## Story Traceability

| Story | Steps | Checked when |
| --- | --- | --- |
| US-10.1 Fixture forms | 7, 11, 14 | Checkpoint 2 checks pass. [x] Checked 2026-12-16 (checkpoint 2) |
| US-10.2 Applicants and answer key | 6, 8, 11 | Checkpoint 2 checks pass. [x] Checked 2026-12-16 (checkpoint 2) |
| US-10.4 Score the demo | 15, 16 | Build and Test, when the scenario's report shows SC1-SC7 |
| US-10.5 Messages and postings | 9, 10, 11 | When Mikey He has recorded both team-agreed top-3 records and the BR-CHK-5 check passes (Question 2 B; before U5 tunes the score weights, BR-SC7-6). The messages and postings themselves are checked at checkpoint 2 |

## Extension Rules Checked in This Stage

Security Baseline: SECURITY-03, 04, 05, 07, 09, 10, 11, 13, 15 apply (U6 NFR design section 8); the others are N/A. Property-Based Testing (Partial): PBT-02, 03, 07, 08, 09 (steps 5, 15, 16). The compliance summary is repeated in the code summary at step 18.

## Approval

- **Answers**: Questions 1-4 answered by Mikey He, 2026-12-15 (B, B, A, A). No ambiguities or contradictions.
- **Design change from Question 2 B** (made before any code, working agreement 2): `business-rules.md` BR-CHK-5 changed and BR-SC7-9 added; `domain-entities.md` `Top3Record`; `business-logic-model.md` section 4.8. Impact: `requirements.md` FR-9.4 and `stories.md` US-10.5 unchanged in text; US-10.5 is checked when both top-3 records are agreed, not at checkpoint 2.
- **Plan approved by Mikey He**, 2026-12-15, with these answers ("I approve the plan with these answers"). Eesha Kamran reviews the plan and the Question 2 B design change afterwards, with checkpoint 1 (working agreement 4).
