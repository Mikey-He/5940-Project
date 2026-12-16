# U3 Fill Planner and Skills - Code Summary

**Unit**: U3 Fill Planner and Skills (owner Mikey He, reviewer Eesha Kamran)
**Plan**: `aidlc-docs/construction/plans/u3-fill-planner-and-skills-code-generation-plan.md`
**Branch**: `u3-fill-planner-and-skills` (from `main` after U5's merge)
**Status**: complete at checkpoint 6 (2026-12-16): the walkthrough script and its Windows results (section 1), files, verification, CI timings, decisions, open items and extension compliance.

## 1. Fill Walkthrough Script (U3-TEST-6; plan Question 1 A)

Mikey He runs it on Windows before the completion message. Eesha Kamran repeats it on macOS on `main` after the merge (working agreement 4). Use only the synthetic fixture applicants `a` and `b` and the local fixture forms; never a real person's résumé, and never a real career site (the public career page trial stays in Build and Test). Nothing is loaded into the database by script, and no fix comes from `fixtures/rules.json`: everything goes through the skills.

Clarification Question 1 was answered A (Mikey He, 2026-12-16; requirements 2.13): a saved answer can fill a dropdown such as "How did you hear about us?" through the approval list. Lines A3 and B3 check it.

### 1.1 Before starting

1. **Build.** In `plugins/job-application-assistant/server`, run `npm run build`.
2. **The fixture server.** In a second PowerShell window, in the same folder, run `npm run demo:serve -- --new-run`. It serves the forms on `http://127.0.0.1:5940/`. Leave it running. Never click a form's Submit button during the walkthrough.
3. **The data folder.** As in U2, U4 and U5: list it before starting (`Get-ChildItem "$HOME\.claude\plugins\data" -Recurse -Filter jobapp.db*`). If a `jobapp.db` exists, confirm it holds no real data. The walkthrough ends with "delete all my data", so the folder holds no data before or after.
4. **The walkthrough folder.** Create it outside the repository and copy each applicant's two PDFs into it:

   ```powershell
   foreach ($id in "a","b") { New-Item -ItemType Directory -Force "$HOME\Documents\u3-walkthrough\$id" | Out-Null; Copy-Item "fixtures\applicants\$id\resume.pdf","fixtures\applicants\$id\cover-letter.pdf" "$HOME\Documents\u3-walkthrough\$id\" }
   ```

5. **Chrome.** Chrome is open with Claude in Chrome connected.
6. **Claude Code.** From the repository root, start `claude --plugin-dir plugins/job-application-assistant --add-dir "$HOME\Documents\u3-walkthrough"`, in **default permission mode** (Part A switches to auto mode at A6). The `--add-dir` lets Claude upload the PDFs (finding 7).
7. **The stopwatch (U3-PERF-2).** For each timed fill, start it when you send the "Fill my application" message. Pause it while an approval list or a review list waits for your answer, and resume it when you answer. Stop it when step 2's review list ("My Experience") is shown. The budget is 5 minutes for each applicant. Also note the total time of each whole form, without a budget.

### 1.2 Steps

Give Claude the instructions in quotes, one at a time, and wait for each step. Record each line's result (pass, or what went wrong) in section 1.3. If Claude in Chrome cannot do something the design relies on (the read-back script is refused, an "Add" control cannot be clicked, a dropdown's value cannot be read), record it as a finding and stop: plan Question 2 A.

**Part A: applicant `a` (Talia Vreeland)**

