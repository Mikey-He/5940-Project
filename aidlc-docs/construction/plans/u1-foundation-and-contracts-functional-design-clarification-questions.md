# U1 Foundation and Contracts - Functional Design Clarification Questions

The team's answers to the 16 plan questions are recorded in `u1-foundation-and-contracts-functional-design-plan.md`. Checking them against each other and against the approved Inception artifacts found the contradictions and gaps below. Please answer each question by writing the letter and your reason after the `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

Answers with no issues: Q2, Q3, Q4, Q6, Q7, Q9, Q10, Q11, Q12, Q13, Q14, Q15, Q16.

---

## Contradiction 1: Ownership versus the approved Definition of Done and build order
Q1 (A) says Mikey He and Eesha Kamran own all six units together: Mikey builds and commits, and Eesha reviews every step. The approved `unit-of-work.md` (unit plan Q5 and Q8) says each of the five teammates owns one unit and reviews a different one. Its Definition of Done item 4 also requires each pull request to be approved by "a teammate other than the owner". The build order also runs U2, U4, U5 and U6 in parallel, which assumed one owner per unit. The README collaboration plan says the same ("each unit of work gets one owner and one reviewer").

### Clarification Question 1
Who counts as the owner and who as the reviewer for Definition of Done item 4?

A) Mikey He is the owner of record and pull request author for U1-U6; Eesha Kamran is the required approving reviewer for every unit; the ownership table in `unit-of-work.md` is filled that way

B) Mikey and Eesha are co-owners of every unit; one of Tifany Martinez, Chen Chen or Liaba Gondal approves each pull request

C) Other (please describe after [Answer]: tag below)

Recommendation: A - this matches the roles described in Q1 (Mikey builds, Eesha reviews) and still meets "approved by a teammate other than the owner" without changing the Definition of Done.

[Answer]: A. Mikey builds and opens every pull request, and Eesha must approve each one, which keeps the rule that someone other than the owner approves.

### Clarification Question 2
With one builder and one reviewer, how should the build order change?

A) Build one unit at a time in dependency order: U1, U6, U2, U4, U5, U3, then Build and Test (U6 first because U4 and U5 need its fixtures; U2 before U5 because U5 needs the questionnaire)

B) Keep the approved parallel order (U2, U4, U5 and U6 in parallel after U1), with Mikey running several Claude Code sessions at once and Eesha reviewing them as they finish

C) Other (please describe after [Answer]: tag below)

Recommendation: A - one reviewer cannot keep up with four units at once, and a sequential order removes the need for test doubles between units that are not yet built.

[Answer]: A. One unit at a time in dependency order. Parallel sessions would edit the same state and contract files at once, and Eesha reviews everything, so sequential is cleaner.

### Clarification Question 3
Which documents should record the new roles?

A) Update `unit-of-work.md` (ownership table, the "each of the five teammates" sentence, build order), `unit-of-work-dependency.md` (build order) and the Construction part of the README collaboration plan, plus Tifany, Chen and Liaba's presentation and demo video roles; log each change in `audit.md`

B) Update only the AI-DLC documents (`unit-of-work.md`, `unit-of-work-dependency.md`, `aidlc-state.md`); leave the README as written for the mid-semester milestone

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the README is the team's public plan and currently says each unit has its own owner, so leaving it unchanged would contradict the AI-DLC record.

[Answer]: A. The README is our public plan, so it must match the AI-DLC record, including the video roles for Tifany, Chen and Liaba.

---

## Ambiguity 1: When the original values are sent (Q8 C)
Q8 (C) says `record_fill_result` is called "right after values are written, with the original values", so that undo works if Chrome crashes between typing and checking. But if Chrome crashes after typing starts and before that first call, the run is still `planned`, the server has no original values, and the student still cannot undo. The window is shorter than in option A, but it is still there. (The original values are read from the page before typing, so they are available earlier.)

### Clarification Question 4
When should Claude send the original values?

A) As the team wrote: in the first `record_fill_result` call right after the batch fill; accept the short window between typing and that call

B) Before typing: Claude reads the page's current values and sends them in the first `record_fill_result` call, which moves the run to `filled` (meaning "writing has started; originals kept"); only then does Claude type the batch; the second call with read-backs moves it to `verified`

C) Other (please describe after [Answer]: tag below)

Recommendation: B - it closes the gap Mikey found completely, because the server holds the originals before any value reaches the page; it also matches `services.md`, where "originals sent" is the event that enters `filled`.

[Answer]: B. Good catch. Sending the originals before typing closes the gap completely, which was the whole point of our Q8 answer.

