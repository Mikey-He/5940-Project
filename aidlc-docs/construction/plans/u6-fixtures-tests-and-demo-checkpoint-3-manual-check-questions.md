# U6 Code Generation - Checkpoint 3 Manual Check Questions

**Unit**: U6 Fixtures, Tests and Demo
**Stage**: CONSTRUCTION - Code Generation Part 2, checkpoint 3 manual check (plan Question 4 A, with the change request 3 dropdowns)
**Reported by Mikey He** (2026-12-16): "Found problems". These questions record what went wrong, so the cause can be reproduced before anything is changed. Nothing has been changed since checkpoint 3 (`7ff4457`, CI passed on all 7 jobs).
**Answered by Mikey He** (2026-12-16) in one message in chat instead of after the tags; the whole message is in `audit.md` ("Checkpoint 3 Manual Check Results"). Each `[Answer]:` below quotes the part of it that answers the question.

Please answer each question after its `[Answer]:` tag. The Recommendation line is only a suggestion. Where a question allows several letters, list them all.

## What Was Checked

| # | Item | What should happen |
| --- | --- | --- |
| 1 | Starting the server | `npm run demo:serve -- --new-run` prints `Recording run-001 at http://127.0.0.1:5940/`; the page opens in Chrome |
| 2 | React-style fields (form 2, page 1) | A value Claude in Chrome sets by typing, or with the native setter and an `input` event, stays after the field loses focus; a value set only through `el.value` is put back |
| 3 | List at the end of the body (form 2 State) | Clicking the button adds the list under it, as the last element of the page; choosing an option shows it in the button and removes the list |
| 4 | Results after a delay (form 1 School) | "Searching…" first; about half a second after typing stops, the matching schools; Enter before then does nothing; text that is not a listed school is cleared when the field loses focus |
| 5 | Options worded differently (form 1 Degree and State) | Degree offers BA, MS, MPS and so on; State offers "New York", not "NY" |
| 6 | Country, then State (form 1) | State is disabled ("Select a country first") until a country is chosen; a new country clears it |

## Question 1
Which items had problems? (List every letter that applies.)

A) Item 1: starting the server or opening the page

B) Item 2: React-style fields

C) Item 3: form 2 State, list at the end of the body

D) Item 4: form 1 School, results after a delay

E) Item 5: form 1 Degree or State, options worded differently

F) Item 6: form 1 Country, then State

G) Other (please describe after [Answer]:)

Recommendation: none; this records what you saw.

[Answer]: (quoted from Mikey He's message) "Form 1 passed. Form 2 found one fixture bug." "Form 2 State (list at the end of the page body): Claude opened it by clicking, but all 10 options had no accessible name in the element tree, so it had to pick NY by its position on a screenshot. After choosing, the button's accessible name was empty although the screen showed NY."

## Question 2
For each item you listed, where was the problem?

A) The page itself behaved differently from the table above (a fixture bug: I fix the page and add a page test that would have caught it)

B) The page behaved as in the table, but Claude in Chrome could not fill or flag the field correctly (an expected finding of the check: recorded in `audit.md` and, if it changes what U3 must do, in `unit-of-work.md`; the page stays as it is)

C) Some items A and some B (please say which item is which)

D) Not sure

E) Other (please describe after [Answer]:)

Recommendation: D if you are not sure. Then paste what Claude in Chrome said and did, and I will reproduce each item in the browser to sort it into A or B before changing anything.

[Answer]: (quoted from Mikey He's message) "Form 1 passed. Form 2 found one fixture bug." The other findings are recorded as open items for U3: "wait and re-read when a search field's results are empty after typing; open custom dropdowns by clicking and choose by option name; read typed values back through the page (a script or screenshot), because the element tree does not show them; record that the form-fill tool's values survived on React-style inputs."

## Question 3
What exactly happened? For each item: what you or Claude in Chrome did, what the page showed, and any message (Claude in Chrome's words, the page's status line, or the server window's output). A screenshot path is also fine.

A) Description below

B) Other (please describe after [Answer]:)

Recommendation: A, one short paragraph per item.

[Answer]: (quoted from Mikey He's message) See "Results" in the `audit.md` entry; the item 3 finding is quoted under Question 1.

## Question 4
When should the fixes for page problems (Question 2 A) be made?

A) Now, before step 15: design documents first if a behavior changes (working agreement 2), then the page, the page tests and the checks; push, and you repeat only the failed items of the manual check

B) Now, as in A, and you repeat the whole manual check afterwards

C) Record them and continue with step 15; fix them with step 17 (CI and page tests)

D) Other (please describe after [Answer]:)

Recommendation: A - the scorer (steps 15-16) reads submissions made on these pages, so page problems are cheaper to fix before it is built. Repeating only the failed items keeps the check short.

[Answer]: (quoted from Mikey He's message) "Please fix, design first" (accessible names, a Playwright test, the full State list) and "Then rerun the page tests, push, and continue to step 15 without stopping until the completion message."
