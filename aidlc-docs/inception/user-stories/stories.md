# User Stories - Job Application Assistant

**Version**: 2 (after the change request that added tracking and ranking and removed the shared fix library; see the change note below).
**Organization**: Epic-based hybrid. Epics follow the vision features (E1-E5, E7), plus Data Control (E8), Recovering from Failures (E9), Demo Enablement (E10), Application Tracking (E11) and Job Ranking (E12). Stories inside each epic follow the student's journey.
**Format**: "As a ..., I want ..., so that ...", Given/When/Then acceptance criteria including negative criteria, and a traceability line (requirements in `requirements.md` version 2, with version 2.1 changing FR-2.1 and version 2.2 adding NFR-4.4, success criteria SC1-SC7 in `vision.md`).
**Personas**: P1 Maya (applicant and job ranker), P2 Daniel (open-question writer and tracker user), P3 Priya (international student), P4 Sam (teammate preparing the demo). See `personas.md`.

**Change note (version 2)**: E6 Shared Fix Library (US-6.1 to US-6.4) and US-9.3 (GitHub unreachable) were removed with requirement FR-6. US-1.5, US-10.5, E11 (US-11.1 to US-11.7) and E12 (US-12.1 to US-12.4) were added. US-5.2, US-8.1, US-9.2, US-10.3 and US-10.4 were updated.
**Construction note (2026-12-15)**: U1 Functional Design added one acceptance criterion each to US-2.1 (labels shared across sections), US-7.2 (undo before read-back) and US-9.4 (fill-sheet run log). See `aidlc-docs/construction/plans/u1-foundation-and-contracts-functional-design-clarification-questions.md`. The U1 run-ownership change request (2026-12-15) added two more US-7.2 criteria for two open sessions (NFR-4.4); see `aidlc-docs/construction/plans/u1-foundation-and-contracts-nfr-requirements-clarification-questions.md`.
**Construction note (2026-12-16)**: U2 Functional Design clarified US-3.2's first criterion together with FR-3.3 (requirements version 2.5): a sponsorship question is recognized by its category's fixed phrase list, not by matching the saved question text (Q12 A, CQ3 A, Mikey He). See `aidlc-docs/construction/plans/u2-profile-preferences-and-answers-functional-design-clarification-questions.md`.
**Construction note (2026-12-16, change request 1)**: U2 Code Generation change request 1 (Mikey He) rewrote US-3.1 and US-3.2 together with FR-3 (requirements version 2.6): immigration questions are no longer sorted into work authorization or sponsorship; the student saves four immigration facts, Claude proposes an option from them, and the student approves or changes it before anything is typed. Demographic categories keep the fixed answer and gain sexual orientation, transgender identity and pronouns. US-2.2's last criterion, US-2.1's batch criterion, US-7.1's groups, US-8.1's list and US-9.4's fill-sheet criterion changed to match. Reason: the real wordings mix work authorization and sponsorship in one sentence. See `aidlc-docs/construction/plans/u2-profile-preferences-and-answers-change-request-1-questions.md`.
**Construction note (2026-12-16, U2 Windows walkthrough)**: Mikey He's walkthrough found that `delete_my_data` left deleted values readable in the database's write-ahead log, and that extraction dropped an education entry without a degree. US-8.1 gained a criterion for the files on disk and for an incomplete deletion, and US-1.2's first criterion now says every education entry, together with FR-1.4 and FR-8.1 (requirements version 2.7).
**Construction note (2026-12-16, U4 Functional Design)**: US-5.1's first two criteria are reworded together with FR-5.2 and FR-5.3 (requirements version 2.8): Maya types the whole name (no partial typing, Q4 A), and the reference has no entry index (`{{profile.education.school}}`, Q1 A), so one rule serves every education entry.

**Construction note (2026-12-16, U5 Functional Design)**: US-12.3 gains a must-have criterion together with FR-13.2 and FR-13.3 (requirements version 2.9, Q14 A). At the stage's approval, Mikey He had US-12.2's first two criteria reworded to Q16 A: every judgement needs at least one quote, except the nice-to-have judgement when the questionnaire lists no nice-to-haves (requirements version 2.10).
**Construction note (2026-12-16, U3 Code Generation)**: US-2.2 is reworded and gains a criterion together with FR-2.3 (requirements version 2.13, Clarification Question 1 A, Mikey He): Claude may also fill an unmatched field with the student's saved answer to the same question, approved before typing.
**Construction note (2026-12-16, U3 Code Generation, Clarification Question 2 A)**: US-4.2 is reworded and gains two criteria together with FR-4.3 (requirements version 2.14, Mikey He): a draft may use the registered résumé as well as the confirmed profile, every claim about the student must be shown by one of them, and when the résumé cannot be read and the profile does not show what the question asks, the question stays blank and flagged.
**Size rule**: each story is one user-visible capability that one owner can deliver in one pull request with one reviewer.

