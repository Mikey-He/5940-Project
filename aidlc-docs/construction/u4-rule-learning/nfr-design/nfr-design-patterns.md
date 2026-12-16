# U4 Rule Learning - NFR Design Patterns

**Unit**: U4 Rule Learning (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design
**Sources**:
- `u4-rule-learning-nfr-design-plan.md` (Q1-Q5, all option A, Mikey He 2026-12-16)
- U4 `nfr-requirements/`, with U4-PERF-2 reworded by Q1
- U4 `functional-design/`
- U1 and U2 `nfr-design/`, the baselines

**Scope rule (Mikey He, 2026-12-16)**: U1's and U2's patterns are reused where they apply (section 1). Only the patterns new for U4 are designed here (sections 2 to 7).

## 1. Reused U1 and U2 Patterns

| Pattern | Use in U4 | Satisfies |
| --- | --- | --- |
| U1 1.1: write transaction under the lock | `propose_rule` does all its reads and writes in one `withWrite` (section 2.2); `noteReadBack` is one conditional statement | U4-CONC-1, U4-REL-1 |
| U2: unique index as a backstop | Migration 3's partial unique index (section 2.1). Under `BEGIN IMMEDIATE` it cannot fire; if it ever does, the error is not handled as a normal case, and the fail-closed wrapper returns `INTERNAL_ERROR` with nothing written | U4-CONC-1 |
| U1 1.3: migrations under the lock, forward-only | Migration 3 in one transaction with its `user_version` | U1-REL-2 |
| U1 1.8, 5.1, 5.6: fail-closed wrapper, single validation gate, errors that reveal nothing | Unchanged for `propose_rule` and `list_rules` | U1-REL-1, U1-SEC-2, U1-SEC-12 |
| U1 3.1, 3.2: statement cache, indexes | U4 statements use the cache; `ruleFor` uses the partial index | U4-PERF-1 |
| U1 3.4, U2 7: performance test | Seed extended with 200 rules; `propose_rule` timed with a 20-step proposal (section 7.4) | U4-PERF-1 |
| U1 4: logging pattern | Only `tool`, `outcome`, `durationMs` and counts: `steps`, `replaced` (sanitizer replacements), `disabled` (0 or 1), `returned` | U4-SEC-2 |
| U2 6: search in memory over one read | The scan's term list (section 3) | U4-PERF-1 |
| U2 9: per-file coverage thresholds | Section 7.6 | U4-TEST-1 |
| U1 6: testability (shared generators, injected `now`, two-process harness) | Section 7 | U4-TEST-2, U4-TEST-4 |
| U6 5.2: page tests (Chromium, no retries, traces on failure, one fixture server per worker) | The replay and the executor tests are a second Playwright project (section 6) | U4-COMP-1 |

## 2. One Enabled Rule per Control (U4-CONC-1, U4-REL-1)

### 2.1 Migration 3

```text
migration 3 (one withWrite, user_version 2 -> 3):
  ALTER TABLE rules ADD COLUMN label TEXT NOT NULL DEFAULT ''
  ALTER TABLE rules ADD COLUMN field_type TEXT NOT NULL DEFAULT 'text'
  UPDATE rules SET enabled = 0, disabled_at = <now>
    WHERE enabled = 1 AND id NOT IN (the newest enabled rule of each control_fingerprint)
  CREATE UNIQUE INDEX idx_rules_one_enabled ON rules (control_fingerprint) WHERE enabled = 1
```

- Before U4, no tool writes rules, so the `UPDATE` changes nothing on a real database. It is there so the index can never fail the migration and stop the server at start (U1-AVAIL-1).
- Migration 1's index `idx_rules_control_fingerprint` stays; `list_rules` and the history use it.
- SQLite has supported partial indexes since 3.8.0. Node 22.13.0 bundles a much newer SQLite, and the migration tests run on both Node versions.

### 2.2 `propose_rule`

```text
handler(input):                                  (input already checked by the validation gate)
  checkEligible(field)                           -> refusal, nothing read or written (BR-ELG)
  fp = controlFingerprint(field)
  withWrite:                                     (BEGIN IMMEDIATE: the write lock first)
    profile, answers = confirmed profile records, saved answers     (section 3)
    steps, replaced = sanitize(input.steps, profile)
    result = scanPersonalData(rule, label, terms(profile, answers))
    if not ok: return PERSONAL_DATA_FOUND        (transaction ends with nothing written)
    old = SELECT id FROM rules WHERE control_fingerprint = ? AND enabled = 1
    if old: UPDATE rules SET enabled = 0, disabled_at = ? WHERE id = ? AND enabled = 1
    INSERT the new rule (enabled 1, failures 0, label, field_type)
  return { ruleId, created: true, replaced, disabledRuleId: old?.id }
```

- The enabled rule is read after the write lock is taken. A second session's proposal waits up to 2 seconds (U1 1.2), then sees the first session's rule and replaces it. The later proposal wins and neither fails (BR-LIFE-1).
- The scan reads inside the same transaction, so it checks the profile and answers exactly as they are when the rule is stored.

### 2.3 `noteReadBack`

```text
noteReadBack(ruleId, success):
  if success: return { disabled: false }                                  (BR-LIFE-3: nothing changes)
  UPDATE rules SET failures = failures + 1, enabled = 0, disabled_at = COALESCE(disabled_at, ?)
    WHERE id = ?
  return { disabled: changes > 0 and the rule was enabled before }        (one statement, inside the caller's withWrite)
```

- The rule is disabled in one statement. Two sessions reporting a failure for the same rule both count a failure. Only the first sets `disabled_at`, and nothing ever sets `enabled` back to 1 (U4-REL-2).
- In U4 the caller is the replay test (BR-RPL-5). In U3 it is `record_fill_result`, inside its own `withWrite`.

## 3. Personal-Data Scan Terms, Built per Call (Q2 A)

```text
terms(profile, answers):
  values = every value of every profile record, confirmed or not (BR-SCN-1) + every saved answer's text   (at most about 1,200)
  for each value: the terms SC3 searches (U6 BR-SC3): the whole value, normalized;
                  dropped if shorter than 4 characters; phone numbers as digits; month dates excluded
  return the de-duplicated list
```

- The list is built on every `propose_rule` call, in its transaction, with no cache. A cache in one server process would not see a value another session just saved (U1-CONC-1).
- The scan checks each step value and the label against every term: at most 20 values against about 1,200 terms, each a substring test on short normalized text. This is well inside the 200 ms budget (U4-PERF-1), and the performance test checks it with the full U2-SCALE-1 data.
- `terms` and `scanPersonalData` are pure (C12) and receive the values as arguments. The store function only reads the rows.
- One function, `termsFor` in `core/ruleSafety.ts`, makes the terms of one value. U6's SC3 scorer (`demo/score/privacy.ts`) imports it, so the scan and SC3 cannot drift apart (settled in Code Generation step 6, 2026-12-16).

## 4. Time Limits (Q1 A, Q4 A; U4-PERF-2, BR-RSH-4)

### 4.1 One place for the numbers

`src/core/rules.ts` exports `STEP_LIMIT_MS = 5000`, `RULE_LIMIT_MS = 20000` and `LIST_SETTLE_MS = 250` (section 5). The executor's defaults come from these constants. A test checks the values and checks that the teach-a-fix skill states "5 seconds", "20 seconds" and the short second look in words.

### 4.2 The executor: wall-clock time

```text
executeRule(page, field, steps, limits = { stepMs: STEP_LIMIT_MS, ruleMs: RULE_LIMIT_MS, settleMs: LIST_SETTLE_MS }):
  deadline = now() + limits.ruleMs
  for step in steps:
    budget = min(limits.stepMs, deadline - now())
    if budget <= 0: return { readBack: null, stoppedAt: step index, reason: "rule_limit" }
    run the step with every Playwright wait given timeout = budget
    on timeout or a missing target: return { readBack: null, stoppedAt, reason: "step_limit" or "no_target" }
  return { readBack: the control's shown value (or null if it cannot be read) }
```

- Every Playwright call in a step (`locator.waitFor`, `click`, `fill`, `pressSequentially`, reading the value) gets the same `budget`. A step can therefore never pass its own 5 seconds or the rule's deadline.
- `reason` and `stoppedAt` appear in the replay report and in test failures; they are places, never values.

### 4.3 Claude: page-waiting time only

The teach-a-fix skill, and in U3 the fill-application skill, tell Claude:
- **Per step:** when a step's target is not there yet, wait for the page with the browser tool's wait, at most 5 seconds in all for that step.
- **Per rule:** keep a running total of the waits for the rule. When the total reaches 20 seconds, stop and report the read-back as not readable (`null`).
- **What doesn't count:** Claude's own thinking and tool-call time.

The server does not time Claude; it takes the read-back Claude reports (Q1 A). Claude chooses each wait's length, so the total is exact.

## 5. List Fallback (Q5 A; BR-RSH-6)

```text
before each step that acts on `control` (click or type):
  openLists = the visible elements with role listbox, as element handles

findList(page, control, budget, settleMs):
  id = control's aria-controls, else aria-owns
  if id: return the element with that id (waited for within budget)
  wait, within budget, until at least one visible listbox not in openLists exists
       (timeout -> fail: "no_list")
  pause settleMs (250 ms), within budget
  fresh = visible listboxes not in openLists
  if fresh has exactly one element: return it
  fail: "no_list" (zero) or "many_lists" (more than one)
```

- `openLists` is taken just before the most recent step that acted on `control`, which is the click or type that opens the list (BR-RSH-6 b). A listbox that was already open before then is never the target.
- Visible means Playwright's `isVisible`: in the layout and not hidden.
- Claude does the same with its page-reading tools. It notes the listboxes before opening the control, and after a new one appears it looks again after a short pause. It acts only if there is exactly one new list; otherwise it stops and reports the read-back as not readable.
- The 250 ms pause counts toward the step's 5 seconds and the rule's 20.

## 6. Replay and Executor (C17; U4-COMP-1, U4-TEST-3)

- **Playwright projects:** `playwright.config.ts` gets two projects with the same settings (Chromium, no retries, traces kept on failure):
  - `pages` (`test/pages`, U6)
  - `replay` (`test/replay`, U4)

  `npm run test:pages` runs `pages` only and `npm run test:replay` runs `replay`, in a separate timed CI step with a 90-second budget enforced only on Ubuntu with Node 26 (Code Generation plan Question 2 A, which replaces the earlier "runs both"). The nightly run installs Chromium and runs the replay too.
- **Page server:** the replay uses U6's per-worker fixture server (`test/pages/fixture.ts`, 127.0.0.1 on a free port), as the page tests do. BR-RPL-6 is corrected to match; it said port 5940, which is the demo server's.
- **No MCP server in the replay:**
  - The harness imports C12 from `src` and runs it in the test process: `controlFingerprint`, `resolveSteps`, `valuesMatch`.
  - Rules come from `fixtures/rules.json`, checked with `RuleSchema`.
  - Profiles come from `fixtures/applicant.json`, with every record confirmed.
  - For SC4 (BR-RPL-5), C11 runs on a temporary database opened with `db.ts`, and its `noteReadBack` result is asserted.
- **Never submits:** no rule target can be a submit control (BR-TCH-6). The harness also fails a test if the fixture server records any submission during a replay (U6's submission capture).
- **Report:** `test-results/replay-report.jsonl` (one JSON line per replayed field, appended by each Playwright worker; written as `.jsonl` in Code Generation step 12, 2026-12-16, because parallel workers cannot share one JSON array), which is git-ignored and uploaded with the Playwright traces on failure. Each line names the rule ID, applicant, form, field ID, outcome and `reason`, never a value (BR-RPL-6, U4-SEC-2).
- **Fallback cases (BR-RPL-7):** the executor tests in `test/replay/executor.spec.ts` use `page.setContent` pages:
  - no new list;
  - two new lists opening together, one 100 ms after the other, which the 250 ms second look catches;
  - one new list beside one already open.

  Form 2's unlinked degree dropdown (U6 change request 8) is covered by the replay itself.

### 6.1 Field reading rules (Code Generation plan Question 1 A; written in Code Generation step 9, 2026-12-16)

One set of rules turns a form control into U1's `Field`, so Claude's reading and the replay's give the same control fingerprint. `test/replay/readField.ts` follows them in code, and the teach-a-fix skill gives them to Claude in words. In the walkthrough Claude shows the field it sends, and Mikey He compares it with `fixtures/rules.json`.

| Part | Rule |
| --- | --- |
| The control | The element the person acts on: the `input`, `select` or `textarea`; for a custom dropdown, the element with `aria-haspopup="listbox"` that opens the list; for a date in several boxes or a group of radio buttons, the group element. |
| `label` | The visible text of what labels the control: the `<label>` whose `for` names it, else the first element its `aria-labelledby` names. Spaces are collapsed and the ends trimmed. Never `aria-label`, which on some sites also holds the chosen value. |
| `section` | The text of the level-2 heading (`h2`) of the smallest part of the form that contains the field, trimmed; left out when there is none. An entry's numbered heading, such as "Education 1", is not a section. |
| `type` | `select` for a native `select`; `combobox` for role `combobox` or `aria-haspopup="listbox"`; `date` for a group of date boxes or `input type="date"`; `radio`, `checkbox`, `file` and `textarea` as the element says; otherwise `text`. |
| `structure.role` | The control's `role` attribute; without one, its usual role: `textbox` for a text input or `textarea`, `combobox` for a `select`, `checkbox`, `radio`, `button` for a file input. |
| `structure.tag` | The control's tag name in lower case. |
| `structure.parts` | The number of boxes in a group of date boxes; left out otherwise. |
| `structure.pattern` | The control's `pattern` attribute, when it has one. |
| `structure.optionCount` | For a `select`, its number of `option` elements; for a radio group, its number of radio buttons; left out otherwise (BR-FP-2). |
| `options` | A native `select`'s option texts; left out otherwise (they are not part of the fingerprint). |
| `wordLimit` | Not read: a word-limited question can never have a rule (BR-ELG-1). |

### 6.2 What each step does (executor and skill)

| Step | Meaning |
| --- | --- |
| `type` / `control` | Click the control, clear it, and type the value as a person types (key by key, so a search list reacts). |
| `click` / `control` | Click the control. |
| `click` / `option`, `select_option` / `list` | Find the list (section 5) and click its visible option whose text matches the value (`valuesMatch`). |
| `select_option` / `control` | Choose the option with that text in a native `select`. |
| `wait_for` / `list` | Find the list (section 5). |
| `wait_for` / `option` | Find the list and wait until it shows an option whose text matches the value. |
| `read_back` / `control` | Leave the field first (focus moves away, as when a person moves on), then read what the control shows: an input's value, a `select`'s chosen option text, otherwise the control's visible text, trimmed; `null` when there is nothing to read. Leaving first matters because many sites accept or clear a value only then. |

## 7. Tests

### 7.1 All or nothing (Q3 A; U4-REL-1)

The test opens its temporary database through `db.ts`. It saves an enabled rule for fingerprint F, then adds a temporary trigger:

```text
CREATE TEMP TRIGGER fail_rule_insert BEFORE INSERT ON rules BEGIN SELECT RAISE(ABORT, 'test'); END
```

It then proposes a new rule for F and checks:
- the result is `INTERNAL_ERROR`;
- the earlier rule is still enabled with no `disabled_at`;
- the rule count is unchanged.

The trigger lives only in the test's connection, so production code has no test hook.

### 7.2 Time limits (Q4 A)

Executor tests pass `{ stepMs: 300, ruleMs: 1000, settleMs: 50 }`:
- a target that never appears stops at the step limit;
- steps that each wait 250 ms stop at the rule limit;
- both read back `null` with the right `reason`.

One test checks the defaults and the skill text (section 4.1). No test waits 5 or 20 real seconds.

### 7.3 Two-process test (U4-TEST-4)

Two real servers propose different valid rules for the same fixture field, 50 times each, at the same time. The test then reads the database:
- exactly one rule for that fingerprint is enabled;
- every other rule has `enabled` 0 and `disabled_at` set;
- no call returned `INTERNAL_ERROR` (the index never fired);
- a direct insert of a second enabled rule is refused by the index.

### 7.4 Performance (U4-PERF-1)

The seed adds 200 rules of up to 20 steps, with at most one enabled per fingerprint, to U1's season and U2's 1,000 answers and 200 profile records. `propose_rule` is timed with a 20-step proposal whose values are all references or option labels, so the scan checks every term and passes; `list_rules` returns all 200. Both are budgeted at 200 ms and enforced as U1-PERF-5.

### 7.5 Properties (U4-TEST-2)

P-U4-1 to P-U4-8 use `test/arbitraries.ts`, extended with references, step values of each kind, steps of every allowed shape, rules and proposals. They run at 100 cases per pull request and 1,000 nightly, with the seed printed.

### 7.6 Coverage (U4-TEST-1)

Vitest per-file thresholds:
- 80% lines for `core/rules.ts`, `store/rules.ts` and `tools/u4.ts`;
- 90% branches for the sanitizer, the scan, `valuesMatch` and the eligibility check.

Vitest thresholds work per file, so these four live in their own file, `core/ruleSafety.ts`. `core/rules.ts` keeps the schema, references, `resolveSteps` and the constants.

## 8. Traceability

| NFR | Pattern |
| --- | --- |
| U4-SCALE-1, U4-PERF-1 | 1 (statement cache, partial index), 3, 7.4 |
| U4-PERF-2 | 4, 5, 7.2 |
| U4-CONC-1 | 2.1, 2.2, 2.3, 7.3 |
| U4-REL-1 | 2.2, 7.1 |
| U4-REL-2 | 2.3; the replay on `form-3-changed` (6) |
| U4-SEC-1 | 2.2, 3; the `fixtures/rules.json` check (6) |
| U4-SEC-2 | 1 (logging counts), 4.2 and 6 (reasons and places only) |
| U4-SEC-3 | 4.2, 5 (fixed targets interpreted by code; no selector or code from rule text) |
| U4-SEC-4 | 2.2 (`checkEligible` before anything is read) |
| U4-SEC-5 | 4.3, 6 (never submits) |
| U4-COMP-1, U4-TEST-3 | 6 |
| U4-TEST-1, U4-TEST-2, U4-TEST-4 | 7.6, 7.5, 7.3 |
| U4-TEST-5, U4-USE-1, U4-USE-2 | The skill (`logical-components.md` section 3) |

## 9. Changes to Earlier Units' Files (made in U4 Code Generation)

| File | Change | Recorded in |
| --- | --- | --- |
| `src/db.ts` (U1) | Migration 3 (2.1), and four rule helpers with constant SQL, as for runs: `enabledRule`, `disableRule` (the conditional disable of 2.2), `failRule` (2.3) and `newestRules` (`list_rules`). Decided in Code Generation step 2, 2026-12-16: `db.ts` keeps every SQL statement, and the keyed-row helpers cannot express `AND enabled = 1` | U1 changes table in `aidlc-state.md` |
| `src/types.ts`, `src/core/schema.ts` (U1) | `RuleStep` target and value kinds; the `propose_rule` and `list_rules` input and result types | U1 changes table |
| `src/tools/registry.ts` (U1) | `propose_rule` and `list_rules` entries replace the stubs, with `budgetMs` 200 | U1 changes table |
| `test/helpers/seed.ts`, `test/performance.test.ts`, `test/twoProcess.test.ts`, `test/arbitraries.ts` (U1, U2) | 7.3 to 7.5 | This document |
| `playwright.config.ts`, `.github/workflows/nightly.yml` (U6, U1) | The `replay` project; nightly runs it | U1-COMP-4 row in `aidlc-state.md` |
| `fixtures/rules.json`, `fixtures/forms/form-2.html`, `fixtures/forms/controls.js`, `fixtures/forms.json`, `demo/schemas.ts` (U6) | Change requests 7 and 8 | U6 change requests 7 and 8 in `aidlc-state.md` |
| `fixtures/forms/controls.js`, `test/pages/controls.spec.ts` (U6) | Change request 9: on `form-3-changed`, typed school text counts only when chosen with Enter | U6 change request 9 in `aidlc-state.md` |
| `demo/score/privacy.ts` (U6) | SC3 takes its terms from U4's `termsFor` (section 3) | This document |
| `vitest.config.ts` | U4's per-file thresholds (7.6); the test time limit grows with `PBT_RUNS` (5 seconds per 100 runs), because at 1,000 runs U1's P7 and U6's P20 passed 5 seconds while the whole suite shared the CPU (found at checkpoint 3, 2026-12-16) | This document |

## 10. Extension Compliance Summary (U4 NFR Design)

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | Compliant (adapted) | Rules stored with the rest of the local data (inherited); no personal value in a rule (2.2, 3) |
| SECURITY-03 | Compliant | Logging counts only; reports name places, never values (1, 4.2, 6) |
| SECURITY-05 | Compliant | Validation gate, then eligibility, sanitizer and scan before any write (2.2) |
| SECURITY-09 | Compliant | Inherited errors that reveal nothing; the backstop and test failure return the fixed `INTERNAL_ERROR` (1, 7.1) |
| SECURITY-10 | Compliant | No new dependency; `@playwright/test` reused as a dev dependency |
| SECURITY-11 | Compliant | Safety checks isolated in `core/ruleSafety.ts` (7.6); misuse cases designed: two sessions (2), personal data (3), a stuck page (4), guessing a list (5), submitting (6) |
| SECURITY-13 | Compliant | Steps are data interpreted by fixed code; targets are three fixed words resolved by code, never a selector from rule text (4.2, 5) |
| SECURITY-15 | Compliant | Fail closed: one transaction (2.2), conditional disable (2.3), limits read back `null` (4, 5) |
| SECURITY-02, 04, 06, 07, 08, 12, 14 | N/A | No network, intermediaries, web endpoints, cloud resources, authentication or deployed monitoring |
| PBT-02, PBT-03 | Compliant | 7.5; pure C12 functions with injected values (3) |
| PBT-07, PBT-08, PBT-09 | Compliant | Shared generators extended; seed printed and shrinking on; fast-check with Vitest (7.5) |
