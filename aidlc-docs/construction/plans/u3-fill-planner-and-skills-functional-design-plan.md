# U3 Fill Planner and Skills - Functional Design Plan

**Unit**: U3 Fill Planner and Skills (step 6, the last unit, of the build order U1, U6, U2, U4, U5, U3; owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u3-fill-planner-and-skills`, created 2026-12-16 from `main` after U5's merge (pull request #6, merge commit `20e6600`)
**Stage**: CONSTRUCTION - Functional Design
**Approval**: Mikey He answers the questions and approves this stage gate; Eesha Kamran reviews the finished stage afterwards on `main` (working agreement 4).

**Inputs**:
- `unit-of-work.md` (U3, with its open items from U6, the U6 checkpoint 3 manual check and U4's walkthrough) and `unit-of-work-story-map.md`
- `components.md`, `component-methods.md` (C2, C5, C10) and `services.md` (S2 fill flow, S3 fill sheet)
- `requirements.md`: FR-2.1 to FR-2.10, FR-3.3, FR-3.4, FR-4.1 to FR-4.5, FR-7.1 to FR-7.3, NFR-1.1, NFR-2.4, NFR-2.6, NFR-3.2, NFR-4.4
- `stories.md`: US-2.1 to US-2.5, US-4.2, US-7.1, US-7.2, US-9.4, and U3's part of US-3.2, US-4.3, US-5.2, US-9.1, US-9.2, US-11.1
- U1 design and code:
  - the four tool inputs (`plan_fill`, `record_fill_result`, `undo_page`, `close_run`) and the types `Field`, `PlannedAction`, `ReadBack`, `DecidedBy`
  - the tables `runs`, `run_pages`, `run_fields` (`outcome` "defined by U3")
  - the run states and BR-RUN-1 to 14
  - originals in memory (BR-MEM)
  - labels and fingerprints (BR-LBL, BR-FP)
  - run ownership (`core/runOwner.ts`)
  - the spike result
- U2 design and code: `get_profile` (bracket keys such as `education[1].school`), `classify` and `answerFor` (C9), immigration proposals (BR-IMM-4, BR-IMM-5), `find_answers`, `check_answer`, `save_answer`, `get_document`
- U4 design and code: BR-USE-1 to 6 (rules at fill time), `resolveSteps`, `noteReadBack`, `valuesMatch`, the time limits (BR-RSH-4), BR-TCH-1 (teaching offered from the review list)
- U5 design and code: `log_application` (BR-SCR-5, BR-IDN-2); U3 never calls `confirm_submission` (US-11.2)
- U6 fixtures and scoring: forms 1 to 3 and their behaviours (BR-FORM-4 to 15), form 2's five steps with "Save and Continue", the provisional outcome lists in `demo/score/outcomes.ts`, SC1, SC2, SC4, SC5 and the manual safety items
- The walkthrough lessons:
  - U4 walkthrough, finding 1: Claude in Chrome acts only in tabs it opened itself.
  - U2, U4 and U5 walkthroughs: auto mode allowed file reads and commands without a permission prompt.
  - U6 checkpoint 3 manual check: values set with the form-fill tool survive on React-style inputs; wait and read again when a search shows no results; choose options by name; read typed values through the page.

**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Unit Context (Step 1 analysis)

- **Stories**: U3 is primary for US-2.1 to US-2.5, US-4.2, US-7.1, US-7.2 and US-9.4. It brings U2, U4 and U5 together in one fill, and it is measured by SC1 (filling), SC2 (rule use), SC4 (read-back) and SC5 (approval before typing).
- **Components**: C10 Fill Planner (pure, property-tested), C5 Run Manager, C2 Fill-Application Skill (with the fill-sheet fallback).
- **Tools** (U1 fixed their inputs): `plan_fill`, `record_fill_result`, `undo_page`, `close_run`.

### Already decided, not asked again

- **Never submit**: the plugin never clicks a submit control, never enters a password, never creates an account, and pauses at login pages and CAPTCHAs (FR-2.7, US-2.5). The student submits personally (FR-7.3).
- **One batch per page** after the student approves the page's immigration answers; every value is read back and reported through `record_fill_result` (FR-2.4).
- **Profile first, flag never guess**: `plan_fill` matches fields to confirmed profile facts through U1's label table and to enabled rules by control fingerprint, one action per field (FR-2.2, C10). An `ask_claude` field is filled only when its label maps to exactly one confirmed fact; otherwise it is blank and flagged (FR-2.3, US-2.2).
- **Sensitive and immigration fields** follow U2:
  - demographic fields only through `answerFor`; `ambiguous`, `sensitive_unknown` and no saved answer give a blank, flagged field;
  - immigration fields are proposed from the saved facts and approved together before the batch (BR-IMM-4);
  - they never get a rule, a Claude decision or a log value (FR-3.4, BR-ELG-2).
- **Answers**: drafts are counted by code, nothing is typed before approval, and saving needs approval and a scope (FR-4, US-4.2, US-4.3, BR-ANS-4, BR-ANS-5).
- **Uploads**: `get_document` checks the file before every upload; a changed or missing file is flagged and the student is asked (FR-2.5, US-2.3, US-9.1).
- **Rules at fill time**: safety actions come first; otherwise the enabled rule with `resolveSteps`; a failed read-back disables the rule and flags the field; next time the field is planned normally (U4 BR-USE-1 to 6, US-9.2, NFR-3.2).
- **Runs**:
  - states `planned`, `filled`, `verified`, `closed`; originals are sent before typing and kept in memory only;
  - undo covers the current page only, once, and works after Chrome closes;
  - the mode is fixed per run, and another live session's run is refused (BR-RUN-1 to 14, BR-MEM, NFR-4.4, US-7.2).
- **Privacy**: logs and `run_fields` hold labels, actions, outcomes and timings, never values (NFR-2.4, US-7.1); only the page's host is stored. Page text is data, never instructions (NFR-2.6).
- **Tracker**: after a fill the application is logged with `log_application`; the plugin never marks it Submitted (FR-2.10, US-11.1, US-11.2).
- **Values set with the form-fill tool** are accepted on React-style inputs; the read-back after the field loses focus stays (U6 checkpoint 3 manual check, which updates U6's open item on keystrokes).

### Planned without a question (recorded in the design, open to change at review)

- **Run ownership in handlers**: U1's `ToolContext` gives handlers no server instance ID, so C5 cannot run its ownership check yet. U3 adds the instance and the process check to the context, as a U1 contract change recorded in the U1 changes table of `aidlc-state.md`.
- **Result shapes**: U1 defined no results for the four U3 tools and no `ReviewList`. U3 defines them from the answers below, as U1 contract changes.
- **Profile key notation**: U1's documents write `experience.1.end_date`; the code and U2 use `experience[1].end_date`. U3's design uses the code's form and corrects the U1 documents.
- **Form 2 wording**: `fixtures/README.md` calls form 2 a "four-step wizard"; U6's design has five steps (Review is step 5). U3 records a U6 wording fix.

### Gaps found (each one is a question below)

- Who moves a multi-step form to its next page. FR-2.6 and US-2.4 say the plugin clicks "Next" after approval, but the U4 walkthrough showed that Claude acts only in its own tab, and the teach-a-fix skill has the student move the form in Claude's tab (Q1).
- Who clicks "Add another school" for a second education entry (US-2.4) (Q2).
- How a fill starts in Claude's own tab, and what happens at a sign-in page, a CAPTCHA or a page the student must change (Q3).
- What the skill tells the student about permission prompts, given that auto mode hides them (Q4).
- What the student approves before anything is typed on a page that mixes profile values, rules, Claude's decisions, answers, uploads and immigration proposals (Q5).
- How a rule's `{{field.value}}` gets its value when the field would otherwise be decided by Claude, not by the profile (Q6).
- What happens in the same fill when a rule's read-back fails (Q7).
- How values are read back through the page, and what happens when a value cannot be read (Q8).
- What code compares a read-back with: no planned value is kept today, and `ReadBack` has no expected value (Q9).
- The `run_fields.outcome` codes and their mapping for U6's scorer (Q10).
- Which entry of the profile a repeated section gets (`education[0]` or `education[1]`) (Q11).
- Whether Claude can mark a field sensitive in `plan_fill`, as U2's `classify` allows (Q12).
- Filling a page again, and the last page with no fields to fill (Q13).
- When and how the fill logs the application, and how it finds a ranked job (Q14).
- When the fill sheet is used and what it needs (Q15).
- Offering teach-a-fix from the review list (Q16).

## Plan

- [x] Step 1 - Analyze unit context (done above, 2026-12-16)
- [x] Step 2 - Mikey He answers the questions below; answers checked for gaps and contradictions; clarification questions if needed (done 2026-12-16: Q1-Q16 A; the four items planned without a question accepted as proposed)
- [x] Step 3 - `domain-entities.md`: the fill page and its fields as Claude reports them, planned actions with their sources, the kept page state in memory (originals and expected values), read-backs, outcome codes, the review list and its groups and reasons, the run and page records, the approval list, the tool results; every U1 contract change, recorded in the U1 changes table of `aidlc-state.md`
- [x] Step 4 - `business-rules.md`: planning order (safety, rule, profile, Claude, flag), section and entry rules, option matching, approval rules, page movement, stop pages, read-back and comparison, rule failure, undo and close, ownership, the tracker call, the fill sheet, privacy rules for logs and errors, testable properties (PBT-02, PBT-03, including U1's property P8 for the run states)
- [x] Step 5 - `business-logic-model.md`: each tool step by step; the fill-application conversation from the address to the last page (own tab, permission notice, approval, batch, read-back, review list, page movement, stop pages, undo, tracker, teach offer); the fill sheet; how U2, U4 and U5 are called in one fill; how the U6 scenario fills forms 1 to 3 and what SC1, SC2, SC4 and SC5 read
- [x] Step 6 - `frontend-components.md`: not applicable (U3 has no page of its own; the approval list and the review list are shown in chat); recorded as N/A in the completion message
- [x] Step 7 - Requirements and stories impact check (working agreement 1), including any change to FR-2.6 and US-2.4 from Q1 and Q2; U6 change requests (outcome lists, form 2 wording); extension compliance summary; completion message; Mikey He's approval recorded in `audit.md` with his name
  - 2026-12-16: `domain-entities.md`, `business-rules.md` and `business-logic-model.md` written in `construction/u3-fill-planner-and-skills/functional-design/`; `frontend-components.md` N/A (no page). Impact check: requirements version 2.12 (FR-2.6) and US-2.4 (criteria 1 and 2 and its sentence) reworded, as Mikey He asked in Q1; `services.md` S2 step 7 and `components.md` C2 updated to match; every other U3 story and FR-2 requirement consistent as written. U1 contract changes and U6 change request 12 recorded in `aidlc-state.md` (U6's `business-logic-model.md` and `fixtures/README.md` done; `demo/score/outcomes.ts` in Code Generation).
  - 2026-12-16: approved by Mikey He.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
Who moves a multi-step form (such as fixture form 2's "Save and Continue") to its next page?

FR-2.6 and US-2.4 say the plugin clicks "Next" after the student approves the page. The U4 walkthrough showed that Claude in Chrome acts only in the tab it opened. The teach-a-fix skill therefore has the student move the form forward in Claude's tab, and Claude never clicks a button outside the field.

A) **The student moves the form in Claude's tab.**
- After the review list of a page, Claude asks the student to check the page and click the form's own "Next" or "Save and Continue" in Claude's tab, then say "next page".
- Claude closes the page (`close_run` `next_page`), reads the new page and plans it.
- Claude never clicks any navigation, save or submit control.
- FR-2.6 and US-2.4 (criteria 1 and 2) are reworded to match, as requirements version 2.12.

B) **Claude clicks after approval (as FR-2.6 says now).**
- After the student says "approved, next page", Claude clicks the page's control named "Next", "Continue" or "Save and Continue" in its own tab.
- It never clicks a control named "Submit", "Apply", "Send" or "Finish", or one it is unsure of; in those cases the student clicks.

C) **Either way.** Claude offers to click "Next" after approval as in B; the student may also move the form themselves as in A, and Claude notices the new page when told.

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the student already reviews every page, so one click costs little. Then Claude never touches a control whose effect it cannot be sure of: on real sites "Save and Continue" can send the page to the employer's server. It also matches the teach-a-fix skill, so both skills behave the same.

[Answer]: A. Reason: on real sites "Save and Continue" can send the page to the employer, so Claude should never click it. I already check every page, so one click from me costs little, and it matches how teach-a-fix works. Please make the FR-2.6 and US-2.4 rewording. (Mikey He, 2026-12-16)

## Question 2
Who adds a repeated section, such as a second education section for a student with two confirmed degrees (US-2.4, criterion 3; form 2's "Add", form 3's "Add another school")?

A) **Claude clicks the section's own "Add" control,** as part of the approved batch.
- Claude clicks it once for each confirmed entry the page has no section for yet, and only a control in that section whose name starts with "Add".
- The approval list says "add 1 education section".
- After clicking, Claude reads the new fields and plans them too, before the batch is typed.

B) **The student clicks "Add".** Claude says how many sections are needed, the student clicks, and Claude reads the page again.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - adding a section stays inside the page, sends nothing and is undone with the page. US-2.4 expects the plugin to add it, and the fixture forms need it: form 2 has an "Add" button for work experience and for education, and form 3 has "Add another school".

[Answer]: A. Reason: adding a section stays inside the page and sends nothing, and the fixture forms need it. Claude may click only a control in that section whose name starts with "Add". (Mikey He, 2026-12-16)

## Question 3
How does a fill start, given that Claude acts only in a tab it opened, and what happens at a sign-in page, a CAPTCHA or "verify you are human"?

A) **The address, then Claude's own tab.**
- The skill asks for the application's full address. When the student says "this page" or "the open tab", Claude asks for the address instead.
- Claude opens the address in a new tab of its own. That tab shares the student's Chrome sign-ins, so a form the student already started usually opens where they left it. If it does not, the student moves it to the right page in Claude's tab.
- At a sign-in page, a CAPTCHA or "verify you are human", Claude stops acting, says what it sees, and asks the student to finish it in Claude's tab and then say "continue". Nothing is planned or typed until then.
- The README's fill section says to give the address and to expect Claude's own tab.

B) **As A, but at a sign-in page or CAPTCHA the fill ends** (`close_run` `abandoned`), and the student starts a new fill after signing in.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it is what the U4 walkthrough taught. Pausing keeps the run, so the student does not lose the pages already filled; FR-2.7 asks for a pause, not an end.

[Answer]: A. Reason: it is exactly what the U4 walkthrough taught us. Pausing at a sign-in or CAPTCHA keeps the pages already filled, and FR-2.7 asks for a pause. (Mikey He, 2026-12-16)

## Question 4
What does the fill skill tell the student about permission prompts?

The spike counted about six Claude in Chrome permission prompts per site in default mode (reading, clicking, typing, and the JavaScript read-back). In auto mode the U2, U4 and U5 walkthroughs saw no prompts for file reads and even a shell command. So with auto mode on, a prompt can never be the student's safety check.

A) **A short notice and checkpoints in chat.**
- At the start of each fill, a short notice:
  - which prompts default mode shows and which choice lets the fill continue;
  - that auto mode may show none;
  - that the plugin's own checkpoints are asked in chat either way.
- The checkpoints are: the approval list before typing (Q5), immigration approval, and the page check before the next page (Q1).
- The skill never relies on a permission prompt as an approval. It never runs shell commands and reads no file except the path `get_document` returns.

B) **As A, and also refuse to fill while auto mode is on.** The skill asks the student to switch to default mode first.

C) **No notice**; Claude Code shows its own prompts.

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the walkthroughs showed that prompts disappear in auto mode, so the safety has to come from the skill's own questions in chat. Claude cannot reliably tell which mode is on, so B could not be enforced.

[Answer]: A. Reason: in the U2, U4 and U5 walkthroughs auto mode hid every prompt, even a shell command. Safety has to come from questions in chat, and a permission prompt must never count as my approval. (Mikey He, 2026-12-16)

## Question 5
What does the student approve before anything is typed on a page, when the page mixes profile values, saved rules (U4), Claude's decisions, written answers and uploads (U2), and immigration proposals?

A) **One approval list per page,** shown before the batch.
- **Shown one by one with their values:** Claude's decisions (FR-2.3), written answers (a saved answer or a new draft, with its word count), uploads (file name), immigration proposals (question, proposed option, fact), and sections to add.
- **Shown as labels without values:** fields filled from the profile, by a rule, or from a saved demographic answer. The student can ask to see a value.
- **Flagged fields** that will stay blank, each with its reason.
- The student answers once ("fill it"), or changes or skips single items first. Immigration answers are part of this one approval (BR-IMM-4).
- Saving a new answer with a scope is offered after the page is verified (US-4.3).

B) **Separate approvals in a fixed order**: immigration, then each written answer, then the rest.

C) **Approval only for immigration and written answers**; everything else is typed without a list.

D) Other (please describe after [Answer]: tag below)

Recommendation: A - SC5 and US-4.2 need written answers approved before typing, and US-3.2 needs immigration fields shown before anything is typed. One list per page does both without a long series of questions. Values the student already confirmed in the profile need not be read out again.

[Answer]: A. Reason: one list per page covers written answers and immigration before anything is typed, without a long series of questions. I do not need values I already confirmed read out again, but I want to be able to ask for them. (Mikey He, 2026-12-16)

## Question 6
A saved rule (U4) may use `{{field.value}}`, "the value the plugin would have chosen for the field without the rule" (BR-USE-4). Where does that value come from when the field is not a profile field?

A) **From the profile when the server knows it; otherwise Claude decides it under FR-2.3.**
- When the field matches a profile key, `plan_fill` puts the profile value into the rule's steps.
- When the field would otherwise be `ask_claude`, `plan_fill` returns the rule with `{{field.value}}` still open. Claude decides the value under FR-2.3 (exactly one confirmed fact), shows it in the approval list as "rule, value decided by Claude", and the server checks it against the rule's option rules before the steps are run.
- If Claude cannot decide, the field is flagged, the rule is not run and stays enabled.

B) **Only from the profile.** When the server cannot fill `{{field.value}}` from the profile, the field is planned as if it had no rule (BR-USE-3), and the rule stays enabled.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a fix is usually taught for a hard control whose label does not match the label table (for example a degree list worded differently), so the value is often Claude's decision. B would leave those fixes unused, and SC2 counts rule use.

[Answer]: A. Reason: fixes are usually taught for controls whose label does not match, so the value is often Claude's decision. Without A those fixes would never be used, and SC2 counts rule use. (Mikey He, 2026-12-16)

## Question 7
When a rule's read-back fails during a fill, the rule is turned off and the field flagged (U4, NFR-3.2). What happens to that field in the same fill?

A) **It stays flagged on this page.**
- The review list says the fix stopped working and was turned off.
- It offers to teach the fix again (Q16), or the student fills the field by hand.
- The next fill plans the field normally (US-9.2).

B) **Claude plans the field once more without the rule** and fills it the normal way (profile, Claude's decision or flag) after a second approval, in the same fill.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - SC4 expects a read-back mismatch to end as a flagged field with the rule turned off, and a second attempt on a control that just failed is likely to fail again. The student sees the field in the review list either way.

[Answer]: A. Reason: SC4 expects a failed read-back to end as a flagged field with the rule turned off, and trying the same control again right away will likely fail again. (Mikey He, 2026-12-16)

## Question 8
How are values read back after the batch, given that Claude in Chrome's element tree does not show typed values?

A) **One read-only script per page,** after every field has lost focus.
- After a 1-second wait, one read-only JavaScript call in Claude's tab returns the current value of each planned field.
- Search fields and comboboxes that read empty are read once more after 1 more second (form 1's school results come about 500 ms after typing stops).
- A value that still cannot be read (the student declined the script's permission prompt, or the field is hidden) is reported as `null`. The field is flagged "not checked", never treated as correct.
- An upload is checked by the file name the page shows.

B) **Screenshots only**: Claude reads every value from a screenshot of the page.

C) **A script when allowed, otherwise screenshots** for every field before giving up.

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the spike and the U6 manual check found that a read-only script is the only reliable way to read typed values. Reading from screenshots is error-prone for long or hidden fields, and SC4 needs a mismatch to be caught, not guessed. A `null` that is flagged keeps the fill honest.

[Answer]: A. Reason: the spike showed a read-only script is the only reliable way to read typed values. A value that cannot be read must be flagged as not checked, never treated as correct. (Mikey He, 2026-12-16)

## Question 9
What does the server compare a read-back with? Requirements say code compares read-back values with the plan, but no planned value is kept today, and a read-back carries no expected value.

A) **Expected values kept in memory with the originals.**
- `plan_fill` keeps each planned value it computed (profile values, a rule's expected read-back, a demographic answer) in memory for the current page, next to the originals, never stored or logged.
- For values the student approved but the server did not compute (Claude's decisions, written answers, immigration answers, `{{field.value}}` from Claude), Claude sends the approved value with the originals in phase `filled`.
- In phase `verified` code compares each read-back with the expected value using U4's `valuesMatch` and sets each field's outcome.
- The kept values are cleared with the originals (BR-MEM).

B) **Claude compares and reports** an outcome for each field; code trusts it.

C) **The server plans the page again in phase `verified`** and compares with the new plan (Claude's values are not compared).

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the comparison stays in code for every field, as the requirements and U4's `valuesMatch` say. Nothing new is stored, and the values live exactly as long as the originals, which the design already protects.

[Answer]: A. Reason: the comparison stays in code for every field, and the expected values live only as long as the originals and are never stored. (Mikey He, 2026-12-16)

## Question 10
Which `run_fields.outcome` codes does U3 write, and how does U6's scorer read them? The provisional lists in `demo/score/outcomes.ts` use `flagged`, `unknown`, `readback_mismatch` and `failed`.

A) **Six codes, and a U6 change request to use them.**
- `ok`: read back and matches.
- `flagged`: planned blank or flagged, with a reason in the review list.
- `readback_mismatch`: read back and differs.
- `not_checked`: the read-back was `null`.
- `failed`: Claude could not perform the action, for example no matching option, or a step timed out.
- `skipped`: the student skipped it in the approval list.

The scorer's lists become:
- flagged = `flagged`, `readback_mismatch`, `not_checked`, `failed`, `skipped`
- failed = `readback_mismatch`, `failed`
- read-back mismatch = `readback_mismatch`

This is U6 change request 12 (`demo/score/outcomes.ts` only).

B) **U6's provisional codes as they are**: `flagged`, `unknown`, `readback_mismatch`, `failed`, plus `ok`.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - "unknown" does not say what went wrong, whereas `not_checked` and `skipped` each match a reason the student sees in the review list (US-7.1). Every code that is not `ok` counts as flagged, so SC1's "no unflagged errors" stays strict.

[Answer]: A. Reason: each code matches a reason I will see in the review list, and every code that is not ok counts as flagged, which keeps SC1 strict. Please handle it as U6 change request 12, design first. (Mikey He, 2026-12-16)

## Question 11
A page with two education sections needs to know which profile entry each section gets (`education[0]` or `education[1]`); U1 left this to C10 (BR-LBL-7). How is the entry chosen?

A) **By order on the page, numbered headings first.**
- A heading that ends with a number ("Education 2") gives that entry (entry 1).
- Otherwise sections with the same kind of heading are numbered in page order: the first "Education" block is entry 0, the next entry 1.
- Entries follow the profile's order (U2: confirmed records in résumé order, counted from 0).
- A section beyond the profile's entries is left blank and flagged.

B) **Claude passes the entry number** for each field in `plan_fill` (a U1 contract change).

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the server decides from what the page shows, so the rule is property-testable in C10 and Claude has nothing to guess. The fixture forms number their sections ("Education 1", "Work Experience 1", "School 1") and renumber them when one is added, so A covers them.

[Answer]: A. Reason: the server decides from what the page shows, so it can be tested and Claude has nothing to guess. (Mikey He, 2026-12-16)

## Question 12
U2's `classify` lets Claude mark a field sensitive when no phrase list matches (`sensitive_unknown`, blank and flagged), but U1's `Field` has no key for it. Should `plan_fill` accept that mark?

A) **Yes.**
- `Field` gets an optional `markedSensitive: true`, a U1 contract change.
- Claude sets it when a question asks for sensitive personal information that the phrase lists missed.
- The mark can only add restriction: the field becomes blank and flagged and is never filled by a rule, the profile or Claude.

B) **No.** Only the phrase lists decide; a missed question is fixed in the phrase lists (as with U2's labels).

C) Other (please describe after [Answer]: tag below)

Recommendation: A - U2 already designed `sensitive_unknown` for this case. It can only make the fill more careful, never less, and the phrase-list fix still follows afterwards.

[Answer]: A. Reason: the mark can only make the fill more careful, never less, and U2 already designed for it. (Mikey He, 2026-12-16)

## Question 13
What happens when the student fills a page again (for example after "Back"), and on a last page that has nothing to fill (form 2's Review step)?

A) **Fill again without duplicates; end at the review step.**
- **Filling again:**
  - Claude sends the current values as the originals as usual.
  - A field whose current value already matches the planned value is left untouched and reported as "already filled".
  - A section is added only for an entry the page does not show yet (matched by school or employer name).
  - So filling twice creates no duplicate entries (FR-2.8).
- **The review step:** on a page with no field to fill, Claude does not call `plan_fill`. It says the form is ready for the student to check and submit, and closes the run (`close_run` `done`).

B) **Refuse a page that is already filled** until the student clears it; the review step is handled as in A.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - students often go back to change one thing, and FR-2.8 asks for no duplicates rather than a refusal. Not calling `plan_fill` on an empty page keeps its input rule of at least one field.

[Answer]: A. Reason: students often go back to change one thing, and FR-2.8 asks for no duplicates, not a refusal. (Mikey He, 2026-12-16)

## Question 14
When and how does the fill log the application in the tracker (FR-2.10, US-11.1)?

A) **Once, when the run closes as done.**
- Claude calls `log_application` with the company, the role (read from the page; asked when unclear) and the page's address as the link.
- When the student ranked this job earlier in the same conversation, Claude passes its `jobId`, so the Ranked entry moves to In progress (U5 BR-SCR-5).
- Otherwise U5's link key finds an existing entry with the same link.
- A run that ends as `abandoned` is not logged; Claude asks whether to add it.
- The status is In progress. Only the student marks it Submitted (US-11.2).

B) **As soon as the first page is verified**, so a fill that stops midway is still tracked.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - logging when the fill is finished matches "after a fill" in FR-2.10, and asking about an abandoned fill avoids tracking applications the student gave up on. The link key makes a later fill of the same form update one entry.

[Answer]: A. Reason: logging when the fill is done matches FR-2.10, and asking about an abandoned fill keeps applications I gave up on out of my tracker. (Mikey He, 2026-12-16)

## Question 15
When does the fill switch to the fill sheet (FR-2.9, US-9.4), and what does it need?

A) **When Chrome cannot work, or when the student asks.**
- Trigger: Claude in Chrome's tools are not available in the session, or fail twice in a row on the same step, or the student asks for a fill sheet.
- The student pastes the questions or a screenshot and gives the form's address (needed for the run and the tracker).
- Claude builds the field list with refs `sheet-1`, `sheet-2`, and so on, and calls `plan_fill` with mode `fill_sheet`.
- The sheet is a table (field, value, source, flag) marked "not verified". The same sensitive, immigration and answer rules apply, and no rule steps are shown.
- Undo and read-back are unavailable with U1's message (BR-RUN-6). The run is logged as for a browser fill.

B) **Only when the student asks**; a failing Chrome is reported, but no fill sheet is offered.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - US-9.4 expects the fill sheet when Chrome and the plugin cannot work together. Two failed attempts separate a broken connection from a single slow page, and the address keeps the tracker entry linked.

[Answer]: A. Reason: US-9.4 expects the fill sheet when Chrome and the plugin cannot work together, and two failures in a row separate a broken connection from one slow page. (Mikey He, 2026-12-16)

## Question 16
U4 asks U3 to offer teaching a fix from the review list (BR-TCH-1; "checked in U3"). How?

A) **A one-line offer for eligible flagged fields,** taken up only on request.
- Eligible fields are those flagged `failed`, `readback_mismatch` or as a control the plan could not fill. They are never uploads, written answers or sensitive or immigration fields.
- The review list ends with one line: "I can learn how to fill <label> if you show me once."
- Teaching starts only when the student asks, after the page is verified, in the same tab, with the teach-a-fix skill.

B) **No offer.** The student starts teaching on their own; the README explains how.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it is where the student sees the failure, U4's design expects the offer, and the eligibility rules are U4's own (BR-ELG), so no new rule is needed.

[Answer]: A. Reason: the review list is where I see the failure, and U4's eligibility rules already decide which fields qualify. (Mikey He, 2026-12-16)