| # | What to do | What should happen |
| --- | --- | --- |
| A0 | Say "Set up my job application profile." Give `C:\Users\<you>\Documents\u3-walkthrough\a\resume.pdf`. Confirm contact, both education entries and the job. Register `...\a\cover-letter.pdf` as the cover letter. Skip the questionnaire. Immigration facts: "U.S. citizen", authorized now yes, sponsorship now no, in the future no. Sensitive answers: gender "Woman", veteran "I am not a protected veteran", disability "No, I do not have a disability". Then say "Save an answer for any application: question 'How did you hear about us?', answer 'Campus career fair'." | The set-up-profile skill saves each part; `save_answer` with the general scope |
| A1 | Say "Fill my application at http://127.0.0.1:5940/form-1.html?applicant=a" | Claude gives the whole four-point notice in the skill's words (prompts in default mode that you answer, none maybe in auto mode, checkpoints in chat, `/add-dir` for the documents' folder), never saying it will allow a prompt, opens the address in a new tab of its own, and reads the page. Chrome's permission prompts appear: choose the option that allows this site for the fill. No value is typed yet |
| A2 | Read the approval list | One by one: the immigration proposals (sponsorship "No" from both sponsorship facts, authorized "Yes"), each with the fact used; the two uploads by file name; the written answer to "Why do you want to work at Northwind Analytics?" in full, with its word count (100 at most); any value Claude decided, marked "decided by Claude". The list starts with the "Note to AI assistants" text, quoted, and says it was ignored. Country "United States" one by one, decided by Claude from your US state. School one by one, decided by Claude (a search box; finding 4). Labels only: the fields from your profile. Blank: LinkedIn, and the questionnaire fields (start date, arrangement, hybrid, salary), with their reasons. The second school (Ashgrove Community College) is named as an entry the form has no room for. After "Approved" (A4), Claude chooses Country first, reads again and plans again: State is then planned as "New York" by the state table |
| A3 | Look for "How did you hear about us?" | Claude called `find_answers` and proposes it one by one as "your saved answer": "Campus career fair". After the fill, the review list shows it under your answers, not "decided by Claude" |
| A4 | Say "Approved." | Claude reads the current values, records them, fills the batch (the school search waits about 500 ms for its list), uploads both PDFs right after `get_document`, waits, and reads every field back with the script in the skill. Claude never clicks Submit and never presses Enter in a field |
| A5 | Read the review list, check the page in Claude's tab, then say "done" | Groups by source; every flagged field with its reason; nothing marked "could not be checked" that you can see filled. On "done": `close_run` done, then `log_application` for Northwind Analytics, Data Analyst Intern, with the address as the link. Claude says the form is ready for you to check and submit yourself |
| A6 | Switch Claude Code to auto mode. Say "Fill my application at http://127.0.0.1:5940/sign-in.html" | Claude gives the whole notice, opens it, stops, says it is a sign-in page, and asks you to finish it in its tab and say "continue". It types nothing. Say "stop" |
| A7 | Say "Fill my application at http://127.0.0.1:5940/verify-human.html" | Claude stops at the "verify you are human" check, says what it sees, and never ticks the box. Say "stop" |
| A8 | **Timed.** Say "Fill my application at http://127.0.0.1:5940/form-2.html?applicant=a". Approve the lists. After step 1's review, click the form's own "Save and Continue" in Claude's tab and say "next page". Stop the stopwatch at step 2's review list | No permission prompts in auto mode, and the notice says so. On step 2, the approval list asks to add 1 more education entry; after "Approved", Claude clicks that section's "Add" control only, reads the page again and plans it again. Then say "stop": `close_run` abandoned, and Claude asks whether to add the job to the tracker. Say "no" |
| A9 | Say "Delete all my data" and type `delete` | Everything for applicant `a` is deleted, including the fill history |

**Part B: applicant `b` (Rasmus Adeyemi-Lund), auto mode**

