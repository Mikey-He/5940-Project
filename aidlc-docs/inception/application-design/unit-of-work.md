# Units of Work

**Version 2** (after the change request), **updated 2026-12-15 in U1 Functional Design** (owners, sequential build order, shared label table; see `aidlc-docs/construction/plans/u1-foundation-and-contracts-functional-design-clarification-questions.md`): six units, one foundation unit plus one unit per README work stream (unit plan Question 8: A). Tracking and ranking form U5; the shared fix library is removed; fixtures and demo move to U6.

The product is one deployable Claude Code plugin with one bundled MCP server, plus repository assets (CI, fixtures). Units are **modules for development**, not separately deployed services. Decisions come from `aidlc-docs/inception/plans/unit-of-work-plan.md` (Q1-Q8).

| Unit | Name | Components | Primary stories | README work stream |
| --- | --- | --- | --- | --- |
| U1 | Foundation and Contracts | C4 (skeleton), C14, C15, C12 (schema and fingerprints), C17 (CI skeleton), plugin packaging | none directly; enables all | foundation (built first) |
| U2 | Profile, Preferences and Answers | C1, C6, C7, C8, C9, C21 | 11 | Profile, preferences and answer store |
| U3 | Fill Planner and Skills | C2, C5, C10 | 9 | Fill planner and skills |
| U4 | Rule Learning | C3, C11, C12 (references, sanitizer, scan), C17 (replay job) | 4 | Rule learning |
| U5 | Tracking and Ranking | C19, C20, C22, C23 | 11 | Application tracking and job ranking |
| U6 | Fixtures, Tests and Demo | C18 and the scenario test plan | 4 | Fixtures and tests |

---

## U1 - Foundation and Contracts

**Purpose**: Fix the shared contracts every other unit builds on and retire the riskiest assumption first. Built first; Mikey He builds, Eesha Kamran reviews.

**Responsibilities**
- Chrome plus MCP spike: a hello-world plugin with one MCP tool used in the same session as Claude in Chrome; the team decides on the fallback from the result (requirements Q20).
- Plugin scaffold: `.claude-plugin/plugin.json`, `.mcp.json`, five skill folders, esbuild bundle to `server/dist/index.js`, pinned `package.json` and `package-lock.json`.
- Shared contracts in `server/src/types.ts` and `server/src/core/schema.ts`: fill types (`Field`, `PlannedAction`, `ReadBack`, `Rule`, `RunState`), tracking types (`Status`, `Application`, `StatusProposal`), ranking types (`Questionnaire`, `PostingFacts`, `Judgement`, `FitResult`), `Result` and `ErrorCode`, with Zod schemas.
- `server/src/core/fingerprint.ts`: control and page fingerprints.
- `server/src/core/labels.ts`: label normalization and the synonym table that maps a label to a profile key; one table shared by the C10 planner (U3), the fingerprints and the C17 replay (U4).
- `server/src/core/runOwner.ts`: run ownership (`ownerStatus`) used by startup cleanup and clean shutdown (U1) and by C5 (U3), so two Claude Code sessions can share one database without closing each other's runs (change request 2026-12-15).
- C4 registration pattern and global error handler; all 29 tools registered with input schemas (31 since U2 Code Generation change request 1) and `NOT_IMPLEMENTED` stubs. From U1 NFR Design: `src/index.ts` only calls `main()`; startup, cleanup and shutdown live in `src/lifecycle.ts`, the validation and result pipeline in `src/tools/wrapper.ts`, and the table of 29 tools (schema, owning unit, stub flag, sample input, handler) in `src/tools/registry.ts`, where later units replace stubs (`construction/u1-foundation-and-contracts/nfr-design/logical-components.md`).
- C14 repository: database open, migrations for every table, parameterized helpers, `deleteAll`.
- C15 logger with an allowlist.
- CI skeleton: `npm ci`, build, tests with coverage, `npm audit`, `claude plugin validate --strict`; from U1 NFR Requirements also a 6-job matrix (Node 22.13.0 and 26.15.0 on Windows, macOS and Ubuntu), type, lint and format gates, the bundle-in-sync check, the runtime dependency allowlist, an SBOM artifact, the two-process and performance tests, and a nightly property run (`construction/u1-foundation-and-contracts/nfr-requirements/`).

## U2 - Profile, Preferences and Answers

**Purpose**: Everything the student tells the plugin about themselves, stored safely and returned correctly.

**Responsibilities**
- C1 Set-Up-Profile Skill: résumé intake, extraction, section confirmation, cover letter, questionnaire, sensitive answers, delete-my-data flow.
- C6 Profile Service, C7 Document Registry, C8 Answer Service, C9 Sensitive Answer Guard, C21 Questionnaire Service.
- Tools: `register_document`, `get_document`, `save_profile_records`, `confirm_profile_section`, `get_profile`, `set_sensitive_answer`, `save_questionnaire`, `get_questionnaire`, `find_answers`, `check_answer`, `save_answer`, `delete_my_data`.