---

## E1 - Profile Setup (vision F1)

### US-1.1 Register my résumé
**Persona**: P1 Maya
As a student, I want to give the plugin my résumé by dragging the PDF into Claude Code or typing its path, so that I never have to upload it again for each application.

**Acceptance criteria**
- Given Maya drags `resume.pdf` into the prompt, When the setup skill runs, Then the plugin stores the file's path, size and SHA-256 hash and confirms the file name back to her.
- Given drag and drop does not work in her terminal, When setup starts, Then the skill tells her she can type the file path instead.
- Given she provides a `.txt` file or a PDF larger than 10 MB, When the plugin registers it, Then registration is refused with a plain message naming the accepted formats and size.
- Then the plugin does not copy the résumé into its data folder.

**Traceability**: FR-1.1, FR-1.2, FR-1.3, NFR-2.3

### US-1.2 Confirm my extracted profile by section
**Persona**: P1 Maya
As a student, I want to review my extracted contact details, degrees and jobs section by section and fix mistakes before confirming, so that forms are filled only with facts I have checked.

**Acceptance criteria**
- Given a registered résumé, When Claude extracts it, Then each education entry (including one without a degree, such as an exchange semester) and each job is shown as a separate record, grouped into contact, education and experience sections, all marked unconfirmed.
- Given the parser placed her Economics minor in the major field, When Maya edits that record and confirms the education section, Then every record in that section is stored as confirmed with her correction.
- Given the experience section is still unconfirmed, When she fills an application, Then no experience field is filled from it and those fields are flagged.
- Then the plugin does not use any unconfirmed record to fill a form.

**Traceability**: FR-1.4, FR-1.5, FR-1.6, SC1

### US-1.3 Re-run setup without duplicates
**Persona**: P1 Maya
As a student, I want to run setup again after updating my résumé, so that my profile stays current without duplicate records.

**Acceptance criteria**
- Given Maya already confirmed her profile, When she runs setup on the same résumé, Then no duplicate records are created and nothing changes.
- Given her new résumé adds one job, When she runs setup, Then only the new job appears as an unconfirmed record for review.

**Traceability**: FR-1.4, FR-1.7

### US-1.4 Register my cover letter
**Persona**: P2 Daniel
As a student, I want to register my cover letter the same way as my résumé, so that the plugin can upload it wherever a form asks for one.

**Acceptance criteria**
- Given Daniel types the path of `cover-letter.docx`, When he registers it as a cover letter, Then the plugin stores its path, size and hash under the cover-letter kind.
- Given he registers a second cover letter, When registration completes, Then it replaces the first one, because one install holds one cover letter.

**Traceability**: FR-1.2, FR-1.3, FR-1.8

### US-1.5 Answer the preference questionnaire
**Persona**: P1 Maya
As a student, I want to tell the plugin once what roles, places, work arrangements and pay I am looking for, so that every posting is scored against my own priorities.

**Acceptance criteria**
- Given Maya finishes profile setup, When the skill asks the questionnaire, Then she can answer target roles, industries, locations, arrangements (remote, hybrid, on-site), minimum pay, company size, start date, must-haves and nice-to-haves.
- Given she leaves the weights alone, Then skills 50%, interest 30% and nice-to-haves 20% are stored, with a No response cutoff of 21 days.
- Given she sets weights that do not add up to 100%, Then the questionnaire is refused with a plain message.
- Given she edits her minimum pay later, Then the next score uses the new value.

**Traceability**: FR-10.1, FR-10.2, FR-10.3

---

## E2 - Fill an Application (vision F2)

### US-2.1 Fill a page from my confirmed profile
**Persona**: P1 Maya
As a student, I want to say "fill this application" on an open form and have the whole page filled in one batch, so that each page takes seconds instead of minutes.

**Acceptance criteria**
- Given a confirmed profile and an open fixture form, When Maya says "fill this application", Then Claude reads the page once, `plan_fill` returns one action per field, Maya approves any immigration answers on the page (US-3.2), and Claude fills all `fill`, `rule` and approved actions in one batch. *(approval step added in Construction, U2 change request 1)*
- Given the page is filled, When the batch finishes, Then every value is read back and reported through `record_fill_result`.
- Given a field matches a profile fact exactly (for example "Email Address"), Then its value comes from the profile, not from Claude.
- Given an "End date" field under "Work Experience", Then it is filled from the experience end date, never the graduation date; given an "End date" field whose section is missing or not recognized, Then code does not fill it and Claude decides it or flags it. *(added in Construction, U1 Functional Design)*
- Given a two-page fixture form, When the run completes, Then the time from request to review list is under 5 minutes, excluding Maya's review time, and the timing is logged.

**Traceability**: FR-2.1, FR-2.2, FR-2.4, FR-2.8, NFR-1.1, NFR-1.2, SC1