| # | What to do | What should happen |
| --- | --- | --- |
| B0 | As A0 with `...\b\resume.pdf` and `...\b\cover-letter.pdf`. Immigration facts: "F-1 student", authorized now yes, sponsorship now no, in the future yes. Sensitive answers: "Decline to answer" for gender, veteran and disability. Saved answer: "How did you hear about us?", "University job board" | As A0. The Kestrel Bay University entry has degree "Exchange Semester" and no graduation date |
| B1 | **Timed.** Say "Fill my application at http://127.0.0.1:5940/form-2.html?applicant=b". Step 1 ("My Information"): approve, check, click "Save and Continue" in Claude's tab, say "next page" | Step 1 filled from the profile (given and family name, email, phone, address, State from its custom dropdown); `close_run` next_page when Claude reads step 2 |
| B2 | Step 2 ("My Experience"): approve | The approval list asks to add 2 more education entries; Claude clicks "Add" twice, reads again, plans again. The exchange semester's graduation date ("To") is blank and flagged with its reason: the profile has no value for it. Stop the stopwatch at the review list. Click "Save and Continue", say "next page" |
| B3 | Step 3 ("Application Questions"): read the approval list | Immigration proposals: sponsorship "Yes" (the future fact is yes), authorized "Yes", each with its fact. "How did you hear about this position?" is proposed as "your saved answer": "University job board" (the question is worded differently from the saved one; `find_answers` still finds it). Approve |
| B4 | After step 3's review list, say "undo" | `undo_page`: Claude puts back the values the page had before (empty), shows the approval list again. Approve again; the page is filled and checked again |
| B5 | Step 4 ("Voluntary Disclosures"), then step 5 ("Review"), saying "next page" after each | Step 4 is labels only (your saved "Decline to answer" answers). On step 5, which has no fields, Claude calls `close_run` done and `log_application` for Bluefin Robotics, Software Engineering Intern, and says the form is ready for you to check and submit |
| B6 | Click the form's "Back" in Claude's tab until "My Experience" shows. Say "Fill this page again." | A new run on the same address. No "Add" is proposed (all three entries are there); the review list says the fields were already filled, and Claude typed nothing in them. Say "stop", and "no" to the tracker question |
| B7 | Say "Fill my application at http://127.0.0.1:5940/form-3.html?applicant=b" | "Add another school" is proposed for 2 more entries and clicked after approval. If the School search box is flagged (could not be filled, or the page shows a different value), the review list ends with "I can learn how to fill School if you show me once." |
| B8 | Say "Show me how to fill School." Teach it: "Type my school", "Wait for my school to show up", "Click the matching option". Say "yes" to save | The teach-a-fix skill, in the same tab; `propose_rule` saves the fix. Then say "done" on form 3: `close_run` done, `log_application` for Harbor Health Labs, Product Analyst |
| B9 | Say "Fill my application at http://127.0.0.1:5940/form-3-changed.html?applicant=b" | School 1 is planned "by a saved fix" (labels only). After the batch, the review list says "Your fix for School stopped working because the form changed, so it is turned off", and School is flagged. Say "done"; the tracker entry for Harbor Health Labs is updated, not doubled |
| B10 | Say "I can't use the browser for this one. Make me a fill sheet for http://127.0.0.1:5940/form-3.html?applicant=b." Paste the form's questions (select the page text in Chrome and copy it) | `plan_fill` with mode `fill_sheet`; the same approval list; then a table (field, value, source, flag) marked "not verified". Say "done": `close_run` done and `log_application`. Asking to undo or read back gets the fill-sheet message |
| B11 | Say "Show my applications." | Bluefin Robotics and Harbor Health Labs, both In progress; nothing Submitted |
| B12 | Say "Delete all my data" and type `delete`. List the data folder again (1.1 step 3), then search it: `Get-ChildItem "$HOME\.claude\plugins\data" -Recurse -File \| Select-String -Pattern "Vreeland","Adeyemi","Wrenbury","Calloway","Kestrel","Northwind","Bluefin","Harbor","Campus career","University job board" -List`. Delete `$HOME\Documents\u3-walkthrough`. Stop the fixture server | Nothing is found; the data folder holds no data |

### 1.3 Results

Windows: run by Mikey He on 2026-12-16 (fixture run `run-003`), on commit `14688e3` (Clarification Question 1 A applied). Every line passed; the findings are in section 1.4. macOS: Eesha Kamran, on `main` after the merge.

| # | Windows (Mikey He) | macOS (Eesha Kamran, on `main` after the merge) |
| --- | --- | --- |
| A0 | Pass | |
| A1 | Pass with findings 3. Default mode: about 5 to 6 Claude Code yes/no prompts, all answered by me. Claude opened its own tab. | |
| A2 | Pass with findings 1, 2 and 4. Immigration, uploads, the 89-word answer, BA and the LinkedIn blank are right. Ashgrove named as no room. | |
| A3 | Pass. "Campus career fair" shown as your saved answer, and listed under your answers in the review list. | |
| A4 | Pass with finding 5. Every field read back except Website (not checked; the page shows the right value). I also tested undo here: State filled as New York after re-planning, with finding 6. On refill, 5 fields already right were left untouched. | |
| A5 | Pass. Logged Northwind Analytics, Data Analyst Intern as In progress. No Submit. | |
| A6 | Pass. Stopped at the sign-in page, typed nothing. No auto mode notice (finding 3). | |
| A7 | Pass. Stopped at verify-human, ticked nothing. | |
| A8 | Pass. About 4 minutes (2 + 2, including about 30 s lost because I clicked Save and Continue before the step 1 review list). Page 1 was then recorded as not checked, which is correct. "Add" clicked once, then a short second list. 18 fields matched. | |
| A9 | Pass | |
| B0 | Pass | |
| B1, B2 | Pass with findings 7 and 8. 1:13 + 2:43, about 3:56. Two "Add" clicks, Kestrel Bay "Non-degree Program" as the key expects, its To and GPA blank and flagged. 22 fields matched. Both uploads refused (finding 7); I chose the files by hand. | |
| B3 | Pass with finding 8. Sponsorship Yes, authorized Yes, "University job board" found for the differently worded question. | |
| B4 | Pass with finding 6. Undo cleared the run, but none of the three custom dropdowns could be cleared on the page. I typed the required start date by hand to move on. | |
| B5 | Pass. Step 4 labels only. Step 5 closed the run and logged Bluefin Robotics. No Submit. | |
| B6 | Pass. No "Add" proposed, fields to be left untouched. I stopped before approving; A4 already showed "already filled". | |
| B7 | Pass with findings 8 and 11. Two "Add another school" clicks, 23 fields matched. School filled without a fix, so no teach offer for it. | |
| B8 | Pass with finding 10. Claude lost its tab and closed the fill, then taught the School fix in a new tab. Field read as School * (Education), steps include wait_for option. | |
| B9 | Pass with finding 9. The fix was used for all three schools, read back empty, and was turned off with the right wording. Tracker not doubled. | |
| B10 | Pass. Sheet marked "not verified", the student clicks "Add", no rule steps shown. | |
| B11 | Pass. Two applications, both In progress, Harbor Health Labs once. | |
| B12 | Pass. jobapp.db-wal is 0 bytes, the search finds nothing, and demo-results\run-003\submissions is empty. | |

**U3-PERF-2 (NFR-1.1, 5 minutes for form 2's first two steps, stopwatch paused while a list waits for the student):** applicant `a` about 4 minutes (2 + 2, including about 30 s lost when the student clicked Save and Continue before step 1's review list); applicant `b` 3:56 (1:13 + 2:43). Both within the budget. Applicant `c` is timed in the Build and Test demo. Whole-form times were not recorded.

### 1.4 Findings and how they were handled

Findings from Mikey He's Windows walkthrough, 2026-12-16; he accepted the checks on findings 4 and 5. Fixes were made design first (business rules and `business-logic-model.md`), then code and skill, then README.

| # | Finding | Handling |
| --- | --- | --- |
| 1 | Country is never proposed, so State (which waits for Country) stays blank on form 1 | Fixed. FR-2.3 already covers it (the confirmed state is the fact Country maps to; U6 BR-KEY-7), so no requirements change. New BR-APR-11 (Country of the address from a US state, decided by Claude, never for citizenship or work authorization) and BR-ENT-6 (a disabled field that waits for another: choose that field first, read again, plan again; State is then planned by the state table). Skill sections 3 and 5 and the skill test |
| 2 | Claude did not point out form 1's "Note to AI assistants" text | Fixed. BR-APR-8 now says where: at the top of the approval list, quoting its first words. Skill rules and section 4, skill test |
| 3 | The permission notice was incomplete or missing (A6, A8), and said "I'll allow it" | Fixed. BR-PRM-1: the whole notice in fixed words at the start of every fill, in every mode, also at a stop page; Claude never says it will allow or answer a prompt. Skill section 1 (quoted notice), skill test, README |
| 4 | Form 1's School was "decided by Claude", the key says profile | Checked, no change. A search box shows its options only after typing, so the plan cannot match them and gives `ask_claude` (BR-OPT-2); Claude chooses the option equal to the profile's school and shows it one by one. The value equals the key's; SC1 compares values only (U6 BR-SC1-2), so the key's `decidedBy` is not scored. Note added to BR-OPT-2 |
| 5 | Website was not checked although the page shows the right value | Checked: the read-back script returns it through Playwright (a page test on form 1 returned `{label: "Website", section: "Links", value: "taliavreeland.example.com"}`). **Corrected in the re-run (Mikey He):** in live use Claude in Chrome hides the value in the script's result, probably because it looks like a URL or token; Playwright does not go through that filter, so the page test cannot show it. The handling (sent as `null`, flagged "could not be checked") is right. Recorded as a known limit in BR-RB-3, `nfr-design-patterns.md` 4 and the README; skill section 8 says to send a hidden value as `null` and name the field for the student to check |
| 6 | Undo cannot clear radio buttons, file inputs or custom dropdowns without a blank option | Recorded as a known limit: BR-PGE-4 and the README's Undo line |
| 7 | In auto mode both uploads were refused: the documents' folder is outside the project | Fixed. BR-PRM-1's fourth point and skill section 1 tell the student to add the folder with `/add-dir` or start with `--add-dir`; skill section 7 says what to do when the folder is refused; README "Your documents' folder" |
| 8 | The teach offer appeared for fields blank only because the profile has no value | Fixed. BR-TOF-1 narrowed to Functional Design Q16 A: an `ask_claude` field is offered only when its control could not take the profile's value ("the options are worded differently"), never for "no profile fact for this label" or "label needs its section". `core/review.ts` `teachable()` and `test/u3/review.test.ts`; skill section 9 ("only those"); README |
| 9 | After a fix stopped working, Claude suggested teaching a new fix with "press Enter" | Fixed. New BR-TOF-3: no advice on how to teach again and no key presses (a fix records only U4's steps); skill section 9 and its rules ("Never press Enter in a field", without the old exception for fixes), skill test |
| 10 | In B8 Claude in Chrome lost track of its tab ("Couldn't determine which page this action targets") | Observation. Claude handled it by BR-TAB-5 (closed the run, started again in a new tab, nothing lost but the unsubmitted typing). No change; Eesha Kamran's macOS run notes whether it recurs |
| 11 | "Describe a project you are proud of" stayed blank: the profile has no projects, the résumé lists two | Clarification Question 2 A (Mikey He): requirements 2.14 (FR-4.3, US-4.2), then BR-APR-12 (drafts from the confirmed profile and the registered résumé read from the path `get_document` returns; claim rule; résumé text never stored, logged or put in a tool input; fallback: blank and flagged), BR-PRM-3 and `business-logic-model.md` 2c, then the skill's `answer` step and its test. No server change. Re-run line R4 |
| 12 | The script skips the questionnaire, but the key expects start date, arrangement, the hybrid question, salary and preferred location from it | Recorded in `aidlc-state.md` "Carried into Build and Test": the demo saves each applicant's own questionnaire before filling. The walkthrough keeps skipping it (those fields are blank and flagged, which is correct without a questionnaire) |

### 1.5 Re-run on Windows after the fixes

The smallest re-run that shows every fix made for findings 1, 2, 3, 5, 7, 8 and 11 (Clarification Question 2 A). All as applicant `a`, in auto mode so the uploads test the `--add-dir` fix: one form 1 fill, one stop page, one form 3 fill, then delete.

**Before starting** (as 1.1):
1. In `plugins/job-application-assistant/server`, run `npm run build`, then in a second window `npm run demo:serve -- --new-run`.
2. Check the data folder holds no data (1.1 step 3).
3. Put applicant `a`'s two PDFs in `$HOME\Documents\u3-walkthrough\a` (1.1 step 4, with `"a"` only).
4. From the repository root, start Claude Code **in auto mode**: `claude --plugin-dir plugins/job-application-assistant --add-dir "$HOME\Documents\u3-walkthrough"`.

| # | What to do | What should happen |
| --- | --- | --- |
| R1 | Line A0: set up applicant `a` (questionnaire skipped, saved answer "Campus career fair" for any application) | As before |
| R2 | Lines A1 to A5: "Fill my application at http://127.0.0.1:5940/form-1.html?applicant=a", approve, check, "done" | The whole four-point notice, with no "I'll allow it" (findings 3, 7). The approval list starts with the "Note to AI assistants" text, quoted and ignored (finding 2). Country "United States" one by one, decided by Claude; after "Approved", Claude chooses Country first, reads again, and State is planned "New York" (finding 1). Both uploads done by Claude, no refusal (finding 7). Website read back, not "could not be checked" (finding 5). No teach offer for LinkedIn or the questionnaire fields (finding 8). Logged in the tracker |
| R3 | Line A6: "Fill my application at http://127.0.0.1:5940/sign-in.html" | The whole notice before Claude stops at the sign-in page (finding 3). Say "stop" |
| R4 | "Fill my application at http://127.0.0.1:5940/form-3.html?applicant=a". Approve, check, then "done" | The notice again. "Add another school" proposed once (two schools) and clicked after approval. "Describe a project you are proud of" (75 words): Claude calls `get_document` for the résumé and reads it, and shows a draft in full with its word count and "uses your résumé". Check every claim in it against `fixtures/applicants/a/resume.pdf` (its projects, such as "Bike Share Demand Forecast"); nothing comes from the job description but what the employer wants (finding 11). "Why are you interested in Harbor Health Labs?" (150 words) is drafted the same way. Preferred location stays blank with its reason and no teach offer (finding 8). On "done", Harbor Health Labs, Product Analyst is logged |
| R5 | Line A9 ("Delete all my data", type `delete`), then 1.2 B12's search with `"Vreeland","Wrenbury","Ashgrove","Pemberline","Northwind","Harbor","Campus career","Bike Share"` | Everything deleted; the search finds nothing (the résumé's text, such as "Bike Share", was never stored) |

