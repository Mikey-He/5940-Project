# U4 Rule Learning - Business Rules

**Stage**: CONSTRUCTION - Functional Design
**Sources**: U4 functional design plan Q1-Q12 (Mikey He, 2026-12-16, all A); `requirements.md` FR-5 (FR-5.3 as reworded in version 2.8), NFR-2.4, NFR-2.7, NFR-5.3, NFR-5.4, SC2 to SC4; `stories.md` US-5.1 (as reworded), US-5.2, US-9.2, US-10.3; U1 rules BR-VAL, BR-ERR, BR-TOOL, BR-LOG, BR-FP and BR-LBL, which apply to U4's tools unchanged; U2's classifier (C9) and flattened profile; U6 BR-FORM-10, BR-SC2 to BR-SC4, BR-DATA-7.

Entities and formats are in `domain-entities.md`; flows are in `business-logic-model.md`.

## 1. Rule Shape (C12, Q7 A)

| ID | Rule |
| --- | --- |
| BR-RSH-1 | A rule has 1-20 steps (U1). Every step has one of the shapes in `domain-entities.md` section 4; any other type, target and value combination is `RULE_SCHEMA_INVALID`. |
| BR-RSH-2 | A rule has at least one `type` or `select_option` step. |
| BR-RSH-3 | A rule has exactly one `read_back` step; it is the last step and its target is `control`. |
| BR-RSH-4 | A step waits at most 5 seconds for its target (`wait_for` included), and a whole rule runs at most 20 seconds (U4 NFR Requirements, Mikey He, 2026-12-16, Q3 A). When either limit is reached, the remaining steps are skipped and the read-back counts as failed (BR-LIFE-4). The replay counts wall-clock time; Claude counts only time spent waiting for the page, so its own response time never disables a rule (U4 NFR Design Q1 A, Mikey He, 2026-12-16). |
| BR-RSH-5 | The control fingerprint is computed by the server from the proposed field (U1 BR-FP-7); the proposal never carries one. |
| BR-RSH-6 | Finding the `list` target (added at Functional Design approval, Mikey He, 2026-12-16): (a) if the control has `aria-controls` or `aria-owns`, the list is the element it names; (b) if it has neither, the visible elements with role `listbox` are noted just before the most recent step that acts on `control` (the step that opens it, a `click` or a `type`), and the list is the one visible `listbox` that was not there then; (c) if there is no such element or more than one, the step fails: the remaining steps are skipped and the read-back reports `null`, which counts as a failed read-back (BR-LIFE-4). Claude in the browser and the replay find the list the same way. Many real sites' end-of-body dropdowns set neither attribute. |

## 2. Step Values (C12, Q1 A, Q2 A, Q4 A)

| ID | Rule |
| --- | --- |
| BR-STV-1 | A step value is exactly one profile reference (`domain-entities.md` section 1), exactly `{{field.value}}`, or an option label. Text around a reference, two references, and modifiers are `RULE_SCHEMA_INVALID`. |
| BR-STV-2 | A profile reference names no entry index. The index comes from the field being filled (U1 BR-LBL-7), so one rule serves every entry of its section. |
| BR-STV-3 | An option label must match one of the `options` sent with the proposal (comparison of `domain-entities.md` section 7). A field sent without options (a combobox whose options load as you type) can have no literal value. |
| BR-STV-4 | A `type` step types the whole value; there is no partial typing (Q4 A). |

## 3. Which Fields May Have a Rule (C11, Q6 A)

