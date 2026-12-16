# U5 Tracking and Ranking - Functional Design Plan

**Unit**: U5 Tracking and Ranking (step 5 of the build order U1, U6, U2, U4, U5, U3; owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u5-tracking-and-ranking`, created 2026-12-16 from `main` after U4's merge (pull request #5)
**Stage**: CONSTRUCTION - Functional Design
**Approval**: Mikey He answers the questions and approves this stage gate; Eesha Kamran reviews the finished stage afterwards on `main` (working agreement 4).
**Inputs**:
- `unit-of-work.md` (U5, with its open item on deal-breaker wording) and `unit-of-work-story-map.md`
- `components.md` and `component-methods.md` (C19, C20, C22, C23), `services.md`
- `requirements.md`: FR-10, FR-11, FR-12, FR-13, NFR-2.5, NFR-2.6, NFR-2.10, SC6, SC7
- `stories.md`: US-11.1 to US-11.7, US-12.1 to US-12.4
- U1 design and code:
  - types `Status`, `DisplayStatus`, `Application`, `StatusSource`, `StatusProposal`, `PostingFacts`, `Judgement`, `FitResult` (`domain-entities.md` 3.3, 3.4, 3.5)
  - the tables `jobs`, `rankings`, `applications`, `status_changes`, `pending_updates`, `processed_messages` (5, 5.2)
  - the error codes `EVIDENCE_MISSING`, `STATUS_TRANSITION_INVALID`, `DUPLICATE_IGNORED` (BR-ERR)
  - the 11 U5 tool stubs
- U2 design and code: C21 questionnaire (weights 0-1 adding up to 1, `noResponseDays` default 21, `get_questionnaire` returning `null`), `get_profile`, the privacy rules for logs and errors
- U6 fixtures and scoring:
  - `fixtures/messages/messages.json`: 28 messages, 14 applications, labels with expected status and mode (BR-SC6)
  - `fixtures/postings/`: 13 postings, questionnaires `q1` and `q2`, expected violations and unknowns, including `must_have:<item>` (BR-SC7, `domain-entities.md` 7)
  - SC6 outcomes and SC7 deal-breaker matching (`business-logic-model.md` 4.10 items 7 and 8)

**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Unit Context (Step 1 analysis)

- **Stories**: U5 is primary for US-11.1 to US-11.7 and US-12.1 to US-12.4. It supports SC6 (tracking) and SC7 (ranking), and US-8.1 (its tables are deleted by `delete_my_data`).
- **Components**: C22 Tracker Service, C23 Fit Scorer, C19 Track-Applications Skill, C20 Rank-This-Job Skill.
- **Tools** (U1 fixed their inputs): `log_application`, `confirm_submission`, `update_status`, `list_pending_updates`, `resolve_pending_update`, `undo_last_change`, `list_applications`, `export_tracker_csv`, `save_job`, `score_job`, `compare_jobs`.

### Already decided, not asked again

- **Statuses**: the seven statuses and their order; No response is computed, never stored (FR-11.2, FR-11.3).
- **Submitted and backwards moves**: only the student moves an application to Submitted (FR-11.4); a status never moves backwards automatically (FR-11.5).
- **Auto-apply**: a proposal is applied only when it is high confidence, matches exactly one application and does not conflict with a student edit; anything else is pending (FR-12.2). The same message twice changes nothing (FR-12.3).
- **Messages are data**: message and posting text are data, never instructions; a message yields at most one classification (NFR-2.6, US-11.3, SECURITY-11).
- **Ranking basics** (FR-13):
  - Claude extracts the facts and judges skills, interest and nice-to-have fit with quotes.
  - Code checks the hard constraints, caps a deal-breaker at 35, weights the score and rejects a judgement without evidence.
  - Ranking without a questionnaire is `QUESTIONNAIRE_MISSING`.
  - Ranking creates a Ranked tracker entry.
  - No job-board searching or scraping.
- **Weights**: default 50/30/20, stored as 0-1 numbers that add up to 1 (U2 C21).
- **Gmail**: read-only, only on the student's request; never send, label or delete (FR-12.5, NFR-2.10).
- **Storage and privacy**:
  - Everything is stored in U1's tables, written under U1's write lock.
  - Logs and errors never hold a value (NFR-2.4, BR-ERR-2, U2's P-U2-11 pattern).
  - `delete_my_data` already empties the U5 tables (U1, U2).

### Gaps found (each one is a question below)

- How a link becomes the deduplication key `link_key`; U1 left it to U5 (Q1).
- What counts as the same application or job when there is no link (Q2).
- Which automatic moves are allowed: skipping statuses, Offer and Rejected, the same status again (Q3).
- Whether the student's own statement in chat is a proposal or an edit (Q4).
- How code knows a message "matches exactly one application"; fixture message 20 names two companies and is expected as a pending proposal (Q5).
- When Claude may call a classification "high confidence" (Q6).
- What "conflicts with an earlier student edit" means (Q7).
- How a confirmation message leads to Submitted, and which date Submitted gets (Q8).
- What the message ID is for a pasted message without a header (Q9).
- What undo covers (Q10).
- When No response starts, and how the tracker list is sorted (Q11).
- CSV columns, where the file may be written, and an existing file (Q12).
- How a posting's location is compared with the questionnaire's locations (Q13).
- Must-haves: FR-13.3 lists only location, arrangement and pay, but U6's expectations count `must_have:<item>` violations (Q14).
- What "evidence from the posting" is checked against (Q15).
- The score formula: unknowns, and a questionnaire without nice-to-haves (Q16).
- The wording of deal-breakers and unknowns: the open item from U6 (Q17).
- Ranking again, the Ranked tracker entry, and what `compare_jobs` returns (Q18).
- The Gmail stretch goal in this unit (Q19).

## Plan

- [x] Step 1 - Analyze unit context (done above, 2026-12-16)
- [x] Step 2 - Mikey He answers the questions below; answers checked for gaps and contradictions; clarification questions if needed (done 2026-12-16: Q1-Q19 A; checked against the U6 fixtures; CQ1-CQ3 A; CQ4, found while writing the design, open)
- [x] Step 3 - `domain-entities.md`: link key, application and job identity, status order and allowed moves, proposal and pending entities, processed messages, undo entries, display status, CSV row, posting facts (with any must-have change), judgement and evidence, fit result, deal-breaker and unknown wording, comparison row; any U1 contract change, recorded in the U1 changes table of `aidlc-state.md`
- [x] Step 4 - `business-rules.md`: tracker rules (identity, transitions, auto-apply versus pending, conflicts, duplicates, undo, No response, list and export) and ranking rules (hard constraints, unknowns, evidence, cap, weights, Ranked entry, comparison), privacy rules for logs and errors, testable properties (PBT-02, PBT-03)
- [x] Step 5 - `business-logic-model.md`: each tool step by step; the track-applications conversation (classifying a pasted message, the pending review, undo, the table, export, Gmail on request); the rank-this-job conversation (save, extract, judge with quotes, score, explain, compare); how the U6 scenario steps 8 and 9 run and what SC6 and SC7 read
- [x] Step 6 - `frontend-components.md`: not applicable (U5 has no page; the tracker table and the comparison are shown in chat); recorded as N/A in the completion message
- [x] Step 7 - Requirements and stories impact check (working agreement 1); extension compliance summary; completion message; Mikey He's approval recorded in `audit.md` with his name
  - 2026-12-16: `domain-entities.md`, `business-rules.md` and `business-logic-model.md` written in `construction/u5-tracking-and-ranking/functional-design/`; `frontend-components.md` N/A (no page). Impact check: requirements version 2.9 (FR-13.2, FR-13.3 must-haves; FR-12.1, FR-12.4 clarified) and US-12.3; U1 contract changes; U6 change request 10.
  - 2026-12-16: approved by Mikey He. Clarification question 4 answered A (U6 change request 11: demo step 9 uses applicant `a`'s profile for `q1` and `b`'s for `q2`). FR-12.1 and FR-12.4 confirmed. At his request, made before the approval: US-12.2 reworded and FR-13.6 clarified to Q16 A (requirements version 2.10).

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How is a link turned into its deduplication key (`link_key`), so that "the same link" is recognized for applications (FR-11.1) and jobs (FR-13.1)?

A) Normalize the link:
- lowercase the scheme and host, and drop a leading `www.`;
- drop the fragment (`#...`) and tracking parameters (`utm_*`, `gclid`, `fbclid`, `ref`, `source`);
- sort the remaining query parameters;
- drop a trailing `/` from the path.

The path keeps its case, and the other query parameters stay, because many job sites put the job's ID there (for example `?gh_jid=123`).

B) Lowercase the whole link and keep everything else as it is