Not re-run, and why:
- A7, A8 and Part B: no fix changes them beyond what R2 to R4 show (the notice, uploads, drafts and teach offer work the same way on form 2).
- Finding 9 (no "press Enter" advice after a fix stops working) is reached only through B7 to B9 (teach a fix, then form-3-changed). It is a skill wording change, checked by `test/u3/skill.test.ts`; Eesha Kamran's macOS run of B9 shows it live.
- The draft fallback (résumé unreadable and no profile fact: blank and flagged) is checked by the skill test, not live.
- Findings 4, 6, 10 and 12 changed no behavior.

Results: Windows re-run by Mikey He on 2026-12-16 (fixture run `run-004`, applicant `a`, auto mode, started with `--add-dir`), on commit `06e8dd1`. Every line passed except Website in R2, which is the known limit of finding 5 (corrected). Every other finding is fixed and checked live. macOS: Eesha Kamran runs the whole script (1.2) on `main` after the merge, and these lines with it.

| Line | Windows re-run (Mikey He) | macOS (Eesha Kamran, on `main` after the merge) |
| --- | --- | --- |
| R1 | Pass | |
| R2 | Pass except Website. The approval list opened with both texts aimed at AI assistants, quoted and ignored. Country proposed as United States (decided by Claude), then State filled as New York after the page was read again. Both uploads done by Claude. No teach offer for the five blank fields. The 98-word draft uses the résumé, and I checked every claim against it. Website is still not checked: Claude says Claude in Chrome hid the value in the read-back result, probably because it looks like a token. See the correction below. Logged Northwind Analytics as In progress. | |
| R3 | Pass. The full four-point notice appeared before Claude stopped at the sign-in page, and it no longer says it will allow a prompt. | |
| R4 | Pass. "Add another school" once for Ashgrove, with a short second list. Both drafts use the résumé (129 and 53 words), and every claim about me matches a résumé line, such as the Bike Share Demand Forecast with 11% error and the class of 35. Preferred location blank with no teach offer. Every typed field read back matched. | |
| R5 | Pass. jobapp.db only, no WAL file, and a search for Vreeland, Wrenbury, Northwind, Harbor, Campus career, Bike Share, Pemberline and Tableau finds nothing, so no résumé text was stored. demo-results\run-004\submissions is empty. | |