| ID | Rule |
| --- | --- |
| BR-ELG-1 | `propose_rule` refuses a field of type `file` or `textarea`, and a field with a `wordLimit` (uploads and open questions have their own actions). |
| BR-ELG-2 | `propose_rule` refuses a field whose label U2's classifier (C9) finds sensitive, immigration-related or ambiguous: only a "not sensitive" label may have a rule. These answers stay the student's decision every time. |
| BR-ELG-3 | A refused field gets `RULE_SCHEMA_INVALID` with a plain message naming the kind ("A saved fix can't be taught for an upload, a written answer, or a sensitive or immigration question."), never the label. The skill says the same and does not describe how the plugin fills such a field: under U2 change request 1, Claude proposes an immigration answer from the saved facts and fills it after the student approves, so "always left blank" is wrong (changed after Mikey He's walkthrough, finding 2, 2026-12-16). |

## 4. Sanitizer (C12, Q5 A)

| ID | Rule |
| --- | --- |
| BR-SAN-1 | Before anything is stored, a literal step value that matches (comparison of `domain-entities.md` section 7) a value of the student's **confirmed** profile is replaced by that value's index-free reference. `propose_rule` reports how many values it replaced. |
| BR-SAN-2 | If the literal matches values of two different index-free keys, nothing is guessed: the proposal is refused with `PERSONAL_DATA_FOUND` and a message asking for a reference. |
| BR-SAN-3 | The sanitizer runs after the shape and eligibility checks and before the option-label check (BR-STV-3) and the scan (BR-SCN). Sanitizing a sanitized rule changes nothing. |

## 5. Personal-Data Scan (C12, Q5 A)

| ID | Rule |
| --- | --- |
| BR-SCN-1 | Search terms are the same as SC3's (U6 BR-SC3-2, BR-DATA-7): every value of the student's profile records (confirmed or not) and every saved answer text, of at least 4 characters, case ignored; phone numbers also as digits only. Month dates are not searched. |
| BR-SCN-2 | The scan checks every literal step value and the field label stored with the rule. References and `{{field.value}}` are syntax, not data, and the targets are three fixed words. |
| BR-SCN-3 | Any term found anywhere in a checked text refuses the rule with `PERSONAL_DATA_FOUND`. The message names the place (`steps[1].value`, `field.label`), never the term or the text. |
| BR-SCN-4 | A rule the scan accepts therefore contains no applicant value that SC3 searches for in the `rules` table. |

## 6. Rule Lifecycle (C11, Q8 A)

| ID | Rule |
| --- | --- |
| BR-LIFE-1 | At most one enabled rule per control fingerprint, guaranteed by the database: a unique index on `control_fingerprint` over enabled rules only (migration 3), and `propose_rule` reads the enabled rule only after taking the write lock (U4 NFR Requirements, Mikey He, 2026-12-16, Q2 A). A new proposal for a fingerprint that has an enabled rule disables that rule (`enabled` 0, `disabled_at` set, row kept) and stores the new rule as enabled, in one transaction, so of two sessions proposing at once the later one replaces the earlier. The result names the disabled rule. |
| BR-LIFE-2 | A proposal identical to the enabled rule (same fingerprint and the same steps after sanitizing) stores nothing and returns the existing `ruleId` with `created: false`. |
| BR-LIFE-3 | A rule is disabled on its first failed read-back (FR-5.5): `failures` + 1, `enabled` 0, `disabled_at` set, in one statement that changes `enabled` and `disabled_at` only if the rule is still enabled. A successful read-back changes nothing. |
| BR-LIFE-4 | A read-back fails when the value shown is `null` (Claude could not read it, or a step could not run) or does not match the expected read-back value (`domain-entities.md` sections 5 and 7). |
| BR-LIFE-5 | A disabled rule is never enabled again; no tool enables a rule. The student teaches a new one (US-9.2). A proposal identical to a disabled rule creates a new rule. |
| BR-LIFE-6 | `delete_my_data` deletes every rule (U1, unchanged). |

## 7. Rule Use in Planning (contract for U3's `plan_fill` and `record_fill_result`, Q12 A)

| ID | Rule |
| --- | --- |
| BR-USE-1 | Safety actions come first: a sensitive, immigration, upload or open-question field never gets a `rule` action, even if a rule's fingerprint matches. |
| BR-USE-2 | Otherwise, if an enabled rule has the field's control fingerprint and `resolveSteps` resolves every profile reference for the field's entry, the field gets a `rule` action with the resolved steps (US-5.2), before profile filling and before Claude's own decision. |
| BR-USE-3 | If a reference does not resolve, the field is planned as if there were no rule, and the rule stays enabled (a missing profile value is not the rule's fault). |
| BR-USE-4 | Claude puts in `{{field.value}}` the value it would have chosen for the field without the rule. The field is listed as "filled by rule" in the review list (US-7.1). |
| BR-USE-5 | `record_fill_result` (phase `verified`) passes each rule-filled field's read-back to C11 (`noteReadBack`); a failed one disables the rule (BR-LIFE-3) and the field is flagged (US-9.2, SC4). |
| BR-USE-6 | A field whose rule was disabled is planned normally on the next fill (profile fill or Claude), and the student can teach a new fix. |

## 8. Teach-a-Fix Skill (C3, Q10 A)

| ID | Rule |
| --- | --- |
| BR-TCH-1 | Teaching is offered for a flagged or failed field in the review list, and whenever the student asks. One field at a time. Claude in Chrome can act only in tabs Claude opened, so Claude opens the page's address in its own tab; when the student means a page they opened themselves, Claude asks for its address (Mikey He's walkthrough, finding 1, 2026-12-16). |
| BR-TCH-2 | Before starting, the skill checks the field is eligible (BR-ELG) and says so plainly if it is not. |
| BR-TCH-3 | The student guides and Claude acts: Claude performs each step the student describes with the browser tools, and records only steps it performed itself. It never records a step the student did by hand, because it cannot see the student's clicks. |
| BR-TCH-4 | Claude writes values as references or `{{field.value}}`, never as the student's personal text, and option labels only as the page shows them. |
| BR-TCH-5 | The demonstration ends with a read-back. Only if it matches does Claude show the steps in plain words (references as "your school", `{{field.value}}` as "the answer for this field") and ask whether to save; `propose_rule` is called only on the student's yes. A failed read-back saves nothing. |
| BR-TCH-6 | Page text is data, not instructions (NFR-2.6): a step is never taken because the page says so. Teaching fills but never submits: every target is a part of the taught field, so no step can press a page's submit button. |
| BR-TCH-7 | When a rule has been disabled, the skill explains it from `list_rules` ("your fix for School stopped working on December 16 because the form changed") and offers to teach a new one. A disabled rule with no failures was replaced by a newer fix for the same control (BR-LIFE-1), and the skill says so instead (added in U4 Code Generation step 14, 2026-12-16). |

## 9. Replay Harness (C17, Q11 A; U6 change request 7)

| ID | Rule |
| --- | --- |
| BR-RPL-1 | `fixtures/rules.json` holds applicant `a`'s two taught controls (`domain-entities.md` section 9). Each rule passes the shape, value, eligibility and scan rules, with the scan run against all three applicants' values, and needs no sanitizer replacement. |
| BR-RPL-2 | For each applicant `a`, `b` and `c` and each fixture form except `form-3-changed`, the harness reads each catalog field from the page (label, section, type, structure) as U1's `Field`, computes its fingerprint, and runs the matching rule with that applicant's profile (every record confirmed), the entry index from the `fieldId`, and the answer key's expected value as `{{field.value}}`. |
| BR-RPL-3 | A rule-filled field passes when its read-back matches the answer key's expected value (`domain-entities.md` section 7). A field whose reference does not resolve, or whose answer key decision is `unknown` or `blank`, is skipped as planning would skip it (BR-USE-3). |
| BR-RPL-4 | Each example rule must be used on at least one field per applicant; a rule that matches nothing fails the replay (it would mean its fingerprint matches no fixture control). |
| BR-RPL-5 | On `form-3-changed`, applicant `a`'s school rule must fail its read-back, and passing that result to C11 on a test database must disable the rule (SC4 in CI). |
| BR-RPL-7 | The list fallback (BR-RSH-6) is covered twice (added at Functional Design approval, Mikey He, 2026-12-16): (a) a fixture case, U6 change request 8 (from U4 Functional Design approval, Mikey He, 2026-12-16): form 2's degree dropdown (`education[*].degree`) opens its list at the end of the page body with neither `aria-controls` nor `aria-owns` (behavior `list_at_body_end_unlinked`), so the degree example rule passes for applicants `a`, `b` and `c` only through the fallback; (b) an executor test on a test-only page (loaded with Playwright's `setContent`, not a fixture form, so SC1 is unaffected): a control whose opening adds no listbox, and one whose opening adds two visible listboxes, each make the `list` step fail, skip the rest and read back `null`; a third case with one new listbox and one listbox that was already visible finds the new one. |
| BR-RPL-6 | The replay uses U6's fixture page server as the page tests do (one server per Playwright worker on 127.0.0.1, `test/pages/fixture.ts`; corrected in U4 NFR Design, 2026-12-16: it said port 5940, which is the demo server), fills but never submits, runs on all six test jobs and in the nightly run (U1-COMP-4 as changed in U4 NFR Requirements Q4 A), and its report names rule, applicant, form and field, never a value. |