C) Host and path only: drop the whole query

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the same posting is often shared with tracking parameters or a trailing slash, which A ignores; C would merge different jobs whose ID is a query parameter.

[Answer]: A, with one addition. Also treat http and https as the same, so a link shared with either scheme gives one key. Reason: the same posting gets shared with tracking parameters or a trailing slash, and I do not want that to create a duplicate. Keeping the other query parameters matters because Greenhouse and similar sites put the job ID there. (Mikey He, 2026-12-16)

## Question 2
What counts as the same application or job when there is no link (a hand-added application, or a posting pasted as text)?

A) The same company and role, with case, spacing and punctuation ignored, among entries that also have no link. A second hand-add of "Globex, Data Analyst" updates the first; an entry with a link never merges with one without.

B) Never the same: every add without a link creates a new entry

C) For jobs, the same posting text (case and spacing ignored); for applications, as A

D) Other (please describe after [Answer]: tag below)

Recommendation: A - US-11.1 says "no duplicate", and a student who adds the same application twice by hand means one application; keeping linked and unlinked entries apart avoids merging two different postings with the same title.

[Answer]: A. Reason: if I add the same application twice by hand I mean one application. Keeping linked and unlinked entries apart is safer than guessing that two postings with the same title are the same job. (Mikey He, 2026-12-16)