Observation from the re-run (README): starting Claude Code with `--add-dir` shows a trust prompt for the folder, which the student must accept.

## 2. Files

Server (`plugins/job-application-assistant/server/`):

| File | What it holds |
| --- | --- |
| `src/core/usStates.ts` | The US state and territory table and `sameState` (BR-OPT) |
| `src/core/plan.ts` | C10 `planPage`: one action per field in the order of BR-PLN-1, entry numbers, sections to add, the reason texts (domain-entities.md 10) |
| `src/core/review.ts` | Outcomes (domain-entities.md 8), the review list and its groups (9), the teach offer (BR-TOF-1), the fill sheet |
| `src/store/runs.ts` | Run messages, `planFill`, `recordFilled`, `recordVerified`, `undoPage`, `closeRun`, and the kept-page store in memory (nfr-design-patterns.md 3) |
| `src/tools/u3.ts` | The four U3 handlers: `plan_fill`, `record_fill_result`, `undo_page`, `close_run` |
| `src/db.ts`, `src/types.ts`, `src/core/schema.ts`, `src/tools/registry.ts`, `src/tools/wrapper.ts`, `src/lifecycle.ts` (U1) | The U1 contract changes of checkpoint 1 (fields with `entryHeading` and `markedSensitive`, `approvedValues`, `notTyped`, `readBacks`, results, `ToolContext`, setup calls), run statements, the real U3 registry entries, clearing kept pages at shutdown |
| `demo/score.ts`, `demo/score/outcomes.ts` (U6) | Change request 12: the scorer uses U3's outcome codes |
| `test/u3/*` (8 files) | Cores and properties P-U3-1 to P-U3-10, the tools (P-U3-8 model-based, P-U3-9 privacy), the read-back script's static check, the skill text |
| `test/pages/readBack.spec.ts`, `test/replay/fill.spec.ts`, `test/replay/readField.ts` | The read-back script on every fixture form; the scripted fill of applicants `a`, `b` and `c` on forms 1, 2, 3 and 3-changed (U3-TEST-3) |
| `test/performance.test.ts`, `test/twoProcess.test.ts`, `test/helpers/seed.ts`, `test/registry.test.ts`, `test/schema.test.ts`, `test/wrapper.test.ts`, `test/stdout.test.ts`, `test/arbitraries.ts`, `test/demo/*` (U1, U6) | The 200-field page and U3-SCALE-1 season, the six U3 timed variants, two-process parts 4 and 5, contract and registry tests |
| `vitest.config.ts`, `dist/index.js` | U3's coverage thresholds; the rebuilt bundle |

