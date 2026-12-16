# U2 Profile, Preferences and Answers - Functional Design Clarification Questions

**Stage**: CONSTRUCTION - U2 Functional Design, step 2 (answers checked for gaps)
**Answers from**: Mikey He, 2026-12-16 (all 20 plan questions answered; no contradictions)
**Why these questions**: three points follow from the answers but are not settled by them. The design is written after these are answered.

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Clarification Question 1
Q1 A adds a label table entry for "Full name", and Q2 A means every confirmed profile now holds the street, city, state, postal code and website. U1's label table has no entry for any of these, so a "City" or "ZIP code" field is filled by Claude under FR-2.3 ("decided by Claude"), as U6's answer key expects today. Should these keys get entries too?

A) Yes, in the same change: `contact.street` (`street`, `street address`, `address line 1`), `contact.city` (`city`), `contact.state` (`state`, `state province`), `contact.postal_code` (`zip`, `zip code`, `postal code`, `zip postal code`), `contact.website` (`website`, `personal website`). Labels match the whole normalized label only, so "Email address" or "Company website" never match. Bare `address` stays out, because it often means the whole mailing address. U6's change request for the answer key covers these fields as well.

B) No: only "Full name" gets an entry now; the other contact fields stay Claude's decisions

C) Other (please describe after [Answer]: tag below)

Recommendation: A - these are confirmed facts whose labels mean exactly one key; filling them from the table removes a Claude decision on every form, for the same reason as Q1.

[Answer]: Use the recommendation. Add label table entries for street, city, state, postal code and website in the same change as "Full name", and keep bare "address" out because it is too vague. The U6 answer-key change request should cover all of these fields. Note that a form's State field may list full names ("New York") while the profile holds "NY"; that matching stays with U3's option rules.

## Clarification Question 2
Q12 keeps work authorization and sponsorship as separate categories. Some forms ask one question that names both, for example "Are you legally authorized to work in the United States without sponsorship?". Neither saved answer alone answers it: Q12's F-1 student on OPT is authorized now but will need sponsorship later. What happens to such a field?

A) A field whose question matches the phrase lists of more than one category is left blank and flagged; Claude does not combine the two answers, and the student answers it on the page

B) It is treated as the sponsorship question (the stricter one) and filled from the sponsorship answer

C) Other (please describe after [Answer]: tag below)

Recommendation: A - combining two answers is exactly the interpretation FR-3.4 forbids, and a blank, flagged field is FR-3.3's safe default.

[Answer]: Use the recommendation. A question that combines work authorization and sponsorship is left blank and flagged, and Claude never combines the two saved answers. It is a sensitive question, and a wrong combined answer on a real application is worse than asking the student once.

## Clarification Question 3
Impact check for Q12 (you asked whether FR-3.3 needs clarifying): yes. FR-3.3 says a sensitive field is filled "only by exact question match", and US-3.2's first criterion says "a sponsorship radio group that matches her saved sponsorship question". With Q12 A the match is on the category (a fixed phrase list), and the answer must match the field's options exactly (Q13 A). Read literally, the current wording describes option B of Q12, which was not chosen. Should the wording change?

A) Yes. FR-3.3 becomes: "A sensitive field is filled only when its question matches exactly one category's fixed phrase list and the student's fixed answer for that category matches exactly one of the field's options; otherwise it is left blank and flagged; the plugin never selects 'I prefer not to answer' on its own." US-3.2's first criterion becomes: "Given a sponsorship radio group that the plugin recognizes as a sponsorship question, When the page is filled, Then the plugin selects her fixed answer exactly." Both changes are logged in `audit.md` as a requirements clarification approved by you.

B) No: the requirements stay as they are, and U2's business rules explain how "exact question match" is read

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the requirement should say what the plugin does; leaving the old wording invites a later reviewer to read it as Q12 B.

[Answer]: Yes, clarify the wording. Please apply your proposed wording to FR-3.3 in requirements.md and to US-3.2 in stories.md, with a change-log entry in each and an audit entry, and show me the new text in your completion message.
