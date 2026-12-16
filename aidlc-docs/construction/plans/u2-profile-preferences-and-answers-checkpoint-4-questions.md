# U2 Code Generation - Checkpoint 4 Questions (Windows Walkthrough Findings 2, 5 and 7)

Source: Mikey He's Windows walkthrough results, 2026-12-16 (`audit.md`, "U2 Code Generation - Windows Walkthrough Results, WAL Privacy Bug and Findings"). Findings 1, 3, 4 and 6 and the WAL privacy fix are made without questions, as Mikey He asked. These three change a fixture, the profile model or a tool contract, so nothing changes until they are answered.

Please answer each question by putting the letter after `[Answer]:`. Choose the last option to describe something else.

## Question 1
Applicant `b`'s résumé shows only "Jan 2023" for the Kestrel Bay University exchange semester. On a real résumé a single month is ambiguous (start or end?); in the walkthrough Claude asked, and the skill now always asks (finding 1). What should change in the fixtures? (Finding 2)

Facts: `applicant.json` has `start_date` 2023-01 and no `graduation_date`. The missing graduation date is deliberate: it is the one `unknown` decision of BR-KEY-3 (form 2 and form 3, `education[2].graduation_date`). The answer key expects `start_date` 2023-01 on forms 2 and 3. The résumé text comes from `demo/resumes.ts` (`educationDates`), which prints only the start month when an entry has no graduation date; only `b`'s exchange semester has none.

A) Change the résumé text, not the answer key: an education entry without a graduation date is printed as "Started Jan 2023" (a change to `educationDates`, U6 BR-DOC-5); `b`'s résumé PDF is regenerated, and the answer key and `applicant.json` stay as they are

B) Change the answer key, not the résumé: `education[2].start_date` becomes `unknown` too (Claude cannot tell start from end), so the student's answer during setup is not what SC1 checks

C) Change both: add an end month to the exchange semester (for example "Jan 2023 - Jun 2023" on the résumé) and a new profile key for it, so the form's graduation date stays `unknown` and the dates are unambiguous

D) Change nothing in the fixtures: the skill's new rule (ask when a single date is unclear) covers it, and the walkthrough script says what the tester answers

E) Other (please describe after [Answer]: tag below)

Recommendation: A - the fixture should test what it is meant to test (a missing graduation date), not an ambiguity a careful reader cannot resolve; one word on the résumé removes it, and the answer key, SC1 and the deliberate `unknown` stay unchanged.

[Answer]: A. Change the résumé text to "Started Jan 2023", not the answer key. The fixture is meant to test a missing graduation date, not an ambiguity that even a careful human can't resolve. One word fixes it, and the deliberate unknown decision stays. (Mikey He, 2026-12-16)

## Question 2
Every fixture résumé shows a GPA (`b` has two of three entries with one), and many real forms ask for it, but the profile stores no GPA, so a GPA field is never filled. What should happen? (Finding 5)

Facts: education records have the keys `school`, `degree`, `major`, `minor`, `start_date`, `graduation_date` (U1 `ProfileFields`, U2 BR-PRO); U1's label table has no GPA entry; the fixture forms ask for no GPA, so SC1 does not change unless a GPA field is added.

A) Store it: education records gain an optional `gpa` key (the text as the résumé shows it, for example "3.86", 1 to 20 characters), extracted like the other keys and confirmed in the section review; U1's label table gains `education.gpa` with the labels "gpa", "grade point average" and "cumulative gpa" (a U1 contract change in the U1 changes table); form 2 gains a GPA field in its education entries, so SC1 checks it (U6 change request 6: catalog, page, answer key regenerated)

B) As A, but without the new fixture field: GPA is stored and filled, and SC1 does not check it

C) Do not store it: a GPA field is left blank and flagged for the student to type, and the README says GPA is not stored

D) Other (please describe after [Answer]: tag below)

Recommendation: A - GPA is a common question and already on every résumé, so storing it saves the student typing it each time, and a fixture field makes SC1 test the new key instead of trusting it; the scale ("/4.0") stays as the résumé writes it, so nothing is converted or guessed.

[Answer]: A. Store GPA as an optional education key, add the GPA labels to the label table, and add a GPA field to form 2 so SC1 actually checks it (U6 change request 6). Almost every real application I've filled asks for GPA, and keeping it exactly as the résumé writes it means nothing is converted or guessed. (Mikey He, 2026-12-16)

## Question 3
On first setup, `get_questionnaire` returns `QUESTIONNAIRE_MISSING`, which Claude Code shows as a red "failed" call, although nothing is wrong. What should `get_questionnaire` return when no questionnaire is saved? (Finding 7)

Facts: BR-QST-4 says `get_questionnaire` returns `QUESTIONNAIRE_MISSING` when none is saved; the set-up skill expects it (step 6). U5's ranking skill also calls `get_questionnaire` first and asks the student to complete the questionnaire if it is missing (application design `services.md`, ranking flow step 1); U5's `score_job` returns `QUESTIONNAIRE_MISSING` itself (`component-methods.md`). The tool layer marks every `ok: false` result as an error.

A) Return `{ ok: true, data: { questionnaire: null } }` when none is saved; `QUESTIONNAIRE_MISSING` stays in the error codes for U5's `score_job`; BR-QST-4, the tool description, `component-methods.md`, `services.md` (U5's skill checks for `null`), the set-up skill's step 6 and the tests change (a U2 contract change; U5 is not built yet)

B) Keep `QUESTIONNAIRE_MISSING`, and have the skill tell the student before calling that a "failed" call is expected on first setup

C) Keep it as it is (non-blocking; the student is not told)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - a red failure on every first setup teaches students to ignore failures; "nothing saved yet" is a normal answer, and only a tool that cannot work without preferences should fail.

[Answer]: A. Return questionnaire null when none is saved, and keep QUESTIONNAIRE_MISSING only for score_job. A red "failed" on every first setup teaches students to ignore failures, which is the opposite of what we want. (Mikey He, 2026-12-16)