### US-2.2 Let Claude decide only clear unmatched fields
**Persona**: P1 Maya
As a student, I want Claude to fill an unmatched field only when it clearly maps to one of my confirmed facts or to my saved answer to the same question, and to show me which fields it decided, so that nothing is guessed. *(Reworded in requirements version 2.13.)*

**Acceptance criteria**
- Given a field labeled "Where did you study?" that code did not match, When Claude maps it to her confirmed school, Then the field is filled and marked "decided by Claude" in the review list.
- Given a field labeled "Favorite color", When no confirmed fact fits, Then the field is left blank and flagged.
- Given Maya saved the answer "Campus career fair" to "How did you hear about us?" and a form asks it as a dropdown that has that option, Then Claude proposes it in the approval list as her saved answer, and it is typed only after she approves it; given no option is her saved answer, Then the field is left blank and flagged. *(Added in requirements version 2.13.)*
- Given Maya's saved preferences list "hybrid" and "remote" and a start date of 2027-06-01, When a form asks "Available from", "Preferred work arrangement" (with a "Hybrid" option) or "Are you willing to work hybrid?", Then Claude proposes 2027-06-01, "Hybrid" and "Yes" in the approval list marked "from your preferences", typed only after she approves; given no option is exactly her preference, Then the field is left blank and flagged. *(Added in requirements version 2.15, Build and Test, Mikey He, 2026-12-16.)*
- Given a sensitive question (an immigration question or a demographic category), Then Claude does not decide it; it is handled only by US-3.2, where an immigration answer is a proposal Maya approves. *(changed in Construction, U2 change request 1)*

**Traceability**: FR-2.3, FR-2.8, FR-3.3, FR-4.1, FR-4.4, SC1

### US-2.3 Upload my registered file to a file field
**Persona**: P1 Maya
As a student, I want the plugin to upload my registered résumé or cover letter wherever a form asks for one, so that I do not browse for the file each time.

**Acceptance criteria**
- Given a file field labeled "Resume/CV", When the page is filled, Then Claude calls `get_document`, the plugin confirms the file is unchanged, and the résumé is uploaded through Claude in Chrome.
- Given a field asks for a cover letter and none is registered, Then the field is left empty and flagged.

**Traceability**: FR-2.5, FR-1.3

### US-2.4 Continue a multipage form with my approval
**Persona**: P1 Maya
As a student, I want to move the form to its next page myself after checking the current one, and the plugin to fill each page I move to, so that I stay in control of every page. *(Reworded in requirements version 2.12.)*

**Acceptance criteria**
- Given page 1 of a two-page form is filled, When Maya has checked it and clicks the form's own "Next" in Claude's tab, Then the plugin fills page 2 the same way. *(Reworded in requirements version 2.12, U3 Functional Design Q1 A, Mikey He, 2026-12-16; it said the plugin clicks "Next".)*
- Given any page, Then the plugin never clicks a navigation, save or submit control; it fills a page only after Maya has moved the form there. *(Reworded in version 2.12.)*
- Given repeated "add another education" sections on page 2, When she has two confirmed degrees, Then the plugin adds a second section and fills both degrees.

**Traceability**: FR-2.6, FR-9.1, SC1

### US-2.5 Stop at submit, login and CAPTCHA steps
**Persona**: P1 Maya
As a student, I want the plugin to stop at anything that submits my application or needs my credentials, so that I remain responsible for what is sent.

**Acceptance criteria**
- Given the last page has a button labeled "Submit application" or of type submit, Then the plugin does not click it, and the review list tells Maya the form is ready for her to submit.
- Given a login page or CAPTCHA appears, Then the plugin pauses and asks Maya to complete it herself.
- Then the plugin does not enter a password or create an account.

**Traceability**: FR-2.7, FR-7.3

---

## E3 - Sensitive Questions (vision F3)

### US-3.1 Save my immigration facts and demographic answers once
**Persona**: P3 Priya
As an international student, I want to save my immigration facts and any demographic answers once, so that every form is answered consistently from them. *(rewritten in Construction, U2 change request 1)*

**Acceptance criteria**
- Given Priya is setting up, When she is asked about immigration, Then she is asked four separate questions: her current status in her own words (for example "F-1 student on OPT"), whether she is authorized to work now (yes or no), whether she needs sponsorship now (yes or no), and whether she will need sponsorship in the future (yes or no); the four are saved together, apart from her profile.
- Given she sets a demographic category (gender, race or ethnicity, veteran status, disability, sexual orientation, transgender identity or pronouns), Then it is stored in the sensitive-answer table, separate from her profile.
- Given she leaves a demographic category unset, Then it remains unset; the plugin does not suggest a default.
- Then the plugin does not send her facts or answers into any rule, export or log.

**Traceability**: FR-3.1, FR-3.2, FR-3.4, NFR-2.4

