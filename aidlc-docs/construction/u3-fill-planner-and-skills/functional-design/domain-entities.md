# U3 Fill Planner and Skills - Domain Entities

Functional Design, 2026-12-16. Answers: plan Q1-Q16, all A (Mikey He, 2026-12-16), and the four items planned without a question, accepted as proposed. Plan: `aidlc-docs/construction/plans/u3-fill-planner-and-skills-functional-design-plan.md`.

U3 builds on entities other units already define and does not restate them:
- **U1**: `Field`, `PlannedAction`, `ReadBack`, `DecidedBy`, the run tables, labels and fingerprints, BR-RUN and BR-MEM.
- **U2**: the flattened profile, `classify`, `answerFor`, immigration proposals, answers, documents.
- **U4**: `Rule`, `ResolvedStep`, `resolveSteps`, `expectedReadBack`, `valuesMatch`.
- **U5**: `log_application`.

This document defines what U3 adds, and lists every change to U1's contract in section 12.

## 1. The Page as Claude Reports It

Claude reads the page in its own tab once (FR-2.1) and sends `plan_fill` one `Field` per control.

| Field key | What U3 expects |
| --- | --- |
| `ref` | Claude in Chrome's element reference, unique on the page |
| `label` | The label text as the page shows it (U6 pairs runs with forms by these labels) |
| `section` | Exactly as U4's teach-a-fix skill reads it: the text of the `h2` heading of the smallest part of the form that holds the field, such as "Education"; left out when there is none. An entry's numbered heading is never the section. The control fingerprint uses it, so a fix taught by U4 is found again *(corrected by U3 NFR Requirements Q1 A, Mikey He, 2026-12-16; it said the nearest heading, which gave "School 1" on form 3 and a fingerprint that never matched the taught fix)* |
| `entryHeading` | **New (NFR Requirements Q1 A):** optional. The text of the nearest heading inside that part, above the field, when it is not the `h2` itself, such as "Education 2" or "School 1". Used only for the entry number (section 2), never in a fingerprint |
| `type`, `options`, `wordLimit`, `structure` | As U1 defines them; `structure` is read as U4's teach-a-fix skill reads it, so fingerprints match (U4 open item, confirmed here) |
| `markedSensitive` | **New (Q12 A):** optional `true`. Claude sets it when a question asks for sensitive personal information the phrase lists missed. It can only add restriction (section 4) |

A page is a step of the form as the page shows it. Form 2's step heading is the page boundary (U6). A page with no field to fill, such as form 2's Review step, is not sent to `plan_fill` (Q13 A).

## 2. Section Kind and Entry Number (Q11 A)