## Question 3
Which automatic status moves are allowed (from a message, not from the student)?

A) Forward only, and skipping is allowed:
- Order: Ranked, In progress, Submitted, Interview invited, Interview scheduled, then Offer or Rejected.
- A message may move an application forward over several statuses: In progress to Interview invited, as the U6 fixture expects.
- Never to Submitted (Question 8), never backwards.
- Offer and Rejected are final for automatic moves: a message proposing any change from them becomes a pending proposal.
- A message proposing the current status changes nothing and is recorded as processed.

B) Forward by one status at a time only

C) As A, but Rejected may also follow Offer automatically (an offer withdrawn)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - students often hear nothing until the invite, so skipping must be allowed; a change after an offer or a rejection is rare and important enough for the student to decide.

[Answer]: A. Reason: in real life I usually hear nothing until the interview invite, so skipping statuses has to work. A change after an offer or a rejection is rare and important, so I want to decide it myself. (Mikey He, 2026-12-16)

## Question 4
The student tells Claude in chat, for example "Acme invited me to interview" or "I got rejected by Globex". Is that a proposal or the student's own edit?

A) The student's own edit:
- `update_status` with source `student` is applied at once, recorded with actor `student`, and can be undone.
- It may move in any direction, because FR-11.5 limits only automatic moves.
- The one exception is Submitted, which goes through `confirm_submission`.
- Claude names the application and the new status back to the student before calling it.

B) A proposal like a pasted message, following the auto-apply rules

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the student is the authority on their own applications, so their statement is an edit; only messages from employers need the confidence and match checks.