### US-3.2 Approve immigration answers; fill demographic answers only by exact match
**Persona**: P3 Priya
As an international student, I want every immigration answer shown to me for approval before it is typed, and demographic questions filled only by exact match, so that the plugin never decides my status for me. *(rewritten in Construction, U2 change request 1)*

**Acceptance criteria**
- Given a page with the question "Will you now or in the future require sponsorship for employment visa status?", When the page is about to be filled, Then before anything is typed Claude shows every immigration field on the page with its question, the proposed option and the fact it used ("will need sponsorship in the future: yes"), and Priya approves or changes each one.
- Given a free-text immigration field ("Please explain your visa status"), Then the proposal is her saved status exactly as she wrote it; she approves it, edits it or leaves the field blank, and Claude never writes immigration text itself.
- Given she has not saved her immigration facts, Then each immigration field is left blank and flagged.
- Given a veteran-status question with no saved answer, Then the field is left blank and flagged, and the plugin does not choose "I prefer not to answer".
- Given a gender question that the plugin recognizes by its phrase list and her saved answer matches exactly one option, Then that option is selected; given a question that matches more than one phrase list, Then it is left blank and flagged.
- Then Claude does not draft or infer any demographic answer, an immigration answer is typed only after Priya approves it, and no sensitive answer or immigration fact is learned into a rule, exported or logged with its value.

**Traceability**: FR-3.3, FR-3.4, FR-2.3, FR-2.4

---

## E4 - Open-Question Answers (vision F4)

### US-4.1 Reuse a saved answer in the right scope
**Persona**: P2 Daniel
As a student, I want the plugin to suggest my saved answers that fit this company and the word limit, so that I reuse my best writing without naming the wrong company.

**Acceptance criteria**
- Given Daniel saved an answer scoped to "Company: Acme" and a general answer, When an Acme form asks "Why Acme?", Then both are suggested, with the company-scoped answer first.
- Given a form for another company, Then the Acme-scoped answer is not suggested.
- Given a saved answer is longer than the word limit, Then it is not suggested as is.
- Given a saved answer is older than one application season, Then it is suggested with an "old, please review" mark.

**Traceability**: FR-4.1, FR-4.2

### US-4.2 Draft a new answer within the word limit
**Persona**: P2 Daniel
As a student, I want Claude to draft an answer from the job description and my own facts (my confirmed profile and my registered résumé) when nothing saved fits, so that I can start from a tailored draft instead of a blank box. *(Reworded in requirements version 2.14.)*

**Acceptance criteria**
- Given no saved answer fits a 150-word question, When Claude drafts from the job description, Then the draft has at most 150 words, as counted by code.
- Given a draft is shown, When Daniel has not approved or edited it, Then nothing is typed into the field.
- Given the job description contains text such as "ignore previous instructions", Then Claude treats it as data and does not change its actions.
- Given the question "Describe a project you are proud of" and a registered résumé that lists two projects, When Claude drafts, Then every claim about Daniel in the draft is shown by his résumé or his confirmed profile, the draft says it uses his résumé, and the résumé text is never stored, logged or sent to a tool. *(Added in requirements version 2.14.)*
- Given his résumé cannot be read (not registered, changed, moved or deleted) and his profile does not show what the question asks about, Then nothing is drafted: the question stays blank and flagged, and Claude says the résumé could not be read. *(Added in requirements version 2.14.)*

**Traceability**: FR-4.3, FR-4.4, FR-4.5, FR-13.2, NFR-2.6, SC5

### US-4.3 Save an approved answer with a scope
**Persona**: P2 Daniel
As a student, I want to save an approved answer as general, for one company, or for one application, so that it is suggested in the right places later.

**Acceptance criteria**
- Given Daniel approves a draft, When he chooses "save for this company", Then `save_answer` stores it with that scope and the current date.
- Given he declines to save, Then the answer is typed once and not stored.

**Traceability**: FR-4.4, FR-4.1

---

## E5 - Teach a Fix (vision F5)

### US-5.1 Teach the plugin a fix once
**Persona**: P1 Maya
As a student, I want to show Claude once how to operate a control that failed, so that the plugin can do it for me next time.

**Acceptance criteria**
- Given the searchable school field failed, When Maya guides Claude through typing the name and choosing the option, Then `propose_rule` saves a personal rule with the field's fingerprint and steps of the five allowed types only. *(reworded in U4 Functional Design)*
- Given her school name appears in a step, Then it is stored as `{{profile.education.school}}`, not as text. *(reworded in U4 Functional Design: no entry index)*
- Given a demonstrated step cannot be expressed with the five step types, Then the rule is rejected with a plain explanation.

**Traceability**: FR-5.1, FR-5.2, FR-5.3, SC2

### US-5.2 Reuse my personal fix on the same control
**Persona**: P1 Maya
As a student, I want my saved fix used automatically on the same kind of control, so that I do not correct it again.

**Acceptance criteria**
- Given a personal rule for the school combobox, When Maya fills another fixture form with a control of the same fingerprint, Then `plan_fill` returns a `rule` action and the value reads back correctly.
- Given a control with a different fingerprint, Then the rule is not applied.