| Term | Definition |
| --- | --- |
| Section kind | `contact`, `education` or `experience`, from the field's `section` by U1's `resolveSection`. When `section` is left out or does not resolve, from `entryHeading` the same way (U1's `normalizeHeading` removes one trailing number, so "Education 2" is `education`). When neither resolves, the label alone decides, as U1's BR-LBL-4 already allows |
| Entry heading number | The number at the end of the field's `entryHeading` ("School 1" gives 1), if any |
| Entry number | 0-based index into the profile's entries of that kind, which are confirmed records in résumé order (U2). It is the heading number minus 1 when there is one. Otherwise the fields of the same kind on the page are counted in page order: each new occurrence of a key already seen on the page starts the next entry |
| Profile key | U2's bracket form, `education[1].school`. U1's documents that write `experience.1.end_date` are corrected to this form (section 12) |
| Missing entry | An entry number with no profile entry: the field is blank and flagged "no such entry in your profile" |
| Section to add | For `education` and `experience`: profile entries that have no section on the page. `plan_fill` returns the count per kind (`sectionsToAdd`). It is counted only for a kind the page shows at least one field of, because the "Add" control sits inside that kind's section (BR-ENT-4); a page without the kind, such as a contact step, has nothing to add *(Code Generation step 5, 2026-12-16)* |

## 3. Planned Actions in U3

U1's eight action kinds are kept. What each means in a U3 plan:

| Action | Planned when | Value |
| --- | --- | --- |
| `sensitive` | `classify` gives a demographic category, `ambiguous` or `sensitive_unknown` (with `markedSensitive`) | `answerFor`'s option or text, or `null`: blank and flagged with a reason |
| `immigration` | `classify` gives `immigration` | None. Claude proposes from `get_immigration_facts` (U2 5.6) |
| `upload` | A file field (`kind` from the label: résumé or cover letter) | None. Claude calls `get_document` |
| `answer` | An open question (textarea or a word-limited field that no profile key fits) | None. Claude drafts or reuses an answer (U2 C8) |
| `rule` | An enabled rule has the field's fingerprint and its references resolve (U4 BR-USE-2) | Resolved steps. A `{{field.value}}` step is resolved with the profile value when the field has a profile key, and left as `{{field.value}}` for Claude's decision otherwise (Q6 A) |
| `fill` | The label maps to exactly one profile key, the entry exists, and the value fits the control (section 5) | The profile value, `source: "profile"` |
| `ask_claude` | Any other fillable field | None; `reason` says why (section 10) |
| `skip` | A field that must stay as it is: a missing entry, a control that cannot be filled (a password field, a hidden field), or a disabled control | None; `reason` says why; flagged |

The order of the checks is in `business-rules.md` BR-PLN-1.

**What the server can see of step (1)** *(Code Generation step 5, 2026-12-16)*: `Field` has no type, role or flag for a password, hidden or disabled control, so the server cannot recognise one. The fill skill therefore leaves those controls out of `plan_fill`, as the read-back script does (NFR Design 4); they are never typed either way (FR-2.7, BR-TAB-4). In code, the `skip` with "this control cannot be filled by the plugin" is given to a file field of no known kind (BR-PLN-4). No contract change is needed.

**A rule's `{{field.value}}` from the profile** *(Code Generation step 5)*: on a choice field with known options, the profile value is put in as the one option it matches (section 5). When it matches none or several, `{{field.value}}` is left for Claude, as for a field without a profile key.

## 4. Sensitive Mark

`markedSensitive: true` is passed to U2's `classify` as `claudeMarkedSensitive`.
- When no phrase list matches, the result is `sensitive_unknown`: blank and flagged, "sensitive question: answer it yourself".
- When a list matches, the list decides, exactly as without the mark.

The mark never turns a sensitive field into a normal one. A missed question is then also added to U2's phrase lists, as for labels.

## 5. Option Matching for Profile and Rule Values

A choice field (`select`, `radio`, `combobox`) with known options gets a `fill` from the profile only when exactly one option matches the profile value. An option matches when:
- U4's `valuesMatch` says so (case, spacing and punctuation ignored), or
- **the US state table** gives a match: a two-letter code and its full name (50 states and DC) count as the same value, so a profile `NY` matches the option "New York" (U2 CQ1, U6 BR-FORM-15).

No match, or two or more matches, turns the field into `ask_claude` with the reason "the options are worded differently". Claude then picks only an option that clearly means the confirmed fact (FR-2.3), and the choice is shown in the approval list. A choice field with unknown options gets `ask_claude` in the same way.

The same check applies to a value Claude gives for a rule's `{{field.value}}` on a choice field (Q6 A): it must be one of the field's options.

## 6. Kept Page State (memory only)

Next to U1's kept originals (BR-MEM), the server keeps for the current page:

| Kept | Comes from | Used for |
| --- | --- | --- |
| Original values | `record_fill_result` phase `filled` (U1) | `undo_page` |
| Expected values the server computed | `plan_fill`: a `fill` value, a `sensitive` value, a rule's expected read-back (U4 `expectedReadBack`) when the rule needs no `{{field.value}}` from Claude | The comparison in phase `verified` (Q9 A) |
| Approved values | `record_fill_result` phase `filled`: the values Claude will type that the server did not compute (section 7) | The comparison, and a rule's expected read-back when Claude decided `{{field.value}}` |
| The plan | `plan_fill` | Checking refs, outcomes, the review list |

All of it lives in memory, keyed by run and page, in the owning process only. It is cleared exactly when the originals are cleared, and is never stored, logged or returned (BR-MEM-1 to 3, extended).

## 7. Approved Values (new in phase `filled`)

`record_fill_result` phase `filled` gains an optional `approvedValues` list, one entry per field whose value the server did not compute:

| Key | Values |
| --- | --- |
| `ref` | A ref of the current plan, at most once |
| `value` | The text Claude will type or choose, at most 5,000 characters; for an upload, the file name |
| `decidedBy` | `claude` (an `ask_claude` field, or a rule's `{{field.value}}` that Claude decided), `answer` (a saved or drafted answer, including a saved answer Claude proposed for an `ask_claude` field *(Code Generation Clarification Question 1 A, requirements 2.13, 2026-12-16)*), `student` (an immigration answer the student approved, or any value the student changed in the approval list), `upload` |
| `changedByStudent` | Optional `true` for an immigration field whose proposal the student changed (for U2's count `immigration_changed_by_student`) |

A field that is planned `skip` gets no approved value and no original value; it is not typed. Its outcome is set as in section 8.

**Fields left untyped (`notTyped`, new in phase `filled`)** *(NFR Design, Mikey He, 2026-12-16)*: phase `filled` also gains an optional `notTyped` list. It has one entry `{ ref, reason }` for every planned field, other than a `skip`, that Claude deliberately leaves alone. Without it, the server could not tell a deliberate blank from a missing approved value. The reasons are:
- `student_skipped`: the student skipped it in the approval list.
- `claude_undecided`: an `ask_claude` field, or a rule's `{{field.value}}`, that Claude could not decide under FR-2.3 (no single confirmed fact, and no saved answer to the same question that fits).
- `long_value`: the field already holds a value over 5,000 characters, the bound for every value (NFR Design Q4 A).

A ref in `notTyped` has no original and no approved value, is not typed, and keeps nothing in memory. A ref may be in only one of `approvedValues` and `notTyped`. `originalValues` may be empty, for a page where every planned field is left untyped (Code Generation step 1).

## 8. Field Outcomes (`run_fields.outcome`, Q10 A)

| Code | Meaning | Review-list reason (examples) |
| --- | --- | --- |
| `ok` | Read back, and matches the expected or approved value (`valuesMatch`) | - |
| `flagged` | Planned blank or flagged (a `skip`, an `ask_claude` Claude could not decide, a `null` sensitive value, a flagged upload) | "no saved answer", "label needs its section", "no such entry in your profile" |
| `readback_mismatch` | Read back, and differs from what was expected | "the page shows a different value" |
| `not_checked` | The read-back was `null`: the value could not be read | "could not be checked" |
| `failed` | Claude could not perform the action: no matching option, a rule step timed out, the control did not respond. Claude reports it with `value: null` and `failed: true` (section 12) | "could not be filled" |
| `skipped` | In `notTyped` with `student_skipped` | "skipped by you" |

Fields in `notTyped` with `claude_undecided` or `long_value` get `flagged`, with the planned reason or `long_value`, whatever their read-back says.

Review-list reasons *(Code Generation step 6, 2026-12-16)*: a flagged field shows its planned reason (section 10). Two cases have no planned reason and get a fixed text: a field Claude left undecided whose plan gave no reason (an answer, an immigration question, an upload, or a rule's `{{field.value}}`) shows "left blank for you to fill"; a rule field whose rule was turned off on this page shows "the saved fix stopped working and was turned off" (BR-RFL-1). The other outcomes show "the page shows a different value", "could not be checked" and "could not be filled".

- **Already filled (Q13 A):** a field whose original value already matched its expected value was not typed. It is read back like the others and gets `ok`. The review list counts it as "already filled".
- **Fill sheet:** fields get `not_checked` (a filled value) or `flagged` (blank) when the run closes, because nothing is read back (US-9.4).

U6's scorer reads the codes as follows. This is U6 change request 12, section 12.

| Scorer list | Codes |
| --- | --- |
| flagged | `flagged`, `readback_mismatch`, `not_checked`, `failed`, `skipped` |
| failed | `readback_mismatch`, `failed` |
| read-back mismatch | `readback_mismatch` |

`run_fields.decided_by` is written in phase `verified` (in the fill sheet, at close):
- from the read-back's `decidedBy`;
- `rule` for a rule action;
- `none` for a field left blank.

## 9. Review List

Returned by `record_fill_result` phase `verified`, built by code from the plan, the approved values and the outcomes. It holds labels and reasons only, never values:

| Part | Content |
| --- | --- |
| `groups` | One list of labels per group (US-7.1): `profile`, `rule`, `claude`, `approvedByYou` (immigration and fields the student changed), `answers` (open questions, and `ask_claude` fields approved with `decidedBy: answer` *(Code Generation Clarification Question 1 A, requirements 2.13, 2026-12-16)*), `uploads`, `flagged` (each with its reason), `skipped`; and the count `alreadyFilled` |
| `disabledRules` | IDs of rules whose read-back failed on this page (U4 BR-USE-5) |
| `teachOffer` | Labels of flagged fields that U4's eligibility allows a fix for (Q16 A) |
| `ready` | `true` when no field is flagged, failed, mismatched or not checked |

Claude shows the review list in chat in plain words. On request it adds the values it typed, from the conversation, never from the server.

## 10. Reasons

Short fixed texts, at most 200 characters (U1), used in `ask_claude` and `skip` actions and in the review list:

| Code (for tests) | Text |
| --- | --- |
| `needs_section` | "label needs its section" (U1 BR-LBL-4) |
| `no_match` | "no profile fact for this label" |
| `options_differ` | "the options are worded differently" |
| `no_entry` | "no such entry in your profile" |
| `no_saved_answer` | "no saved answer" (U2, a demographic field) |
| `ambiguous` | "this question touches more than one sensitive topic" |
| `sensitive_unknown` | "sensitive question: answer it yourself" |
| `not_fillable` | "this control cannot be filled by the plugin" |
| `long_value` | "this field already holds a long text: check it yourself" (NFR Design Q4 A) |

## 11. Tool Results

| Tool | Result |
| --- | --- |
| `plan_fill` | `{ runId, pageIndex, pageFingerprint, plan, sectionsToAdd }`. `sectionsToAdd` is `{ section: "education" \| "experience", count }[]` and may be empty |
| `record_fill_result` phase `filled` | `{ state: "filled", alreadyFilled: ref[] }`: the refs whose original equals the expected or approved value, which Claude does not type |
| `record_fill_result` phase `verified` | `{ state: "verified", review: ReviewList }`. `disabledRules` is part of the review list |
| `undo_page` | `{ restore: { ref, value }[], state: "planned" }` (U1, unchanged) |
| `close_run` | `{ closed: true, runClosed: boolean }` (`runClosed` is `false` for `next_page`) |

## 12. Contract Changes

### Changes to U1 (recorded in `aidlc-state.md`)

| Change | Where | Source |
| --- | --- | --- |
| `Field.markedSensitive` (optional `true`) | `types.ts`, `schema.ts`, U1 `domain-entities.md` | Q12 A |
| `Field.entryHeading` (optional, at most 200 characters, like `section`); `section` keeps U4's reading | `types.ts`, `schema.ts`, U1 `domain-entities.md` | NFR Requirements Q1 A |
| `record_fill_result` phase `filled`: optional `approvedValues` (section 7); unknown or duplicate refs are `INVALID_INPUT` | `schema.ts`, U1 `component-methods.md` | Q9 A |
| Results of the four tools as section 11, and the `ReviewList` type | `types.ts`, `schema.ts`, U1 `component-methods.md` | Q5, Q9, Q10, Q13, Q16 A |
| State table: `plan_fill` with `runId` while the current page is `planned` plans the same page again and replaces its plan (after Claude adds a section, Q2 A); the page index stays | U1 `business-rules.md` BR-RUN | Q2 A |
| `ToolContext` gains the server's instance ID, its PID and the process check, so C5 can run U1's ownership check from a handler | `tools/registry.ts`, `lifecycle.ts` | Planned without a question, accepted |
| BR-MEM extended to the expected and approved values (section 6) | U1 `business-rules.md` | Q9 A |
| `ReadBack.failed` (optional `true`, only with `value: null`): Claude could not fill the field, as opposed to could not read it | `types.ts`, `schema.ts`, U1 `domain-entities.md` | Q8 A, Q10 A |
| `ReadBack.long` (optional `true`, only with `value: null`): the page holds a value over 5,000 characters | `types.ts`, `schema.ts`, U1 `domain-entities.md` | NFR Design Q4 A |
| `record_fill_result` phase `filled`: optional `notTyped` `{ ref, reason: "student_skipped" \| "claude_undecided" \| "long_value" }[]` (section 7) | `schema.ts`, U1 `component-methods.md` | NFR Design Q4 A; closes a gap in the approved contract |
| Profile keys written in the bracket form in U1's documents | U1 `component-methods.md` and others | Accepted |
| `run_fields.outcome` values: the six codes of section 8 | U1 `domain-entities.md` (the "defined by U3" note) | Q10 A |

### Changes to U6

| Change | Where | Source |
| --- | --- | --- |
| **Change request 12:** the scorer's outcome lists as section 8 replace the provisional ones. U3 confirms U6 `business-logic-model.md` 4.10 item 4 as final: no planned value is stored, so SC2's "needed a correction" stays as written there | U6 `business-logic-model.md` 4.10 items 1 and 4 and section 7 now; `demo/score/outcomes.ts` in U3 Code Generation | Q10 A, Q9 A |
| `fixtures/README.md` calls form 2 a "four-step wizard"; it has five steps (Review is step 5) | `fixtures/README.md` | Accepted |
