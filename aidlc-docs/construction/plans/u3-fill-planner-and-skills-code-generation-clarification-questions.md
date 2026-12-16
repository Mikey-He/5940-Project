# U3 Fill Planner and Skills - Code Generation Clarification Questions

**Unit**: U3 Fill Planner and Skills (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - Code Generation, Part 2, checkpoint 5 (step 13, the walkthrough script)
**Raised**: 2026-12-16, while writing the walkthrough's expected results against `fixtures/answer-key.json`

## What was found

The U6 answer key expects each applicant's saved answer to fill "How did you hear about us?" on form 1 and "How did you hear about this position?" on form 2. That is 6 decisions (applicants `a`, `b` and `c`, two forms each), with `decidedBy: answer` and the note "Reuses the applicant's saved answer". U6's approved design says the same (`u6-fixtures-tests-and-demo/functional-design/domain-entities.md`, "Saved answers").

U3's approved design does not get there:
- Both fields are custom dropdowns with no word limit, so they are not open questions (BR-PLN-5) and the planner gives them `ask_claude`.
- For `ask_claude`, the skill decides only "a clear single confirmed fact" in the profile (FR-2.3, business-logic-model.md 2c). A saved answer is not a profile fact, so the field stays blank and flagged.
- `find_answers` is used only for `answer` actions (open questions).

So with the code as built, these 6 fields are flagged in SC1 instead of filled, and the walkthrough's form 1 and form 2 lines would show them blank. Nothing else in the answer key is affected: the scripted fill test (U3-TEST-3) leaves every Claude decision blank by design and passes.

## Clarification Question 1
How should a saved answer reach a choice field such as "How did you hear about us?"?

A) Claude may propose a saved answer for an `ask_claude` field, through the approval list:
- For an `ask_claude` field whose label is a question, Claude calls `find_answers` with the label as the question.
- When a saved answer in scope is exactly one of the field's options (by U4's `valuesMatch`), or the field takes free text, Claude proposes it one by one in the approval list, marked "your saved answer". It is approved like any other value and sent with `decidedBy: answer`.
- Otherwise the field stays blank and flagged, as now.
- Changes, design first: FR-2.3 gains "or the student's saved answer to the same question (FR-4.1)" (requirements version 2.13). U3 business-logic-model.md 2c and BR-APR-1 say the same. Then the skill and its test change. No server code changes: `find_answers` already exists, and the plan never holds the value (BR-PLN-6 holds).
- US-4.1 is checked; it already covers reuse "in the right scope", so no story change is expected.

B) Keep the design: a saved answer fills only an open question. Raise U6 change request 13: the 6 decisions become `decidedBy: claude` with kind `unknown`, so the key expects them blank and flagged, and SC1 does not count them as misses.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the student saved that answer to reuse it, U6's approved key already expects it, and the value still goes through the approval list before typing (FR-4.4), so nothing is typed that the student did not see. Option B would make the demo show a saved answer that the plugin never uses.

[Answer]: A. Reason: I saved that answer so it would be reused, U6's approved key already expects it, and it still goes through the approval list before anything is typed. B would change the key to hide a gap in the plugin. Please make the FR-2.3 change and the design changes first, then the skill, and then give me the walkthrough to run. (Mikey He, 2026-12-16)

---

## Clarification Question 2 (walkthrough finding 11)

**Raised**: 2026-12-16, from Mikey He's Windows walkthrough (run-003), line B7

### What was found

On form 3, "Describe a project you are proud of" stayed blank and flagged for applicant `b`, although the résumé lists two projects. The answer key expects a draft there (`kind: draft`, `decidedBy: claude`) for every applicant: 4 decisions with form-3-changed. SC1 counts a blank draft as incorrect (U6 BR-SC1-3, BR-SC1-4).

The cause is the same as U5 walkthrough finding 1:
- U2's profile holds contact, education and experience entries; it has no projects, skills or job bullets.
- The fill skill drafts only from the confirmed profile, and may read no file except to upload it ("No shell and no files"). FR-4.3 says Claude drafts "from the job description".
- U5 solved its case (skills fit) by letting the rank skill read the registered résumé from the path `get_document` returns (U5 BR-SKL-6, Clarification Question 1 A). The résumé text is used only for the judgement and never stored, logged or put in a tool input.

Nothing has been changed for this finding.

### Question
Where may a drafted answer get the student's facts, such as a project?

A) **From the confirmed profile and the registered résumé, as ranking does:**
- For an `answer` field with no fitting saved answer, Claude may call `get_document` with `kind: "resume"` and read the PDF at the path it returns. The fill skill's "no files" rule gets this one exception, the same as U5 BR-SKL-6.
- Claim rule, as in U5: every statement about the student in the draft comes from the confirmed profile or the résumé. Nothing is invented, and the job description is used only for what the employer wants.
- The draft is shown in full in the approval list with its word count, and says it uses the résumé. It is typed only after approval (FR-4.4), and saved only if the student asks (`save_answer`).
- The résumé text itself is never stored, logged or put in a tool input. Only the approved draft is sent (`check_answer`, `record_fill_result`, and `save_answer` on request), as for any written answer.
- With no registered résumé, or when `get_document` refuses it, Claude drafts from the profile alone or leaves the field blank and flagged, and says why.
- Changes, design first: FR-4.3 (requirements 2.14); US-4.x checked; U3 business-logic-model.md 2c and a new BR for drafts; then the fill skill and its test. No server code changes.
- Re-run: one form 3 fill (the project question).

B) **Add projects to the profile:** U2 extracts projects (name and one line) from the résumé, and the student confirms them like the other entries. Drafts use only confirmed facts. This changes U1's profile schema, U2's tools, the set-up-profile skill and their tests, then U3's skill. It is the cleaner model, but it reopens two merged units, and the re-run would include profile setup.

C) **Keep it:** the field stays blank and flagged; the student writes it, or saves an answer to that question first with `save_answer`. Record it as a known limit in the README. The 4 draft decisions count against SC1, which allows only 3 misses in at least 60.

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it reuses the rule you already approved for ranking, needs no server or schema change, and keeps the same protections: the draft is shown in full and typed only after you approve it, and the résumé text is never stored, logged or sent to a tool. B is better long term but reopens U1 and U2 this late. C would cost 4 misses, more than the 3 SC1 allows.

[Answer]: A. Reason: ranking already reads the registered résumé under the rule I approved in U5, so drafting should do the same. C would cost 4 misses in SC1, more than the 3 allowed, and B would reopen U1 and U2. Keep the same fallback as U5: if the résumé cannot be read, the question stays blank and flagged, and nothing is drafted from nothing. Every claim in a draft must be shown by the résumé or the confirmed profile. (Mikey He, 2026-12-16)

Follow-up on the fallback (Mikey He, 2026-12-16): "Your fallback is right: draft from the confirmed profile when it covers the question, otherwise leave it blank and flagged. Keep it as you wrote it." BR-APR-12 and the skill stay as written.
