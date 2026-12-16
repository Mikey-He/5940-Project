# U5 Tracking and Ranking - Walkthrough Clarification Questions

**Stage**: CONSTRUCTION - U5 Code Generation, checkpoint 5 walkthrough findings (U5-TEST-6, Mikey He, 2026-12-16)
**Why these questions**: Mikey He's Windows walkthrough passed every line, but it found two points the U5 and U2 designs do not settle, plus one that is a U2 design gap. Findings 2, 5 and 6 are already fixed design first (BR-SKL-8, BR-SKL-9, `business-logic-model.md` 4, the track-applications skill and the walkthrough script). Nothing below is changed until it is answered.
**Answers**: Mikey He, 2026-12-16 (Question 1 A with one change: a résumé is not required; Questions 2 and 3 A). No gap or contradiction between the answers.

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Clarification Question 1 (finding 1: skills fit cannot see the student's skills)

U5 Functional Design Q16 A judges skills fit against the student's confirmed profile (`get_profile`; BR-SKL-6, BR-SKL-7). U2's profile holds only three sections:
- contact;
- education (school, degree, major, minor, dates, GPA);
- experience (company, title, location, dates).

It holds no skills list and none of a job's bullets. So in R3 Claude could not count C++ and ROS 2 from applicant `b`'s résumé, and it held the skills score at 75. It also said the research assistant job matches "Write and test motion-planning and navigation software in C++". The profile does not show that: it holds only the company, title and dates. The résumé does show it ("Wrote a ROS 2 path planner in C++ ..."), but Claude was told to judge from the profile, so the claim had no source it was allowed to use.

This matters for SC7: the video group judges their top-3 lists from the full résumé, while the plugin judges from much less.

How should skills fit be judged?

A) Against the registered résumé as well as the confirmed profile. Before judging, Claude calls `get_document` for the résumé (it returns the path only after checking the file is unchanged) and reads the PDF, as the set-up-profile skill already does. Nothing new is stored: the résumé text is used only for the judgement, never saved, logged or put in a tool input. A new rule says every claim about the student must come from the résumé or the confirmed profile; the quotes stay posting quotes, as now.
- **U5 changes** (design first): Q16 A's last bullet and BR-SKL-6 (skills fit against the résumé and the confirmed profile; the claim rule); BR-SKL-7 (ranking also needs a registered résumé that `get_document` accepts); `business-logic-model.md` 6.1 and 6.4; the rank-this-job skill and its test; the README; R3 re-run.
- **U2 changes**: none. `get_document` already returns a checked path, and the set-up-profile skill is unchanged.
- **Requirements**: FR-13.2 and US-12.2 are unchanged (they say what is judged, not from which source).

B) Add skills to U2's profile. Extraction gains a `skills` section (or a skills record), and experience records gain their bullets. The student confirms them like the other sections.
- **U1 changes**: `SectionSchema`, the profile record types and generators.
- **U2 changes**: the extraction and confirmation steps of the set-up-profile skill, `save_profile_records`, `confirm_profile_section`, `get_profile`, the dedupe keys and their tests, FR-1.4, and US-1.2 and US-1.3.
- **U6 changes**: possibly the fixture schema; the answer key is unaffected, because no form asks for skills.
- **U5 changes**: BR-SKL-6 wording and the rank skill.
- **Trade-off**: this is the most consistent with "only confirmed data is used", but it reopens two merged units and their walkthroughs. It is the largest change.

C) Keep the design, and only stop unsupported claims. Skills fit is judged from the confirmed profile alone (degrees, majors, job titles). The rank skill says to claim nothing the profile does not show.
- **U5 changes**: the rank skill's wording and the README (the score ignores listed skills).
- **U2 changes**: none.
- **Trade-off**: skills fit stays blind to the résumé's skills, so SC7 agreement with the video group is at risk.

D) Other (please describe after [Answer]: tag below)

