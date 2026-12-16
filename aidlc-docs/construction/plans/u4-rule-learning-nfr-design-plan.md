# U4 Rule Learning - NFR Design Plan

**Unit**: U4 Rule Learning (owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u4-rule-learning`
**Stage**: CONSTRUCTION - NFR Design
**Approval**: Mikey He answers the questions and approves this stage gate. Eesha Kamran reviews the finished stage afterwards on `main` (working agreement 4).
**Inputs**:
- U4 `nfr-requirements/` (approved by Mikey He 2026-12-16)
- U4 `functional-design/`
- U1 and U2 `nfr-design/` (the baselines)
- U6 page tests and `playwright.config.ts`

**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Analysis (Step 1)

**Reused from U1 and U2, not asked again**:

| Pattern | Use in U4 | Satisfies |
| --- | --- | --- |
| U1 1.1: write transaction under the lock (`withWrite` with `BEGIN IMMEDIATE`, synchronous callback) | `propose_rule` reads the enabled rule, disables it and inserts the new one inside one `withWrite`. `noteReadBack` disables with one conditional `UPDATE ... WHERE id = ? AND enabled = 1`. | U4-CONC-1, U4-REL-1 |
| U2: a unique index as a backstop behind `BEGIN IMMEDIATE` | Migration 3's partial unique index (`CREATE UNIQUE INDEX ... ON rules(control_fingerprint) WHERE enabled = 1`). Under the write lock it cannot fire. If it ever does, the error is not caught as a normal case: the fail-closed wrapper (U1 1.8) returns `INTERNAL_ERROR` and nothing is written. | U4-CONC-1 |
| U1 1.3: migrations under the lock; forward-only | Migration 3 adds `label`, `field_type` and the index in one transaction with its `user_version` | U1-REL-2 |
| U1 1.8: fail-closed wrapper; 5.1: single validation gate; 5.6: errors that reveal nothing | Unchanged for `propose_rule` and `list_rules` | U1-REL-1, U1-SEC-2, U1-SEC-12 |
| U1 3.1 and 3.2: statement cache and indexes | U4 statements use the cache. `ruleFor` uses the new partial index. | U4-PERF-1 |
| U1 3.4 and U2 7: performance test | The generator is extended with 200 rules. `propose_rule` is timed with a 20-step proposal. | U4-PERF-1 |
| U1 4: logging pattern | Only `tool`, `outcome`, `durationMs` and counts (`steps`, `disabled`, `returned`) | U4-SEC-2 |
| U2 6: search in memory over one `withRead` | Basis for the scan's term list (Question 2) | U4-PERF-1 |
| U2 9: per-file coverage thresholds | 80% lines per U4 file; 90% branches for the sanitizer, the scan, `valuesMatch` and the eligibility check | U4-TEST-1 |
| U1 6: testability (shared generators, injected `now`, two-process harness) | Generators extended for references, steps and proposals. The two-process test gains two servers proposing for one fingerprint. | U4-TEST-2, U4-TEST-4 |
| U6: page server, Chromium, no retries, traces on failure | The replay and the executor tests are a second Playwright project on the same page server, run on all six jobs and nightly | U4-COMP-1 |

**New for U4, so asked below**:
- How the 20-second rule limit applies when Claude runs the steps. Each Claude browser action takes model time, which the replay doesn't have (Question 1).
- Whether the scan's term list is built per call or cached (Question 2).
- How the all-or-nothing test injects a failure between the two writes (Question 3).
- How the executor tests check the 5-second and 20-second limits without waiting that long (Question 4).
- When the list fallback decides that exactly one new list appeared (Question 5).

## Plan

- [x] Step 1 - Analyze the U4 NFR requirements and the U1 and U2 patterns (above, 2026-12-16)
- [x] Step 2 - Mikey He answers the questions below. Check the answers for vague answers and contradictions, and ask clarification questions if needed.
  - 2026-12-16: all 5 answered A by Mikey He. No vague answer or contradiction.
- [x] Step 3 - Update the requirements and design first if an answer changes them (working agreement 2)
- [x] Step 4 - Write `nfr-design-patterns.md`:
  - the reused patterns
  - the rule write and disable
  - the scan
  - time limits
  - the list fallback
  - the replay and executor
  - tests and CI
  - traceability and extension compliance
- [x] Step 5 - Write `logical-components.md`:
  - server modules (C11 in `src/store/rules.ts`, C12 in `src/core/rules.ts`, the tools in `src/tools/u4.ts`, migration 3 in `db.ts`)
  - the teach-a-fix skill
  - test components (executor, replay, fixtures)
  - shared resources
- [ ] Step 6 - Impact check on requirements and stories (working agreement 1); completion message; record Mikey He's approval in `audit.md` with his name
  - 2026-12-16: U4-PERF-2 and BR-RSH-4 reworded first (Q1), recorded as a change to the approved NFR Requirements; BR-RPL-6 corrected (the replay uses the per-worker fixture server, not port 5940). `nfr-design-patterns.md` and `logical-components.md` written. Impact check: no change to `requirements.md` or `stories.md`. Waiting for Mikey He's approval.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How does the 20-second rule limit (U4-PERF-2, BR-RSH-4) apply when Claude runs a rule's steps?

The replay runs steps directly, so 20 seconds of wall-clock time is easily enough. Claude runs one browser action per tool call, and each call also takes model time, often several seconds. A correct six-step rule could then pass 20 seconds of wall-clock time and be disabled even though the page was fine.

A) Two kinds of time limit:
- **Executor** (the replay and the executor tests): the limits are wall-clock time, 5 seconds per step and 20 seconds per rule.
- **Claude** (the skill now, the fill in U3): the limits count only time spent waiting for the page. Each step waits at most 5 seconds, and the rule stops once its waits add up to 20 seconds. Claude's own response time does not count.
- The server does not time Claude. It takes the read-back Claude reports.
- U4-PERF-2 and BR-RSH-4 are reworded to say this.

B) Wall-clock time for Claude too, measured by the server from the moment it plans the rule to the read-back report

C) For Claude, only the 5-second wait per step, with no limit for the whole rule

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the limit exists to stop a stuck page, not a slow model. B would disable correct rules because of model latency. A still stops a page that keeps Claude waiting, and keeps the replay's strict wall-clock check.

[Answer]: A. Agreed. For Claude, count only page-waiting time toward the 5-second step and 20-second rule limits; the replay keeps real time. Otherwise a correct rule could be disabled just because the model took a few seconds to think, and the student's teaching would be wasted. Reword U4-PERF-2 and BR-RSH-4 first, and record that this changes what I approved in NFR Requirements. (Mikey He, 2026-12-16)

## Question 2
How does `propose_rule` get the terms the scan looks for (BR-SCN)?

A) On every call:
- One `withRead` loads the confirmed profile values and the saved answers: at most about 1,200 short texts (U2-SCALE-1).
- From these the scan builds its term list (with SC3's exclusions) and checks each step value.
- Nothing is cached.

B) A term list kept in memory and rebuilt when the profile or answers change

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it is the same pattern as U2's answer search and fits the 200 ms budget. A cache in one server process would not see changes made by another session (U1-CONC-1), so it could miss a value that was just saved.

[Answer]: A. Build the scan terms on every call. A cache could miss a value another session just saved, and the scan is fast enough without one. (Mikey He, 2026-12-16)

## Question 3
How does the test for U4-REL-1 (`propose_rule` is all or nothing) make the second write fail?

A) The test adds a temporary SQLite trigger to its test database that aborts the insert of the new rule (`RAISE(ABORT)`). It then checks three things: the call returns an error, the earlier rule is still enabled with no `disabled_at`, and no new row exists. Production code has no test hook.

B) A test-only parameter in C11 that throws between the two writes

C) A mocked database

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it tests the real transaction and the real SQL, and keeps test seams out of the shipped bundle.

[Answer]: A. A temporary SQLite trigger in the test database, so the shipped code has no test hook. (Mikey He, 2026-12-16)

## Question 4
How do the executor tests check the 5-second and 20-second limits?

A) The executor takes the limits as parameters:
- The defaults come from constants in `src/core/rules.ts` (`STEP_LIMIT_MS = 5000`, `RULE_LIMIT_MS = 20000`), the one place the numbers are defined.
- The timeout tests pass short limits (for example 300 ms and 1 second) and check that a missing target and a slow rule stop and read back `null`.
- One test checks the defaults are 5,000 and 20,000 ms, and that the teach-a-fix skill states 5 and 20 seconds.

B) Tests use the real limits. This adds about 25 seconds to every job.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - same behavior, fast tests, and one source for the numbers. That keeps the skill text and the replay from drifting apart.

[Answer]: A. Limits passed in as parameters, with one place defining the numbers, so the tests don't wait for real. (Mikey He, 2026-12-16)

## Question 5
When does the list fallback (BR-RSH-6) decide that exactly one new list appeared?

A) The `list` step waits, within its 5 seconds, until at least one new visible `listbox` exists. It then checks once more after 250 ms, so a second list still opening is seen. Exactly one new list at that check is the target; zero or more than one fails the step. Claude does the same with its page reading tools: it looks again after a short pause before acting.

B) It decides as soon as the first new list appears

C) It always waits the full 5 seconds and then counts

D) Other (please describe after [Answer]: tag below)

Recommendation: A - B can pick one list while another is still opening, which is the guess the fallback must not make. C would make every unlinked dropdown take 5 seconds. A short second look catches lists that open together at a small cost.

[Answer]: A. Look again 250 ms after the first new list appears, so a second list that is still opening is caught instead of guessed past. (Mikey He, 2026-12-16)