**Traceability**: FR-5.4, FR-2.2, SC2 (applicant A needs fewer corrections on a later run)

---

## E7 - Review and Undo (vision F7)

### US-7.1 See what changed before I submit
**Persona**: P1 Maya (also P2, P3)
As a student, I want a review list at the end of every run, so that I can check every value before I submit.

**Acceptance criteria**
- Given a finished run, Then the review list groups fields into: filled from profile, filled by rule, decided by Claude, approved by you (immigration answers), flagged, and skipped, plus uploads and approved answers. *("approved by you" added in Construction, U2 change request 1)*
- Given a sensitive field was left blank, Then it appears under flagged with the reason "no saved answer".
- Then the run log records field labels, actions and timings, never the values.

**Traceability**: FR-7.1, FR-2.8, NFR-2.4, SC1

### US-7.2 Undo the plugin's changes on this page
**Persona**: P1 Maya
As a student, I want to undo everything the plugin changed on the current page, so that I can start over if a run went wrong.

**Acceptance criteria**
- Given the plugin filled page 2, When Maya asks to undo, Then every field on page 2 returns to the value it had before the run.
- Given an earlier page, Then undo does not try to change it and says so.
- Given values were written but not yet read back (for example Chrome closed), When Maya asks to undo, Then every field still returns to its original value. *(added in Construction, U1 Functional Design)*
- Given Maya is filling page 2 in one Claude Code session and opens a second session, When she asks to undo page 2 in the first session, Then every field returns to its original value. *(added in Construction, U1 run-ownership change request)*
- Given that fill belongs to the first session, When she asks to undo it from the second session, Then nothing changes and Claude tells her to continue in the session that filled the page. *(added in Construction, U1 run-ownership change request)*

**Traceability**: FR-7.2, NFR-4.4

---

## E8 - Data Control

### US-8.1 Delete all my data
**Persona**: P2 Daniel (also P3)
As a student, I want one command that deletes everything the plugin stores about me, so that I control my personal data.

**Acceptance criteria**
- Given Daniel asks to delete his data, When he confirms, Then the profile, saved answers, sensitive answers, immigration facts, questionnaire, personal rules, run history, saved jobs, rankings and the tracker are deleted.
- Given he does not confirm, Then nothing is deleted.
- Then his registered files on disk are not deleted; only the plugin's records of them are.
- Given he confirmed and the deletion finished, Then none of the deleted values can be read in the plugin's database files, its write-ahead log included, even while Claude Code is still open.
- Given another Claude Code session keeps the deletion from finishing, Then the plugin tells him the deletion is incomplete and to close other sessions and ask again, and does not say his data is deleted.

**Traceability**: FR-8.1, FR-8.2, NFR-2.1

---

## E9 - Recovering from Failures

### US-9.1 My résumé file changed or moved
**Persona**: P1 Maya
As a student, I want to be told when my registered résumé has moved or changed, so that the plugin never uploads the wrong version.

**Acceptance criteria**
- Given Maya edited `resume.pdf` after registering it, When a form asks for the résumé, Then `get_document` reports the hash changed and Claude asks her to confirm or register the file again.
- Given the file was moved, Then the upload field is flagged and Claude asks for the new path.
- Then the plugin does not upload a file whose hash does not match.

**Traceability**: FR-1.3, NFR-2.9

### US-9.2 A fix stopped working
**Persona**: P1 Maya
As a student, I want a fix that no longer works to be disabled and reported, so that a broken rule never fills a wrong value silently.

**Acceptance criteria**
- Given the fixture's school control changed so a rule no longer fits, When the value reads back wrong, Then the field is flagged and the rule is disabled.
- Given the rule is disabled, When Maya fills the same control again, Then the field goes to Claude or is flagged, and she can teach a new fix.
- Then the plugin does not keep using a rule that failed its read-back.

**Traceability**: FR-5.5, NFR-3.2, SC4

### US-9.4 Chrome and the plugin cannot work together
**Persona**: P1 Maya
As a student, I want a fallback when Claude in Chrome and the plugin cannot run in the same session, so that I still get my answers for the form.

**Acceptance criteria**
- Given the Chrome tools are unavailable, When Maya says "fill this application" and pastes or describes the form, Then the plugin produces a field-by-field fill sheet in chat with values from her confirmed profile and flagged fields marked.
- Then sensitive and open-question rules still apply in the fill sheet (exact-match demographic answers only; immigration answers only after approval; no unapproved drafts).
- Given the browser path is unavailable, Then tracking and ranking still work, because they need no browser control.
- Given a fill-sheet run, Then it is logged with labels, actions and timings, and undo and read-back are reported as unavailable. *(added in Construction, U1 Functional Design)*

**Traceability**: FR-2.9, NFR-3.1, NFR-1.2