[Answer]: A. Reason: I am the authority on my own applications. When I say something happened, that is an edit, not a guess to be checked. Claude repeating the application and the new status back to me before saving is enough of a safety check. (Mikey He, 2026-12-16)

## Question 5
FR-12.2 applies a message automatically only when it "matches exactly one application". `update_status` names a single `applicationId`, so code cannot see the other candidates. U6's message 20 names two companies and is expected as a pending proposal. How does code know?

A) Two checks, both in code:
- `update_status` gets an optional `alsoMatches` list (1 to 5 other `app_` IDs) that Claude fills when a message could belong to more than one application.
- Code also counts the open applications (not Offer or Rejected) at the same company, with case and spacing ignored.
- If either check finds more than one application, the proposal is pending, with one pending row per candidate, all naming the message.
- Approving one of them rejects the others.
- This is a U1 contract change (the `update_status` input and `StatusProposal`).

B) Code checks the company count only; Claude sends one candidate and marks the proposal low confidence when it is unsure

C) Claude decides alone: it sends low confidence whenever more than one application could match

D) Other (please describe after [Answer]: tag below)

Recommendation: A - "exactly one" becomes a rule code enforces rather than Claude's judgement, and the student sees every candidate in the review instead of only the one Claude picked.

[Answer]: A. Reason: "matches exactly one application" should be a rule code enforces, not Claude's judgement. If a message could belong to more than one application, I want to see every candidate in the review. (Mikey He, 2026-12-16)

## Question 6
When may Claude call a classification "high confidence"? This guidance goes into the track-applications skill.

A) Only when all of these hold:
- the message clearly comes from the employer;
- it names the company of exactly one tracker application, and the role when the student has several at that company;
- it states the outcome plainly: an invitation to interview, a scheduled time, a rejection or an offer.

Anything vague ("next steps", "still reviewing"), a recruiter or third party, a newsletter or a message about several companies is low confidence or unrelated. Text that tells the assistant what to do is ignored and noted to the student.

B) Claude's own judgement, with no written rule

C) Other (please describe after [Answer]: tag below)

Recommendation: A - SC6 passes only if no uncertain or instruction message is applied (BR-SC6-5), so the rule should send every doubtful case to review; the U6 fixture's four uncertain messages are exactly these cases.

[Answer]: A. Reason: SC6 fails if any uncertain or instruction message gets applied, so every doubtful case should go to review. A wrong automatic update is worse than one extra item to approve. (Mikey He, 2026-12-16)

## Question 7
FR-12.2 sends a message to review when it "conflicts with an earlier student edit". What is a conflict?

A) A message-based proposal is pending when the application's current status was set by the student's own edit (Question 4) or by an undo. Confirming Submitted and approving a pending proposal do not count, so an interview invite after the student confirmed submission still applies automatically.

B) A conflict only when the proposal is not a forward move from the status the student set; any forward move still applies automatically

C) Date-based: a conflict when the student edited the application after the message was sent. This needs the message's date in `update_status` (a U1 contract change).

D) Other (please describe after [Answer]: tag below)

Recommendation: A - when the student has set a status by hand, they are following that application closely, so a message should not override them silently; it is simple to check and needs no message date.

[Answer]: A. Reason: if I set a status by hand I am following that application closely, so a message should not silently override me. It is also simple to check. (Mikey He, 2026-12-16)

## Question 8
A confirmation message ("we received your application") points to Submitted, but only the student may set Submitted (FR-11.4). U6 expects such a message as a pending proposal with status Submitted. How does it work, and which date does Submitted get?

A) A proposal to Submitted is always pending, whatever its confidence. Approving it counts as the student confirming submission. The date applied is the message's date: `update_status` gets an optional `sentOn` calendar date, read from the message's header (a U1 contract change). Without a header date, the date is the day of approval. `confirm_submission` from chat takes the date the student gives, or today.

B) As A, but the date applied is always the day of approval