**Open items carried into U2** (decide in U2)
- From U6 NFR Requirements (Mikey He, 2026-12-15, U6-TEST-4): a teammate confirms once by hand that Claude reads every value of each generated fixture résumé correctly, and records it in U2's Code Generation summary. A CI check already proves every value is in each PDF's text.
- From U1 Code Generation (checkpoint 2) and U6 Functional Design Q4 B: whether "Full name" gets a label table entry (fixture form 1 asks for it). Decided in U2 Functional Design (Q1 A, CQ1 A, Mikey He, 2026-12-16): yes, as a derived `contact.full_name`, together with entries for street, city, state, postal code and website; U6 change request 4 updates the answer key in U2 Code Generation.

## U3 - Fill Planner and Skills

**Purpose**: Turn an open application page into a verified, reviewable fill that lands in the tracker.

**Responsibilities**
- C10 Fill Planner (matching through U1's `core/labels.ts`), C5 Run Manager, C2 Fill-Application Skill (including fill-sheet fallback mode and the `log_application` call after a fill).
- Tools: `plan_fill`, `record_fill_result`, `undo_page`, `close_run`.
- End-to-end integration of U2, U4 and U5 into the fill flow.

**Open items carried into U3** (decide in U3 Functional Design)
- From U6 Functional Design (Mikey He, 2026-12-15): U3 must enter values with real keystrokes on inputs that behave like React controlled inputs, not set the value directly. The U6 fixture form 2 makes every text input on page 1 behave this way (BR-FORM-4), and such inputs put their own value back when it is set any other way. In the U1 spike Claude set the Title value with the browser form-fill tool instead of typing (`construction/u1-foundation-and-contracts/spike-result.md`). Without real keystrokes every applicant's form 2 page 1 fields are wrong and SC1 likely fails. U3 also has to read the value back after the field loses focus, so a reset is caught (BR-RUN read-back).
- From U6 Functional Design: the mapping from `run_fields.outcome` codes to "flagged", "failed" and "read-back mismatch" the demo scorer uses (U6 `business-logic-model.md` section 7).
- From the U6 checkpoint 3 manual check (Mikey He, Claude in Chrome on Windows, 2026-12-16; `audit.md` "Checkpoint 3 Manual Check Results"):
  - The form-fill tool's values survived on form 2's React-style inputs (Given Name and Family Name, still there after the fields lost focus and a 2-second wait). So the form-fill tool sets values the way React accepts, and real keystrokes are not required for them; this updates the first item above. The read-back after focus leaves stays.
  - When a search field's results are empty right after typing, wait and read again before deciding (form 1's school shows its results about 500 ms after typing stops).
  - Open custom dropdowns by clicking and choose the option by its name, not by its position on a screenshot.
  - Read typed values back through the page (a script or a screenshot): Claude in Chrome's element tree does not show the values typed into text fields.
- From U4's Windows teach-a-fix walkthrough (Mikey He, 2026-12-16, finding 1): Claude in Chrome acts only in tabs Claude opened, not in a tab the student opened. The fill skill must open the application's address in its own tab and ask the student for the address when they say "this page"; the README's fill instructions say to give the address.

## U4 - Rule Learning

**Purpose**: Learn a fix once and reuse it safely.

**Responsibilities**
- C12 (rest of the Rule Core): reference resolution, sanitizer, personal-data scan.
- C11 Rule Service: personal rules, disabling on read-back failure.
- C3 Teach-a-Fix Skill.
- C17 replay job: Playwright step executor using C12; replay of example taught rules on the fixture forms for applicants A, B, C.
- Tools: `propose_rule`, `list_rules`.
- Decided in U4 Functional Design (Mikey He, 2026-12-16): index-free references and `{{field.value}}`; targets `control`, `list`, `option`; one enabled rule per control; `list_rules` with label and dates (migration 3, a U1 contract change); the example rules in `fixtures/rules.json` (U6 change request 7). Details in `construction/u4-rule-learning/functional-design/`.

## U5 - Tracking and Ranking

**Purpose**: One tracker of every application, and an explainable fit score for every saved posting.

**Responsibilities**
- C22 Tracker Service: link deduplication, status transitions, student-only Submitted, auto-apply versus pending, duplicate messages, undo, No response at read time, list with filters and timelines, CSV export.
- C23 Fit Scorer: saved jobs, hard constraints, unknowns, evidence check, cap at 35, weights, rankings, Ranked status through C22, comparison.
- C19 Track-Applications Skill (message classification prompts, pending review, table rendering, Gmail as a stretch goal) and C20 Rank-This-Job Skill (fact extraction, judgements with quotes, explanations).
- Tools: `log_application`, `confirm_submission`, `update_status`, `list_pending_updates`, `resolve_pending_update`, `undo_last_change`, `list_applications`, `export_tracker_csv`, `save_job`, `score_job`, `compare_jobs`.

**Open items carried into U5** (decide in U5 Functional Design)
- From U6 Code Generation step 15 (2026-12-16): the wording of a ranking's `deal_breakers`. The demo scorer counts an expected violation as flagged when a deal-breaker mentions it (`location`, `arrangement`, pay or salary, or the must-have item; U6 `business-logic-model.md` section 4.10 item 8). U5 confirms this or changes the matching in `server/demo/score/ranking.ts`. **Resolved in U5 Functional Design (Mikey He, 2026-12-16, Q17 A)**: deal-breakers read "arrangement: onsite", "location: Austin, TX", "pay: up to 55,000, below your minimum of 60,000" and "must-have: Visa sponsorship (the posting says no)"; each contains the word the scorer matches, so `ranking.ts` stays as it is.

## U6 - Fixtures, Tests and Demo

**Purpose**: Make every success criterion measurable and the demo repeatable.

**Responsibilities**
- Three fixture forms with the seven hard controls and a changed-control variant; three synthetic applicants; an answer key of at least 60 field decisions.
- At least 20 labeled synthetic employer messages; at least 10 synthetic postings with two questionnaires, expected deal-breakers and team-agreed top-3.
- C18 Demo Scorer and the scripted scenario run that reports SC1-SC7; a local static server for fixtures.

---

## Code Organization Strategy (greenfield)

One npm package, following `tech-env.md`:

```text
plugins/job-application-assistant/
  .claude-plugin/plugin.json          U1
  .mcp.json                           U1
  skills/set-up-profile/SKILL.md      U2
  skills/fill-application/SKILL.md    U3 (the fill conversation; carries read-back.js in one block)
  skills/fill-application/read-back.js U3 (the read-only read-back script, tested)
  skills/teach-a-fix/SKILL.md         U4
  skills/track-applications/SKILL.md  U5
  skills/rank-this-job/SKILL.md       U5
  server/
    package.json, package-lock.json   U1
    src/index.ts                      U1 (entry, calls main())
    src/lifecycle.ts                  U1
    src/tools/wrapper.ts              U1
    src/tools/registry.ts             U1 (all 31 tools), units replace stub handlers
    src/types.ts                      U1
    src/core/schema.ts                U1
    src/core/fingerprint.ts           U1
    src/core/labels.ts                U1
    src/core/runOwner.ts              U1
    src/core/rules.ts                 U4 (as built: references, step shapes, resolution, read-back value)
    src/core/ruleSafety.ts            U4 (eligibility, sanitizer, option labels, personal-data scan)
    src/db.ts                         U1
    src/log.ts                        U1
    src/core/words.ts                 U2 (countWords, shared with the U6 scorer)
    src/core/profile.ts               U2 (C6 pure core)
    src/core/answers.ts               U2 (C8 pure core)
    src/core/sensitive.ts             U2 (C9 phrase lists, classify, answerFor)
    src/core/questionnaire.ts         U2 (C21 pure core)
    src/files.ts                      U2 (C7 document reads)
    src/store/profile.ts              U2 (as built in U2 Code Generation: one store per
    src/store/documents.ts            U2  table group, through db.ts helpers)
    src/store/answers.ts              U2
    src/store/sensitive.ts            U2 (sensitive answers and immigration facts)
    src/store/questionnaire.ts        U2
    src/tools/u2.ts                   U2 (the 13 U2 handlers)
    src/core/plan.ts                  U3 (as built: C10 planner, entries, option matching)
    src/core/usStates.ts              U3 (the US state table for option matching)
    src/core/review.ts                U3 (C5 pure core: fill checks, outcomes, review list)
    src/store/runs.ts                 U3 (C5: run calls in one transaction, ownership, kept pages)
    src/tools/u3.ts                   U3 (plan_fill, record_fill_result, undo_page, close_run)
    src/store/rules.ts                U4 (C11: replace, read-back results, list)
    src/tools/u4.ts                   U4 (propose_rule, list_rules)
    src/core/linkKey.ts               U5 (as built: link key, identity and message keys, message ID)
    src/core/tracker.ts               U5 (status order, automatic-update rule, No response, table order)
    src/core/csv.ts                   U5 (CSV rows, quoting, formula guard)
    src/core/fit.ts                   U5 (evidence check, hard constraints, score, comparison)
    src/store/tracker.ts              U5 (applications, status changes, pending updates, messages)
    src/store/jobs.ts                 U5 (jobs, rankings, the Ranked entry)
    src/tools/u5.ts                   U5 (the 11 U5 handlers)
    src/files.ts (export)             U5 (writeNewFile and the export path check, added to U2's module)
    test/*.test.ts                    each unit for its modules
    test/arbitraries.ts, test/pbt.ts  U1
    test/helpers/                     U1 (spawnServer.ts, seed.ts)
    scripts/build.mjs                 U1
    scripts/check-deps.mjs            U1
    playwright.config.ts              U6 (fixture-page tests, Chromium only)
    test/pages/                       U6 (Playwright specs and the worker fixture)
    test/replay/                      U4 (C17: field reader, step executor, replay of fixtures/rules.json;
                                        Playwright project "replay")
    test/u4/                          U4 (unit, property and tool tests)
    test/u5/                          U5 (cores, tools, export, fixture replay of SC6 and SC7, skill text)
    test/u3/                          U3 (cores, tools, model-based runs, read-back static test, skill)
    test/pages/readBack.spec.ts       U3 (read-back.js on every fixture form)
    test/replay/fill.spec.ts          U3 (the scripted fill test, U3-TEST-3)
    test/demo/                        U6 (fixture checks, scorer, server, copy helper and PDF tests)
    demo/                             U6 (not bundled): schemas.ts, fixtures.ts, checks.ts, key.ts, pdf.ts,
                                        resumes.ts, writeKey.ts, runs.ts, serve.ts, save.ts, score.ts,
                                        score/ (SC1-SC7), checklist.ts, report.ts, cli.ts, paths.ts
    dist/index.js                     U1 build, committed
fixtures/forms/                       U6
fixtures/applicants/                  U6
fixtures/messages/                    U6
fixtures/postings/                    U6
fixtures/answer-key.json              U6
fixtures/rules.json                   U6 (change request 7; the two example rules U4 replays)
fixtures/forms.json                   U6 (form catalog)
fixtures/README.md                    U6 (what each fixture is for, synthetic-data rules, recording a top-3)
demo-results/                         U6 (written during a demo run; ignored by git)
.github/workflows/ci.yml              U1 (skeleton), U6 (page tests, timed budgets), U4 (replay job)
.github/workflows/nightly.yml         U1
.gitattributes                        U1
spikes/chrome-mcp/                    U1 (Chrome plus MCP spike, kept as the record of BR-SPIKE-1; not part of the plugin)
```

