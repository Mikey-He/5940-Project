# U4 Rule Learning - Domain Entities

**Stage**: CONSTRUCTION - Functional Design
**Sources**: U4 functional design plan Q1-Q12 (Mikey He, 2026-12-16, all A); `requirements.md` FR-5 (FR-5.3 as reworded in version 2.8), NFR-2.7, NFR-5.3, NFR-5.4; `stories.md` US-5.1, US-5.2, US-9.2, US-10.3; U1 `domain-entities.md` (`RuleStep`, `Rule`, `rules` table, control fingerprint), U2 `domain-entities.md` section 3 (flattened profile), U6 `domain-entities.md` (`taughtControls`).

Rules are in `business-rules.md`; flows are in `business-logic-model.md`. Everything not named here (IDs, timestamps, the fingerprint, the error envelope) is U1's and unchanged.

## 1. Profile Reference (Q1 A)

A profile reference names a profile key without an entry index:

| Form | Example | Resolves to |
| --- | --- | --- |
| `{{profile.contact.<key>}}` | `{{profile.contact.email}}` | U2's flattened key `contact.email` |
| `{{profile.education.<key>}}` | `{{profile.education.school}}` | `education[i].school`, where `i` is the entry index of the field being filled |
| `{{profile.experience.<key>}}` | `{{profile.experience.company}}` | `experience[i].company`, as above |

- `<key>` is 1-64 characters of `[a-z0-9_]`. The section is `contact`, `education` or `experience`; nothing else.
- The entry index `i` is not part of the rule. It comes from the field being filled: U3's planner (C10) knows it from the field's section (U1 BR-LBL-7). The replay harness takes it from the fixture's `fieldId` (`education[1].school` has index 1).
- A reference resolves only against U2's flattened **confirmed** profile (FR-1.6). A key that is absent there does not resolve (section 5).
- Pattern of the whole reference: `^\{\{profile\.(contact|education|experience)\.[a-z0-9_]{1,64}\}\}$`.

## 2. Step Value (Q2 A)

A step's `value` (U1: optional text, at most 300 characters) is exactly one of:

| Kind | Written as | Meaning |
| --- | --- | --- |
| Profile reference | `{{profile.education.school}}` (section 1) | The student's confirmed value for this field's entry |
| Field value | `{{field.value}}` | The value already decided for this field in this run: the profile value, or Claude's choice for a choice control (a degree level, a written-out state). Claude puts it in at fill time; the server never stores or sees it in the rule |
| Option label | `Bachelor's Degree` | Literal text equal to one of the `options` sent with the proposal (an option label read from the page), compared as in section 7 |

A value is always the whole of one kind: no text around a reference, no two references, no modifiers (Q4 A: a `type` step types the whole value). Nothing else is accepted (`RULE_SCHEMA_INVALID`).

## 3. Step Target (Q3 A)

A step's `target` is one fixed word naming a part of the control, independent of the page:

| Target | Part of the control | How it is found |
| --- | --- | --- |
| `control` | The field's own input, select, or button | The element the field's `ref` names |
| `list` | The open option list | The element the control names with `aria-controls` or `aria-owns`. If the control has neither attribute, the one visible element with role `listbox` that appeared after the control was opened; if there is not exactly one, the step fails rather than guessing (BR-RSH-6) (added at Functional Design approval, Mikey He, 2026-12-16). It may be anywhere in the page, including at the end of the page body (U6 change request 3) |
| `option` | One option in the open list | The option in `list` whose text matches the step's value (section 7) |

U1's `RuleStep.target` (text 1-300) narrows to these three words (U1 contract change, section 9).

## 4. Allowed Step Shapes

| Step type | Target | Value | What it does |
| --- | --- | --- | --- |
| `type` | `control` | required | Clears the control and types the whole value |
| `click` | `control` | none | Clicks the control (opens a list, presses a dropdown button) |
| `click` | `option` | required | Clicks the option whose text matches the value |
| `select_option` | `control` | required | Chooses the matching option of a native select |
| `select_option` | `list` | required | Chooses the matching option in the open list |
| `wait_for` | `list` | none | Waits until the list is visible |
| `wait_for` | `option` | required | Waits until the matching option is visible |
| `read_back` | `control` | none | Reads the value the control shows |

Any other combination is `RULE_SCHEMA_INVALID`. Time limit and judgment are in `business-rules.md` (BR-RSH).

## 5. Resolved Step (output of `resolveSteps`)

U1's `ResolvedStep` = `{ type, target, value? }`, built for one field:
- A profile reference is replaced by the confirmed value of the field's entry (at most 1,000 characters, U1).
- `{{field.value}}` is kept as written; Claude replaces it at fill time.
- An option label is kept as written.

