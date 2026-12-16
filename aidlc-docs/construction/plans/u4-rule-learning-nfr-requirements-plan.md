# U4 Rule Learning - NFR Requirements Plan

**Unit**: U4 Rule Learning (owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u4-rule-learning`
**Stage**: CONSTRUCTION - NFR Requirements
**Approval**: Mikey He answers the questions and approves this stage gate; Eesha Kamran reviews the finished stage afterwards on `main` (working agreement 4).
**Inputs**: U4 functional design (approved by Mikey He 2026-12-16, with the list fallback BR-RSH-6 and U6 change request 8); U1 `nfr-requirements.md` and `tech-stack-decisions.md`; U2 `nfr-requirements.md`; `requirements.md` NFR-1 to NFR-6; U6 page tests and CI (`.github/workflows/ci.yml`, `playwright.config.ts`)
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Analysis (Step 1)

**Inherited from U1 and U2 unchanged, not asked again**:
- **Performance:** U1-PERF-1 (200 ms p95 per tool call), U1-PERF-2, U1-PERF-4 and U1-PERF-5 (budgets enforced on Ubuntu with Node 26 only).
- **Scale, availability and concurrency:** U1-SCALE-1 to U1-SCALE-3, U1-AVAIL-1, U1-CONC-1 to U1-CONC-3.
- **Security:** U1-SEC-1 to U1-SEC-12. This includes no network, strict schemas, SQLite only in `db.ts`, no `eval` or `new Function` (NFR-2.7), and logs without personal values.
- **Reliability:** U1-REL-1 to U1-REL-5. Fail closed; forward-only migrations, so migration 3 is a new one and no merged migration is edited.
- **Compatibility, maintainability and usability:** U1-COMP-1 to U1-COMP-3, U1-MAINT-1 to U1-MAINT-6, U1-USE-1 and U1-USE-2.
- **Tests:** U1-TEST-2 to U1-TEST-7 (100 property cases per pull request, 1,000 nightly, shared generators, the two-process and performance tests).
- **U2's data volume:** U2-SCALE-1 (1,000 saved answers, 200 profile records), which the personal-data scan reads.
- **Tech stack:** no new package. The replay uses `@playwright/test` 1.66.0, which U6 already added, with Chromium. U4's rule code lives in `server/src` (bundled); the step executor and the replay live in `server/test/` (not bundled), so they run exactly what C12 resolves.
- **Fixed in U4's functional design:** 5 seconds per step (BR-RSH-4), the list fallback (BR-RSH-6), no retries in Playwright (U6: a flaky page test is a failure to fix), and the properties P-U4-1 to P-U4-8.

**New for U4, so asked below**:
- How many rules the design must handle, and the cost of the scan (Q1).
- Keeping "one enabled rule per control" true when two sessions write at once (Q2).
- A limit on a whole rule's running time, since 20 steps of 5 seconds is 100 seconds (Q3).
- Where the replay runs. U1-COMP-4 chose Ubuntu only before U6 put page tests on all six jobs (Q4).
- Coverage targets for U4's files (Q5).
- How the teach-a-fix skill is checked by hand while U3's review list does not exist yet (Q6).

## Plan

- [x] Step 1 - Analyze the functional design and the U1 and U2 baselines (above, 2026-12-16)
- [x] Step 2 - Mikey He answers the questions below; answers checked for vague answers and contradictions; clarification questions if needed
  - 2026-12-16: all 6 answered A by Mikey He. No vague answer or contradiction. Q6's "before the completion message" means U4 Code Generation's completion message, the first point at which the skill and tools exist (as with U2's walkthrough).
- [x] Step 3 - `nfr-requirements.md`: inherited requirements by reference; U4 performance, scale, concurrency, reliability, security, test and usability requirements with how each is verified; traceability; extension compliance
- [x] Step 4 - `tech-stack-decisions.md`: no new package; where the rule code, the executor and the replay live; any change to U1-COMP-4 and to CI
- [x] Step 5 - Requirements and stories impact check (working agreement 1); completion message; Mikey He's approval recorded in `audit.md` with his name
  - 2026-12-16: `nfr-requirements.md` and `tech-stack-decisions.md` written. Design changes made first: BR-RSH-4 (20-second rule limit), BR-LIFE-1 and BR-LIFE-3 and `domain-entities.md` section 6 (the unique index, read after the write lock, conditional disable), BR-RPL-6 (all six jobs); U1-COMP-4 changed in U1 `nfr-requirements.md`, with a row in the U1 changes table. Impact check: no change to `requirements.md` or `stories.md` (NFR-5.4 and US-10.3 ask for the replay in CI without naming the systems; NFR-1.1 is unchanged). Approved by Mikey He 2026-12-16.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How many rules must U4 handle, and what time budget do its tools get?

A) Up to 200 rules, enabled and disabled together. Disabled rules are kept for their history, and that is still small. `propose_rule` and `list_rules` meet U1-PERF-1 (200 ms at the 95th percentile). The test data is U1's season with U2's 1,000 answers and 200 profile records, plus 200 rules. `propose_rule`'s scan reads every profile value and every saved answer on each call.

B) As A, but `propose_rule` gets its own budget of 500 ms because of the scan

C) Up to 1,000 rules

D) Other (please describe after [Answer]: tag below)

Recommendation: A - a student teaches a handful of fixes, so 200 is ample. The scan is a substring search over at most about 1,200 short texts, well inside 200 ms, and one budget for every ordinary tool keeps the performance test simple.

[Answer]: A. Up to 200 rules, with propose_rule and list_rules under the normal 200 ms. A student teaches a handful of fixes, and one budget for ordinary tools keeps the performance test simple. (Mikey He, 2026-12-16)

## Question 2
How is "one enabled rule per control" (BR-LIFE-1) kept when two Claude Code sessions propose or disable rules at the same time?

A) In the database:
- Migration 3 adds a unique index on `control_fingerprint` for enabled rules only, so a second enabled rule for one control cannot be stored.
- `propose_rule` reads the enabled rule only after taking the write lock, in one write transaction, so the second session's proposal replaces the first session's rule instead of failing.
- `noteReadBack` disables a rule in one statement that changes only an enabled rule.
- The two-process test checks this with two real servers.

B) In code only: the check in `propose_rule`, without an index

C) Other (please describe after [Answer]: tag below)

Recommendation: A - U1 already lets two sessions share one database (U1-CONC-1). Only the database can guarantee the rule in that case, and the index turns a mistake into a refused write instead of two active rules.

[Answer]: A. Enforce one enabled rule per control in the database with a partial unique index, read and replace inside one write transaction, and check it with the two-process test. Two sessions can share one database, so only the database can guarantee this. (Mikey He, 2026-12-16)

## Question 3
How long may a whole rule run?

A) Each step waits at most 5 seconds (BR-RSH-4), and the whole rule stops after 20 seconds. After that the remaining steps are skipped and the read-back reports `null`, a failed read-back (BR-LIFE-4). Claude and the replay use the same limits.

B) No limit beyond 5 seconds per step (up to 100 seconds for 20 steps)

C) The whole rule stops after 10 seconds

D) Other (please describe after [Answer]: tag below)

Recommendation: A - NFR-1.1 gives a two-page form 5 minutes. One stuck rule must not use a third of that. 20 seconds still allows several waits on a slow page.

[Answer]: A. 5 seconds per step and 20 seconds per rule, after which the read-back counts as failed. One stuck rule shouldn't eat a third of a form's five minutes. (Mikey He, 2026-12-16)

## Question 4
Where does the Playwright replay (C17) run in CI?

A) On all six test jobs (Windows, macOS and Ubuntu, Node 22 and 26), next to U6's page tests and with their settings: Chromium, no retries, traces kept on failure. U1-COMP-4 ("Ubuntu only") is changed: it was chosen before U6 put page tests on every job. The replay is also part of the nightly run.

B) Ubuntu only, as U1-COMP-4 says

C) Only on the Ubuntu job with Node 26, where the budgets are enforced

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the page tests already show Chromium runs on every job. Students use Windows and macOS, and the list fallback and timing are the parts most likely to differ between systems.

[Answer]: A. Run the replay on all six CI jobs, and change U1-COMP-4. Students use Windows and macOS, and the list fallback is exactly the part most likely to differ between systems. (Mikey He, 2026-12-16)

## Question 5
What test coverage do U4's files need?

A) As U2: at least 80% line coverage per U4 file. The privacy and safety parts of C12 (the sanitizer, the scan, `valuesMatch`, the eligibility check) also need at least 90% branch coverage. Enforced in CI with per-file thresholds.

B) U1's 70% line coverage for the whole server only

C) 100% branch coverage for C12

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it follows U2's choice for its sensitive guard. The sanitizer and the scan are what SC3 depends on, so their branches matter most.

[Answer]: A. 80% line coverage per U4 file and 90% branch coverage for the sanitizer, scan, valuesMatch and eligibility check, the same approach as U2's sensitive guard. (Mikey He, 2026-12-16)

## Question 6
How is the teach-a-fix skill checked by hand, given that U3's review list does not exist yet?

A) A scripted walkthrough, like U2-TEST-5, done before U4's completion message:
- Mikey He, on Windows, uses the skill "on request" (BR-TCH-1) on the fixture pages to teach the two example controls: the school combobox on form 3 and the degree dropdown on form 2. The degree dropdown's list has no `aria-controls`.
- He checks that the steps Claude shows before saving match `fixtures/rules.json`.
- He checks three refusals: a sensitive field, a personal value, and a failed read-back.
- He checks that `list_rules` and a re-teach behave as designed.
- Eesha Kamran repeats it on macOS on `main` after the merge (working agreement 4).
- Teaching from the review list is checked in U3.

B) No walkthrough until U3, when teaching can start from a real fill run

C) Claude runs the walkthrough itself in Claude in Chrome, and Mikey He reviews the record

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the skill is the feature the demo video shows live. Checking now, on the same controls as the example rules, proves that what Claude records equals what CI replays. It also shows any gap before U3 depends on it.

[Answer]: A. A scripted walkthrough before the completion message: I teach the school combobox on form 3 and the degree dropdown on form 2 on Windows, compare the steps with fixtures/rules.json, and check the refusals, list_rules and re-teaching. Eesha repeats it on macOS on main after the merge. This is the feature the demo shows live, so I want to rehearse it now. (Mikey He, 2026-12-16)