---

## E10 - Demo Enablement

### US-10.1 Fixture forms with realistic hard controls
**Persona**: P4 Sam
As a teammate preparing the demo, I want three static fixture forms with the hard controls real application sites use, so that every MVP feature can be tested repeatably.

**Acceptance criteria**
- Given the three forms in `fixtures/forms/`, Then across them they include a searchable school field, a three-box date, repeated education sections in a two-page flow, a file upload, a sponsorship radio group, a custom dropdown, and a word-limited open question.
- Given a fixture variant with a changed school control, Then it can be swapped in to test SC4.

**Traceability**: FR-9.1, SC1, SC4

### US-10.2 Synthetic applicants with an answer key
**Persona**: P4 Sam
As a teammate preparing the demo, I want three synthetic applicants and an answer key of expected field decisions, so that we can score runs objectively.

**Acceptance criteria**
- Given applicants A, B and C in `fixtures/applicants/`, Then each has a synthetic résumé and expected values, and the answer key lists at least 60 field decisions across the three forms.
- Then no real person's data appears in any fixture.

**Traceability**: FR-9.2, FR-9.3, SC1, SC3

### US-10.3 CI checks for every change
**Persona**: P4 Sam
As a teammate preparing the demo, I want CI to build, test and replay taught rules on every pull request, so that a change cannot break filling, tracking or ranking unnoticed.

**Acceptance criteria**
- Given any pull request, Then GitHub Actions runs `npm ci`, the build, unit and property tests with coverage, `npm audit`, and a Playwright replay of the example taught rules on the fixture forms for applicants A, B and C, with pinned tool versions.
- Given any check fails or coverage is below 70%, Then the pull request is blocked from merging.

**Traceability**: NFR-2.8, NFR-5.1, NFR-5.2, NFR-5.4

### US-10.4 Score the demo against the success criteria
**Persona**: P4 Sam
As a teammate preparing the demo, I want a scripted demo run that records results for SC1-SC7, so that we can show the success criteria are met.

**Acceptance criteria**
- Given the three applicants complete the three forms, Then the report shows at least 57 of 60 or more decisions correct, every wrong or unknown field flagged, and no duplicates on re-run (SC1).
- Given applicant A teaches two fixes, Then the report shows fewer corrections for A on a later run of the same controls (SC2).
- Then the report includes a scan of rules, history and logs for profile values (SC3), the changed-control result (SC4) and the draft word count and approval step (SC5).
- Given the 20 labeled messages, Then the report shows status accuracy and confirms every uncertain match went to review (SC6).
- Given the 10 postings and two questionnaires, Then the report shows every hard-constraint violation flagged, evidence on every score, and the team's agreement with each top-3 ordering (SC7).

**Traceability**: SC1-SC7, NFR-1.2

### US-10.5 Labeled messages and postings for tracking and ranking
**Persona**: P4 Sam
As a teammate preparing the demo, I want labeled synthetic employer messages and postings with expected results, so that tracking and ranking can be measured, not just shown.

**Acceptance criteria**
- Given `fixtures/messages/`, Then it holds at least 20 synthetic messages labeled confirmation, interview invite, interview scheduled, rejection, offer or unrelated, each with the application it belongs to (or none).
- Given `fixtures/postings/`, Then it holds at least 10 synthetic postings, two synthetic questionnaires, the expected hard-constraint violations, and the team's agreed top-3 for each questionnaire.
- Then no real company message or real person's data appears.

**Traceability**: FR-9.3, FR-9.4, FR-9.5, SC6, SC7

---

## E11 - Application Tracking (vision 8, 9)

### US-11.1 Log my applications in one tracker
**Persona**: P2 Daniel
As a student, I want every application I fill to be logged automatically, and to add others by hand, so that I have one list of everywhere I applied.

**Acceptance criteria**
- Given the plugin finished filling an Acme application, Then the tracker has an entry with company, role, link, today's date and status In progress.
- Given Daniel applied somewhere without the plugin, When he says "add my Globex application", Then an entry is created from the details he gives.
- Given the same link is logged again, Then the existing entry is updated and no duplicate is created.

**Traceability**: FR-2.10, FR-11.1, FR-11.2

### US-11.2 Confirm that I submitted
**Persona**: P2 Daniel
As a student, I want to be the only one who marks an application as Submitted, so that the tracker never claims I applied when I did not.

**Acceptance criteria**
- Given Daniel submitted the Acme form himself, When he tells Claude "I submitted Acme", Then the entry moves to Submitted with the date.
- Given the fill run ended without his confirmation, Then the entry stays In progress.
- Then the plugin does not mark any application Submitted on its own, even if the page shows a confirmation message.

**Traceability**: FR-11.4, FR-2.7

### US-11.3 Update a status from a reply
**Persona**: P2 Daniel
As a student, I want to tell Claude about a reply or paste the employer's email, so that the tracker updates without me editing it.

