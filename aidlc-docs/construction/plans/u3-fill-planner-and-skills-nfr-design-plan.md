# U3 Fill Planner and Skills - NFR Design Plan

**Unit**: U3 Fill Planner and Skills (owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u3-fill-planner-and-skills`
**Stage**: CONSTRUCTION - NFR Design
**Approval**: Mikey He answers the questions and approves this stage gate. Eesha Kamran reviews the finished stage afterwards on `main` (working agreement 4).
**Inputs**:
- U3 `nfr-requirements/` (approved by Mikey He 2026-12-16)
- U3 `functional-design/`, including the NFR Requirements corrections: `entryHeading`, BR-RB-1 and BR-APR-9
- U1, U2, U4 and U5 `nfr-design/` (the baselines)
- The code on `main` for the run tables, `runOwner.ts`, `lifecycle.ts`, `tools/registry.ts` and the performance test

**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Analysis (Step 1)

### Reused from earlier units, not asked again

| Pattern | Use in U3 | Satisfies |
| --- | --- | --- |
| U1 1.1: write transaction under the lock (`withWrite`, `BEGIN IMMEDIATE`, synchronous callback) | Each of the four U3 tools runs, in one `withWrite`: <br>- the ownership check; <br>- the state check; <br>- its `run_pages` and `run_fields` writes; <br>- `last_activity_at`. <br>In phase `verified`, `noteReadBack` runs inside the same transaction. | U3-CONC-1, U3-REL-1 |
| U1 1.4 and `core/runOwner.ts`: owner detection | `ownerStatus` is called with the server's instance ID, PID and `processExists`, which now come from `ToolContext` | BR-OWN-1 |
| U1 1.6, 1.7 and BR-MEM-2: shutdown, crash and `delete_my_data` clear kept values | `clearKeptOriginals` is given its real store: the kept-page `Map` in `store/runs.ts`, which clears the originals, expected values and approved values together | U3-SCALE-3 |
| U1 1.8, 5.1 and 5.6: fail-closed wrapper, single validation gate, errors that reveal nothing | Unchanged for the four U3 tools | U1-REL-1, U1-SEC-2, U1-SEC-12 |
| U1 3.1 to 3.4: statement cache, indexes, work done once, performance test | No migration: the primary keys and `idx_runs_open` cover every run lookup, and `rules.control_fingerprint` is indexed. Schemas, the label tables and the US state table are built once at load. U3's tools join the performance test when their stubs are replaced. | U3-PERF-1 |
| U5 `nfr-design-patterns.md` 8: measurement rule for shared CI runners | Applies to U3's tools unchanged | U3-PERF-1 |
| U1 4: logging pattern | Only `tool`, `outcome`, `runId`, `pageIndex`, `durationMs` and `counts` that follow U1's name rule. `plan_fill` logs counts per action kind. `record_fill_result` logs counts per outcome code and the two immigration counts. No new log key. | U3-SEC-1, NFR-1.2 |
| U2, U4 and U5: per-file coverage thresholds; shared generators; injected `now`; the two-process harness | 80% lines per U3 file and 90% branches for `core/plan.ts` and `core/review.ts`. The generators are extended. The two-process test gains parts 4 and 5. | U3-TEST-1, U3-TEST-2, U3-CONC-1 |
| U4: Playwright replay settings, `readField.ts`, `executor.ts` | The scripted fill test reuses them (`tech-stack-decisions.md` 2) | U3-TEST-3 |

### New for U3, so asked below

- How the performance test times tools that need an earlier call in the same server process. `record_fill_result` needs a planned page and kept values in memory, so reseeding the database is not enough (Question 1).
- Whether planning reads the profile and rules fresh on every call or caches them, and whether it plans inside the write transaction (Question 2).
- How the skill gives Claude the read-back script. The fill skill reads no file except a document path (BR-PRM-3), so Claude cannot simply open `read-back.js` (Question 3).
- A field whose current value is longer than the 5,000-character schema bound. Its original could not be sent, so the whole `filled` call would be refused (Question 4).
- What happens when the student closes Claude's tab in the middle of a fill (Question 5).

## Plan

- [x] Step 1 - Analyze the U3 NFR requirements and the U1, U2, U4 and U5 patterns (above, 2026-12-16)
- [x] Step 2 - Mikey He answers the questions below; answers checked for vague answers and contradictions; clarification questions if needed
  - 2026-12-16: all 5 answered A by Mikey He. No vague answer or contradiction; no clarification questions.
- [x] Step 3 - Update the functional design and the requirements first if an answer changes them (working agreement 2)
- [x] Step 4 - `nfr-design-patterns.md`:
  - the reused patterns;
  - each tool's transaction;
  - the kept-page store;
  - planning reads;
  - the read-back script's delivery and checks;
  - long values; a closed tab;
  - result bounds;
  - tests and CI (performance setup, scripted fill test, two-process parts 4 and 5, static check, sizes);
  - traceability and extension compliance.
- [x] Step 5 - `logical-components.md`:
  - server modules (`core/plan.ts`, `core/usStates.ts`, `core/review.ts`, `store/runs.ts`, `tools/u3.ts`, the `ToolContext` and `lifecycle.ts` changes);
  - the fill skill and `read-back.js`;
  - test components;
  - shared resources.
- [x] Step 6 - Impact check on requirements and stories (working agreement 1); completion message; Mikey He's approval recorded in `audit.md` with his name
  - 2026-12-16: design first: Q3 A in BR-PRM-3 and BR-RB-1; Q4 A as `ReadBack.long`, the `long_value` reason, BR-BAT-1 and BR-RB-3, and the `notTyped` list in phase `filled`, which also closes a gap in the approved contract (deliberately untyped fields could not be reported); Q5 A as BR-TAB-5 and the conversation flow; Q1 A's `setup` recorded in the U1 changes table; U3 `tech-stack-decisions.md` aligned with Q3. `nfr-design-patterns.md` and `logical-components.md` written. Impact check: no change to `requirements.md` or `stories.md` (US-2.5 and FR-2.7 hold: a closed tab submits nothing; NFR-2.6 holds).
  - 2026-12-16: approved by Mikey He.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How does the performance test time a tool that needs earlier calls in the same server process?

Background: `record_fill_result` needs a planned page whose plan and originals are kept in the server's memory. `undo_page` and `close_run` need a filled or verified page. Reseeding the database (U1 3.4's `reseed`) cannot create that state.

A) A setup step in the registry entry:
- A registry entry may declare `setup`: a list of earlier tool calls with their sample inputs. For example, `record_fill_result` phase `verified` has `plan_fill`, then phase `filled`.
- Before each measured call, the test sends the setup calls to the same server, untimed, and puts the returned `runId` into the measured call's input.
- Each tool and phase is then timed as usual: 3 warm-up and 40 measured calls, p95 by nearest rank. `plan_fill` is timed with and without a `runId` (a new run, and re-planning a planned page).

B) Time only `plan_fill`; the other three tools are timed in a unit test without the server process

C) A single timed sequence (plan, filled, verified, close), with its total held to 4 × 200 ms

D) Other (please describe after [Answer]: A. Reason: a filled page only exists in the server's memory, so untimed setup calls to the same server are the honest way to time these tools. (Mikey He, 2026-12-16) tag below)

Recommendation: A - every U3 tool is timed the same way as all other tools, through the real server and its log, and the setup calls stay out of the measurement. B would miss the server's own overhead, and C hides which tool is slow.

[Answer]:

## Question 2
How does `plan_fill` read the profile, the enabled rules and the phrase lists?

A) Fresh, inside the transaction, with one query per kind:
- Inside `withWrite`, after the ownership and state checks, the handler reads:
  - the confirmed profile with one query;
  - the enabled rules for all the page's fingerprints with one query (`IN` over at most 200 fingerprints);
  - nothing else from the database, because the phrase lists and the state table are fixed in code.
- The pure planner then runs, and the plan is written in the same transaction.
- Nothing is cached between calls, because another session may change the profile or the rules at any time.

B) As A, but the profile and rules are read before the transaction, and only the writes are under the lock

C) Cache the profile and rules in memory, and reload them when SQLite's `PRAGMA data_version` changes

D) Other (please describe after [Answer]: A. Reason: I may have two sessions open, so planning must see a change the other session just made. (Mikey He, 2026-12-16) tag below)

Recommendation: A - the plan always matches what was stored when the page row was written. Planning 200 fields is a few milliseconds of plain code, so holding the lock that long does not slow another session (U1-CONC-1's 2-second busy timeout). B can plan with a rule that another session just disabled, and C adds cache bugs for no measured need.

[Answer]:

## Question 3
How does the fill skill give Claude the read-back script, given that it reads no file except a document path (BR-PRM-3)?

A) Embedded in the skill, with a test that keeps the two copies the same:
- `SKILL.md` contains the script in one fenced `javascript` block, which Claude passes unchanged to the page script tool.
- `read-back.js` stays the file that the static check (U3-SEC-3) and the page tests (U3-TEST-4) use.
- A test fails unless the block in `SKILL.md` equals `read-back.js` exactly.
- BR-PRM-3 stays as it is.

B) Claude reads `read-back.js` from the plugin folder (`${CLAUDE_PLUGIN_ROOT}/skills/fill-application/read-back.js`), and BR-PRM-3 gets an exception for that one file

C) A new MCP tool, `get_read_back_script`, returns the script text

D) Other (please describe after [Answer]: A. Reason: good catch. The fill skill must not read files, so the script belongs in SKILL.md, and the test keeps it identical to the tested file. (Mikey He, 2026-12-16) tag below)

Recommendation: A - Claude needs no file access and no new tool, and the test makes sure the script Claude runs is exactly the one that was checked. B opens a file-reading exception in the skill, and C changes the tool contract only to hand over fixed text.

[Answer]:

## Question 4
What happens to a field whose current value is longer than 5,000 characters, the schema bound for every value (for example, a cover-letter text box the site has already filled)?

A) It is left untouched and flagged:
- The read-back script reports a value over 5,000 characters as `null` with `long: true`.
- When Claude reads the originals before typing, such a field gets no original and is not typed.
- In the review list it is flagged "this field already holds a long text: check it yourself". Its outcome is `flagged`.
- Undo leaves it alone, because nothing was typed.
- This adds one reason to the functional design's reason table and one optional key to the read-back.

B) Raise the value bound for originals and read-backs to 50,000 characters

C) Cut the value at 5,000 characters, and compare only the first 5,000

D) Other (please describe after [Answer]: A. Reason: one long value the site filled in should not block the whole page. Flagging it for me to check is enough. (Mikey He, 2026-12-16) tag below)

Recommendation: A - the plugin never needs to type a value that long (a written answer has its own word limit), so leaving the field alone keeps undo exact and the input bounds unchanged. C would make undo write back a cut text.

[Answer]:

## Question 5
What happens when the student closes Claude's tab, or it navigates away, in the middle of a fill?

A) The run ends:
- Claude notices on its next action in the tab and tells the student that the tab was closed. Anything typed but not submitted is lost with it.
- It closes the run as `abandoned` (from any state, as U1 allows).
- It offers to start again from the address in a new tab of its own, as a new run. Earlier pages that the student had already moved past stay as the site saved them.
- It asks whether to add the job to the tracker (BR-TRK-3).

B) Claude opens the address again in a new tab and continues the same run on the same page

C) Claude switches to the fill sheet for the rest of the form

D) Other (please describe after [Answer]: A. Reason: the form may reopen at a different step, so a fresh run is safer than trying to continue the old one. (Mikey He, 2026-12-16) tag below)

Recommendation: A - a new tab may open the form at a different step, with or without the typed values, so continuing the old run would compare against the wrong page. A new run reads the page fresh, and `alreadyFilled` skips whatever the site kept, so nothing is duplicated.

[Answer]:
