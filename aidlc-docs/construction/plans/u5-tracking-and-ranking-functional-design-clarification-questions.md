# U5 Tracking and Ranking - Functional Design Clarification Questions

**Stage**: CONSTRUCTION - U5 Functional Design, step 2 (answers checked for gaps and against the U6 fixtures)
**Answers from**: Mikey He, 2026-12-16 (all 19 plan questions answered; no contradictions between the answers)
**Why these questions**: Mikey He asked for the answers to be run against the U6 fixtures before any design is written.

What the check found:
- **Messages**: all 28 messages in `fixtures/messages/messages.json` get their expected status and mode. This holds when the messages are replayed in date order, the fixture applications are added with `log_application` (and `confirm_submission` for the Submitted ones), and nothing is approved before `tracking.db` is saved.
- **Postings**: all 26 posting and questionnaire pairs get their expected violations and unknowns, and the sponsorship sentences in the postings match every `must_have:Visa sponsorship` expectation.
- **Two open applications at one company (Q5)**: no two fixture applications share a company, so the company count never stops a message from applying automatically.
- **CSV export into the repository (Q12)**: no step of the U6 demo scenario exports the CSV. `demo-results/` is inside the repository and would be refused by Q12 A, and no step writes there.

The check turned up three points the answers do not settle. One is a fixture conflict (Clarification Question 1). The design is written after these are answered.

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Clarification Question 1
Q15 A requires a non-null location to appear in the posting text. Three fixture postings give the location `Remote (US)`, which their text never says:
- `posting-02`: "This is a fully remote position open to candidates anywhere in the United States."
- `posting-10`: "Fully remote within the United States."
- `posting-12`: "This is a remote role; our team works across US time zones."

The expected violations and unknowns are not affected, because Q13 A does not check the location of a remote posting. But a test that ranks these postings with the fixture's facts gets `EVIDENCE_MISSING`. What should change?

A) The design: the location must appear in the posting text only when the arrangement is not remote, because only then is it checked (Q13 A). The fixtures stay as they are.

B) The fixtures: a U6 change request sets these three locations to text from the posting (for example "anywhere in the United States") or to `null`, and Q15's check applies to every location

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a remote posting's location decides nothing, so there is nothing for a quote to prove, and the merged U6 fixtures stay unchanged.

[Answer]: A. Reason: a remote posting's location is never checked, so a quote for it proves nothing, and changing the merged U6 fixtures for this is not worth it. The evidence check still covers every location that can cause a deal-breaker. (Mikey He, 2026-12-16)

## Clarification Question 2
Q5 A counts the open applications (not Offer or Rejected) at the same company. Ranking a job creates a Ranked tracker entry (Q18 A). A student who ranked two postings at one company and applied to one of them has two open applications there. Every interview invite from that company would go to review, although the student never applied to the Ranked one. Should Ranked entries count?

A) No: the count covers In progress and later statuses only. A Ranked entry was never applied to, so no employer message can be about it.

B) Yes, as Q5 A is written: every application that is not Offer or Rejected counts

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it keeps Q5's protection for real applications without sending every message from a company the student merely ranked to review. The U6 fixtures are not affected either way: tracking and ranking use separate data folders.

[Answer]: A. Reason: a Ranked entry is a job I never applied to, so no employer message can be about it. Counting it would send every invite from that company to review for no reason. (Mikey He, 2026-12-16)

## Clarification Question 3
When the student approves a pending proposal, the change is recorded with actor `student` and source kind `message`. It keeps the message ID, so the same message pasted again is still recognized (FR-12.3), and it keeps the evidence quote. U6's SC6 scorer counts a message as `applied` when any status change has source kind `message` and that message's ID (U6 `business-logic-model.md` 4.10 item 7). It does not look at the actor. If a teammate approves a confirmation during demo step 8 before `tracking.db` is saved, the scorer reports that message as `applied` instead of `review`, and its expected mode no longer matches.

A) A U6 change request: the scorer counts `applied` only for actor `auto` and treats an approved proposal as `review`. Step 8 then gives the same score whether or not a teammate approves anything.

B) No scorer change: step 8 of the demo scenario gains the sentence "Approve or reject nothing before `tracking.db` is saved."

C) Other (please describe after [Answer]: tag below)

Recommendation: A - "applied" means applied without the student, which is what the actor records; the score should not depend on a teammate remembering not to click approve.

[Answer]: A. Reason: "applied" should mean applied without me, which is what the actor records. The score should not depend on a teammate remembering not to click approve. Please handle the scorer change as a U6 change request, design first, and record it like the earlier ones. (Mikey He, 2026-12-16)

## Clarification Question 4
Found while writing the design (2026-12-16), after CQ1-CQ3 were answered. Q16 A judges skills fit against the student's confirmed profile. U6 demo step 9 ranks the 13 postings in a fresh data folder per questionnaire, so there is no profile to judge skills against, and the step does not say whose profile it is. No top-3 is agreed yet: both records in `expectations.json` are still `proposed` with no postings. Which profile does step 9 use?

A) Applicant `a`'s profile in `q1`'s folder and applicant `b`'s in `q2`'s, set up from their résumés as in step 1. Their studies fit the questionnaires: `a` studied statistics (q1: data analyst), `b` autonomous systems (q2: robotics software). The teammates propose each top-3 for that applicant (BR-SC7-9). This is a U6 change to step 9's wording only, with no fixture change.

B) No profile: skills fit is judged against the questionnaire's roles only when no profile is confirmed. This changes Q16 A for every student without a profile.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a skills score needs someone's skills, the two applicants already match the two questionnaires, and the teammates can propose their top-3 knowing whose fit they judge.

[Answer]: A. Reason: a skills score needs someone's skills, and the two applicants already fit the two questionnaires. Applicant b also needs sponsorship, which makes q2's must-have meaningful. I will ask the video group to propose each top-3 for that applicant. (Mikey He, 2026-12-16)
