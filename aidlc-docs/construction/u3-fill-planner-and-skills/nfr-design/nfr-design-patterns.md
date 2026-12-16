# U3 Fill Planner and Skills - NFR Design Patterns

**Unit**: U3 Fill Planner and Skills (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design
**Sources**:
- `u3-fill-planner-and-skills-nfr-design-plan.md`: Questions 1-5, answered A by Mikey He 2026-12-16.
- U3 `nfr-requirements.md` and `tech-stack-decisions.md`.
- The U3 functional design, with the NFR Design updates made first: `notTyped`, `ReadBack.long`, BR-TAB-5, and BR-PRM-3 with BR-RB-1.
- U1, U2, U4 and U5 `nfr-design-patterns.md`.

U3 reuses the earlier patterns (section 1). It adds patterns only where U3 needs them (sections 2 to 7).

## 1. Reused Patterns

| Pattern | Use in U3 | Satisfies |
| --- | --- | --- |
| U1 1.1: write transaction under the lock (`withWrite`, `BEGIN IMMEDIATE`, synchronous callback) | Every U3 tool does all its database work inside one `withWrite` (section 2) | U3-CONC-1, U3-REL-1 |
| U1 1.4: owner detection (`processExists` passed to the pure `ownerStatus`) | Called through `ToolContext` (section 3) | BR-OWN-1 |
| U1 1.6 and 1.7, BR-MEM-2: clean shutdown, crash and `delete_my_data` clear kept values | `clearKeptOriginals` gets its real store (section 3) | U3-SCALE-3 |
| U1 1.8, 5.1 and 5.6: fail-closed wrapper, single validation gate, errors that reveal nothing | Unchanged for the four U3 tools | U1-REL-1, U1-SEC-2, U1-SEC-12 |
| U1 3.1 to 3.3: statement cache, indexes, work done once | No migration. The run primary keys, `idx_runs_open` and the `rules.control_fingerprint` index cover every lookup. Schemas, label tables and the US state table are built once at load | U3-PERF-1 |
| U1 3.4 and U5 8: performance test and the measurement rule for shared CI runners | U3's tools join when their stubs are replaced, using the `setup` calls of section 6.1 | U3-PERF-1 |
| U1 4: logging pattern | Allowlisted keys only (section 7) | U3-SEC-1, NFR-1.2 |
| U2, U4 and U5: per-file coverage thresholds, shared generators, injected `now`, the two-process harness | Section 6 | U3-TEST-1, U3-TEST-2, U3-CONC-1 |

## 2. One Transaction per Call (Q2 A)

```text
plan_fill(input, ctx):
  fields validated (U1 gate)                                  outside the lock
  withWrite(ctx.db):
    if input.runId:
      ownership check (section 3); refused -> nothing written
      state check: current page planned -> re-plan the same index;
                   last page closed next_page -> next index; else RUN_STATE_INVALID
    else: new run row (owner = this server)
    profile   = confirmed profile_records            (1 query)
    answers   = stored sensitive answers             (1 query)
    rules     = enabled rules for the page's fingerprints, one query:
                ... WHERE enabled = 1 AND control_fingerprint IN
                    (SELECT value FROM json_each(?))  (one cached statement for any count)
    plan      = planPage(fields, profile, answers, rules)   (pure, core/plan.ts)
    write run_pages row and run_fields rows (re-plan: replace the page's rows)
    last_activity_at = ctx.now
  keep.setPlan(runId, pageIndex, plan, expected values)    after the commit only
  return result
```

- Everything planning depends on is read fresh inside the transaction. Nothing is cached between calls, so a change another session just made is always seen (Q2 A).
- Planning 200 fields is plain code that takes a few milliseconds, far below U1-CONC-1's 2-second busy timeout of the other session.
- `json_each` is part of SQLite's built-in JSON functions in `node:sqlite`. With it, the rule lookup is one prepared statement whatever the number of fingerprints, so the statement cache (U1 3.1) holds one entry, not one per count.
- The other three tools follow the same shape:
  - validate;
  - `withWrite`: the ownership check, the state check, their reads and writes. In phase `verified`, `noteReadBack` for each rule field runs in the same transaction;
  - update the kept store after the commit.
- **Order of the kept store:** memory changes only after a successful commit. A refused or failed call leaves the database and the kept store as they were (U3-REL-1). If the process dies between the commit and the memory change, the next start closes the run as `session_ended`, and the kept values are gone anyway (U1-REL-5).

## 3. Ownership Context and the Kept-Page Store

- **The context:** `ToolContext` gains `self: { instance, pid }` and `processExists`. Both come from `lifecycle.ts`, where the server already creates its instance ID and the process check. Handlers pass them to `ownerStatus` unchanged. Tests pass a fake process check, as P14 does for U1.
- **The store** is in `store/runs.ts`:

```text
kept: Map<runId, {
  pageIndex,
  plan,                      (planned actions; never stored)
  expected: Map<ref, value>, (computed at planning)
  originals: Map<ref, value> | null,
  approved:  Map<ref, { value, decidedBy, changedByStudent }> | null,
  notTyped:  Map<ref, reason> | null,
}>
```

- There is one entry per open run owned by this process, and it holds the current page only. A re-plan or a new page replaces the entry.
- **Clearing:**
  - `undo_page` clears `originals`, `approved` and `notTyped`; the plan and expected values stay, because the page is `planned` again.
  - `close_run` (any reason) deletes the entry.
  - `clearKeptOriginals` (called by shutdown and `delete_my_data`) empties the whole map.
- Worst case for one page: 200 fields × 3 values × 5,000 characters, about 3 MB. It is written in the code summary (U3-SCALE-3).
- Nothing in the store is logged, returned (except `undo_page`'s originals, BR-RUN-4) or written to the database.

## 4. The Read-back Script (Q3 A, U3-SEC-2, U3-SEC-3)

- **Source of truth:** `skills/fill-application/read-back.js`. It is one expression with no imports and no input, and it returns an array of `{ label, section, entryHeading, type, value, long? }`.
- **What it reads:**
  - It reads controls by teach-a-fix's rules: the control element, its label (`for` or `aria-labelledby`, never `aria-label`), the `h2` section, the nearest entry heading inside it, and the type.
  - Values: the value of a text input or text area; a `select`'s chosen option text (blank while its empty first option is chosen); for a custom dropdown, the text of its shown choice; for a radio group, the checked option's label; for a group of checkboxes, the checked options' labels joined with ", "; for a single checkbox, "Yes" or "No"; for a file input, the names of its chosen files.
  - A date group (boxes labelled Month, Day and Year, by label or placeholder) is read as `YYYY-MM` or `YYYY-MM-DD`, the form U4's read-back comparison takes; a group whose boxes it cannot name is read as its parts joined with "/". (Code Generation step 8.)
  - It skips hidden inputs, password fields, buttons, and controls the page does not show (a hidden step of a multi-step form, a hidden paste box), so it returns only what the student can see.
- **Long values:** a value over 5,000 characters is returned as `null` with `long: true` (Q4 A), so it never reaches the server.
- **The copy Claude runs:** `SKILL.md` carries the script in one fenced `javascript` block, which Claude passes unchanged to the page script tool. The skill reads no file (BR-PRM-3).
- **Checks:**
  - **Identity test (Vitest):** the block in `SKILL.md`, after removing the fence lines, equals `read-back.js` byte for byte (line endings normalized).
  - **Static test (Vitest):** `read-back.js` is parsed with the TypeScript compiler API in JavaScript mode, and the test walks the tree. It fails on:
    - an assignment, increment or `delete` whose target is not a local variable declared in the script;
    - a call to `click`, `submit`, `requestSubmit`, `dispatchEvent`, `focus`, `blur`, `setAttribute`, `removeAttribute`, `append*`, `insert*`, `remove`, `replace*`, `fetch`, `open`, `sendBeacon`, `eval`, `Function`, `setTimeout` or `setInterval`;
    - `new XMLHttpRequest`, `new WebSocket` or `new Worker`;
    - any use of `cookie`, `localStorage`, `sessionStorage`, `indexedDB`, `navigator` or `import`.
  - **Page test (Playwright):** on every fixture form, values are typed or chosen with Playwright, the script runs through `page.evaluate`, and every returned value is compared. The forms include custom dropdowns, the 500 ms school search, React-style inputs, dates, and a text area with 5,001 characters, which must come back `long` (U3-TEST-4).
- **Matching to refs:** Claude matches each returned control to a planned ref by label, section and entry heading (BR-RB-1). An unmatched ref is sent as `null`, which gives `not_checked`.

**Known limit (walkthrough finding 5, re-run 2026-12-16):** the script's result passes through Claude in Chrome, which may hide a value that looks like a URL or a token (form 1's Website). Claude sends such a field as `null`; it is flagged "could not be checked" for the student to check on the page. The page tests run the script through Playwright and cannot show this filter.

## 5. Resilience in the Fill

| Situation | Pattern | Source |
| --- | --- | --- |
| A field already holds over 5,000 characters | Read back as `long`. It goes in `notTyped` with `long_value`: it is not typed, has no original, and is flagged "this field already holds a long text: check it yourself". The other fields of the page go on normally | Q4 A, BR-BAT-1 |
| Claude's tab is closed or leaves the form mid-fill | `close_run` `abandoned`. A new run is offered in a new tab; `alreadyFilled` skips what the site kept. The old run is never continued | Q5 A, BR-TAB-5 |
| Claude in Chrome fails twice on one step, or is unavailable | The fill sheet (BR-SHT) | Functional design |
| A rule step reaches its time limit | The step stops at 5 s, the rule at 20 s. The field is reported `failed`, and the rule is disabled through `noteReadBack` | U4-PERF-2, BR-RB-5 |
| The server process dies mid-page | Nothing is half-written (one transaction per call). The next start closes the run as `session_ended`; undo is no longer possible, and Claude says so | U1-REL-5 |
| Another session's live run | Refused with U1's message; nothing written | U3-CONC-1 |

## 6. Tests and CI

### 6.1 Performance setup calls (Q1 A)

- A registry entry may declare `setup`: a list of `{ tool, input }` calls taken from other entries' samples. Before each measured call, and before each warm-up call, the test sends the setup calls to the same server process, untimed. It then puts the `runId` they return into the measured input.
- The U3 entries:

| Measured | Setup |
| --- | --- |
| `plan_fill`, new run (200-field page) | none |
| `plan_fill`, re-plan (sample with `runId`) | `plan_fill` |
| `record_fill_result` phase `filled` | `plan_fill` |
| `record_fill_result` phase `verified` | `plan_fill`, phase `filled` |
| `undo_page` | `plan_fill`, phase `filled` |
| `close_run` (`done`) | `plan_fill`, phase `filled`, phase `verified` |

- Each is timed as U1 3.4 says: 3 warm-up and 40 measured calls, with p95 taken by nearest rank from the log's `durationMs`. The budget is enforced only on Ubuntu with Node 26.15.0, with U5's second measurement.
- A registry entry may appear more than once in the timing table with a named variant (the two `plan_fill` rows and the two phases). The test title names the variant.
- The season data is U3-SCALE-1: the existing generator plus 1,000 answers, 200 profile records and 200 rules, 20 of which match the sample page's fingerprints.

### 6.2 Other tests

| Test | Pattern | Requirement |
| --- | --- | --- |
| Result sizes | Serialize each U3 result for the 30-field sample and for an input at every schema bound; assert under 100 KB and 1 MB | U3-SCALE-2 |
| Kept store | After undo, every close reason, `delete_my_data` and the shutdown hook, the store has no entry and no originals for the run | U3-SCALE-3 |
| Transactions | Fail inside `withWrite` (injected) for each tool; the database and the kept store are unchanged | U3-REL-1 |
| Two-process, part 4 | Server A plans a page; server B's `record_fill_result`, `undo_page` and `close_run` on A's run are refused, and nothing changes | U3-CONC-1 |
| Two-process, part 5 | Server A plans and fills, then is killed hard; on server B's start the run is `session_ended`, and A's kept values are gone with its process | U1-REL-5 |
| Properties | P-U3-1 to P-U3-10. P-U3-8 uses fast-check model-based commands (`fc.commands`) over the four tools against a model of the state table, with a fake process check | U3-TEST-2 |
| Scripted fill test | Playwright, in `test/replay/`. For each applicant and form: seed a temporary database with the applicant's confirmed profile, sensitive answers and immigration facts from `fixtures/applicants/`, and `fixtures/rules.json`. Then read the fields with U4's `readField.ts` (plus `entryHeading`), call the U3 handlers in process, carry out the plan with U4's `executor.ts` and Playwright fills, run `read-back.js`, record, and compare with `fixtures/answer-key.json`. Claude's own decisions go in `notTyped` with `claude_undecided`, and must come out `flagged` | U3-TEST-3 |
| Coverage | Vitest per-file thresholds: 80% lines for every U3 file; 90% branches for `core/plan.ts` and `core/review.ts` | U3-TEST-1 |

CI gains no job and no step.

## 7. Logging

| Event | Keys |
| --- | --- |
| Every U3 tool call (wrapper) | `tool`, `outcome`, `runId`, `pageIndex`, `durationMs` |
| `plan_fill` | `counts` per action kind (`fill`, `rule`, `sensitive`, `immigration`, `upload`, `answer`, `ask_claude`, `skip`) and `sections_to_add` |
| `record_fill_result` `filled` | `counts`: `originals`, `approved`, `not_typed`, `already_filled`, `immigration_proposed`, `immigration_changed_by_student` |
| `record_fill_result` `verified` | `counts` per outcome code (`ok`, `flagged`, `readback_mismatch`, `not_checked`, `failed`, `skipped`) and `rules_disabled` |
| `close_run` | `counts`: `pages` |

- Count names follow U1's name rule, so `log.ts` is unchanged.
- No label, ref, value or reason text is logged (U3-SEC-1).
- These lines are the run's timings for the demo report (NFR-1.2).

## 8. Traceability

| Requirement | Pattern |
| --- | --- |
| U3-PERF-1, U3-SCALE-1 | Sections 2, 6.1 |
| U3-PERF-2 | The walkthrough's stopwatch (U3-TEST-6); the run log lines of section 7 next to it |
| U3-SCALE-2 | Section 6.2 (result sizes) |
| U3-SCALE-3 | Section 3 |
| U3-CONC-1, U3-REL-1 | Sections 2, 3; section 6.2 (transactions, two-process) |
| U3-REL-2 | Functional design 3.3; P-U3-6 |
| U3-SEC-1 | Sections 3, 7 |
| U3-SEC-2, U3-SEC-3, U3-COMP-1 | Section 4 |
| U3-SEC-4, U3-SEC-5 | The fill skill (`logical-components.md`); the walkthrough |
| U3-COMP-2 | `core/usStates.ts` (`logical-components.md`) |
| U3-TEST-1 to U3-TEST-5 | Section 6 |
| U3-TEST-6 | The walkthrough (U3 Code Generation) |
| U3-USE-1 to U3-USE-3 | The fill skill and the README (`logical-components.md`) |

## 9. Extension Compliance Summary (U3 NFR Design)

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | Compliant (adapted) | Kept values live only in memory (section 3); run data with the rest of the local data (inherited U1-SEC-6) |
| SECURITY-03 | Compliant | Section 7; inherited allowlist (U1-SEC-5) |
| SECURITY-05 | Compliant | Inherited validation gate; `notTyped`, `approvedValues` and originals checked against the plan (functional design 3.2); long values never sent |
| SECURITY-09 | Compliant | Inherited generic errors; refusals name refs, never values |
| SECURITY-10 | Compliant | No new dependency; `json_each` is built into SQLite |
| SECURITY-11 | Compliant | Read-only script with three checks (section 4); the closed-tab and long-value cases fail safe (section 5); another session's run refused |
| SECURITY-13 | Compliant | The script is a fixed, checked file; nothing is turned into code |
| SECURITY-15 | Compliant | One transaction per call; memory changes only after commit (section 2) |
| SECURITY-02, 04, 06, 07, 08, 12, 14 | N/A | No network, intermediaries, web endpoints, cloud resources, authentication or deployed monitoring |
| PBT-02, PBT-03 | Compliant | Section 6.2 (P-U3-1 to P-U3-10) |
| PBT-07, PBT-08, PBT-09 | Compliant | Shared generators, seed and shrinking, fast-check with Vitest (inherited U1-TEST-2 to U1-TEST-4) |
