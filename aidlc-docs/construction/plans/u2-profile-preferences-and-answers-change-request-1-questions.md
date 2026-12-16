# U2 Code Generation - Change Request 1 Questions (Immigration Questions)

**Unit**: U2 Profile, Preferences and Answers
**Stage**: CONSTRUCTION - Code Generation Part 2, change request 1 (Mikey He, 2026-12-16), raised at the checkpoint 3 stop while labeling the sensitive wordings
**Request**: stop classifying immigration questions into work authorization or sponsorship. The student saves four immigration facts once; for each immigration field Claude proposes an option from those facts and the student approves or changes it before anything is typed. Demographic categories keep the fixed-answer approach, with sexual orientation and transgender identity added as their own categories. The full request is in `audit.md` (2026-12-16T19:00:00Z).
**Answered by Mikey He on 2026-12-16** ("Use the recommendation for all eight"; each answer below is copied from his message, with the option letter added). Before the answers, nothing had been changed apart from this file and the audit entry: Mikey He asked to be told before any code change if anything conflicts, and the impact check below found four conflicts with approved requirements and other units (C1 to C4). The questions decide how to resolve them, plus pronouns, which he asked about.
**Then** (after the answers): `requirements.md` FR-3 and the FR-2 and FR-7 lines that change (version 2.6, change-log entry), `stories.md` US-3.1, US-3.2 and the US-2.2 and US-7.1 lines that change (construction note), the U2 design documents, the U1 contract changes (recorded in the U1 changes table), U6 change request 5, then the code, tests, skill, wording list and walkthrough script; each doc change checked against requirements and stories (working agreement 1).

Please answer each question after its `[Answer]:` tag. The Recommendation line is only a suggestion.

## Impact Check

### Conflicts (need a decision)

| # | What conflicts | Where | Why |
| --- | --- | --- | --- |
| C1 | Claude proposing an immigration answer | FR-3.4 ("Sensitive answers are never drafted, inferred, learned into a rule, or used in ranking"); US-3.2's third criterion ("Claude does not draft, infer or learn any sensitive answer"); US-2.2's last criterion (Claude "does not decide" a sensitive question) | A proposal from the saved facts is an inference, even though the student approves it. The requirement text has to change, not only the design (Question 5) |
| C2 | Approval before typing | FR-2.4 ("Claude fills the page in one batch, reads every value back"); U3's flow, which is not designed yet (unit order U4, U5, U3) | Approval before anything is typed means either a step before the batch or a second pass after it. This decides U3's fill flow (Question 3) |
| C3 | Where approved immigration fields appear after the run | FR-7.1 and US-7.1 (review list groups: filled from profile, filled by rule, decided by Claude, flagged, skipped); U1's `DecidedBy` and planned-action shapes (`sensitive` only) | An approved proposal is neither a fixed answer nor a Claude decision; it needs its own group and its own planned action, which is a U1 contract change used by U3's planner (Question 7) |
| C4 | U6's answer key and scorer | U6 BR-KEY-5 ("Sensitive fields expect the applicant's fixed answer"), `applicant.json` (`sensitive.sponsorship`, `sensitive.work_authorization`), `demo/key.ts`, SC1 and the manual checklist | 16 of the key's 38 `sensitive` decisions are immigration fields (`eligibility.sponsorship` and `eligibility.work_authorization` on every form each applicant fills). Their expected values stay the same, but they are no longer "fixed answers" (Question 8) |

### Changes without a conflict

