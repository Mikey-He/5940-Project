# U1 Foundation and Contracts - Functional Design Plan

**Unit**: U1 Foundation and Contracts (built jointly by the whole team in the first Construction week)
**Stage**: CONSTRUCTION - Functional Design (first stage of the per-unit loop)
**Scope**: Contracts and schema only (`unit-of-work.md`, "Per-Unit Construction Stages"). U1 owns the shared types and Zod schemas, error codes, control and page fingerprints, the tool registration pattern and global error handler, the repository (tables, migrations, `deleteAll`), the logger allowlist and the Chrome plus MCP spike procedure. Business rules that belong to other units (status transitions, scoring, sanitizer, planner matching) are designed in those units.
**Inputs**: `unit-of-work.md`, `unit-of-work-dependency.md`, `unit-of-work-story-map.md`, `components.md` (C4, C12, C14, C15, C17), `component-methods.md`, `requirements.md` (NFR-2, NFR-5, FR-8), `tech-env.md`, `application-design-plan.md` (Q1-Q11, approved)
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Unit Context (Step 1 analysis)

- **Stories**: U1 is primary for none. It supports 13 stories (US-1.1 to 1.5, 3.1, 4.1, 5.1, 7.1, 8.1, 9.4, 10.3 and the spike behind US-9.4) and success criterion SC3 (logger allowlist).
- **Consumers**: U2-U6 build against `types.ts`, `core/schema.ts`, `core/fingerprint.ts`, `db.ts` and `log.ts`. Contract changes after U1 merges need review by every affected unit owner.
- **Gaps found in the approved Inception contracts** (each one is a question below):
  - The unit plan registers all 29 tools with `NOT_IMPLEMENTED` stubs, but `ErrorCode` has no `NOT_IMPLEMENTED` (Q3).
  - `plan_fill` accepts a client-supplied `pageFingerprint`, while C12 also defines `pageFingerprint(pageUrl, fields)` on the server (Q6).
  - `RunState` has a `filled` state, but no tool moves a run into it (Q8).
  - Entity ID formats, date formats, string bounds and the database path at startup are not yet defined (Q2, Q4, Q9, Q11).
  - Owners and reviewers for U2-U6 are still "to be assigned" (Q1).

## Questions

