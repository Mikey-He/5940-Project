# U4 Rule Learning - Functional Design Plan

**Unit**: U4 Rule Learning (step 4 of the build order U1, U6, U2, U4, U5, U3; owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u4-rule-learning`, created 2026-12-16 from `main` after U2's merge (pull request #4)
**Stage**: CONSTRUCTION - Functional Design
**Approval**: Mikey He answers the questions and approves this stage gate; Eesha Kamran reviews the finished stage afterwards on `main` (working agreement 4).
**Inputs**: `unit-of-work.md` (U4), `unit-of-work-story-map.md`, `components.md` and `component-methods.md` (C3, C11, C12, C17), `services.md` (S2, S4), `requirements.md` (FR-5, NFR-2.4, NFR-2.7, NFR-5.3, NFR-5.4, SC2 to SC4), `stories.md` (US-5.1, US-5.2, US-9.2, US-10.3), U1 design and code (`domain-entities.md` 3.1, 3.5, 4, 5; BR-FP; BR-LBL-7; `src/core/schema.ts` `RuleStepSchema` and `RuleSchema`; `src/core/fingerprint.ts`; the `propose_rule` and `list_rules` stubs), U2 design and code (confirmed-only profile, flattened keys `section.field`, the sensitive and immigration classifier, `delete_my_data`), U6 fixtures and scoring (`taughtControls`, BR-FORM-10 `form-3-changed`, BR-SC2, BR-SC3, BR-SC4, the U4 row of `business-logic-model.md` section 7)
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Unit Context (Step 1 analysis)

- **Stories**: U4 is primary for US-5.1, US-5.2, US-9.2 and US-10.3. It supports SC2 (learning), SC3 (no profile values in rules) and SC4 (a changed control is caught and its rule disabled).
- **Components**: C3 Teach-a-Fix Skill, C11 Rule Service, the rest of C12 Rule Core (reference resolution, sanitizer, personal-data scan), C17 replay harness.
- **Tools**: `propose_rule` and `list_rules`. Their inputs, the `rules` table and the error codes `RULE_SCHEMA_INVALID` and `PERSONAL_DATA_FOUND` are fixed by U1.
- **Already decided, not asked again**:
  - The five step types, 1 to 20 steps per rule, `target` 1-300 characters, `value` at most 300 characters (U1 `RuleStep`, NFR-2.7). Rules are data interpreted as these step types; no `eval` or `new Function`.
  - The control fingerprint (U1 BR-FP): the server computes it, Claude never sends one. It has no entry index, so a rule taught on the first education entry also matches the second (BR-FP-4). It ignores option lists of comboboxes. Version changes make old rules stop matching (BR-FP-8).
  - Only C10 (U3) turns an index-free profile key into an indexed one using the field's section (BR-LBL-7).
  - Rules are personal and stay on the laptop (FR-5.6); `delete_my_data` already deletes them (U1, U2).
  - Only confirmed profile records are used (FR-1.6, U2); errors and logs never contain a value (BR-VAL-3, NFR-2.4, U2's P-U2-11 pattern).
  - SC4's fixture: `form-3-changed` keeps the school combobox's label and type (same fingerprint) but opens its list after three characters and chooses with Enter, so the taught rule must fail its read-back (U6 BR-FORM-10, BR-SC4-1).
  - SC3 searches the `rules` table for every applicant value of at least 4 characters, case ignored, phone numbers also as digits (U6 BR-SC3-2).
  - The Playwright replay runs on Ubuntu only (U1-COMP-4) and reuses U6's page server and Playwright setup.
- **Consumers**: U3 builds `plan_fill` and `record_fill_result`, and uses U4's rule lookup, step resolution and `noteReadBack`; U6 scores SC2 to SC4 on the stored rules and runs.

### Gaps found (each one is a question below)

- The reference format is written three ways: `{{profile.education[0].school}}` (US-5.1), `{{profile.education.school}}` (U1 `RuleStep`) and `{{contact.country}}` (U1's `propose_rule` sample) (Q1).
- What a step value may be beyond a profile reference: FR-5.3 allows option labels read from the page, but a rule with a literal "Bachelor's Degree" only works for one applicant, and many values (a degree level, a written-out state) are Claude's decision, not a profile value (Q2).
- What `target` means, so that the same rule works on another form with the same fingerprint and can be run both by Claude in the browser and by the Playwright replay (Q3).
- US-5.1 says the student types part of the school name (Q4).
- What the sanitizer does with a literal personal value, and what the scan covers (Q5).
- Which fields may get a rule: sensitive, immigration, upload and open-question fields (Q6).
- What a valid rule must contain, how long `wait_for` waits, and how a read-back is judged (Q7).
- What happens on re-teaching, on an identical proposal and on a failed read-back (Q8).
- `list_rules` returns only IDs and fingerprints, so the student cannot tell rules apart (Q9).
- How Claude captures a demonstration it cannot watch, and when teaching is offered (Q10).
- Where the "example taught rules" for the CI replay come from (Q11).
- How `plan_fill` (U3) chooses between a rule and the other actions (Q12).

## Plan

- [x] Step 1 - Analyze unit context (done above, 2026-12-16)
- [x] Step 2 - Mikey He answers the questions below; answers checked for gaps and contradictions; clarification questions if needed
  - 2026-12-16: all 12 answered A by Mikey He, each with a reason; no vague answer and no contradiction, so no clarification questions. Q11 adds a note: the demo video also teaches one rule live.
- [x] Step 3 - `domain-entities.md`: reference format, step value kinds, target vocabulary, stored rule (with any U1 contract change, recorded in the U1 changes table of `aidlc-state.md`), the `list_rules` view, the example rule file
- [x] Step 4 - `business-rules.md`: rule shape, field eligibility, sanitizer and personal-data scan, uniqueness and re-teaching, read-back judgment and disabling, rule choice in planning, privacy rules for logs and errors, testable properties (PBT-02, PBT-03)
- [x] Step 5 - `business-logic-model.md`: the teach-a-fix conversation step by step, `propose_rule` and `list_rules` logic, rule use and disabling across a fill run (the U3 contract), the replay harness for applicants A, B and C and the changed control
- [x] Step 6 - `frontend-components.md`: not applicable (U4 has no page or UI component; the skill is a conversation in Claude Code); recorded as N/A in the completion message
- [x] Step 7 - Requirements and stories impact check (working agreement 1); extension compliance summary; completion message; Mikey He's approval recorded in `audit.md` with his name
  - 2026-12-16: `domain-entities.md`, `business-rules.md` and `business-logic-model.md` written in `construction/u4-rule-learning/functional-design/`; `frontend-components.md` N/A (no UI). Impact check: requirements version 2.8 (FR-5.2 targets, FR-5.3 value kinds) and US-5.1's first two criteria reworded (whole name, no entry index), with a construction note; no other change to `requirements.md` or `stories.md`. U1 contract changes recorded in U1 `domain-entities.md`, `component-methods.md` and the U1 changes table; `services.md` S4 and `unit-of-work.md` U4 updated; U6 change request 7 recorded in U6 `domain-entities.md` and `business-logic-model.md`. Compliance summary in `business-rules.md` section 12. Waiting for Mikey He's approval.
  - 2026-12-16: approved by Mikey He with one addition, made design first: the `list` target's fallback when the control has neither `aria-controls` nor `aria-owns` (BR-RSH-6; `domain-entities.md` section 3), covered by a fixture case (U6 change request 8: form 2's degree dropdown without a link) and an executor test (BR-RPL-7). No impact on `requirements.md` or `stories.md` (FR-5.2's three targets are unchanged).

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How is a profile reference written in a rule step?

A) Index-free, as in U1's `RuleStep`: `{{profile.education.school}}`, using the flattened profile keys (`section.field`). The entry index comes from the field being filled, through C10's section rule (BR-LBL-7), so one rule serves every education or experience entry, as the fingerprint already does (BR-FP-4). US-5.1's second criterion and U1's `propose_rule` sample are reworded to this form.

B) Indexed, as US-5.1 writes it: `{{profile.education[0].school}}`. A rule then fills only the entry it was taught on, although its fingerprint also matches the other entries.

C) Without the `profile.` prefix: `{{education.school}}`

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the fingerprint deliberately ignores the entry index, so the reference must too; otherwise a rule taught on the first school types that school into the second school's field.

[Answer]: A. Index-free references. The fingerprint ignores the entry index on purpose, so a rule taught on my first school must not type that school into my second school's field. (Mikey He, 2026-12-16)

## Question 2
What may a step's `value` be?

A) One of three things: a profile reference (Question 1); `{{field.value}}`, the value already decided for this field in this run (a profile value, or Claude's choice such as a degree level or a written-out state), which Claude puts in at fill time; or a literal that equals one of the `options` sent with the proposal (an option label read from the page). Anything else is `RULE_SCHEMA_INVALID`. FR-5.3 is reworded to include `{{field.value}}`.

B) As FR-5.3 is written: profile references and option labels only. A rule for a control whose value Claude decides (the degree dropdown) holds a literal option and works only for the applicant who taught it.

C) Profile references only: no literals at all

D) Other (please describe after [Answer]: tag below)

Recommendation: A - a rule should record how to operate a control, not which answer to choose; `{{field.value}}` keeps the degree dropdown rule working for every applicant without storing anything personal, and requiring a literal to be one of the proposal's options proves it came from the page.

[Answer]: A. Profile references, {{field.value}}, or a literal that is one of the proposal's options. A rule should record how to operate a control, not which answer to pick, so the degree dropdown rule works for every applicant. (Mikey He, 2026-12-16)

## Question 3
What does a step's `target` name?

A) A fixed word for a part of the control, independent of the page: `control` (the field's own input or button), `list` (the open option list, wherever the page puts it, including at the end of the page body), `option` (the option in the open list whose text equals the step's value). Claude and the Playwright replay each find these parts the same way. Anything else is `RULE_SCHEMA_INVALID`.

B) A CSS selector recorded from the page, scanned for personal data. It can break on another form with the same fingerprint, and it can hold page-specific IDs.

C) A plain-language description that Claude interprets ("the search box under School"). The replay cannot run it.

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the fingerprint matches the same kind of control on different forms, so the target must not depend on one page; three fixed words can hold no personal data, and the replay can run exactly what Claude runs.

[Answer]: A. Fixed words: control, list, option. In my checkpoint 3 manual check the dropdown's list was rendered at the end of the page body, so the target must find the list wherever the page puts it, not rely on one page's selectors. (Mikey He, 2026-12-16)

## Question 4
US-5.1 has Maya type part of her school's name before choosing it. How is a partial value stored?

A) It is not: a `type` step always types the whole value. Searchable lists filter on the whole name as well as on a part of it, and `form-3-changed` (three characters before the list opens) is still caught by the read-back. US-5.1's first criterion is reworded to "typing the name".

B) A modifier on the reference, such as `{{profile.education.school|first:4}}`, typing only the first characters

C) Other (please describe after [Answer]: tag below)

Recommendation: A - typing the whole value works on every fixture control, needs no extra syntax to check and sanitize, and SC4 does not depend on it.

[Answer]: A. Always type the whole value. It works on every fixture control and needs no extra syntax to check. (Mikey He, 2026-12-16)

## Question 5
What do the sanitizer and the personal-data scan do?

A) The sanitizer first replaces a step value that equals a confirmed profile value (case and spacing ignored) with that value's reference, and says how many it replaced. The scan then refuses the rule with `PERSONAL_DATA_FOUND` if any step value or target, or the stored field label, still contains a profile value or a saved answer of at least 4 characters (case ignored; phone numbers also as digits only), the same terms SC3 searches. The error names the step and part (`steps[1].value`), never the value.

B) No replacement: any literal profile value is refused with `PERSONAL_DATA_FOUND`, and Claude must send the rule again with references

C) The scan checks only whole values, not values contained in longer text

D) Other (please describe after [Answer]: tag below)

Recommendation: A - replacing exact matches saves a round trip when Claude writes "Cornell University" instead of the reference, and scanning for the same terms SC3 uses means a rule that passes the scan also passes SC3.

[Answer]: A. Replace exact profile matches with references, then scan with the same terms SC3 uses, so a rule that passes the scan also passes SC3. (Mikey He, 2026-12-16)

## Question 6
Which fields may get a rule?

A) Any field except: a field the sensitive guard or the immigration phrase list classifies (its answer is the student's to approve every time), a file upload, and an open question (a `textarea` or a field with a word limit, which saved answers handle). `propose_rule` refuses those with `RULE_SCHEMA_INVALID` and a plain message.

B) Any field the student wants

C) Only fields whose label maps to a profile key in the label table

D) Other (please describe after [Answer]: tag below)

Recommendation: A - a rule fills a field without asking, so it must never cover a question that needs the student's approval or a written answer; uploads already have their own action.

[Answer]: A. No rules for sensitive, immigration, upload or open-question fields. A rule fills without asking, and those answers must stay the student's decision every time. (Mikey He, 2026-12-16)

## Question 7
What must a valid rule contain, and how is its read-back judged?

A) At least one `type` or `select_option` step, and exactly one `read_back` step, on `control`, as the last step. `wait_for` waits at most 5 seconds for its target to appear and fails the step after that. The read-back passes when the shown value equals the expected value after trimming, joining runs of spaces and ignoring case; month dates compare as month and year. C12 provides this comparison as one shared function, and U3 uses the same one for every field.

B) As A, but the read-back must match exactly, character for character

C) As A, but the read-back passes when the shown value contains the expected value

D) Other (please describe after [Answer]: tag below)

Recommendation: A - a rule that never reads back could fail silently, which US-9.2 forbids; the normalized comparison ignores harmless display differences without letting a different school pass, and one shared function keeps rule and non-rule fields judged alike.

[Answer]: A. At least one type or select step and one read-back step last, with the normalized comparison shared with U3. A rule that never reads back could fail silently. (Mikey He, 2026-12-16)

## Question 8
What happens on re-teaching, on a repeated proposal and on a failed read-back?

A) At most one enabled rule per control fingerprint. A new proposal for a fingerprint that has an enabled rule disables the earlier rule (`disabled_at` set, kept for history) and becomes the active rule. A proposal identical to the enabled rule (same fingerprint and steps) returns the existing `ruleId`. The first failed read-back disables the rule (FR-5.5); a read-back with no value (`null`) or a step that could not run counts as failed. A disabled rule is never enabled again: the student teaches a new one.

B) Several enabled rules per fingerprint; the newest is used, and the others are tried if it fails

C) As A, but a rule is disabled only after two failed read-backs in a row

D) Other (please describe after [Answer]: tag below)

Recommendation: A - one active rule per control makes plan_fill's choice certain, keeping the disabled rule leaves the evidence SC4 checks, and disabling on the first failure is what FR-5.5 and US-9.2 ask.

[Answer]: A. One enabled rule per fingerprint, disabled on the first failed read-back and never re-enabled. That matches FR-5.5 and keeps the evidence SC4 checks. (Mikey He, 2026-12-16)

## Question 9
What does `list_rules` show?

A) For each rule: its ID, the field label and type it was taught on, its number of steps, whether it is enabled, when it was created, when it was disabled, and its failure count, newest first. The `rules` table gains `label` and `field_type` columns (migration 3, a U1 contract change); the label is scanned like the steps (Question 5).

B) What U1 defined: ID, enabled and control fingerprint only

C) As A, plus the steps themselves with references shown as plain words ("your school")

D) Other (please describe after [Answer]: tag below)

Recommendation: A - a fingerprint means nothing to a student; the label and dates let Claude say "your fix for School, disabled yesterday after the form changed" (US-9.2), while the steps stay with the skill's own explanation.

[Answer]: A. Show the label, type, dates and failure count, with migration 3. A fingerprint means nothing to a student; "your fix for School, disabled yesterday" does. (Mikey He, 2026-12-16)

## Question 10
How does Claude capture the student's demonstration, and when is teaching offered?

A) The student guides and Claude acts: the student says what to do one step at a time ("type my school", "wait for the list", "click the matching option"), Claude does each step with the browser tools and records it as one of the five step types, then reads the value back. If the read-back passes, Claude shows the steps in plain words (references as "your school") and calls `propose_rule` only when the student says to save. Teaching is offered for a flagged or failed field in the review list, and whenever the student asks.

B) The student does the steps by hand; afterwards Claude reads the page's final state and works out the steps

C) Claude tries steps on its own until one works, and the student approves the result

D) Other (please describe after [Answer]: tag below)

Recommendation: A - Claude cannot see the student's clicks, so the steps it records must be ones it performed; acting step by step also proves the rule works before it is saved, and nothing is saved without the student's yes.

[Answer]: A. The student guides, Claude acts one step at a time and records only what it actually did, then reads back and asks before saving. Claude can't see the student's own clicks, so this is the only way the saved steps are proven to work. (Mikey He, 2026-12-16)

## Question 11
Where do the "example taught rules" for the CI replay (US-10.3, NFR-5.4) come from?

A) A committed file `fixtures/rules.json` with applicant `a`'s two taught controls (`searchable_school` and `custom_dropdown`, U6 `taughtControls`), written by hand in Code Generation and checked with the same schema and scan as `propose_rule`. The Playwright replay runs them on the fixture forms for applicants A, B and C with each applicant's profile and expects the answer key's values; on `form-3-changed` it expects the school rule's read-back to fail (SC4 in CI). This is U6 change request 7 (a new fixture file).

B) Rules recorded from a real teaching session in Claude Code and committed after the session

C) Rules built inside the test code only, with no fixture file

D) Other (please describe after [Answer]: tag below)

Recommendation: A - a committed file can be checked and reviewed like the other fixtures, and running it for all three applicants proves the references and `{{field.value}}` (Question 2) work beyond the student who taught them.

[Answer]: A. A committed fixtures/rules.json replayed in CI for all three applicants (U6 change request 7). For the demo video we will also teach one rule live, because that is the feature we want to show. (Mikey He, 2026-12-16)

## Question 12
How does `plan_fill` (built in U3) choose a rule for a field?

A) In this order: a sensitive, immigration, upload or open-question field gets its own action first (Question 6). Otherwise, if an enabled rule has the field's control fingerprint and every profile reference in it resolves to a confirmed value for this field's entry, the field gets a `rule` action with the resolved steps. If a reference does not resolve, the field is planned as if there were no rule, and the rule stays enabled. U4 provides the lookup and the resolution; U3 calls them.

B) A rule is used only for a field that failed in an earlier run; other fields are planned from the profile first

C) Other (please describe after [Answer]: tag below)

Recommendation: A - US-5.2 asks for a `rule` action whenever the fingerprint matches, the safety actions must always win, and a missing profile value is not the rule's fault, so it should not disable it.

[Answer]: A. Safety actions first, then a matching enabled rule when every reference resolves; an unresolved reference plans the field as if there were no rule and keeps the rule enabled. (Mikey He, 2026-12-16)
