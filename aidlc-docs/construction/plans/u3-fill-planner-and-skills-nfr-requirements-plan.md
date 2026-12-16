# U3 Fill Planner and Skills - NFR Requirements Plan

**Unit**: U3 Fill Planner and Skills (owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u3-fill-planner-and-skills`
**Stage**: CONSTRUCTION - NFR Requirements
**Approval**: Mikey He answers the questions and approves this stage gate. Eesha Kamran reviews the finished stage afterwards on `main` (working agreement 4).
**Inputs**:
- U3 functional design (approved by Mikey He 2026-12-16; plan Q1-Q16, all A)
- U1, U2, U4 and U5 `nfr-requirements.md`, and U1 `tech-stack-decisions.md`
- `requirements.md` NFR-1 to NFR-6 (version 2.12)
- U4's teach-a-fix skill (how it reads a field), and U6's demo scenario and SC1, SC2 and SC4 scorer

**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Analysis (Step 1)

### Found while reading the baselines: a correction to the approved functional design

U3 `domain-entities.md` 1 says Claude sends a field's nearest heading as `section`, for example the entry heading "School 1".

U4's teach-a-fix skill (`skills/teach-a-fix/SKILL.md` section 2) reads `section` differently. It is the `h2` heading of the part of the form that holds the field, and it says "An entry's numbered heading such as 'Education 1' is not a section".

The control fingerprint uses `normalizeHeading(section)`:
- "Education 2" still gives "education", because the trailing number is dropped.
- "School 1" gives "school". The fix taught on form 3's school field (section "Education") would therefore never be found. That breaks SC2, and SC4 for `form-3-changed`.

The entry number needs the entry heading, while the fingerprint needs the `h2`. One `section` key cannot carry both. Question 1 asks how to fix this. The functional design is corrected only after the answer (design first).

### Inherited unchanged, not asked again

- **Performance:**
  - U1-PERF-1 (200 ms at the 95th percentile per tool call), U1-PERF-2, U1-PERF-4 and U1-PERF-5 (budgets enforced on Ubuntu with Node 26 only).
  - U5's measurement rule for shared CI runners: a missed budget is measured once more on a fresh season.
  - U1-PERF-3's season already holds 1,000 fill runs with 30 fields each and 50 rules.
- **Scale, availability and concurrency:**
  - U1-SCALE-1 and U1-SCALE-2: at most 200 fields per page and 5,000 characters per value.
  - U1-AVAIL-1, and U1-CONC-1 to U1-CONC-3.
  - Runs are owned by one session, so two sessions never write the same run.
  - Two sessions logging the same link are already covered by U5-CONC-2.
- **Security:**
  - U1-SEC-1 to U1-SEC-12: no network, strict schemas, SQLite only in `db.ts`, no `eval`, allowlisted log keys.
  - U2-SEC-3 to U2-SEC-5, U4-SEC-1 to U4-SEC-5, and U5-SEC-4 and U5-SEC-5.
  - U3's privacy rules BR-PRV-1 to BR-PRV-4, and the in-memory kept values (BR-MEM, extended).
- **Reliability:**
  - U1-REL-1 to U1-REL-5. Fail closed.
  - After a crash, kept values are gone and the run closes as `session_ended` at the next start.
  - U4-REL-2: a failed read-back always disables the rule.
- **Compatibility, maintainability and usability:** U1-COMP-1 to U1-COMP-4, U1-MAINT-1 to U1-MAINT-6, U1-USE-1 and U1-USE-2.
- **Tests:**
  - U1-TEST-2 to U1-TEST-7: 100 property cases per pull request and 1,000 nightly.
  - U1-TEST-5's two-process test, parts 4 and 5, which U3 adds as U1 planned. Property P8 (P-U3-8).
- **Fixed in U3's functional design:** the planning order, the outcome codes, P-U3-1 to P-U3-10, the fill sheet triggers, and U6 change request 12.
- **Kept from earlier walkthroughs:**
  - The fill never submits.
  - Stop pages pause the fill.
  - Synthetic applicants only; no real person's résumé.
  - The data folder is empty before and after a walkthrough.

### New for U3, so asked below

- The field's section and entry heading (Question 1, the correction above).
- Time budgets for `plan_fill` and `record_fill_result` at their schema bounds, and the size of their results (Question 2).
- How NFR-1.1's "two-page fixture form in under 5 minutes" is measured, since no fixture form has exactly two pages (Question 3).
- Memory held for kept page values in a long session (Question 4).
- The read-back script: where it lives and how it is kept read-only (Question 5).
- A test of planning, filling and read-back on the fixture forms without Claude (Question 6).
- Coverage targets for U3's files (Question 7).
- The manual walkthrough of the fill skill before U3 Code Generation's completion message, including permission modes (Question 8).
- Approval-list length on a long page (Question 9).

## Plan

- [x] Step 1 - Analyze the functional design and the U1, U2, U4 and U5 baselines (above, 2026-12-16)
- [x] Step 2 - Mikey He answers the questions below; answers checked for vague answers and contradictions; clarification questions if needed
  - 2026-12-16: all 9 answered A by Mikey He. No vague answer or contradiction; no clarification questions. Q8's reason (the public career page trial is planned for Build and Test) recorded in `aidlc-state.md`, where it was not yet written.
- [x] Step 3 - Question 1's correction made design first: U3 `domain-entities.md`, `business-rules.md` and `business-logic-model.md`; U1 contract change recorded; U4's skill checked for consistency
- [x] Step 4 - `nfr-requirements.md`: inherited requirements by reference; U3 performance, scale, reliability, security, test and usability requirements, each with how it is verified; traceability; extension compliance
- [x] Step 5 - `tech-stack-decisions.md`: no new runtime package; where the planner, run state, state table and read-back script live; test tooling; any CI change
- [x] Step 6 - Requirements and stories impact check (working agreement 1); completion message; Mikey He's approval recorded in `audit.md` with his name
  - 2026-12-16: design first: Q1 A as `Field.entryHeading` (U3 `domain-entities.md` 1, 2 and 12; `business-rules.md` BR-ENT-0 and BR-ENT-1; `business-logic-model.md` 2 and 5; the U1 changes table); Q5 A in BR-RB-1 (the fixed `read-back.js` and how its results are matched to refs); Q9 A as BR-APR-9. U4's teach-a-fix skill needs no change: it already reads `section` as the `h2`. `nfr-requirements.md` and `tech-stack-decisions.md` written. Impact check: no change to `requirements.md` or `stories.md` (NFR-1.1 is measured as written; Q1 is a contract detail).
  - 2026-12-16: approved by Mikey He.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How should a field carry both its section (for the fix fingerprint) and its entry heading (for the entry number)? This corrects the approved functional design (see the Analysis).

A) Two keys on `Field`:
- `section` stays exactly as U4's teach-a-fix skill reads it: the `h2` heading of the part of the form, such as "Education". Fingerprints and `fixtures/rules.json` stay unchanged.
- A new optional `entryHeading` holds the nearest heading inside that part, such as "Education 2" or "School 1". C10 takes the entry number from its trailing number. Without one, it counts entries in page order (Q11 A is unchanged).
- This is a U1 contract change, recorded with the others. The fill skill reads fields by the same rules as teach-a-fix, plus `entryHeading`.

B) One key: Claude sends `section` as "Education / School 1". The fingerprint uses only the part before " / ", and the entry comes from the part after it.

C) Keep the design as approved, and add "school" headings to U1's section table

D) Other (please describe after [Answer]: A. Reason: good catch. The fix fingerprint must stay exactly what U4 built and tested, and the entry heading is a separate value. C would only fix the word "School" and break again on the next site. Please correct the functional design first, as you said. (Mikey He, 2026-12-16) tag below)

Recommendation: A - the fix fingerprint stays exactly what U4 built and tested, and the entry heading is its own plain value. B hides two values in one string, and C only fixes the word "school", not the next site's "Institution 1".

[Answer]:

## Question 2
What time budget and result size must `plan_fill` and `record_fill_result` meet?

A) U1's budget at the schema bounds:
- **Budget:** `plan_fill`, both phases of `record_fill_result`, `undo_page` and `close_run` meet U1-PERF-1 (200 ms at the 95th percentile).
- **Data:** U1-PERF-3's season with U2's 1,000 answers and 200 profile records and U4's 200 rules.
- **Page:** a page of 200 fields of mixed kinds, with 20 fields that have rules and 10 repeated entries.
- **Result size:** each result stays under about 100 KB for a 30-field page, and under 1 MB with every input at its schema bounds, as U5-SCALE-2 does for U5.

B) As A, but measured on a 30-field page only

C) As A, with a looser budget (500 ms) for `plan_fill`

D) Other (please describe after [Answer]: A. Reason: planning waits on no file, so 200 ms should hold even at 200 fields, and measuring at the bounds keeps the limits honest. (Mikey He, 2026-12-16) tag below)

Recommendation: A - planning reads the profile, the rules and the phrase lists, and nothing in it waits on a file, so 200 ms holds even at 200 fields. Measuring at the bounds keeps U1-SCALE-2 honest.

[Answer]:

## Question 3
How is NFR-1.1 ("a two-page fixture form completes in under 5 minutes, excluding the student's review time and immigration approvals") measured, given that form 1 has one page, form 2 has five steps, and form 3 has one page?

A) Measured on form 2's first two steps:
- **Clock:** a stopwatch runs from "fill this application" to the review list of step 2. It is paused from when an approval list or review list is shown until the student answers.
- **Who and when:** the walkthrough person (Question 8) times it once per applicant `a`, `b` and `c`. The Build and Test demo times it again.
- **Where it is written:** the times go in the code summary and the demo report, next to the run log timings (NFR-1.2).
- **Pass:** each time is under 5 minutes.
- Forms 1 and 3 and all five steps of form 2 are timed as well, and recorded without a budget.

B) As A, but the whole of form 2 (five steps) must finish in under 5 minutes

C) Timed from the run log only (from `plan_fill` of step 1 to `verified` of step 2), without a stopwatch

D) Other (please describe after [Answer]: A. Reason: form 2's first two steps are the closest to a two-page form, and only a stopwatch can pause while I read. (Mikey He, 2026-12-16) tag below)

Recommendation: A - form 2's first two steps are the closest thing to the requirement's two-page form. Only a stopwatch can pause for the student, because the server cannot see when the student is reading. The run log alone would count the student's reading time.

[Answer]:

## Question 4
How much memory may the server hold for kept page values (originals, expected and approved values) in a long session?

A) No new limit:
- Only the current page of each open run is kept, and it is cleared at undo, close, abandon and delete (BR-MEM). U1-SCALE-2 bounds one page: at most 200 fields × 3 values × 5,000 characters, about 3 MB in the worst case.
- A unit test checks that the kept state is empty after each of those events.
- The code summary records the worst case.

B) As A, plus a cap: a server keeps pages for at most 5 open runs it owns. A sixth new run is refused with a plain message asking the student to finish or close one.

C) Kept values are also dropped after 1 hour without activity on the run, and undo then answers that the originals are gone

D) Other (please describe after [Answer]: A. Reason: a student fills one form at a time and every run already ends at close, abandon or the next start, so a cap or a timer would refuse a case that does not happen. (Mikey He, 2026-12-16) tag below)

Recommendation: A - a student fills one form at a time, and each open run already ends at close or abandon, or at the next start (`session_ended`). A cap or a timer would be a new refusal for a case that does not happen in practice.

[Answer]:

## Question 5
Where does the read-back script live, and how is it kept read-only (BR-RB-1)?

A) A fixed file, checked in three ways:
- **The file:** one fixed script, `skills/fill-application/read-back.js`. The skill tells Claude to run it unchanged in its own tab, never to edit it, and never to write another one.
- **What it does:** it takes no input from the page or the conversation. It returns, for every `input`, `select` and `textarea` (and every custom dropdown that teach-a-fix's rules call a control), the same label and section keys the fill skill reads, plus the current value or the chosen option's text. It never returns hidden inputs or password fields.
- **Static check:** a test fails if the file assigns to a DOM property, calls `click`, `submit`, `dispatchEvent`, `focus`, `fetch`, `XMLHttpRequest`, `sendBeacon`, `eval` or `Function`, or touches `document.cookie` or storage.
- **Page tests:** the script is run on all fixture forms in the existing Playwright page tests, and must read back the values a test typed.

B) As A, without the static check (review only)

C) No script: Claude reads values with the browser's page-reading tool only

D) Other (please describe after [Answer]: A. Reason: a fixed, tested file is the only way to know what runs in my tab, and the static check keeps it read-only. (Mikey He, 2026-12-16) tag below)

Recommendation: A - a fixed, tested file is the only way to know what runs in the student's tab. The static check keeps it read-only, and the page tests prove it reads the custom dropdowns correctly. With C, nothing proves that the page-reading tool shows a custom dropdown's chosen option, and the comparison would depend on what Claude reads off the page.

[Answer]:

## Question 6
Should CI test planning, filling and read-back together on the fixture forms, without Claude?

A) Yes, a scripted fill test in the Playwright page tests, on all six jobs:
- For applicants `a`, `b` and `c`, it opens forms 1 to 3 and `form-3-changed` from the fixture server.
- It reads the fields with a fixed reader in the test code, written to the fill skill's rules.
- It calls `plan_fill` with the applicant's confirmed profile and `fixtures/rules.json`, fills the planned values and rule steps, runs the read-back script, and calls `record_fill_result`.
- **It checks:**
  - every planned value against the answer key;
  - the outcomes, including `readback_mismatch` and the disabled rule on `form-3-changed`;
  - no duplicate entries on a second fill;
  - form 2's "Add" sections.
- Claude's own decisions (`ask_claude`, answers, immigration, uploads) are left blank in this test, and must be flagged.

B) Unit and property tests only; the fill is checked only in the walkthrough and the demo

C) As A, on Ubuntu only

D) Other (please describe after [Answer]: A. Reason: it is the closest automatic check of SC1, SC2 and SC4 before the demo, and it reuses the page tests, fixture server and answer key we already have. (Mikey He, 2026-12-16) tag below)

Recommendation: A - it is the closest automatic check of SC1, SC2 and SC4 before the demo, and it uses the page tests, fixture server and answer key that already exist. It runs everywhere, like U4's replay (U1-COMP-4).

[Answer]:

## Question 7
What coverage must U3's files have?

A) U2, U4 and U5's level:
- **Line coverage:** at least 80% per U3 file (`plan.ts`, `run.ts`, the U3 tools and the state table).
- **Branch coverage:** at least 90% for the decision parts: the planning order, the entry number, option matching, the outcome codes and `alreadyFilled`.
- Enforced by Vitest per-file thresholds in CI.

B) 80% line coverage only

C) U1's 70% for all of U3

D) Other (please describe after [Answer]: A. Reason: the planning order and the outcome codes decide what is typed and what is flagged, so every branch should be tested, as in U4 and U5. (Mikey He, 2026-12-16) tag below)

Recommendation: A - the planning order and the outcome codes decide what is typed and what is flagged, so every branch should be tested, as for U4's sanitizer and U5's decision parts.

[Answer]:

## Question 8
How is the fill skill checked by hand before U3 Code Generation's completion message?

A) A scripted walkthrough:
- **Who and where:** Mikey He runs it on Windows, in a fresh data folder, with the fixture applicants and the local fixture server.
- **What it covers:**
  - form 1 (applicant `a`: the state names, the 500 ms school search, the instruction text pointed out, the sign-in and verify-human stop pages);
  - form 2, all five steps (applicant `b`: the student clicks "Save and Continue" in Claude's tab; "Add" for a second entry; the Review step closes the run);
  - form 3 with "Add another school";
  - a second fill of form 2 (no duplicates, "already filled");
  - teaching a fix from the review list, then `form-3-changed` (the fix turned off, the field flagged);
  - undo on one page;
  - the fill sheet on request;
  - the tracker entry at the end.
- **Permission modes:** one form is run in default mode, so the permission notice and the prompts are seen, and the rest in auto mode, which checks that every checkpoint is still asked in chat.
- **Timing:** NFR-1.1 is timed as in Question 3.
- **Afterwards:** Eesha Kamran repeats it on macOS on `main`. The data folder is empty before and after.

B) As A, plus one public career page that needs no sign-in, filled with applicant `a`. It is fill only, never submitted, with no account and no CAPTCHA, and the page is closed without saving.

C) As A, in auto mode only

D) Other (please describe after [Answer]: A. Reason: the fixture forms have known answers, so every result can be checked. The public career page trial is already planned for Build and Test, so it does not need to be repeated here. (Mikey He, 2026-12-16) tag below)

Recommendation: A - the fixture forms cover every rule in the functional design, with known answers, so every result can be checked. A public page adds an unknown form whose answers cannot be scored. If you want one, choose B; it would run under the same never-submit and no-sign-in constraints. Running both permission modes checks the U4 and U5 walkthrough lesson that auto mode hides the prompts.

[Answer]:

## Question 9
How long may the approval list be on a page with many fields (BR-APR-1)?

A) Fixed limits:
- **Shown one by one, with values:** always shown in full. These are the items the student must decide.
- **"Labels only":** a page with more than 25 profile or rule fields shows the count and the first 25 labels, then "and N more (ask to see them)".
- **Flagged fields:** always shown in full, with their reasons.
- The same limits apply to the review list's groups.

B) Always show every label

C) Show only counts for the "labels only" group

D) Other (please describe after [Answer]: A. Reason: everything I must decide or fix is always shown in full, and only the fields that need no decision are shortened. (Mikey He, 2026-12-16) tag below)

Recommendation: A - everything the student must decide or fix is always shown. A long list of profile fields that need no decision is shortened, so the items that matter are not buried, and the student can still ask for the rest.

[Answer]:
