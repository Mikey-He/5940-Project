# U2 Profile, Preferences and Answers - Functional Design Plan

**Unit**: U2 Profile, Preferences and Answers (step 3 of the build order; owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u2-profile-preferences-and-answers`, created 2026-12-16 from `u6-fixtures-tests-and-demo` at `6c210d2` (U1 and U6 are not merged yet; merge order U1, U6, U2, each with a merge commit)
**Stage**: CONSTRUCTION - Functional Design
**Approval**: Mikey He answers the questions and approves this stage gate (his message of 2026-12-16: "I am answering U2 myself"); Eesha Kamran reviews the finished stage afterwards on GitHub.
**Inputs**: `unit-of-work.md` (U2 and its open items), `unit-of-work-story-map.md`, `components.md` and `component-methods.md` (C1, C6, C7, C8, C9, C21), `requirements.md` (FR-1, FR-3, FR-4, FR-8, FR-10, NFR-2), `stories.md` (US-1.1 to 1.5, 3.1, 3.2, 4.1, 4.3, 8.1, 9.1), U1 design and code (`domain-entities.md` sections 3.2, 3.4, 5 and 6; `src/core/schema.ts`; `src/core/labels.ts`; `delete_my_data` in `src/tools/registry.ts`), U6 fixtures (`fixtures/applicants/*/applicant.json`, `fixtures/forms/`, `fixtures/answer-key.json`, BR-DOC-8, BR-FORM-5)
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Unit Context (Step 1 analysis)

- **Stories**: U2 is primary for US-1.1 to US-1.5, US-3.1, US-3.2, US-4.1, US-4.3, US-8.1 and US-9.1 (11 stories). It supports US-2.1 to US-2.3 and US-4.2 (U3), US-11.5, US-12.2 and US-12.3 (U5).
- **Components**: C1 Set-Up-Profile Skill, C6 Profile Service, C7 Document Registry, C8 Answer Service, C9 Sensitive Answer Guard, C21 Questionnaire Service.
- **Tools**: `register_document`, `get_document`, `save_profile_records`, `confirm_profile_section`, `get_profile`, `set_sensitive_answer`, `save_questionnaire`, `get_questionnaire`, `find_answers`, `check_answer`, `save_answer`. Their input shapes and the tables are fixed by U1 (`domain-entities.md` sections 3.5 and 5); U2 decides what they do. `delete_my_data` and `deleteAll` are already built in U1; U2 adds the skill's confirmation conversation (US-8.1).
- **Already decided elsewhere**: Claude reads the résumé PDF itself and sends the records with `save_profile_records`; the server never parses a PDF (U6-TEST-4 checks that Claude reads every fixture value). The fixture applicants (U6) use the contact keys `first_name`, `last_name`, `email`, `phone`, `street`, `city`, `state`, `postal_code`, `website`, and month dates `YYYY-MM`.
- **Consumers**: U3 fills forms from `get_profile` (confirmed records only) and the sensitive guard, and drafts with `find_answers` and `check_answer`; U5 ranks with `get_questionnaire`; U6 scores SC1, SC3, SC5 and SC7 on what U2 stores.

### Gaps found (each one is a question below)

- The open item from U1 and U6: whether "Full name" gets a label table entry (Q1).
- The résumé shows city and state only; the street and postal code are in the cover letter (U6 BR-DOC-8), and extraction is PDF only while a cover letter may be DOCX (Q2).
- How "duplicate" is decided for FR-1.7, and what a re-run does to a record the student already corrected (Q3, Q4).
- A record the extraction got wrong cannot be removed: U1's `confirm_profile_section` only edits (Q5, Q6).
- How repeated education and experience records are numbered for `education[0].school` and similar keys, and how a current job's end date is stored (Q7, Q8).
- Which files are accepted, how they are recognized, and what "confirm" means when a registered file changed (Q9, Q10, Q11).
- What "exact question match" means for a sensitive question when every form words it differently, and how a saved answer meets the form's options (Q12, Q13).
- How `find_answers` matches a question and a company, how old is "one application season", and how words are counted (Q14 to Q17).
- What saving the same answer twice does, what editing the questionnaire does to values the student does not resend, and how the delete confirmation is worded (Q18 to Q20).

## Plan

- [x] Step 1 - Analyze unit context (done above, 2026-12-16)
- [x] Step 2 - Mikey He answers the questions below; answers checked for gaps and contradictions; clarification questions if needed
  - 2026-12-16: all 20 answered by Mikey He (Q10 and Q12 with additions: Windows paths in the skill; work authorization and sponsorship always separate categories); no contradictions. Three open points asked in `u2-profile-preferences-and-answers-functional-design-clarification-questions.md`: label entries for the other contact keys, a question naming both work authorization and sponsorship, and the FR-3.3 and US-3.2 wording (the impact check Mikey He asked for). Q1's U6 change request (the answer key's "Full name" field) is raised with the design, once Clarification Question 1 decides its full scope.
  - 2026-12-16: CQ1 A, CQ2 A and CQ3 A answered by Mikey He.
- [x] Step 3 - `domain-entities.md`: profile record and its deduplication key, flattened profile keys, registered document and its checks, saved answer and scope, sensitive answer and category patterns, questionnaire with defaults; any U1 contract change the answers need (recorded in the U1 changes table of `aidlc-state.md`)
- [x] Step 4 - `business-rules.md`: extraction intake and validation, deduplication and re-run, section confirmation and edits, confirmed-only use, document format, size, path and hash rules, sensitive classification and exact match, answer scope, word limit and age, questionnaire validation and defaults, delete confirmation, privacy rules (nothing personal in logs or errors)
- [x] Step 5 - `business-logic-model.md`: the set-up-profile skill conversation step by step (résumé, extraction, section review, cover letter, questionnaire, sensitive answers, delete), each tool's logic, the file-changed and file-missing flows, testable properties (PBT-02, PBT-03)
- [x] Step 6 - `frontend-components.md`: not applicable (U2 has no page or UI component; the skill is a conversation in Claude Code); recorded as N/A in the completion message
- [x] Step 7 - Requirements and stories impact check (working agreement 1); extension compliance summary; completion message; Mikey He's approval recorded in `audit.md` with his name
  - 2026-12-16: `domain-entities.md`, `business-rules.md` and `business-logic-model.md` written in `construction/u2-profile-preferences-and-answers/functional-design/`; `frontend-components.md` N/A (no UI). Impact check: FR-3.3 (requirements version 2.5) and US-3.2's first criterion reworded as approved in CQ3; no other change to `requirements.md` or `stories.md`. U6 change request 4 recorded in U6 `business-rules.md` BR-FORM-5, `domain-entities.md` and `business-logic-model.md` section 7; U1 contract changes recorded in U1 `domain-entities.md` (3.5, 6.2), `component-methods.md` C6 and the U1 changes table in `aidlc-state.md`; `unit-of-work.md` open item resolved. Compliance summary in `business-rules.md` section 10. Waiting for Mikey He's approval.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
Should "Full name" get a label table entry? (Open item from U1 checkpoint 2 and U6 BR-FORM-5. Fixture form 1 asks for "Full name"; the answer key currently expects first name, a space, last name, decided by Claude.)

A) Yes: the flattened profile gets a derived key `contact.full_name` (first name, a space, last name; never stored separately), and the label table gets `full name` for it; bare `name` stays out because it is too generic ("Company name", "School name"). U6's answer key changes that field from `decidedBy: claude` to the table through a change request.

B) No: the table stays as it is, and Claude fills "Full name" from the first and last name under FR-2.3, marked "decided by Claude", as the answer key already expects

C) The student's full name is its own extracted field (`contact.full_name`, as written on the résumé), confirmed with the contact section, with the table entry from A

D) Other (please describe after [Answer]: tag below)

Recommendation: A - "Full name" is on almost every real form; a derived key fills it from confirmed facts without a Claude decision, and keeping it derived means it can never disagree with the first and last name.

[Answer]: A. Almost every real form asks for a full name. Deriving it from the confirmed first and last name means it can never disagree with them, and it no longer needs a Claude decision. Please raise the U6 change request for the answer key.

## Question 2
Where do the contact values that a résumé usually leaves out come from? (A student résumé shows city and state only; the fixture applicants' street and postal code are only in the cover letter, U6 BR-DOC-8. Extraction accepts PDF only, FR-1.2, and a cover letter may be DOCX.)

A) The skill asks the student for any missing contact value (street, postal code) while the contact section is reviewed, and adds what they type to the record before it is confirmed

B) Claude also reads the registered cover letter when it is a PDF and proposes the sender block's street and postal code as unconfirmed contact values; if the cover letter is DOCX or has none, the skill asks as in A

C) They stay absent: a form field asking for them is left blank and flagged

D) Other (please describe after [Answer]: tag below)

Recommendation: A - one simple rule that works for every file type; the student confirms the contact section anyway, so typing two more values there costs one question.

[Answer]: A. Real student résumés show city and state only, so asking for street and postal code during the contact review is normal and works for any file type.

## Question 3
What makes two extracted records "the same" (the `dedupe_key` that FR-1.7 relies on)?

A) Contact: one record per install (the key is just `contact`). Education: normalized school, degree and start date. Experience: normalized company, title and start date. "Normalized" means lowercase, accents removed, punctuation and repeated spaces collapsed.

B) A hash of all the record's normalized fields, so any changed value makes a new record

C) Education: normalized school and degree only; experience: normalized company and title only (no dates)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the start date tells apart two jobs with the same title at the same company, while a corrected major or end date does not make a new record.

[Answer]: A. The start date separates two jobs with the same title at the same company, and correcting a major or an end date shouldn't create a duplicate.

## Question 4
On a re-run, an extracted record has the same key as a stored one but some values differ (for example the student corrected the major, US-1.2, or the new résumé has a new end date). What happens?

A) The stored record is not changed. `save_profile_records` reports it as "differs from your résumé" with the field names (never the values in logs), and the skill shows both versions so the student can keep theirs or take the résumé's through an edit

B) The stored record is replaced with the extracted values and becomes unconfirmed again

C) The extracted record is stored as a second, unconfirmed record next to the confirmed one

D) Other (please describe after [Answer]: tag below)

Recommendation: A - re-running setup never undoes a correction the student made, which is what US-1.3 ("nothing changes") needs, and the student still sees what the new résumé says.

[Answer]: A. Re-running setup must never undo a correction the student made. Showing both versions still lets them take the new résumé's value.

## Question 5
How does the student get rid of a record the extraction got wrong (for example a club role read as a job)? U1's `confirm_profile_section` has only `section` and `edits`, and confirming a section confirms every record in it.

A) Add an optional `remove` list of `rec_` IDs to `confirm_profile_section` (a U1 contract change, recorded in the U1 changes table); removed records are deleted before the rest of the section is confirmed

B) No removal: the student edits the wrong record into a correct one or leaves the section unconfirmed

C) A new tool `remove_profile_record` (a U1 contract change: one more tool in the list and its stub)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - removing and confirming happen in the same review step, so one optional field is enough and the tool count stays the same.

[Answer]: A. Removing a wrong record happens in the same review step as confirming, so one optional field is enough.

## Question 6
When the student edits a record, what does an edit's `fields` mean?

A) The record's whole new set of fields: keys left out are removed (so a wrongly extracted key can be deleted); the skill always sends the complete record

B) Only the keys given change; other keys stay (a key cannot be removed)

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it is the only way to remove a wrong key, and the skill has the full record in front of it anyway.

[Answer]: A. It's the only way to delete a wrongly extracted key, and the skill always has the full record in front of it.

## Question 7
In what order are repeated records numbered in the flattened profile (`education[0].school`, `education[1].school`, and the same for experience)?

A) In résumé order: the order Claude extracted them, which for a student résumé is most recent first; only confirmed records are numbered, so the numbers have no gaps

B) Sorted by date, most recent first (graduation date, or start date when there is none)

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it is what the student sees on their own résumé and what U6's answer key already assumes; sorting would need a rule for missing dates (applicant `b`'s exchange semester has no graduation date).

[Answer]: A. Résumé order is what the student sees, and it matches what the U6 answer key already assumes.

## Question 8
How are profile dates and a current job stored?

A) Months as `YYYY-MM` (as U6's fixtures assume); a job the student still holds has no `end_date` key, and U3 decides how a form's "current" checkbox or "Present" is filled

B) Months as `YYYY-MM`; a current job stores `end_date` as the word `present`

C) Dates as written on the résumé ("May 2027"), not normalized

D) Other (please describe after [Answer]: tag below)

Recommendation: A - one date format that U3 can turn into any control (three boxes, month picker, text), and no special word that a form could receive literally.

[Answer]: A. One date format that U3 can turn into any date control, and no special word like "present" that could end up typed into a form.

## Question 9
Which files are accepted, and how is the type checked? (FR-1.2: extraction is PDF only; uploads are PDF or DOCX up to 10 MB.)

A) Résumé: PDF only (it is extracted). Cover letter: PDF or DOCX. The type is checked by the extension and the file's first bytes (`%PDF-` for PDF; the ZIP signature for DOCX); size at most 10 MB; an empty file is refused

B) The same, but by extension only

C) Résumé and cover letter both PDF or DOCX; only extraction refuses a DOCX résumé

D) Other (please describe after [Answer]: tag below)

Recommendation: A - a renamed `.txt` or image is refused with a plain message (US-1.1), and checking the first bytes needs no library.

[Answer]: A. A renamed text file or image gets a clear refusal, and checking the first bytes needs no library.

## Question 10
What paths does `register_document` accept?

A) Absolute paths only. The skill turns what the student typed or dragged (quotes, escaped spaces, `~`) into an absolute path before calling; the server refuses a relative path with `INVALID_INPUT`, refuses a folder, and stores the path as given (no resolving of links)

B) The server also accepts relative paths and resolves them against its working folder

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the server's working folder is not the student's, so a relative path could silently point at the wrong file.

[Answer]: A. Please make sure the skill handles Windows paths too: on Windows, dragging a file into the terminal gives a quoted path with backslashes, and many students' files sit under OneDrive folders with spaces in the name.

## Question 11
When `get_document` finds that a registered file changed (US-9.1: "Claude asks her to confirm or register the file again"), what does "confirm" do?

A) Confirming is registering the same path again: `register_document` stores the new size and hash. No separate "accept" tool. A moved file is registered at its new path the same way

B) A new tool or flag accepts the new hash without the other register checks

C) Other (please describe after [Answer]: tag below)

Recommendation: A - one path through the same checks (type, size), and no new tool.

[Answer]: A. One path through the same checks, and no extra tool.

## Question 12
What does "exact question match" (FR-3.3) mean for a sensitive question? Every employer words it differently: the fixture forms alone ask about sponsorship as "Will you now or in the future require visa sponsorship?" and "...require sponsorship for employment visa status?".

A) The field's category is found with a fixed list of phrases per category (for example "sponsorship", "visa sponsorship", "authorized to work", "veteran", "disability", "gender", "race", "ethnicity", "hispanic or latino"), matched on whole normalized words; Claude may mark a field sensitive but never un-mark one (C9). The student's one fixed answer for that category is then used. This reads FR-3.3's "exact question match" as "exact category match"; the impact check will report whether FR-3.3's wording should be clarified

B) The field's normalized question text must equal the question the student saved with `set_sensitive_answer`; any other wording is left blank and flagged (most forms would need the student to answer again)

C) As A, but the student also confirms each new wording once, and the plugin remembers that wording

D) Other (please describe after [Answer]: tag below)

Recommendation: A - B would leave nearly every sensitive question blank on a new employer's form, and C adds a learned memory of wordings, close to the learning FR-3.4 keeps away from sensitive fields; A keeps the decision fixed, and the next question keeps the answer exact.

[Answer]: A, with one change: work authorization and sponsorship must be separate categories, never one. They are different questions and can have opposite answers. An F-1 student on OPT is authorized to work now but will need sponsorship later, so filling both from one answer would put a wrong answer on a real application. The impact check should also say whether FR-3.3 needs clarifying.

## Question 13
How must the saved sensitive answer meet the field's options? (Fixture options include "Yes", "No", "Decline to answer", "Yes, I have a disability" and "No, I do not have a disability".)

A) An option is chosen only if its normalized text equals the saved answer, or starts with the saved answer as whole words followed by a comma ("Yes" chooses "Yes, I have a disability"); exactly one option must match, otherwise the field is blank and flagged. Nothing fuzzy, and never "I prefer not to answer" unless that is the saved answer

B) Only normalized equality

C) Claude chooses the option it thinks means the saved answer

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it covers the common "Yes, ..." and "No, ..." wording without letting Claude interpret a sensitive answer (FR-3.4).

[Answer]: A. It covers the common "Yes, ..." and "No, ..." options without letting Claude interpret a sensitive answer.

## Question 14
How does `find_answers` decide that a saved answer fits the question asked (FR-4.1)?

A) It keeps answers in scope (Q15) and within the word limit, scores each by how many content words its saved question shares with the asked one (stop words such as "the", "you", "about" removed), drops those sharing none, and returns at most 5, best first with the scope order of US-4.1; Claude then suggests only those that answer the same question, and the student approves before anything is typed (FR-4.4)

B) Only answers whose normalized saved question equals the asked question

C) All answers in scope and within the word limit; Claude decides which fit

D) Other (please describe after [Answer]: tag below)

Recommendation: A - deterministic and testable (PBT), it finds "How did you hear about us?" for "How did you hear about this position?", and the student's approval covers a weak match.

[Answer]: A. It's deterministic and testable, and the student approves before anything is typed, which covers a weak match.

## Question 15
How is scope matched and ordered (US-4.1)?

A) Application scope matches the same `app_` ID; company scope matches when the normalized company names are equal after dropping common suffixes (Inc, LLC, Ltd, Corp, Co); general always matches. Order: application, then company, then general

B) The same order, but company names must be equal ignoring case only

C) Other (please describe after [Answer]: tag below)

Recommendation: A - "Acme" and "Acme, Inc." are the same employer to a student, while unrelated companies never match.

[Answer]: A. "Acme" and "Acme, Inc." are the same employer to a student, and unrelated companies never match.

## Question 16
How old is "older than one application season" (FR-4.2; requirements Q5 B says about six months)?

A) Saved more than 6 calendar months before now (by the date saved, in UTC)

B) Saved more than 180 days before now

C) Saved in an earlier recruiting season, with fixed seasons (August to January, February to July)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it matches "about six months" as students say it and is simple to test at month ends.

[Answer]: A. Six calendar months is how students think about a season, and it's simple to test.

## Question 17
How are words counted (C8 `countWords`, the word limit, and SC5)?

A) One shared function: a word is a run of characters without white space (the rule U6's scorer already uses, `wordCount` in `demo/score/normalize.ts`); it moves to `src/core/` and the scorer imports it, so the plugin and the scorer can never disagree

B) Only runs containing a letter or digit count (a lone dash or bullet is not a word); the scorer is changed to match

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it is how most online forms count, and one function used by both sides makes SC5 measure exactly what the plugin checked.

[Answer]: A. One shared function means the plugin and the scorer can never disagree on a word count.

## Question 18
What does `save_answer` do when the same answer is saved again?

A) If the same normalized question, scope and text already exist, the stored answer's date is refreshed and no second row is made; any difference makes a new answer

B) Always a new row

C) Same question and scope replaces the old text (one answer per question and scope)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - reusing an answer does not pile up copies, and the student can still keep two different answers to one question.

[Answer]: A. Reusing an answer shouldn't pile up copies, and two different answers to the same question can still both be kept.

## Question 19
When the student edits the questionnaire later (US-1.5: "she edits her minimum pay"), what happens to values not sent again? And in what form are weights given?

A) `save_questionnaire` always receives the whole questionnaire (the skill reads it with `get_questionnaire` first and changes only what the student changed); omitted `weights` or `noResponseDays` keep their stored values, or the defaults when there is none. Weights are fractions that must add up to 1 (within 0.001); the skill turns the student's percentages into fractions

B) As A, but omitted `weights` or `noResponseDays` reset to the defaults

C) Weights are whole percentages adding up to 100 (a U1 contract change)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - changing the minimum pay never resets weights the student chose, and the U1 contract stays as it is.

[Answer]: A. Changing the minimum pay must never reset weights the student chose, and the U1 contract stays the same.

## Question 20
How does the skill confirm "delete all my data" (US-8.1) before calling `delete_my_data` with `confirm: true`?

A) The skill lists what will be deleted (and that the résumé and cover letter files on disk stay), then asks the student to type the word `delete`; any other reply cancels and nothing is deleted

B) A yes or no question; "yes" deletes

C) Other (please describe after [Answer]: tag below)

Recommendation: A - deleting cannot be undone, and typing a word makes an accidental "yes" to another question impossible.

[Answer]: A. Deleting can't be undone, so typing a word prevents an accidental "yes" meant for another question.