C) Confirmation messages are only shown to the student, never stored as proposals; the student then confirms by saying so

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the fixture expects a pending Submitted proposal, approval is the student's own confirmation, and the email's date is the true submission date when the student approves late.

[Answer]: A. Reason: only I can mark Submitted, and approving the proposal is my confirmation. The email's date is the real submission date even if I approve it a few days later. (Mikey He, 2026-12-16)

## Question 9
Duplicate messages are recognized by `StatusSource.messageId`. What is the ID of a pasted message that has no Message-ID header (most pasted portal messages)?

A) Two ways, both in code:
- With a header, Claude sends the header's Message-ID.
- Without one, Claude sends the message text in a new optional field `messageText` (at most 20,000 characters). The server turns it into `txt-` followed by the SHA-256 hash of the text, with case and spacing ignored, and never stores or logs the text itself.
- Pasting the same message twice gives the same ID.
- This is a U1 contract change (`StatusSource`).

B) Claude builds an ID from the sender, date and subject. The stored ID may then hold an email address.

C) Without a header there is no duplicate check, and Claude warns the student

D) Other (please describe after [Answer]: tag below)

Recommendation: A - FR-12.3 needs pasted messages to be recognized too, and a hash stores nothing readable.

[Answer]: A. Reason: most portal messages I paste have no Message-ID header, and pasting the same one twice must not change anything. A hash keeps the duplicate check without storing anything readable. (Mikey He, 2026-12-16)

## Question 10
What can "undo" undo (FR-12.4, US-11.4)?

A) The latest status change of the named application that is not undone yet, whoever made it:
- It restores the change's previous status and marks the change undone.
- Calling it again undoes the change before that, step by step, down to (not including) the application's first entry.
- Undoing Submitted clears the date applied.
- There is no redo.
- Rejecting a pending proposal changes no status, so there is nothing to undo.
- Details changed by logging the same link again (company, role) are not undone.

B) Only the single latest change; a second undo is refused

C) As A, but undo also removes an application created by mistake (undoing its first entry)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - repeated undo lets the student walk back several wrong updates, and deleting applications is a different action that should not hide behind "undo".

[Answer]: A. Reason: if several wrong updates happen I want to walk them back one by one. Deleting an application is a different action and should not hide behind undo. (Mikey He, 2026-12-16)

## Question 11
When does an application show as No response, and how is the tracker table ordered?

A) No response:
- It applies to a Submitted application whose last status change is at least `noResponseDays` days old (default 21 when no questionnaire is saved), counted in calendar days in UTC.
- Any later status change ends it.
- It is a display status only, and can be used as a filter.

Order:
- by date applied, newest first;
- applications without a date applied (Ranked, In progress) come after them, newest first by date added.

B) As A, but No response counts from the date applied, not the last change

C) As A, but the order is oldest first

D) Other (please describe after [Answer]: tag below)

Recommendation: A - US-11.5 says "submitted for 21 days with no later update"; counting from the last change handles a late date applied, and newest first puts the applications that need attention at the top.

[Answer]: A. Reason: it follows US-11.5, and counting from the last change handles a date applied that I enter late. Newest first puts what needs my attention at the top. (Mikey He, 2026-12-16)

## Question 12
What does `export_tracker_csv` write, and where may it write?

A) The file:
- Columns: company, role, link, status shown (including No response), date applied, last updated, number of status changes.
- No evidence quotes and no message IDs.
- UTF-8 with a byte order mark, so Excel opens it correctly.
- A cell starting with `=`, `+`, `-` or `@` gets a leading `'`, so a spreadsheet does not run it as a formula.

Where it may go:
- The path must end in `.csv`.
- It must not already exist; the student chooses another name or deletes the old file.
- It must not be inside a git working folder, the plugin's folder or the plugin's data folder (US-11.6, NFR-2.5).

B) As A, but an existing file is overwritten

