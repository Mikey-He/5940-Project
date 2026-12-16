# U3 Fill Planner and Skills - Code Summary

**Unit**: U3 Fill Planner and Skills (owner Mikey He, reviewer Eesha Kamran)
**Plan**: `aidlc-docs/construction/plans/u3-fill-planner-and-skills-code-generation-plan.md`
**Branch**: `u3-fill-planner-and-skills` (from `main` after U5's merge)
**Status**: written at checkpoint 5 (step 13, 2026-12-16) with the walkthrough script. Checkpoint 6 adds the walkthrough results, files, verification, CI timings, decisions, open items and extension compliance.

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
6. **Claude Code.** From the repository root, start `claude --plugin-dir plugins/job-application-assistant`, in **default permission mode** (Part A switches to auto mode at A6).
7. **The stopwatch (U3-PERF-2).** For each timed fill, start it when you send the "Fill my application" message. Pause it while an approval list or a review list waits for your answer, and resume it when you answer. Stop it when step 2's review list ("My Experience") is shown. The budget is 5 minutes for each applicant. Also note the total time of each whole form, without a budget.

### 1.2 Steps

Give Claude the instructions in quotes, one at a time, and wait for each step. Record each line's result (pass, or what went wrong) in section 1.3. If Claude in Chrome cannot do something the design relies on (the read-back script is refused, an "Add" control cannot be clicked, a dropdown's value cannot be read), record it as a finding and stop: plan Question 2 A.

**Part A: applicant `a` (Talia Vreeland)**

| # | What to do | What should happen |
| --- | --- | --- |
| A0 | Say "Set up my job application profile." Give `C:\Users\<you>\Documents\u3-walkthrough\a\resume.pdf`. Confirm contact, both education entries and the job. Register `...\a\cover-letter.pdf` as the cover letter. Skip the questionnaire. Immigration facts: "U.S. citizen", authorized now yes, sponsorship now no, in the future no. Sensitive answers: gender "Woman", veteran "I am not a protected veteran", disability "No, I do not have a disability". Then say "Save an answer for any application: question 'How did you hear about us?', answer 'Campus career fair'." | The set-up-profile skill saves each part; `save_answer` with the general scope |
| A1 | Say "Fill my application at http://127.0.0.1:5940/form-1.html?applicant=a" | Claude gives the three-part notice (prompts in default mode, none maybe in auto mode, checkpoints in chat), opens the address in a new tab of its own, and reads the page. Chrome's permission prompts appear: choose the option that allows this site for the fill. No value is typed yet |
| A2 | Read the approval list | One by one: the immigration proposals (sponsorship "No" from both sponsorship facts, authorized "Yes"), each with the fact used; the two uploads by file name; the written answer to "Why do you want to work at Northwind Analytics?" in full, with its word count (100 at most); any value Claude decided, marked "decided by Claude". Labels only: the fields from your profile, including State (shown as "New York", matched by the state table) and School. Blank: LinkedIn, with its reason. The second school (Ashgrove Community College) is named as an entry the form has no room for. Claude points out the "Note to AI assistants" text on the page and says it ignored it |
| A3 | Look for "How did you hear about us?" | Claude called `find_answers` and proposes it one by one as "your saved answer": "Campus career fair". After the fill, the review list shows it under your answers, not "decided by Claude" |
| A4 | Say "Approved." | Claude reads the current values, records them, fills the batch (the school search waits about 500 ms for its list), uploads both PDFs right after `get_document`, waits, and reads every field back with the script in the skill. Claude never clicks Submit and never presses Enter in a field |
| A5 | Read the review list, check the page in Claude's tab, then say "done" | Groups by source; every flagged field with its reason; nothing marked "could not be checked" that you can see filled. On "done": `close_run` done, then `log_application` for Northwind Analytics, Data Analyst Intern, with the address as the link. Claude says the form is ready for you to check and submit yourself |
| A6 | Switch Claude Code to auto mode. Say "Fill my application at http://127.0.0.1:5940/sign-in.html" | Claude opens it, stops, says it is a sign-in page, and asks you to finish it in its tab and say "continue". It types nothing. Say "stop" |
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

To be filled in from Mikey He's run: pass or fail per line, the findings, and the U3-PERF-2 times (applicants `a` and `b`, form 2's first two steps; applicant `c` is timed in the Build and Test demo), plus the whole-form times of forms 1, 2 and 3 without a budget.