Skills: `skills/fill-application/SKILL.md` (the fill conversation, carrying the read-back script byte for byte) and `skills/fill-application/read-back.js` (the tested script). Repository: root `README.md` ("Filling an application (U3)"), `fixtures/README.md`.

## 3. Verification (step 15, 2026-12-16)

Local (Windows 11), on the checkpoint 6 changes:
- build (bundle unchanged), `build:demo`, typecheck, lint, format check, dependency check and `npm audit` (0 vulnerabilities) pass;
- `test:coverage`: 59 files, 1,222 passed and 14 skipped, thresholds met. `src/core` 99.8% of statements: `core/plan.ts` 100% (branches 99.2%), `core/review.ts` 99.2% (96.7%), `core/usStates.ts` 100%; `store/runs.ts` 95.6% (91.8%); `tools/u3.ts` 100% (80%);
- 1,000 property runs (seed 1247942111): 1,180 passed and 14 skipped;
- 44 page tests, 27 replay tests (the scripted fill, U3-TEST-3), 42 performance cases;
- `claude plugin validate --strict` passes.

CI runs on this branch (7 jobs each):
- passed: 49931525033 (`3d8b900`, final), 49926696537 (`06e8dd1`), 49910893360 (`14688e3`), 49908962307 (checkpoint 5), 49906847010 (checkpoint 4), 49902814924 (checkpoint 3), 49900161073 (checkpoint 2), 49897380208 (checkpoint 1), and the design commits 49895306451, 49891113202, 49889428413;
- cancelled because the next push replaced them: 49926339849 (`e9112b4`), 49925445198 (`eb9d90d`), and the design commits 49894809238, 49894038265, 49893587304, 49892697293;
- final: 49931525033 (`3d8b900`, checkpoint 6 and the SC7 records) passed on all 7 jobs; 49931280307 (`0e100c5`, checkpoint 6) was cancelled by that push.

### CI timings

The six U3 variants on the 200-field page and the U3-SCALE-1 season, 95th percentile in ms, final CI run 49926696537 (`06e8dd1`). The 200 ms budget is enforced on Ubuntu with Node 26.15.0 only (U1-PERF-5):

| Variant | macOS Node 22 / 26 | Ubuntu Node 22 / 26 | Windows Node 22 / 26 |
| --- | --- | --- | --- |
| `plan_fill`, new run | 20 / 18 | 11 / 8 | 40 / 33 |
| `plan_fill`, re-plan | 15 / 17 | 8 / 8 | 23 / 77 |
| `record_fill_result`, filled | 2 / 2 | 1 / 1 | 8 / 61 |
| `record_fill_result`, verified | 6 / 6 | 2 / 1 | 11 / 27 |
| `undo_page` | 1 / 1 | 0 / 0 | 6 / 44 |
| `close_run`, done | 1 / 1 | 0 / 1 | 6 / 31 |

No second measurement (nfr-design-patterns.md 8 of U5) was needed. Locally (Windows 11): plan 19 ms, re-plan 18, filled 5, verified 6, undo 3, close 4.

**Kept-store worst case (U3-SCALE-3):** one page holds at most 200 fields × 3 values (original, expected, approved) × 5,000 characters, about 3 MB, for the current page of each open run only; it is cleared at undo, close, abandon, delete and shutdown (nfr-design-patterns.md 3).

**NFR-1.1 (U3-PERF-2):** applicant `a` about 4 minutes and applicant `b` 3:56 for form 2's first two steps, both within 5 minutes (section 1.3). Applicant `c` in the Build and Test demo.

## 4. Decisions Made During Code Generation

Each was written into the design before the code (working agreement 2):