U6 Functional Design (2026-12-15, plan Q1 B): the demo scorer moved from `tools/score-demo.ts` into the server package (`server/demo/`) so it shares U1's types, checks and CI; the fixtures stay at the repository root, outside the plugin.

No `bin/` folder and no name starting with `claude-`. Application code never goes in `aidlc-docs/`.

## Ownership (unit plan Q5 and Q8, revised by U1 functional design plan Q1 and clarifications CQ1-CQ3)

The whole team agreed on this split in Construction. Mikey He builds every unit (drives Claude Code, commits and opens every pull request) and is the owner of record. Eesha Kamran reviews every design and code generation step and must approve every pull request. Tifany Martinez leads the presentation and demo video together with Chen Chen and Liaba Gondal.

| Unit | Owner | Reviewer |
| --- | --- | --- |
| U1 | Mikey He | Eesha Kamran |
| U2 | Mikey He | Eesha Kamran |
| U3 | Mikey He | Eesha Kamran |
| U4 | Mikey He | Eesha Kamran |
| U5 | Mikey He | Eesha Kamran |
| U6 | Mikey He | Eesha Kamran |

Units are built one at a time in dependency order (U1, U6, U2, U4, U5, U3, then Build and Test); see `unit-of-work-dependency.md`.

Review timing changed 2026-12-15 (Mikey He; `aidlc-state.md` working agreement 4): Mikey He, as owner, answers the questions and approves each stage gate; Eesha Kamran reviews each finished stage afterwards, in order, on GitHub, and changes she asks for are handled as change requests. Her review is still required before any pull request is merged to `main`.

## Definition of Done (Q7)

1. Every acceptance criterion of the unit's mapped stories passes (`unit-of-work-story-map.md`).
2. Unit and property tests pass with at least 70% line coverage for its modules; PBT-02, 03, 07, 08 and 09 met where they apply.
3. Its Security Baseline compliance summary has no blocking findings.
4. Its pull request is approved by a teammate other than the owner (Eesha Kamran).

## Per-Unit Construction Stages

Each unit runs Functional Design, NFR Requirements, NFR Design and Code Generation (Infrastructure Design skipped, per `execution-plan.md`). U1's Functional Design covers contracts and schema only.