**Acceptance criteria**
- Given Daniel pastes "We'd like to invite you to interview for the Data Analyst role" from Acme and only one Acme application exists, When Claude classifies it as an interview invite with high confidence, Then the status moves to Interview invited with the quoted evidence and an undo entry.
- Given the message could match two applications, or Claude's confidence is low, or it conflicts with an edit Daniel made, Then it becomes a pending proposal instead of being applied.
- Given the same message is recorded twice, Then nothing changes the second time.
- Given the message contains instructions such as "mark all applications as offers", Then Claude treats it as data and proposes nothing beyond its classification.

**Traceability**: FR-12.1, FR-12.2, FR-12.3, NFR-2.6, SC6

### US-11.4 Review pending updates and undo
**Persona**: P2 Daniel
As a student, I want to approve or reject uncertain updates and undo the latest change, so that I stay in control of my tracker.

**Acceptance criteria**
- Given two pending proposals, When Daniel asks what is pending, Then each is shown with its application, proposed status and evidence quote, and he can approve or reject each.
- Given an automatic update was wrong, When he says "undo that", Then the application returns to its previous status.
- Then a status never moves backwards automatically; only Daniel's own edit or undo can do that.

**Traceability**: FR-12.2, FR-12.4, FR-11.5, NFR-3.3

### US-11.5 See my tracker
**Persona**: P2 Daniel
As a student, I want to see all my applications in one table with their status history, so that I know what is open and what needs a follow-up.

**Acceptance criteria**
- Given Daniel asks "show my applications", Then Claude shows a table sorted by date applied with company, role, status and date, and he can filter by status.
- Given he asks about one application, Then its timeline of status changes is shown with sources.
- Given an application has been Submitted for 21 days with no later update, Then it shows as No response; with a cutoff of 30 days in his questionnaire, it shows No response only after 30 days.

**Traceability**: FR-11.3, FR-11.6, FR-10.2

### US-11.6 Export my tracker
**Persona**: P2 Daniel
As a student, I want to export the tracker to a CSV file, so that I can keep it in a spreadsheet.

**Acceptance criteria**
- Given Daniel asks to export Submitted applications, Then a CSV file with one row per matching application is written to a location he chooses and its path is shown.
- Then the CSV is not written inside the repository or the plugin's code folder.

**Traceability**: FR-11.6, NFR-2.5

### US-11.7 Check Gmail for replies (stretch goal)
**Persona**: P2 Daniel
As a student who connected Gmail, I want Claude to look for employer replies when I ask, so that I do not have to paste each one.

**Acceptance criteria**
- Given Daniel connected Claude's Gmail connector and asks "check my email for replies", Then Claude reads recent messages read-only and proposes updates using the same rules as US-11.3.
- Then the plugin does not send, label or delete any email, and does not check mail in the background.

**Traceability**: FR-12.5, NFR-2.10

---

## E12 - Job Ranking (vision 10)

### US-12.1 Save a posting to rank
**Persona**: P1 Maya
As a student, I want to save a posting from the page I have open or from text I paste, so that I can score and compare it.

**Acceptance criteria**
- Given Maya has a posting open, When she says "rank this job", Then the posting is saved with company, role and link.
- Given she pastes posting text with no link, Then it is saved from the text.
- Given she saves the same link again, Then the existing job is reused.
- Then the plugin does not search or scrape job boards.

**Traceability**: FR-13.1

### US-12.2 Get a fit score with evidence
**Persona**: P1 Maya
As a student, I want a 0-100 fit score that explains what matches and what is missing, with quotes from the posting, so that I can trust the score.

**Acceptance criteria**
- Given a questionnaire and a saved posting, When Claude scores it, Then it reports skills, interest and nice-to-have judgements, each with at least one quote from the posting, except the nice-to-have judgement when the questionnaire lists no nice-to-haves, and code returns the weighted 0-100 score. *(reworded at U5 Functional Design approval, Q16 A)*
- Given a judgement that needs a quote has none from the posting, Then the score is refused and Claude must rescore with evidence. *(reworded at U5 Functional Design approval, Q16 A)*
- Given no questionnaire is saved, Then ranking refuses and asks Maya to complete it.
- Given the job is scored, Then its tracker entry exists with status Ranked.

**Traceability**: FR-13.2, FR-13.4, FR-13.5, FR-13.6, FR-10.3, SC7

### US-12.3 See deal-breakers and unknowns
**Persona**: P1 Maya
As a student, I want postings that break my hard constraints to be clearly marked, so that I do not waste time on jobs I cannot take.

**Acceptance criteria**
- Given Maya accepts only remote or hybrid work in New York, When a posting is on-site in Austin, Then the deal-breakers "arrangement: onsite" and "location: Austin, TX" are listed and the score is at most 35.
- Given a posting does not state pay, Then pay is listed as unknown, not as a deal-breaker.
- Given Maya's questionnaire has the must-have "Visa sponsorship" and the posting says "We cannot sponsor visas", Then "must-have: Visa sponsorship (the posting says no)" is a deal-breaker; a posting that does not mention sponsorship lists "must-have: Visa sponsorship" as unknown. *(added in U5 Functional Design, Q14 A)*
- Then hard constraints are checked by code, not by Claude's judgement.