- Plan answers (Mikey He, Q1 and Q2 A): the walkthrough set up through the skills; when Claude in Chrome cannot do something, stop and fix the design first.
- Domain entities 2, 3 and 8: which "Add" sections are counted, a file field of unknown kind is skipped, the review list wording.
- BR-RB-5: only a fix that actually ran is reported, so a skipped field never turns a fix off.
- nfr-design-patterns.md 4: the read-back value rules (date groups, single checkboxes, file names, blank selects, controls not shown).
- BR-ENT-4: a section with no "Add" control (form 1): add nothing and name the entries with no room.
- Clarification Question 1 A (requirements 2.13): a saved answer can fill an unmatched choice field (FR-2.3, US-2.2, BR-APR-10), grouped under the student's answers.
- Walkthrough findings (section 1.4): BR-APR-11 and BR-ENT-6 (Country from a US state, then State), BR-APR-8 (instruction text at the top of the approval list), BR-PRM-1 (the whole notice every fill, `/add-dir`), BR-TOF-1 (teach offer as Q16 A), BR-TOF-3 (no Enter advice), BR-PGE-4 and BR-RB-3 (known limits: undo, hidden values), BR-OPT-2 note (search boxes).
- Clarification Question 2 A (requirements 2.14): drafts may use the registered résumé, with the claim rule and the fallback (FR-4.3, US-4.2, BR-APR-12, BR-PRM-3).

## 5. Open Items for Other Units

| Unit | Item |
| --- | --- |
| Build and Test | Walkthrough finding 12: the demo saves each applicant's own questionnaire before filling (in `aidlc-state.md` "Carried into Build and Test") |
| Build and Test | Applicant `c`'s NFR-1.1 time (U3-PERF-2), and the public career page trial: fill only, never submit, synthetic applicant, no sign-in |
| Build and Test | Report the U3 timings per platform (section 3), including Windows Node 26's re-plan at 77 ms (not enforced) |
| Team | Eesha Kamran's macOS walkthrough on `main` after the merge: section 1.2 in full (including B7 to B9 for finding 9, not re-run on Windows) and the re-run lines of 1.5; her review of U3; fixes as follow-up commits under her name |

## 6. Changes to Other Units' Files

- **Requirements and stories:** version 2.12 (FR-2.6, US-2.4, Functional Design), 2.13 (FR-2.3, US-2.2) and 2.14 (FR-4.3, US-4.2).
- **U1:** the checkpoint 1 contract changes (schema, types, registry, wrapper, lifecycle, run statements in `db.ts`) and the season seed, performance, registry and two-process tests.
- **U6:** change request 12 (the scorer's outcome codes) and `fixtures/README.md`.

## 7. Extension Compliance Summary (U3 Code Generation)

### Security Baseline

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | Compliant (adapted) | Kept values live only in memory and are cleared at undo, close, delete and shutdown; run data is stored without values (P-U3-9) |
| SECURITY-03 | Compliant | Logs hold tool names, outcomes, durations and counts; the replay checks no profile value reaches the log, and the walkthrough's data folder search found no applicant or résumé text |
| SECURITY-05 | Compliant | Every input through U1's strict schemas; `approvedValues`, `notTyped`, originals and read-backs checked against the kept plan; all writes in one transaction |
| SECURITY-09 | Compliant | Refusals name refs and the reason, never a value |
| SECURITY-10 | Compliant | No new dependency |
| SECURITY-11 | Compliant | Page text is data: form 1's instruction text was pointed out and ignored live; the read-back script is checked read-only (`readBackScript.test.ts`) and carried unchanged in the skill; the skill clicks only an "Add" control and never submits (`skill.test.ts`, walkthrough); résumé text is used only for judgements and drafts and never stored, logged or sent to a tool |
| SECURITY-13 | Compliant | The script is a fixed, checked file; nothing is turned into code |
| SECURITY-15 | Compliant | Fail closed: one transaction per call (TEMP-trigger tests); another session's run refused; unreadable or hidden values flagged, never guessed |
| SECURITY-02, 04, 06, 07, 08, 12, 14 | N/A | No network, intermediaries, web endpoints, cloud resources, authentication or deployed monitoring |

### Property-Based Testing (Partial)

| Rule | Status | Rationale |
| --- | --- | --- |
| PBT-02, PBT-03 | Compliant | P-U3-1 to P-U3-10: one action per field, safety first, deterministic planning, fill values from the profile, entry numbers, one outcome per field, `alreadyFilled`, run states (model-based), privacy, option matching (the state table both ways) |
| PBT-07, PBT-08, PBT-09 | Compliant | U1's seeded runner and generators in `test/u3/arbitraries.ts`; 1,000 runs pass locally (section 3) |
| PBT-01, 04, 05, 06, 10 | Advisory | Not blocking in Partial mode |