| What | Change |
| --- | --- |
| FR-3.1, FR-3.2, FR-3.3, US-3.1, US-3.2 | Rewritten as requested: an immigration family with saved facts and approval; demographic categories gender, race or ethnicity, veteran, disability, sexual orientation and transgender identity (plus pronouns if Question 1 says so) with fixed answers and exact option match; an unset category is blank and flagged; the plugin still never selects "I prefer not to answer" on its own |
| U1 contract (U1 changes table) | `SensitiveCategorySchema` loses `sponsorship` and `work_authorization` and gains `sexual_orientation` and `transgender` (and `pronouns`, Question 1); the immigration facts' storage and tools (Question 2); a planned action and `DecidedBy` value for an approved proposal (Question 7); the tool count in the registry and stdout tests changes with Question 2 |
| U2 code already built | `core/sensitive.ts` (phrase lists: one immigration list and the demographic lists; classification returns `immigration`, a demographic category, `ambiguous`, `sensitive_unknown` or nothing), `store/sensitive.ts`, `tools/u2.ts`, the registry descriptions, the skill's step 7, `test/u2/sensitive.test.ts`, `tools.test.ts`, `wordings.test.ts` |
| Wording list | Labels become `immigration`, a demographic category name or `not_sensitive`; every label cleared (all are empty today, since none was committed) |
| Walkthrough script | W6 becomes: save the four immigration facts (and check they are asked as four separate questions), then set or skip demographic categories; W7's summary names the facts as "saved" without values. No other step changes (the fill steps that use the facts are U3's) |
| Security and privacy | Unchanged rules apply to the facts: separate from the profile, never logged with values (P-U2-11 covers the new tool), never in a rule, export or ranking, deleted by "delete all my data" |
| Fixture forms and pages | Unchanged: the forms' immigration questions keep their wording and options; no form has a sexual orientation, transgender or pronouns question, so no new field is needed |

## Question 1
How should a pronouns question be handled?

A) As its own demographic category `pronouns`: the student may save a fixed answer once (for example "she/her"); a pronouns field is filled only with that answer (a text field takes it as written; a choice field only when it matches exactly one option); with no saved answer it is left blank and flagged, like the other demographic categories

B) As a contact field in the profile (`contact.pronouns`), filled like the name, because many forms ask for it next to the preferred name

C) Never filled: every pronouns field is left blank and flagged for the student

D) Other (please describe after [Answer]: tag below)

Recommendation: A - pronouns reveal gender identity, so they belong with the voluntary demographic answers (kept out of the profile, never inferred, blank when unset). B would put them in the profile, where they could be read from a résumé and filled without the student choosing to; C gives up a fill the student may want.

[Answer]: A. Pronouns are their own demographic category with a fixed answer, blank and flagged when unset. They reveal gender identity, so they should never be read from a résumé and filled without the student choosing to.

## Question 2
How should the four immigration facts be stored?

A) In a new single-row table `immigration_facts` (`status` text 1-200 in the student's own words, `authorized_now`, `sponsorship_now`, `sponsorship_future`, each yes or no, `saved_at`), added by a new U1 migration, with two new tools `set_immigration_facts` (all four facts at once) and `get_immigration_facts`; the old `sponsorship` and `work_authorization` rows in `sensitive_answers` are deleted by the same migration (only synthetic test data has ever been stored)

B) As four rows in `sensitive_answers` under four new categories (`immigration_status`, `authorized_now`, `sponsorship_now`, `sponsorship_future`), set one at a time with `set_sensitive_answer`, with no new table or tools

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the facts are one set with fixed yes-or-no types, saved together, which a typed table checks; in B a yes-or-no fact would be free text, the four could be half saved, and `get_profile`-style reads would mix them with the demographic answers that are filled without approval.

[Answer]: A. A new typed table with set_immigration_facts and get_immigration_facts, saved all four at once. The facts belong together, and yes or no should be checked as yes or no, not free text.

## Question 3
When does the student approve the proposed immigration answers on a page? (Conflict C2, FR-2.4)

A) Before the page's fill batch: Claude lists every immigration field on the page with its question, the proposed option and the fact it used; the student approves or changes each one; then the one batch fills the page with the approved values and reads every value back. FR-2.4 gains "after the student approves any immigration answers on the page"

B) After the batch: the batch fills everything else and leaves immigration fields blank; Claude then shows the proposals, and the approved ones are typed and read back in a second short pass

C) Field by field during the batch: the batch stops at each immigration field for approval

D) Other (please describe after [Answer]: tag below)

Recommendation: A - one approval for the page before anything is typed keeps FR-2.4's single batch and read-back, and the student sees all immigration answers together. B types into the page twice; C breaks the batch and the 5-minute timing in NFR-1.1 (which excludes the student's review time, and should also exclude this approval time).

[Answer]: A. Approve before the page's fill batch. The student sees every immigration answer on the page together before anything is typed, and the single batch with read-back stays as designed.

## Question 4
What does Claude propose for a free-text immigration field, such as "If you answered 'Yes' to needing sponsorship, please explain" or "What is the source of your right to work"?

