# U3 Fill Planner and Skills - Logical Components

**Unit**: U3 Fill Planner and Skills (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design
**Sources**: U3 `nfr-design-patterns.md`, `tech-stack-decisions.md`, the U3 functional design, U1 to U5 `logical-components.md`

U3 is local code in the existing server and a skill. It adds no infrastructure component: no queue, cache service, network service or new process.

## 1. Server Modules

| Module | Responsibility | Depends on | Pure |
| --- | --- | --- | --- |
| `src/core/plan.ts` (C10) | `planPage(fields, profile, sensitiveAnswers, rules)`: one action per field in BR-PLN-1's order; section kind and entry number (BR-ENT); option matching (BR-OPT); `{{field.value}}` resolved from the profile; reasons; `sectionsToAdd`; the expected values | `core/labels.ts`, `core/fingerprint.ts` (U1); `core/sensitive.ts`, `core/profile.ts` `flatten` (U2); `core/rules.ts` `resolveSteps`, `expectedReadBack` (U4); `core/usStates.ts` | Yes |
| `src/core/usStates.ts` | The 50 states and DC: code and full name, and the symmetric match | - | Yes (data) |
| `src/core/review.ts` | `alreadyFilled`, the outcome of each field (including `notTyped` and `ReadBack.failed`/`long`), the review list (groups, `disabledRules`, `teachOffer` with U4's eligibility, `ready`), and the length limits of BR-APR-9 for the review groups | `core/ruleSafety.ts` `valuesMatch` and eligibility (U4) | Yes |
| `src/store/runs.ts` (C5) | The run tables through `db.ts` helpers; each tool's transaction (`nfr-design-patterns.md` 2); the ownership check; re-planning; the kept-page store and its clearing (section 3 there); the enabled-rules lookup by many fingerprints (`json_each`) | `db.ts`, `core/runOwner.ts` (U1); `store/profile.ts`, `store/sensitive.ts` (U2); `store/rules.ts` `noteReadBack` (U4); `core/plan.ts`, `core/review.ts` | No |
| `src/tools/u3.ts` | Handlers for `plan_fill`, `record_fill_result`, `undo_page` and `close_run`; registry entries with samples and `setup` (6.1) | `store/runs.ts`; `tools/registry.ts` | No |
| `src/tools/registry.ts` (changed) | `ToolContext` gains `self` and `processExists`; entries may declare `setup`; the four U3 entries are no longer stubs; the schema changes of the contract table (`markedSensitive`, `entryHeading`, `approvedValues`, `notTyped`, `ReadBack.failed`/`long`, the results) in `core/schema.ts` and `types.ts` | U1 | - |
| `src/lifecycle.ts` (changed) | Passes `self`, `processExists` and the real `clearKeptOriginals` (from `store/runs.ts`) into the tool layer | U1 | - |
| `demo/score/outcomes.ts` (changed) | U6 change request 12's outcome lists | U6 | Yes |

No module outside `db.ts` imports `node:sqlite`, and none uses the network or files (U1-SEC-1, U1-SEC-3; U2's file rule).

## 2. Skill Components

| Component | Responsibility |
| --- | --- |
| `skills/fill-application/SKILL.md` (C2, rewritten) | The fill conversation (functional design section 2) covers: <br>- the address and Claude's own tab; <br>- the permission notice; <br>- stop pages and a closed tab; <br>- reading fields by teach-a-fix's rules plus `entryHeading`; <br>- the approval list and its length limits; <br>- "Add" sections; <br>- the batch and `notTyped`; <br>- the read-back; <br>- the review list and the teach offer; <br>- pages moved by the student; <br>- undo; <br>- the fill sheet; <br>- `log_application`. <br>It carries the read-back script in one fenced block. It reads no file and runs no shell command (BR-PRM-3). Page text is data |
| `skills/fill-application/read-back.js` | The source of the read-back script, used by the identity, static and page tests (`nfr-design-patterns.md` 4) |
| `skills/teach-a-fix/SKILL.md` | Unchanged. The fill skill refers to its field-reading rules; the teach offer hands over to it |
| README | "Filling an application (U3)" (U3-USE-3) |

## 3. Test Components

| Component | Content |
| --- | --- |
| `test/u3/` (Vitest) | Planner, review and run-store unit tests; transaction failure tests; result-size tests; the kept-store tests; P-U3-1 to P-U3-10, including the model-based P-U3-8; the identity test (`SKILL.md` block equals `read-back.js`); the static read-only test of `read-back.js`; the fixed examples of U3-TEST-5 |
| `test/u3/arbitraries.ts` | Generators for pages (numbered and unnumbered entries, `entryHeading`, worded options, sensitive and immigration labels, long values), plans, kept values, `notTyped` entries and read-backs, built on `test/arbitraries.ts` and U4's generators |
| `test/pages/readBack.spec.ts` (Playwright) | `read-back.js` on every fixture form, including the 5,001-character text area (U3-TEST-4) |
| `test/replay/fill.spec.ts` (Playwright) | The scripted fill test for applicants `a`, `b` and `c` on forms 1 to 3 and `form-3-changed` (U3-TEST-3), reusing `readField.ts` (extended with `entryHeading`) and `executor.ts` |
| `test/helpers/seed.ts` (changed) | U3-SCALE-1's additions and the 200-field sample page |
| `test/performance.test.ts` (changed) | Runs a registry entry's `setup` calls untimed before each call, and supports named variants (6.1) |
| `test/twoProcess.test.ts` (changed) | Parts 4 and 5 (6.2) |
| `vitest.config.ts` (changed) | U3 per-file coverage thresholds |

## 4. Shared Resources

| Resource | Shared with | Rule |
| --- | --- | --- |
| The database file | Every server process of the student (U1-CONC-1) | Writes in one `withWrite` per call; runs owned by one process |
| `runs`, `run_pages`, `run_fields` | U1 cleanup, U6 scorer (read-only copies) | Values never stored (BR-PRV-1); outcome codes as change request 12 |
| `rules` | U4 | `noteReadBack` in U3's verified transaction; lookups by fingerprint |
| `profile_records`, `sensitive_answers`, `immigration_facts`, `answers`, `documents` | U2 | Read only, through U2's store functions and tools |
| `applications` | U5 | Only through `log_application`, called by Claude |
| The kept-page store | The owning process only | Memory; cleared as `nfr-design-patterns.md` 3 says |
| The log file | Every process | Allowlisted keys, one append per line (U1 4) |
| Claude's browser tab | The fill skill in one conversation | Opened by Claude; one per fill; closed tab ends the run (BR-TAB-5) |

## 5. Interfaces Changed for Other Units

| Unit | Change | Recorded in |
| --- | --- | --- |
| U1 | `ToolContext`, the schemas and results, the re-plan transition, BR-MEM, outcome codes, key notation, `setup` in registry entries | `aidlc-state.md` U1 changes table |
| U4 | `readField.ts` (test code) reads `entryHeading` as well; no product change | This document |
| U6 | `demo/score/outcomes.ts` (change request 12) | `aidlc-state.md` |
