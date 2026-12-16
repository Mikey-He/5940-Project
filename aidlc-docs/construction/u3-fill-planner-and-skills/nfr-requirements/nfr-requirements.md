# U3 Fill Planner and Skills - NFR Requirements

**Unit**: U3 Fill Planner and Skills (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements

**Sources**:
- `u3-fill-planner-and-skills-nfr-requirements-plan.md`: Questions 1-9, answered A by Mikey He 2026-12-16.
- The approved U3 functional design, with the Q1 correction (`entryHeading`) made design first.
- U1, U2, U4 and U5 `nfr-requirements.md` (the baselines).
- `requirements.md` NFR-1 to NFR-6 (version 2.12).

**Scope rule**:
- U3 runs in the same server, with the same database, logging and security rules, as the units before it.
- It inherits their requirements unchanged (section 1) and adds only what is new for U3 (sections 2 to 7).
- How each requirement is built is decided in NFR Design.

Each U3 requirement has an ID (`U3-<area>-<n>`), a measurable target, how it is verified, and its source.

## 1. Inherited Unchanged

| Requirements | Applies to U3 as |
| --- | --- |
| U1-PERF-1, U1-PERF-2, U1-PERF-4, U1-PERF-5 | 200 ms p95 per tool call (U3-PERF-1 sets U3's test data); server start under 2 seconds; `runs.closed_at` and `rules.control_fingerprint` already indexed; budgets enforced on Ubuntu with Node 26.15.0 only |
| U5 `nfr-design-patterns.md` 8 | The measurement rule for shared CI runners: a tool that misses its budget where it is enforced is measured once more on a fresh season and fails only if both miss |
| U1-PERF-3 | The season already holds 1,000 fill runs with 30 fields each and 50 rules |
| U1-SCALE-1 to U1-SCALE-3 | One student on one laptop; at most 200 fields per page and 5,000 characters per value; bounded log |
| U1-AVAIL-1, U1-CONC-1 to U1-CONC-3 | Sessions share one database; a run is owned by one session and never changed by another; writes serialized by WAL and the 2-second busy timeout; clean shutdown within 3 seconds |
| U1-SEC-1 to U1-SEC-12 | No network requests and no ports; strict schemas; SQLite only in `db.ts` with parameters; no `eval`, implied `eval` or `new Function`; allowlisted log keys; pinned dependencies; runtime dependencies limited to the MCP SDK and Zod; generic errors |
| U2-SEC-3 to U2-SEC-5 | Sensitive answers and immigration facts never reach logs or `run_fields`; the phrase lists are fixed in code; page and résumé text are data |
| U4-SEC-1 to U4-SEC-5, U4-REL-2, U4-PERF-2 | Rules hold no personal value and are data, never code; no rule on a safety field; a failed read-back always disables the rule; 5 s per step and 20 s per rule |
| U5-CONC-2, U5-SEC-5 | Two sessions logging the same link give the designed outcome; message and posting text is data |
| U1-REL-1 to U1-REL-5 | Fail closed with no partial writes; after a crash the kept values are gone and the run closes as `session_ended` at the next start; U3 adds no table and no migration |
| U1-COMP-1 to U1-COMP-4 | Node 22.13.0 and 26.15.0 on Windows, macOS and Ubuntu; Node 22 APIs only; one bundled file; Playwright page tests and replay on all six jobs |
| U1-MAINT-1 to U1-MAINT-6 | Strict TypeScript, ESLint, Prettier, reproducible bundle, plugin validation, contract changes only through reviewed pull requests |
| U1-TEST-2 to U1-TEST-7 | 100 property cases per pull request with the seed printed, 1,000 nightly; shared generators; the two-process test (U3 adds parts 4 and 5) and the performance test (U3's tools stop being stubs) |
| U1-USE-1, U1-USE-2 | Plain error messages that suggest a next step |

## 2. Performance and Scale

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U3-SCALE-1 | U3's test data is U1-PERF-3's season, with U2's 1,000 saved answers and 200 profile records and U4's 200 rules. The test page has 200 fields of mixed kinds: profile, choice, sensitive, immigration, upload, open question and no match. 20 of the fields have enabled rules, and there are 10 repeated entries. | The performance test data | Q2 A |
| U3-PERF-1 | `plan_fill`, `record_fill_result` (both phases), `undo_page` and `close_run` each meet U1-PERF-1 (200 ms at the 95th percentile) on U3-SCALE-1's data and page. This includes re-planning a `planned` page. | Performance test (U1-TEST-6), enforced as U1-PERF-5 | Q2 A |
| U3-SCALE-2 | Every U3 tool result is bounded: under about 100 KB for a 30-field page, and under 1 MB with every input at its schema bounds. That means 200 fields, rules with their longest steps, and the longest labels and reasons. | A test that measures each serialized result | Q2 A |
| U3-PERF-2 | NFR-1.1 is measured on form 2's first two steps. A stopwatch runs from "fill this application" to step 2's review list, paused whenever an approval list or review list waits for the student. Each of applicants `a`, `b` and `c` is under 5 minutes. Forms 1 and 3, and all five steps of form 2, are timed and recorded without a budget. | The walkthrough (U3-TEST-6) and the Build and Test demo; times in the code summary and the demo report, next to the run log timings (NFR-1.2) | Q3 A |
| U3-SCALE-3 | Kept page values (originals, expected and approved values) are held only for the current page of each open run. They are cleared at undo, close, abandon, delete and shutdown. One page holds at most 200 fields × 3 values × 5,000 characters, about 3 MB in the worst case. There is no further cap or timer. | Unit tests: the kept state is empty after each of those events; the worst case is written in the code summary | Q4 A |

## 3. Concurrency and Reliability

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U3-CONC-1 | Every U3 call on an existing run checks ownership first (U1 `ownerStatus`). It writes its state change, `run_fields` rows and `last_activity_at` in one transaction under the write lock. A call on another live session's run is refused and changes nothing. | Two-process test, parts 4 and 5 (U1-TEST-5); unit tests | BR-OWN, NFR-4.4 |
| U3-REL-1 | Every U3 tool is all or nothing. A refused or failed call leaves the database and the kept values unchanged. In phase `verified`, the outcomes, the rule disabling (`noteReadBack`) and the page state are written in one transaction. | Unit tests that fail inside the transaction | U1-REL-1, BR-RB-5 |
| U3-REL-2 | Fail closed on read-back: a `null` read-back is never `ok`; a `failed` mark gives `failed`; a mismatch is always flagged and disables its rule. | Property P-U3-6; unit tests | NFR-3.2, BR-RB |

## 4. Security

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U3-SEC-1 | `run_fields`, run logs and error messages hold labels, actions, rule IDs, `decided_by`, outcomes, counts and timings, never a value. That covers profile, original, approved, read-back, resolved step, immigration and written-answer values. Kept values live in memory only. | Property P-U3-9; the logger allowlist (U1-SEC-5) | BR-PRV, NFR-2.4, SECURITY-03 |
| U3-SEC-2 | The read-back script is one fixed file, `skills/fill-application/read-back.js`. The skill tells Claude to run it unchanged and never to write another script. It takes no input. It returns label, section, entry heading, type and current value (or the chosen option's text) for each `input`, `select`, `textarea` and custom dropdown control. It never returns a hidden input or a password field. | Skill review; page tests (U3-TEST-4) | Q5 A, BR-RB-1 |
| U3-SEC-3 | The read-back script is read-only. A test fails if the file does any of the following: assigns to a property or attribute of a page element; calls `click`, `submit`, `requestSubmit`, `dispatchEvent`, `focus`, `blur`, `fetch`, `XMLHttpRequest`, `sendBeacon`, `open`, `eval` or `Function`; touches `document.cookie`, `localStorage`, `sessionStorage` or `indexedDB`. | Static test in CI | Q5 A, SECURITY-11, SECURITY-13 |
| U3-SEC-4 | The fill never submits or moves the form. The skill allows clicking only a section's "Add" control, and never a navigation, save or submit control. Stop pages pause the fill. Page text is data, and an instruction in it is pointed out, never followed. | Skill review; the walkthrough (U3-TEST-6); U6's manual checklist items | FR-2.6 (version 2.12), FR-2.7, NFR-2.6, BR-TAB, BR-BAT-5 |
| U3-SEC-5 | Only the student's words in chat count as approval. A permission prompt, its answer, or a missing prompt in auto mode never does. | Skill review; the walkthrough in both permission modes | BR-PRM |

## 5. Compatibility

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U3-COMP-1 | The read-back script uses only standard DOM APIs that current Chrome supports, and runs unchanged on Windows and macOS. | Page tests in Chromium on all six jobs; the walkthroughs on Windows and macOS | NFR-4.1, Q5 A |
| U3-COMP-2 | The US state table (50 states and DC) and option matching are plain data and code. They do not depend on the system's locale. | Unit tests on all six jobs | BR-OPT |

## 6. Testing

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U3-TEST-1 | At least 80% line coverage per U3 file: the planner, the run manager, the U3 tool handlers and the state table. At least 90% branch coverage for the decision parts: <br>- the planning order (BR-PLN-1); <br>- the entry number (BR-ENT-1); <br>- option matching (BR-OPT); <br>- the outcome codes; <br>- `alreadyFilled`. | Vitest per-file thresholds in CI | Q7 A |
| U3-TEST-2 | Properties P-U3-1 to P-U3-10 (functional design `business-rules.md` section 17) are implemented with fast-check and the shared generators. The generators are extended with pages (numbered and unnumbered entries, choice fields with worded options), plans, kept values and read-backs. P-U3-8 is U1's model-based P8. | Tests exist and pass at 100 cases per pull request and 1,000 nightly | PBT-02, PBT-03, U1-TEST-4 |
| U3-TEST-3 | A scripted fill test in the Playwright page tests, on all six jobs, without Claude. For each of applicants `a`, `b` and `c`, it covers forms 1 to 3 and `form-3-changed`: <br>- read the fields with a fixed reader in test code, written to the fill skill's rules; <br>- call `plan_fill` with the applicant's confirmed profile and `fixtures/rules.json`; <br>- fill the planned values and rule steps; <br>- run `read-back.js`; <br>- call `record_fill_result`. <br>It checks: <br>- every planned value against `fixtures/answer-key.json`; <br>- the outcomes, including `readback_mismatch` and the disabled rule on `form-3-changed`; <br>- form 2's and form 3's "Add" sections; <br>- no duplicate entries on a second fill. <br>Claude's own decisions (`ask_claude`, answers, immigration, uploads) are left blank and must be flagged. | CI (U1-COMP-4) | Q6 A, SC1, SC2, SC4, NFR-5.4 |
| U3-TEST-4 | `read-back.js` runs on every fixture form in the page tests. It must read back the values a test typed, including the custom dropdowns, the 500 ms school search, React-style inputs and dates. | CI | Q5 A |
| U3-TEST-5 | Examples cover the fixed cases of the functional design: <br>- form 3's "School 1" under "Education" gives the fingerprint of the rule in `fixtures/rules.json`, and entry 0; <br>- the two-letter state code matching its full name; <br>- re-planning after "Add"; <br>- the fill sheet's close; <br>- each refusal message. | Tests exist and pass | Functional design, NFR Q1 A |
| U3-TEST-6 | A scripted walkthrough of the fill skill, run before U3 Code Generation's completion message. Mikey He runs it on Windows, in a fresh data folder, with the fixture applicants and the local fixture server. It covers: <br>- form 1 (applicant `a`: state names, the 500 ms school search, the instruction text pointed out, the sign-in and verify-human stop pages); <br>- form 2, all five steps (applicant `b`: the student clicks "Save and Continue" in Claude's tab; "Add" for a second entry; Review closes the run); <br>- form 3 with "Add another school"; <br>- a second fill of form 2 (no duplicates, "already filled"); <br>- teaching a fix from the review list, then `form-3-changed`; <br>- undo on one page; <br>- the fill sheet on request; <br>- the tracker entry at the end. <br>One form runs in default permission mode and the rest in auto mode. NFR-1.1 is timed as U3-PERF-2. Eesha Kamran repeats the walkthrough on macOS on `main`. The data folder is empty before and after. The public career page trial stays in Build and Test (`aidlc-state.md`). | The walkthrough record in the code summary | Q8 A |

## 7. Usability

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U3-USE-1 | Approval and review list length: <br>- items for the student to decide, and flagged fields with their reasons, are always shown in full; <br>- the "labels only" group shows the count and the first 25 labels when it has more than 25, then "and N more (ask to see them)"; <br>- the review list's groups follow the same limits. | Skill review; the walkthrough; a unit test that the review list carries every flagged label | Q9 A, BR-APR-9 |
| U3-USE-2 | Claude tells the student in plain words: <br>- what to do at a stop page; <br>- that they move the form to the next page themselves; <br>- why each field is flagged (the fixed reasons); <br>- that a fix was turned off; <br>- that the form is ready for them to check and submit. | Skill review; the walkthrough | BR-TAB-3, BR-PGE, U1-USE-1 |
| U3-USE-3 | The README gets a "Filling an application (U3)" section. It tells students to give the full address, that Claude works in its own tab, which permission prompts to expect and that auto mode hides them, how approval works, that they move pages themselves, how undo works, and that the plugin never submits. | README review | Functional design section 7 |

## 8. Requirements Traceability

| Requirement | U3 NFRs |
| --- | --- |
| NFR-1.1, NFR-1.2 | U3-PERF-2 |
| NFR-1 (tool speed) | U3-PERF-1, U3-SCALE-1 to U3-SCALE-3 |
| NFR-2.4 | U3-SEC-1 |
| NFR-2.6 | U3-SEC-4 |
| NFR-2.9 | U3-REL-1, U3-REL-2 |
| NFR-3.2 | U3-REL-2, U3-TEST-3 |
| NFR-4.1 | U3-COMP-1, U3-COMP-2 |
| NFR-4.4 | U3-CONC-1 |
| NFR-5.1 to NFR-5.4 | U3-TEST-1 to U3-TEST-5 |
| NFR-6 | U3-USE-1 to U3-USE-3 |
| FR-2 (as of version 2.12), FR-9 | U3-SEC-2 to U3-SEC-5, U3-TEST-3, U3-TEST-6 |
| SC1, SC2, SC4 | U3-TEST-3, U3-TEST-5, U3-TEST-6 |

## 9. Extension Compliance Summary (U3 NFR Requirements)

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | Compliant (adapted) | Run data is stored with the rest of the local data (inherited U1-SEC-6); kept values are never stored |
| SECURITY-03 | Compliant | U3-SEC-1; inherited U1-SEC-5 |
| SECURITY-05 | Compliant | Inherited U1-SEC-2; refs, approved values and options checked by code (functional design 3.2) |
| SECURITY-09 | Compliant | Inherited U1-SEC-12; errors name places, never values |
| SECURITY-10 | Compliant | No new dependency (`tech-stack-decisions.md`); inherited U1-SEC-7 to U1-SEC-11 |
| SECURITY-11 | Compliant | Misuse cases: <br>- instructions in page text (U3-SEC-4); <br>- a script that changes or sends page data (U3-SEC-2, U3-SEC-3); <br>- clicking submit or navigation (U3-SEC-4); <br>- a permission prompt taken as approval (U3-SEC-5); <br>- another session's run (U3-CONC-1) |
| SECURITY-13 | Compliant | Rules and the read-back script are fixed data or a fixed file; no text is turned into code (U3-SEC-3, inherited U4-SEC-3) |
| SECURITY-15 | Compliant | U3-REL-1, U3-REL-2 |
| SECURITY-02, 04, 06, 07, 08, 12, 14 | N/A | No network, intermediaries, web endpoints, cloud resources, authentication or deployed monitoring |
| PBT-02, PBT-03 | Compliant | U3-TEST-2 |
| PBT-07, PBT-08, PBT-09 | Compliant | Inherited U1-TEST-2 to U1-TEST-4 (shared generators, seed and shrinking, fast-check with Vitest) |