A) The student's saved status, exactly as they wrote it; the student approves it, edits it, or leaves the field blank. Claude never composes immigration text itself

B) Nothing: a free-text immigration field is always left blank and flagged

C) A sentence Claude writes from the four facts, which the student approves or edits

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the status in the student's own words is the answer these fields ask for, and the student still approves it; B loses that; C has Claude drafting immigration text, which the request keeps out.

[Answer]: A. Propose the student's status exactly as they wrote it, and never let Claude compose immigration text. On a sponsorship explanation field, my own words are the only safe answer.

## Question 5
How should FR-3.4 and the matching story criteria change? (Conflict C1)

A) FR-3.4 becomes: "Demographic answers are never drafted or inferred. An immigration answer is only proposed by Claude from the student's saved immigration facts and typed only after the student approves or changes it. No sensitive answer or immigration fact is learned into a rule, used in ranking, exported or logged with its value." US-3.2's third criterion and US-2.2's last criterion change to match

B) Other (please describe after [Answer]: tag below)

Recommendation: A - it keeps every other protection of FR-3.4 and names the one new thing Claude may do, under the student's approval.

[Answer]: A. Change FR-3.4, US-3.2 and US-2.2 as proposed, with change-log entries. The reason to record: the real wordings showed that immigration questions mix work authorization and sponsorship, so a classify-and-fill design fails on them; the student's approval of every proposal replaces the old "never inferred" protection for this family only.

## Question 6
How are immigration questions recognized, and what if a question also mentions a demographic category?

A) A fixed immigration phrase list recognizes the whole family (visa, sponsorship, sponsor, work authorization, authorized to work, right to work, work permit, immigration, citizen, citizenship); one match is enough, with no sub-category. A question that matches the immigration list and a demographic list, or two demographic lists, is `ambiguous`: blank and flagged. A field Claude marks as sensitive that no list matches stays `sensitive_unknown`: blank and flagged (as now)

B) As A, but a question Claude marks as immigration without a list match also gets a proposal

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the family needs no fine split, so a list is reliable here; your labels then check it against the real wordings. B lets Claude's judgment alone start a proposal.

[Answer]: A. One immigration phrase list for the whole family, ambiguous when it also matches a demographic list. My labels will check it against the real wordings.

## Question 7
How do approved immigration answers appear in the plan, the review list and the run log? (Conflict C3)

A) U1's planned actions gain `immigration` (the field's ref, no value), and `DecidedBy` gains `student`; the review list (FR-7.1, US-7.1) gets the group "approved by you", listing each field's label and its approved value on screen only; the run log records only counts (`immigration_proposed`, `immigration_changed_by_student`), never a value or a fact

B) As A, but approved answers are listed under "decided by Claude" with a note, with no new group or `DecidedBy` value

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the student made the decision, so the review list and the scorer should say so; B would mix the student's decisions with Claude's.

[Answer]: A. Add "immigration" to the planned actions and "student" to DecidedBy, with a review-list group "approved by you". The student made the decision, so the record should say so.

## Question 8
How should U6's answer key and scorer handle the immigration fields? (Conflict C4; would be U6 change request 5)

A) `applicant.json` replaces `sensitive.sponsorship` and `sensitive.work_authorization` with four synthetic immigration facts (applicant `b`: F-1 status, authorized now yes, sponsorship now no, sponsorship in the future yes; `a`: U.S. citizen, `c`: U.S. permanent resident, both yes, no, no; this matches each applicant's description and today's expected values); the 16 decisions change from `sensitive` to `student`, with the expected option derived from the facts by `demo/key.ts` (a work-authorization question from "authorized now"; a question about sponsorship "now or in the future" from either sponsorship fact); expected values stay as they are; SC1 scores them like other decisions (the run plays the student who approves the proposal); the manual checklist gains "every immigration field was shown for approval before it was typed"

B) As A, but the 16 decisions are left out of SC1's accuracy and checked only by the manual checklist item

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the expected answers do not change, so SC1 stays comparable with earlier runs, and the checklist item checks the new approval step that SC1 cannot see.

[Answer]: A. U6 change request 5 as proposed. The expected values don't change, so SC1 stays comparable, and the checklist item covers the approval step SC1 can't see.