Please answer each question by putting the letter after the `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. Each question has a "Recommendation:" line with a suggested option and a one-line rationale. The team writes its own answer and reason after each `[Answer]:` tag; the recommendation is only a suggestion.

## Question 1
When should owners and reviewers for U2-U6 be recorded? (`aidlc-state.md` says to assign them before Construction; U1 itself is built by the whole team.)

A) Now: fill the ownership table in `unit-of-work.md` before U1 Functional Design is approved

B) At the end of U1 (before U2-U6 Functional Design starts in parallel); U1 does not need them

C) Other (please describe after [Answer]: tag below)

Recommendation: B - U1 is joint work, so ownership blocks nothing until step 2 of the build order; recording it at U1 completion keeps today's work moving.

[Answer]: A. The whole team agreed on this split. Mikey He and Eesha Kamran own all six units together: Mikey drives Claude Code and commits, and Eesha reviews every design and code generation step. Tifany Martinez leads the presentation and demo video together with Chen Chen and Liaba Gondal. We record it now because every unit after U1 depends on knowing who builds and who reviews.

## Question 2
What format should entity IDs (run, application, job, rule, proposal, answer, record) use?

A) Plain UUID v4 from `crypto.randomUUID()`

B) A short type prefix plus a UUID v4 (for example `app_…`, `job_…`, `run_…`, `rule_…`, `prop_…`, `ans_…`, `rec_…`), validated by one regex per type

C) SQLite integer row IDs

D) Other (please describe after [Answer]: tag below)

Recommendation: B - a typed prefix lets every tool reject an ID of the wrong kind (for example a job ID passed as an application ID) with an allowlist regex (SECURITY-05), and Claude is less likely to mix IDs up.

[Answer]: B. A typed prefix lets a tool reject the wrong kind of ID before anything breaks.

## Question 3
How should not-yet-built tools behave while U2-U6 are in progress?

A) Add `NOT_IMPLEMENTED` to `ErrorCode`; U1 registers all 29 tools with real input schemas and a stub that returns it; Build and Test fails if any tool still returns it

B) Register only implemented tools; each unit registers its own tools when it merges

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the full tool list and input schemas exist from day one (so `claude plugin validate` and SDK integration tests cover every contract), and the final check guarantees no stub ships.

[Answer]: A. All 29 tools exist from day one, and the final check makes sure no stub ships.

## Question 4
How should timestamps and calendar dates be stored and exchanged?

A) Timestamps as ISO 8601 UTC strings (`2026-12-14T22:41:12Z`); calendar dates (applied, submitted) as `YYYY-MM-DD` in the student's local date; every time-dependent function takes `now` as a parameter

B) Unix epoch milliseconds everywhere

C) Other (please describe after [Answer]: tag below)

Recommendation: A - ISO strings are readable in the tracker, CSV and logs; a calendar date avoids time-zone shifts for "applied on"; an injected `now` makes No response and "old answer" rules testable.

[Answer]: A. ISO strings are readable in the tracker and logs, and a plain date avoids time zone shifts.

## Question 5
What should a control fingerprint include? (Approved in Inception Q4 C: role and type, normalized label and structural features, independent of the URL.)

A) SHA-256 of a canonical JSON of: field type, role, tag, label key, `parts`, `pattern`, and `optionCount` only for `select` and `radio` (searchable comboboxes load options dynamically); label key = the profile key from the C10 synonym table when the label matches, otherwise the normalized label; output `cf_` plus the first 16 hex characters

B) The same, but always include `optionCount`

C) Structure only (no label), so one rule covers every control of the same shape

D) Other (please describe after [Answer]: tag below)

Recommendation: A - using the synonym key lets a fix taught on "School" apply to "University" on another form (US-5.2), excluding dynamic option counts avoids false mismatches, and keeping the label stops one combobox rule from firing on unrelated comboboxes.

[Answer]: A. This is our core value: a fix taught on "School" should also work on "University".

## Question 6
Who computes the page fingerprint used for run history?

A) The server computes it from the page URL's host and path (query string and fragment removed) plus the sorted control fingerprints; the `pageFingerprint` input is removed from `plan_fill`

B) Claude computes it and sends it, as the current `plan_fill` contract says

C) Other (please describe after [Answer]: tag below)

Recommendation: A - code makes every decision that must come out the same way each time (`tech-env.md`); dropping the query string also keeps tokens and personal values that appear in URLs out of the run history.

[Answer]: A. Code should compute anything that must come out the same every time, and dropping the query string keeps private values out of history.

## Question 7
How should a failed tool call be returned over MCP?

A) Every result carries `structuredContent` with `{ ok, code, message, data }` and the same JSON as text; when `ok` is false the MCP result also sets `isError: true`

B) Always `isError: false`; skills read the `ok` field only

C) Other (please describe after [Answer]: tag below)

Recommendation: A - `isError` is the standard signal Claude sees for a failed call, and the stable `code` still lets skills react precisely (for example `FILE_CHANGED`).

[Answer]: A. isError is the standard signal Claude reacts to, and the code field keeps it precise.

## Question 8
How should the run state machine use the `filled` state, which no tool currently sets?

A) Keep all four states: `record_fill_result` moves `planned` to `filled` (originals kept) to `verified` (read-backs compared) in one call; `undo_page` only from `verified`; `close_run` with `next_page` or `done` only from `verified`, with `abandoned` from any open state; a new page on the same run only after the previous page is `verified` or closed

B) Remove `filled`; use `planned`, `verified`, `closed`

C) Other (please describe after [Answer]: tag below)

Recommendation: A - keeps the approved type unchanged and gives the run log a step for "values written, not yet compared", while every out-of-order call still fails with `RUN_STATE_INVALID`.

[Answer]: C. Keep filled as a real, visible state instead of passing through it inside one call. record_fill_result is called once right after values are written, with the original values, and moves the run to filled. It is called again with the read-backs and moves the run to verified. undo_page works from filled or verified. Reason: if Chrome crashes or the page closes between typing and checking, option A leaves the run in planned, so the student cannot undo values that are already on the page. Mikey found this gap while reviewing the plan, and Mikey and Eesha agreed on option C during their Construction discussion.

## Question 9
How should tool inputs with unexpected extra properties be handled?

A) Reject: every input schema is strict, and the call fails with `INVALID_INPUT` naming the unexpected key (never its value)

B) Strip unknown keys silently and continue

C) Other (please describe after [Answer]: tag below)

Recommendation: A - fail closed (SECURITY-15); a page or posting that injects text cannot smuggle extra parameters into a tool call (NFR-2.6), and our own skills are written to the exact contract.

[Answer]: A. Text on a web page should never be able to add extra parameters to our tools.

## Question 10
What may an `INVALID_INPUT` message contain?

A) The field path and the rule that failed (for example `fields[3].label: longer than 300 characters`), never the submitted value

B) A generic "invalid input" only

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the path lets Claude correct its own call, and leaving out values keeps personal data out of messages and logs (NFR-2.4).

[Answer]: A. Claude needs to know which field failed, but personal values must never appear in errors.

## Question 11
How should the server find and protect its database file?

A) Require `JOBAPP_DB` (set by `.mcp.json`); if it is missing, log to stderr and exit with a clear message; create the data folder with owner-only permissions where the OS supports it; tests use `:memory:`

B) Fall back to a default folder in the user's home directory when `JOBAPP_DB` is missing

C) Other (please describe after [Answer]: tag below)

Recommendation: A - one known location that uninstall can delete (FR-8.2), no silent second copy of personal data, and owner-only access supports NFR-2.2.

[Answer]: A. One known location means uninstall really removes everything.

## Question 12
How should the database schema be created and changed?

A) Numbered, forward-only migrations in code, tracked with `PRAGMA user_version`, each applied in one transaction at startup; a failed migration stops the server (fail closed)

B) One `CREATE TABLE IF NOT EXISTS` script, no versioning

C) Other (please describe after [Answer]: tag below)

Recommendation: A - U2-U5 may add columns during Construction; versioned migrations upgrade a teammate's existing demo database without deleting it.

[Answer]: A. Several units add columns, and we do not want to wipe a teammate's demo data.

## Question 13
What should `delete_my_data` (`deleteAll`) remove?

A) Every row of every table in one transaction, then `VACUUM` so deleted data does not remain in free pages; the schema stays; the log file stays because it never holds personal values (NFR-2.4); returns a count per table

B) Delete the database file itself and recreate it on next start

C) Option A plus truncating the log file

D) Other (please describe after [Answer]: tag below)

Recommendation: A - one atomic operation that cannot leave half-deleted data, and keeping the value-free log preserves the run timings used in the demo report (NFR-1.2).

[Answer]: A. The log never holds personal values, so deleting all rows plus VACUUM is enough.

## Question 14
How large may the log file grow?

A) Rotate at 5 MB and keep one previous file (`jobapp.log`, `jobapp.log.1`)

B) No limit

C) Other (please describe after [Answer]: tag below)

Recommendation: A - bounded disk use on a student laptop while keeping enough history for a demo run.

[Answer]: A. 5 MB with one backup is plenty for a student laptop.

## Question 15
Where should shared fast-check generators (arbitraries) for the contract types live?

A) In U1, in `server/test/arbitraries.ts`, one generator per shared type (including edge cases such as empty strings, maximum lengths, Unicode labels and boundary numbers); other units import and extend them

B) Each unit writes its own generators

C) Other (please describe after [Answer]: tag below)

Recommendation: A - one set of domain-aware generators keeps PBT-07 generator quality consistent across units and avoids five slightly different `Field` generators.

[Answer]: A. One shared set of test generators keeps all units consistent.

## Question 16
When does the Chrome plus MCP spike run, and where is its result recorded?

A) As the first step of U1 Code Generation; the result (works / works with limits / fails) and the fallback decision are recorded in `aidlc-docs/construction/u1-foundation-and-contracts/spike-result.md` and in `aidlc-state.md`; the contracts do not change either way, because the fill-sheet fallback uses the same `plan_fill` (Inception Q9 B)

B) Before this Functional Design is approved, because the result could change the contracts

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the approved design already makes the contracts identical in both paths, so the spike cannot block design work, and running it first in Code Generation still retires the risk in week one.

[Answer]: A. The contracts are the same either way, so we run the spike first thing in U1 Code Generation.

## Functional Design Checklist

- [x] 1. Analyze unit context: unit definition, story map, dependencies and approved component contracts
- [x] 2. Collect answers; check for vague answers and contradictions; create a clarification file if any are found (answers recorded 2026-12-15; 9 clarification questions in `u1-foundation-and-contracts-functional-design-clarification-questions.md`, all answered; no remaining contradictions)
- [x] 3. Generate `domain-entities.md`: shared types and Zod schemas with bounds, ID formats, `Result` and `ErrorCode`, database tables and their relationships (entity-relationship diagram with text alternative)
- [x] 4. Generate `business-rules.md`: input validation rules and bounds, error code mapping and messages, control and page fingerprint rules, run state transitions, migration rules, `deleteAll` rules, logger allowlist and rotation, tool registration rules
- [x] 5. Generate `business-logic-model.md`: server startup, the tool call pipeline (validate, handle, wrap the result, log), the global error handler, fingerprint algorithms, migration and delete flows, and the spike procedure
- [x] 6. Identify testable properties for U1 modules (PBT-01): schema round-trips (PBT-02), fingerprint invariants (PBT-03), generator plan (PBT-07, 08)
- [x] 7. Validate Mermaid and ASCII content (`content-validation.md`)
- [x] 8. Write the extension compliance summary (Security Baseline, PBT Partial)
- [x] 9. Present the completion message and wait for approval (approved 2026-12-15 after one change request: section-aware label matching)

No `frontend-components.md`: U1 has no user interface.

**Documentation updated for these decisions (2026-12-15)**: `stories.md` (US-7.2, US-9.4), `component-methods.md`, `components.md` (C10), `services.md` (S2 states), `unit-of-work.md`, `unit-of-work-dependency.md`, `tech-env.md` (plan_fill and record_fill_result), `README.md` (collaboration plan, spike owner), `aidlc-state.md`.