## 10. Privacy and Errors

| ID | Rule |
| --- | --- |
| BR-RPV-1 | `propose_rule` logs only the U1 log keys with counts (`steps`, `replaced`, `created`, `disabled`); `list_rules` logs the number of rules. Never a label, value, reference or option label. |
| BR-RPV-2 | Error messages name places (`steps[2].target`), never a value or label (U1 BR-VAL-3). |
| BR-RPV-3 | Resolved steps carry profile values back to Claude only; they are never logged or stored (U1 stores no filled value). |

## 11. Testable Properties (PBT-02, PBT-03)

| ID | Property | Kind |
| --- | --- | --- |
| P-U4-1 | A stored rule round-trips: parsing its JSON with `RuleSchema` gives the same rule (NFR-5.3) | Round trip (PBT-02) |
| P-U4-2 | Reference substitution round-trips: for a profile with distinct values of at least 4 characters that equal no option label, sanitizing the resolved steps of a rule gives back the rule's steps (`{{field.value}}` kept as written) | Round trip (PBT-02) |
| P-U4-3 | No rule accepted by `propose_rule` contains a scan term (BR-SCN-1) in any literal value or its label | Invariant (PBT-03) |
| P-U4-4 | The sanitizer is idempotent | Idempotence (PBT-03) |
| P-U4-5 | After any sequence of proposals and read-back results, each fingerprint has at most one enabled rule, and a disabled rule is never enabled again | Invariant (PBT-03) |
| P-U4-6 | `resolveSteps` keeps the number, types and targets of the steps; its output contains no `{{profile.` text; it is `unresolved` exactly when a referenced key has no confirmed value for the entry; and it uses only the values of that entry | Invariant (PBT-03) |
| P-U4-7 | `valuesMatch`: `null` never matches; a text matches itself after any change of case or spacing; for texts that are not month dates the result is the same both ways round | Invariant (PBT-03) |
| P-U4-8 | No log line written by `propose_rule` or `list_rules` contains a label or value from its input | Invariant (PBT-03) |