## Gap 1: The `record_fill_result` contract for two calls (Q8 C)
The approved contract is one call with `{ runId, readBacks, originalValues }` that returns `{ review, disabledRules }`. Q8 (C) needs two calls with different inputs and outputs, and Q9 (A) requires strict input schemas.

### Clarification Question 5
How should the two calls be told apart?

A) One tool with a required `phase` field: `phase: "filled"` takes `originalValues` (1-200 items) and returns `{ state: "filled" }`; `phase: "verified"` takes `readBacks` (1-200 items) and returns `{ review, disabledRules }`; a phase that does not match the run's state fails with `RUN_STATE_INVALID`

B) Two tools: a new `record_originals` (moves to `filled`) and `record_fill_result` (moves to `verified`), for 30 tools in total

C) One tool; the server infers the phase from which field is present

D) Other (please describe after [Answer]: tag below)

Recommendation: A - keeps the approved 29 tools, and an explicit discriminator fits strict schemas (Q9) better than guessing from which fields are present.

[Answer]: A. An explicit phase field is clearer than guessing from which fields are present, and it works with our strict schemas.

## Gap 2: The run state after undo (Q8 C)
Q8 (C) allows `undo_page` from `filled` or `verified`, but no answer says what state the page is in afterwards. US-7.2 says undo is "so that I can start over".

### Clarification Question 6
What state is the page in after `undo_page`?

A) Back to `planned`, with the kept originals discarded; the student can fill the page again (a new `filled` and `verified` cycle) or close the run as `abandoned`

B) Closed with reason `abandoned`; starting over needs a new `plan_fill`

C) Other (please describe after [Answer]: tag below)

Recommendation: A - "start over" works on the same plan, and undo cannot run twice on the same originals.

[Answer]: A. Undo should let the student start over on the same plan, which matches US-7.2.

## Gap 3: Runs in the fill-sheet fallback (Q8 C, Q16)
In the fill-sheet fallback (US-9.4, FR-2.9) the student types the values from a table in chat, so there are no original values and no read-backs. Under Q8 (C) such a run can never reach `filled` or `verified`, and `close_run(done)` is only allowed from `verified`. The spike result (Q16) decides whether this mode is used at all, but the state machine must allow it either way.

### Clarification Question 7
How does a fill-sheet run move through the states?

A) `plan_fill` takes an optional `mode: "browser" | "fill_sheet"` (default `browser`); a `fill_sheet` run may close with `done` or `next_page` straight from `planned`; `record_fill_result` and `undo_page` refuse it with `RUN_STATE_INVALID`; the run log still records labels, actions and timings

B) A fill-sheet plan creates no run at all; `plan_fill` returns the plan only and nothing is logged

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the fallback keeps the same safety rules and still produces the run log and timings the demo report needs (NFR-1.2), while undo and read-back are correctly unavailable.

[Answer]: A. The fallback still needs a run log for timings, but undo and read-back must be clearly reported as unavailable.

## Gap 4: Where the label key for control fingerprints comes from (Q5 A)
Q5 (A) builds the control fingerprint from a label key taken from the C10 synonym table. C10 Fill Planner is in U3, which is built last, while the fingerprint is U1 code and is also used by the U4 replay harness (C17) in CI.

### Clarification Question 8
Where should label normalization and the synonym table live?

A) In U1, as `server/src/core/labels.ts` (normalize a label; map it to a profile key), used by the C10 planner, the C12 fingerprint and the C17 replay; U1 ships the table entries from `tech-env.md`, and later units add entries through a reviewed contract change

B) The fingerprint function takes the label key as an argument, and each caller (U3, U4) computes it

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a single table means the planner, the runtime fingerprint and the CI replay always agree, which is what makes "School" and "University" match.

[Answer]: A. The planner, the fingerprint and the CI replay must use one table, otherwise "School" and "University" could match in one place and not another.

## Gap 5: Repeated sections in the label key (Q5 A)
Profile keys carry a section index, such as `education.0.school` and `education.1.school`. If the index is part of the fingerprint, a fix taught on the first education section's school field does not match the second section's school field. The fixture forms have repeated education sections in a two-page flow (FR-9.1).

### Clarification Question 9
Should the section index be part of the control fingerprint?

A) No: the label key drops numeric indexes (`education.0.school` becomes `education.school`), so one taught fix covers every repeated section; the planner still fills each section from its own indexed profile key

B) Yes: keep the index, so each section needs its own taught fix

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the control is the same kind of control in every section, and "teach once" (US-5.2) should cover all of them.

[Answer]: A. A fix taught on the first education section should work on every repeated section. Teach once is our core promise.