C) As A, with the evidence quotes as an extra column

D) Other (please describe after [Answer]: tag below)

Recommendation: A - refusing to overwrite protects the student's own files, the formula guard stops a hostile company name from running in a spreadsheet, and evidence quotes are message text the student did not ask to export.

[Answer]: A. Reason: never overwrite my files, never let a company name run as a spreadsheet formula, and never export message text I did not ask for. (Mikey He, 2026-12-16)

## Question 13
How is a posting's location compared with the questionnaire's locations (FR-13.3)?

A) The rule:
- Code compares texts with case, spacing and punctuation ignored. "New York, NY" matches "new york ny"; "NYC" does not match "New York, NY".
- Claude extracts the location exactly as the posting states it (FR-13.2). When a posting lists several locations ("New York, NY or Boston, MA"), Claude extracts them all, separated by " or ", and code passes the check if any of them matches.
- The location is not checked when the arrangement is remote, as in U6's expectations.
- A missing location is an unknown.

B) As A, but code matches only the city, the part before the first comma

C) Claude judges whether the location matches. This moves a hard constraint out of code (US-12.3 forbids it).

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it is predictable and matches how U6 derived the expected violations; B would treat Portland, OR and Portland, ME as the same place.

[Answer]: A. Reason: it is predictable and keeps the hard constraint in code as US-12.3 requires. I accept that "NYC" will not match "New York, NY". Please record this as a known limit in the README, and tell students to list each spelling of a location in their questionnaire. (Mikey He, 2026-12-16)

## Question 14
The questionnaire has must-haves (FR-10.1), and U6's expectations count `must_have:<item>` violations, for example questionnaire `q2`'s "Visa sponsorship". FR-13.3 lists only location, arrangement and minimum pay, and `PostingFacts` has no must-have field. How are must-haves checked?

A) As hard constraints in code, from facts Claude extracts:
- `PostingFacts` gains `mustHaves`: one entry per questionnaire must-have, with the item, an answer (`yes`, `no` or `unknown`) and a quote from the posting for `yes` or `no`.
- Code makes `no` a deal-breaker (cap 35) and `unknown` an unknown.
- FR-13.3 and US-12.3 are reworded to include must-haves (requirements change), and `PostingFacts` changes (U1 contract change).

B) Must-haves are part of the skills or interest judgement only, never a deal-breaker. U6's expectations drop `must_have` (a U6 change request).

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a must-have is by its meaning a hard constraint, SC7 requires every expected violation to be flagged, and Claude's part stays to report what the posting says, with a quote, while code decides.

[Answer]: A. Reason: a must-have is a hard constraint by definition, and the U6 expectations already count must-have violations. Please make the FR-13.3 and US-12.3 rewording and the PostingFacts change, and record them as usual. (Mikey He, 2026-12-16)

## Question 15
FR-13.6 rejects "a judgement without evidence from the posting". What does code check?

A) Each judgement (skills, interest, nice-to-haves) needs at least one quote, and every quote must appear in the saved posting text, with case, spacing and quote marks ignored. A quote not found is `EVIDENCE_MISSING`, naming the judgement, never the quote. The same check applies to the quote of each must-have answer (Question 14), and a non-null location must appear in the posting text.

B) At least one quote per judgement, without checking it against the posting

C) Other (please describe after [Answer]: tag below)

Recommendation: A - "evidence from the posting" can only be proven by finding it there; this stops Claude from paraphrasing or inventing a quote.

[Answer]: A. Reason: evidence from the posting can only be proven by finding it in the posting. This stops Claude from paraphrasing or inventing a quote. (Mikey He, 2026-12-16)

## Question 16
How is the 0-100 score computed?