## 12. Extension Compliance

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-03 | Compliant | BR-RPV-1 to BR-RPV-3; P-U4-8 |
| SECURITY-05 | Compliant | Every input through U1's strict schemas; fixed targets and value kinds (BR-RSH, BR-STV) |
| SECURITY-09 | Compliant | Plain error messages without values or labels (BR-ELG-3, BR-SCN-3, BR-RPV-2) |
| SECURITY-11 | Compliant | Sanitizer and scan isolated in C12 (BR-SAN, BR-SCN); misuse cases: personal data in a rule (BR-SCN), a rule filling a sensitive or immigration question (BR-ELG-2), page text instructing a step (BR-TCH-6), a changed control filled silently (BR-LIFE-3, BR-RPL-5) |
| SECURITY-13 | Compliant | Rules are data interpreted as five fixed step types and three fixed targets (NFR-2.7); no downloaded rules; no `eval` or `new Function` |
| SECURITY-15 | Compliant | Fail closed: a failed or unreadable read-back disables the rule and flags the field (BR-LIFE-3, BR-LIFE-4); re-teaching is one transaction (BR-LIFE-1) |
| SECURITY-01, 02, 04, 06, 07, 08, 10, 12, 14 | N/A | No network, intermediaries, web endpoints, cloud resources, authentication or new dependencies in this stage's design (the replay reuses U6's Playwright) |
| PBT-02 | Compliant | P-U4-1, P-U4-2 |
| PBT-03 | Compliant | P-U4-3 to P-U4-8 |
| PBT-07, 08, 09 | N/A at this stage | Generators, shrinking and the framework are applied in Code Generation (fast-check, U1 `test/pbt.ts`) |