`resolveSteps(rule, profile, entryIndex)` returns either the resolved steps or `unresolved` (with the step positions only, never a key's value) when any profile reference has no confirmed value for that entry.

The **expected read-back value** of a rule is the value of its last value-setting step (`type`, `select_option`, or `click` on `option`), after resolution and after Claude puts in `{{field.value}}`.

## 6. Stored Rule (`rules`, C11)

U1's table with two new columns (Q9 A; migration 3, a U1 contract change):

| Column | Type | Note |
| --- | --- | --- |
| `id` | `rule_` ID | U1 |
| `control_fingerprint` | `cf_` + 16 hex | U1; computed by the server from the proposed field (BR-FP-7) |
| `label` | text 0-300 | New. The field's label as the page showed it (`School or University *`); scanned like the steps (BR-SCN) |
| `field_type` | U1 `Field.type` | New. The field's type (`combobox`, `select`, ...) |
| `steps` | JSON, 1-20 `RuleStep` | U1; stored after sanitizing (BR-SAN) |
| `enabled` | 0/1 | U1; at most one enabled rule per fingerprint (BR-LIFE-1) |
| `failures` | integer | U1; failed read-backs counted (BR-LIFE-4) |
| `created_at` | timestamp | U1 |
| `disabled_at` | timestamp or null | U1; set when the rule is disabled for a failed read-back or replaced by a newer rule |

Migration 3 adds `label` (default empty) and `field_type` (default `text`), and a unique index on `control_fingerprint` for rows with `enabled` = 1 only (U4 NFR Requirements, Mikey He, 2026-12-16, Q2 A; BR-LIFE-1). No rule can exist before U4 (`propose_rule` returned `NOT_IMPLEMENTED`), so the defaults only keep the migration safe. Rules hold no personal value: only references, `{{field.value}}` and option labels (SC3).

## 7. Read-Back Comparison (Q7 A, shared with U3)

`valuesMatch(expected, shown)` in C12, the one comparison used for rule read-backs and, in U3, for every field:
1. `shown` of `null` never matches.
2. Both sides: trim, replace every run of white space (including no-break spaces) with one space, lower-case.
3. If `expected` is a month date `YYYY-MM`, `shown` matches when it is the same month and year written as `YYYY-MM`, `MM/YYYY`, `M/YYYY`, or a month name or three-letter abbreviation followed by the year (`May 2027`, `may 2027`).
4. Otherwise the normalized texts must be equal.

The same comparison decides which option an `option` target or a `select_option` value means (section 3).

## 8. Results and Views

| Tool | Result | Notes |
| --- | --- | --- |
| `propose_rule` | `{ ruleId, created, replaced, disabledRuleId? }` | `created` false when an identical enabled rule exists (BR-LIFE-2); `replaced` counts literal values the sanitizer turned into references (BR-SAN-1); `disabledRuleId` names the earlier rule the new one replaced (BR-LIFE-1) |
| `list_rules` | `{ rules: RuleView[] }` | Newest first, at most 500 |

`RuleView` = `{ id, label, fieldType, stepCount, enabled, createdAt, disabledAt, failures }` (Q9 A). The steps are not listed; the skill explains a rule in plain words when the student asks (`business-logic-model.md` section 2).

## 9. Example Rules Fixture (`fixtures/rules.json`, Q11 A; U6 change request 7)

```text
{
  "about": "...",
  "rules": [
    {
      "name": "school-combobox",
      "taughtBy": "a",
      "taughtOn": { "formId": "form-3", "fieldId": "education[0].school" },
      "field": { Field as the replay reads it from the page },
      "steps": [ RuleStep, ... ]
    },
    { "name": "degree-dropdown", "taughtBy": "a", "taughtOn": { "formId": "form-2", "fieldId": "education[0].degree" }, ... }
  ]
}
```

- Exactly the two controls of applicant `a`'s `taughtControls` (U6: `searchable_school` and `custom_dropdown`).
- Written by hand in Code Generation from the fixture pages, and checked with the same schema, eligibility rule, sanitizer and scan as `propose_rule` (no replacement may be needed: the file must already use references).
- Synthetic, like every fixture (BR-DATA-1); it contains no applicant value (SC3).

## 10. Contract Changes (U1, recorded in the U1 changes table of `aidlc-state.md`)

| Change | U1 place |
| --- | --- |
| `RuleStep.target` is `control`, `list` or `option` (was text 1-300); `RuleStep.value` follows section 2 (checked by C12) | `domain-entities.md` 3.1, `src/core/schema.ts` |
| `propose_rule` result `{ ruleId, created, replaced, disabledRuleId? }` (was `{ ruleId }`); its registry sample uses a reference of section 1 | `domain-entities.md` 3.5, `component-methods.md`, `src/tools/registry.ts` |
| `list_rules` result `{ rules: RuleView[] }` (was `{ id, enabled, controlFingerprint }[]`) | `component-methods.md` |
| Migration 3: `rules.label`, `rules.field_type`, and a unique index on `control_fingerprint` for enabled rules | `domain-entities.md` 4 and 5.1, `src/db.ts` |
| `ResolvedStep.value` may be `{{field.value}}` | `domain-entities.md` 3.5 note |