Recommendation: A - Claude judges from the same résumé the video group reads, no new data is stored, no merged unit changes, and the new claim rule closes the evidence gap Mikey He found in R3.

[Answer]: A, with one change. Ranking must still work without a usable résumé. If no résumé is registered, or get_document refuses it because the file changed, Claude judges skills fit from the confirmed profile alone and tells the student that the skills score may be low because the résumé could not be read. So BR-SKL-7 should not make a résumé required. Reason: Claude then judges from the same résumé the video group reads, which keeps SC7 fair, nothing new is stored, and no merged unit has to be reopened. The new claim rule fixes the unsupported claim I found in R3. B would reopen U1 and U2 and their walkthroughs, which costs too much today, and C leaves the SC7 risk in place. (Mikey He, 2026-12-16)

## Clarification Question 2 (finding 3: Kestrel Bay's degree read as none)

What happened: in the résumé PDF, the Kestrel Bay entry reads "Exchange Semester in Control Systems". Applicant `b`'s fixture has degree `Exchange Semester`, and the answer key expects `Exchange Semester` for form 3's `education[2].degree`.

Why: this is a wording issue in the set-up-profile skill, inherited from U2's design, not a code issue. U2 has no extraction code: Claude reads the PDF itself (BR-PRO-1), and the server only stores what Claude sends. Since the U2 walkthrough fix (requirements 2.7), FR-1.4, BR-PRO-1 and the skill all describe an exchange semester as an entry "without a degree". Claude took that literally and left `degree` empty.

The effect: U3 would leave form 3's third Degree field blank, and SC1 would count it wrong.

What should change?

A) The U2 wording, design first. BR-PRO-1, U2 `business-logic-model.md` 2.2 and the set-up-profile skill say:
- `degree` is the credential line the résumé gives for the entry, even when it is not a degree (for example `Exchange Semester`);
- `degree` is left out only when the résumé gives none.

FR-1.4 keeps its meaning, and a note is added. This is done on this branch as a change to an earlier unit's files, listed in the U5 code summary. Eesha Kamran's macOS walkthrough of U2 covers it.

B) No change: the student corrects the degree when confirming the education section, as Mikey He did

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the fixture, the answer key and the résumé agree on `Exchange Semester`, and only the wording sends Claude the other way. A student should not have to catch this by hand.

[Answer]: A. Reason: the résumé, the fixture and the answer key all say "Exchange Semester", and only our wording sent Claude the other way. Without the fix, U3 would leave that Degree field blank and lose a point in SC1. (Mikey He, 2026-12-16)

## Clarification Question 3 (finding 4: preferences saved without being shown back first)

Check against U2's design: this does not differ from it. U2 `business-logic-model.md` 2.6 and the set-up-profile skill section 6 say:
- read the saved questionnaire;
- ask the FR-10.1 questions;
- show the weights and the No response cutoff;
- save the whole questionnaire.

Neither has a step that shows the student's answers back before saving. US-1.5 does not ask for one either. Claude followed the design. The gap is in the design itself, and it differs from the profile, whose sections the student confirms before they are used.

What should change?

A) Add a read-back to U2's design and skill, design first. Before `save_questionnaire`, Claude shows the whole questionnaire and saves only on the student's yes:
- roles, industries, locations (with the reminder to list every spelling, BR-HC-2);
- arrangements, minimum pay, company size, start date;
- must-haves, nice-to-haves, weights and cutoff.

This changes U2 `business-logic-model.md` 2.6, a BR-QST rule and the set-up-profile skill section 6, on this branch as a change to an earlier unit's files. There is no code change.

B) No change: the student can ask to see the preferences at any time

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the questionnaire decides every deal-breaker, and a misheard location or minimum pay silently caps scores at 35. Showing it back costs one message, and it matches how U5 names the student's own news back before saving.

[Answer]: A. Reason: the questionnaire decides every deal-breaker, so a misheard location or minimum pay would quietly cap scores at 35. One read-back message is worth it. (Mikey He, 2026-12-16)
