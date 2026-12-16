# U4 Rule Learning - Business Logic Model

**Stage**: CONSTRUCTION - Functional Design
**Sources**: U4 functional design plan Q1-Q12 (Mikey He, 2026-12-16, all A); `services.md` S2 and S4; rules in `business-rules.md`; entities in `domain-entities.md`.

## 1. Where the Logic Lives

| Component | Part | Pure or I/O |
| --- | --- | --- |
| C12 Rule Core | Reference syntax, step shapes, `sanitize`, `scanPersonalData`, `resolveSteps`, `valuesMatch`, eligibility check (uses C9's `classify`) | Pure, no I/O; shared with the replay so tests run what students run |
| C11 Rule Service | `propose`, `list`, `ruleFor(fingerprint)`, `noteReadBack` on the `rules` table | Database through U1's `db.ts` |
| C3 Teach-a-Fix Skill | The teaching conversation (section 2) | Conversation and browser tools |
| C17 Replay harness | `fixtures/rules.json` replay with Playwright (section 6) | Test code, CI |

## 2. The Teach-a-Fix Conversation (C3)

1. **Start.** From the review list, a flagged or failed field ("School or University: the plugin could not choose your school"), or the student asks to teach a fix. Claude opens the page's address in its own tab, asking the student for it when needed (BR-TCH-1), and checks the field is eligible (BR-ELG); if not, it says why and stops.
2. **Demonstrate.** The student says what to do, one step at a time. Claude does each step with the browser tools and keeps a record of it:
   - "Type my school" becomes `type` on `control` with `{{profile.education.school}}`.
   - "Wait for the list" becomes `wait_for` on `list`.
   - "Click the matching option" becomes `click` on `option` with `{{profile.education.school}}`.
   If a step does not work, Claude says so and the student tries another; failed attempts are not recorded.
3. **Read back.** Claude reads the value the control shows and compares it with the value it set (`valuesMatch`). If it does not match, nothing is saved (BR-TCH-5).
4. **Confirm.** Claude shows the steps in plain words, for example: "1. Type your school. 2. Wait for the list. 3. Click the option that matches your school. 4. Check the field shows it." It asks whether to save the fix.
5. **Save.** On the student's yes, Claude calls `propose_rule` with the field (as read from the page, with its options when it has any) and the steps, ending with `read_back` on `control`. It reports the result: saved; already saved (`created: false`); replaced the earlier fix (`disabledRuleId`); or refused, with the plain reason.
6. **Disabled rules.** When a fill disables a rule, or the student asks about fixes, Claude calls `list_rules` and explains in plain words (BR-TCH-7), then offers to teach again.

Example rules (the shapes of `fixtures/rules.json`):

```text
School combobox (form-3, education[0].school):
  type          control  {{profile.education.school}}
  wait_for      list
  click         option   {{profile.education.school}}
  read_back     control

Degree dropdown, list at the end of the page body with no aria-controls (form-2, education[0].degree):
  click         control
  wait_for      list
  select_option list     {{field.value}}
  read_back     control
```

The degree rule works for every applicant because `{{field.value}}` is the option Claude decides for the field (for applicant `b`, "Master's Degree"), not the option applicant `a` chose.

## 3. `propose_rule` (C11 with C12)

In this order; the first failure stops the call and nothing is stored:
1. U1 validates the input (`Field`, 1-20 `RuleStep`).
2. Step shapes and rule shape (BR-RSH-1 to BR-RSH-3); step value kinds by syntax (BR-STV-1).
3. Field eligibility (BR-ELG-1, BR-ELG-2).
4. Sanitize literal values against the confirmed profile (BR-SAN-1, BR-SAN-2); count replacements.
5. Remaining literals must be option labels of the proposed field (BR-STV-3).
6. Scan literal values and the label (BR-SCN).
7. Compute the control fingerprint (U1). In one transaction: if an enabled rule with that fingerprint has the same steps, return it (`created: false`); otherwise disable it if there is one, and insert the new rule with `label` and `field_type` (BR-LIFE-1, BR-LIFE-2).
8. Log counts only (BR-RPV-1) and return `{ ruleId, created, replaced, disabledRuleId? }`.

## 4. `list_rules` (C11)

Read every rule, newest first (at most 500), and return `RuleView`s: ID, label, field type, step count, enabled, created and disabled times, failures. No steps, no fingerprint.

## 5. Rules Across a Fill Run (the contract U3 builds on)

```text
for each field on the page (plan_fill, C10):
  if the field is sensitive, immigration, upload or an open question:
      plan its own action                                   (BR-USE-1)
  else:
      rule = C11.ruleFor(controlFingerprint(field))         (enabled rules only)
      if rule:
          steps = C12.resolveSteps(rule, confirmedProfile, entryIndex(field))
          if steps resolved:   plan { action: "rule", ruleId, steps }   (BR-USE-2)
          else:                plan as if there were no rule            (BR-USE-3)
      else:
          plan from the profile or for Claude, as before

Claude fills: for a rule action it runs the steps, putting the value it decides
for the field in place of {{field.value}}, then reads every field back.

record_fill_result, phase "verified" (U1, U3):
  for each read-back with decidedBy "rule":
      success = C12.valuesMatch(expected, shown)
      C11.noteReadBack(ruleId, success)                     (BR-LIFE-3, BR-LIFE-4)
      if not success: the field is flagged and the rule is listed in disabledRules
```

U1's `record_fill_result` result already has `disabledRules`; U3 fills it from `noteReadBack`.

## 6. Replay Harness (C17)

1. Check `fixtures/rules.json` (BR-RPL-1): schema, shapes, value kinds, eligibility, scan against applicants `a`, `b` and `c`, and that sanitizing replaces nothing.
2. Start U6's page server. For each applicant and each form except `form-3-changed`, open each page, read each catalog field as a `Field`, compute its fingerprint and find the example rule with that fingerprint (BR-RPL-2).
3. Resolve the steps with the applicant's profile and the field's entry index; use the answer key's expected value for `{{field.value}}`. Skip fields that would not get a rule (BR-RPL-3).
4. Run the steps with Playwright, each waiting at most 5 seconds (BR-RSH-4), read the value back, and compare with the answer key's expected value (`valuesMatch`).
5. Check that every example rule was used on at least one field for each applicant (BR-RPL-4). Form 2's degree dropdown has no `aria-controls` or `aria-owns` (U6 change request 8), so the degree rule passes only through the list fallback (BR-RSH-6); the executor test covers no new list and two new lists (BR-RPL-7).
6. For applicant `a` on `form-3-changed`, run the school rule: the read-back must fail; pass the result to C11 on a test database and check the rule is disabled (BR-RPL-5).
7. Never submit a form. Write a report naming rule, applicant, form and field, with pass or fail (BR-RPL-6).

## 7. How U4 Is Used by Other Units

| Unit | Uses |
| --- | --- |
| U3 | `ruleFor`, `resolveSteps`, `valuesMatch` (for every field's read-back) and `noteReadBack` in `plan_fill` and `record_fill_result` (section 5); the review list's "filled by rule" group |
| U6 | SC2 (fewer corrections after teaching), SC3 (the `rules` table holds no applicant value, guaranteed by BR-SCN-4), SC4 (the disabled rule on `form-3-changed`); `fixtures/rules.json` (change request 7); the scenario's step 3 teaching, which the demo video also shows live (Q11 note) |
| U1 | Contract changes in `domain-entities.md` section 10 |

## 8. Open Items for Code Generation

- Exact plain-language wording of the skill's step descriptions and refusals (BR-TCH-5, BR-ELG-3).
- How the replay reads a page field's `structure` (role, tag, parts) so its fingerprint equals the one Claude's reading gives; U3 confirms the same reading when it builds `plan_fill`.
- The `Field` objects in `fixtures/rules.json` are taken from the pages by that same reading.