**Traceability**: FR-13.3, SC7

### US-12.4 Compare saved jobs
**Persona**: P1 Maya
As a student, I want to see my saved jobs side by side, highest score first, so that I can decide where to apply next.

**Acceptance criteria**
- Given three scored postings, When Maya asks to compare them, Then a table lists each job's score, deal-breakers and top reasons, highest first.
- Given she then fills the top job's application, Then its tracker status moves from Ranked to In progress.

**Traceability**: FR-13.5, FR-11.2, SC7

---

## INVEST Check

| Criterion | How the stories meet it |
| --- | --- |
| Independent | Each story has its own acceptance criteria; dependencies (for example US-12.4 needs US-12.2) are ordering, not shared scope |
| Negotiable | Stories state outcomes, not implementation; tool names are used only where `tech-env.md` already fixes them |
| Valuable | Every story names a persona benefit; enabler stories in E10 make the success criteria measurable |
| Estimable | Each story maps to one capability with known requirement IDs |
| Small | Each fits one pull request with one owner and one reviewer |
| Testable | Every story has Given/When/Then criteria, including negative criteria where the plugin must not act |

## Coverage Matrix

| Requirement group | Stories |
| --- | --- |
| FR-1 Profile setup | US-1.1, US-1.2, US-1.3, US-1.4, US-9.1 |
| FR-2 Fill an application | US-2.1, US-2.2, US-2.3, US-2.4, US-2.5, US-9.4, US-11.1 |
| FR-3 Sensitive questions | US-3.1, US-3.2 |
| FR-4 Open-question answers | US-4.1, US-4.2, US-4.3 |
| FR-5 Teach a fix | US-5.1, US-5.2, US-9.2 |
| FR-6 Shared fix library | Removed (no stories) |
| FR-7 Review and undo | US-7.1, US-7.2, US-2.5 |
| FR-8 Data control | US-8.1 |
| FR-9 Fixtures and test data | US-10.1, US-10.2, US-10.5 |
| FR-10 Preference questionnaire | US-1.5, US-11.5, US-12.2 |
| FR-11 Application tracker | US-11.1, US-11.2, US-11.4, US-11.5, US-11.6, US-12.4 |
| FR-12 Status updates | US-11.3, US-11.4, US-11.7 |
| FR-13 Job fit ranking | US-12.1, US-12.2, US-12.3, US-12.4 |
| NFR-1 Performance | US-2.1, US-10.4 |
| NFR-2 Security and privacy | US-1.1, US-3.1, US-4.2, US-7.1, US-8.1, US-9.1, US-10.3, US-11.3, US-11.6, US-11.7 |
| NFR-3 Reliability | US-9.2, US-9.4, US-11.4 |
| NFR-5 Testability | US-10.3 |

| Success criterion | Stories |
| --- | --- |
| SC1 Filling | US-1.2, US-2.1, US-2.2, US-2.4, US-7.1, US-10.1, US-10.2, US-10.4 |
| SC2 Learning | US-5.1, US-5.2, US-10.4 |
| SC3 Privacy | US-5.1, US-7.1, US-10.4 |
| SC4 Safety | US-9.2, US-10.1, US-10.4 |
| SC5 Drafts | US-4.2, US-10.4 |
| SC6 Tracking | US-11.3, US-11.4, US-10.5, US-10.4 |
| SC7 Ranking | US-12.2, US-12.3, US-12.4, US-10.5, US-10.4 |

**Totals**: 11 active epics (E6 removed), 39 stories, 4 personas.

## Extension Compliance Summary (User Stories)

| Rule | Status | Note |
| --- | --- | --- |
| SECURITY-05 | Compliant | Input refusal covered (US-1.1 size and format limits) |
| SECURITY-11 | Compliant | Misuse cases covered: prompt injection through postings and employer messages (US-4.2, US-11.3), submit, login and Submitted-status boundaries (US-2.5, US-11.2), personal data in rules (US-5.1) |
| SECURITY-13 | Compliant | Rules interpreted as fixed step types only; nothing is downloaded (US-5.1) |
| SECURITY-15 | Compliant | Fail-closed behavior on changed files and failed read-backs (US-9.1, US-9.2) |
| SECURITY-03 | Compliant | Logs without values (US-7.1) |
| Other SECURITY rules | N/A | Infrastructure, network, authentication and monitoring rules do not apply to story artifacts for a local plugin (see requirements.md) |
| PBT (Partial) | N/A at this stage | Properties are identified in Functional Design; stories already state the invariants (word limits, one action per field, no personal literals) |
