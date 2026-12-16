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