A) The formula:
- Score = skills × w_skills + interest × w_interest + nice-to-haves × w_nice, rounded to the nearest whole number, then capped at 35 when there is any deal-breaker.
- Unknowns do not change the score; they are listed.
- When the questionnaire has no nice-to-haves, the nice-to-have weight is shared out over skills and interest in proportion to their weights, and the nice-to-have judgement may have no quote.
- Skills fit is judged against the student's confirmed profile (`get_profile`); interest fit against the roles and industries.

B) As A, but each unknown takes 5 points off

C) As A, but the nice-to-have weight is kept even when there are none, and the judgement is scored 0

D) Other (please describe after [Answer]: tag below)

Recommendation: A - an unknown is not a fault of the posting (FR-13.3), and a student without nice-to-haves should not lose a fifth of every score.

[Answer]: A. Reason: an unknown is not the posting's fault, and a student with no nice-to-haves should not lose a fifth of every score. (Mikey He, 2026-12-16)

## Question 17
How are deal-breakers and unknowns worded? U6's scorer counts a violation as flagged when a deal-breaker mentions it (U6 `business-logic-model.md` 4.10 item 8; open item for U5).

A) The form "<what>: <the posting's value>", with the questionnaire's value where it helps:
- `location: Austin, TX`
- `arrangement: onsite`
- `pay: up to 55,000, below your minimum of 60,000`
- `must-have: Visa sponsorship (the posting says no)`

Unknowns use the same names without a value: `location`, `arrangement`, `pay`, `must-have: Visa sponsorship`. U6's matching is kept as it is: "location", "arrangement", "pay" and the item itself all appear in these texts.

B) Short codes only (`location`, `arrangement`, `min_pay`, `must_have:<item>`), and the skill words them for the student

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it is the wording US-12.3 shows ("arrangement: onsite", "location: Austin, TX"), the student reads it directly, and U6's scorer needs no change.

[Answer]: A. Reason: it matches the wording US-12.3 already shows, I can read it directly, and the U6 scorer needs no change. (Mikey He, 2026-12-16)

## Question 18
What happens when a job is ranked again, how does ranking reach the tracker, and what does `compare_jobs` return?

A) Three parts:
- **Ranking again**: each `score_job` adds a new ranking, and the latest one counts.
- **Tracker**:
  - The first ranking creates the job's tracker entry with status Ranked.
  - If an application with the same link already exists, the job is linked to it and its status is left as it is (never backwards).
  - Logging the application later with `jobId` moves Ranked to In progress (US-12.4).
- **Comparison**: for each job, the latest score, its deal-breakers, its three judgement scores and the first quote of each, highest score first; ties by date ranked, newest first. A job never ranked is listed after the ranked ones, as "not ranked yet". This is a U1 contract change (the `compare_jobs` output).

B) As A, but ranking again replaces the earlier ranking

C) As A, but `compare_jobs` returns only what U1 defined (score and deal-breakers), and Claude reads the reasons from elsewhere

D) Other (please describe after [Answer]: tag below)

Recommendation: A - US-12.4 asks for "top reasons" in the comparison, and keeping every ranking lets the team see how a weight change moved a score while the scorer uses the latest.

[Answer]: A. Reason: US-12.4 asks for the top reasons in the comparison, and keeping every ranking lets us see how a weight change moved a score. (Mikey He, 2026-12-16)

## Question 19
Is the Gmail stretch goal (FR-12.5, US-11.7) designed and built in U5?

A) Designed and written into the track-applications skill, with no server code:
- On the student's request only, Claude reads recent messages through Claude's own read-only Gmail connector.
- It proposes updates through `update_status` exactly as for pasted messages, using the Gmail message ID as the message ID.
- It is tested by hand by whoever has the connector. The demo does not depend on it (requirements open item).

B) Left out of U5; recorded as not done

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it needs no new code, because the connector does the reading and `update_status` does the rest, so writing it into the skill costs little and keeps the stretch goal possible.

[Answer]: A. Reason: it needs no new server code, so writing it into the skill keeps the stretch goal possible at little cost. The demo must not depend on it. (Mikey He, 2026-12-16)
