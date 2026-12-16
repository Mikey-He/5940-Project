# U6 Fixtures, Tests and Demo - NFR Design Plan

**Unit**: U6 Fixtures, Tests and Demo (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design
**Inputs**: `construction/u6-fixtures-tests-and-demo/nfr-requirements/` (approved by Mikey He 2026-12-15); the approved U6 functional design; U1's `nfr-design/` (patterns U6 reuses)
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Plan

- [x] Step 1 - Analyze the U6 NFR requirements (below, 2026-12-15)
- [x] Step 2 - Mikey He answers the questions below; answers checked for gaps and contradictions; clarification questions if needed
  - 2026-12-15: all 6 answered A by Mikey He; no ambiguities or contradictions, so no clarification questions. Q2 accepts the fallback if the Code Generation test shows `VACUUM INTO` does not work on a read-only handle with Node 22.13.
- [x] Step 3 - `construction/u6-fixtures-tests-and-demo/nfr-design/nfr-design-patterns.md`: resilience, performance, security and testability patterns for the fixture server, page controls, run store, copy helper and scorer; exact file and command layout
- [x] Step 4 - `construction/u6-fixtures-tests-and-demo/nfr-design/logical-components.md`: the U6 components, their inputs and outputs, and how they connect to U1 and to later units
- [x] Step 5 - Requirements and stories impact check (working agreement 1); extension compliance summary; completion message; Mikey He's approval
  - 2026-12-15: both documents written. Impact check: no change to `requirements.md` or `stories.md`. Follow-on updates to earlier U6 documents for the numbered run folders and `demo:save` (Q1 A, Q2 A): `domain-entities.md` sections 1, 5, 8, 9; `business-rules.md` BR-SUB-4, BR-RPT-1; `business-logic-model.md` section 2 and the server outline; `nfr-requirements.md` U6-COMP-2; `tech-stack-decisions.md` section 1. U1 change list in `aidlc-state.md` now names `SchemaTooOldError`. Waiting for Mikey He's approval.

## Analysis of the NFR Requirements (Step 1)

Settled and used as given (not asked again):
- **Scorer shape**: a pure core (functions from loaded inputs to results, P15-P20) behind a thin input-and-output shell that reads files, opens copies through `openReadOnly`, and writes the reports. This is how U6-PERF-3 and the 80% coverage target (U6-TEST-1) are met without slow tests.
- **Fixture server**: `node:http`, 127.0.0.1, port option, the four headers, one folder and one write (U6-SEC-1 to U6-SEC-3); it stops on a busy port (U6-REL-3).
- **Build and tests**: the second esbuild build, Vitest for demo code, Playwright on Chromium for the pages, the CI changes (`tech-stack-decisions.md`).
- **Scale**: one teammate at a time, a few hundred decisions, at most a few thousand database rows per copy; everything is loaded into memory once. No caches, queues or other infrastructure.

Open points, asked below: where runs are stored and how the fixture server knows which run it records; how a database copy is taken safely; where manual checklist ticks are kept; how faithfully the React-style inputs imitate React; how fixtures and inputs are validated; and how a teammate's yes from the group chat gets into the committed top-3 record.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
U6-REL-2 keeps every complete scenario run under its own number. How are runs stored, and how does the fixture server know which run a submission belongs to?

A) `demo-results/run-001/`, `run-002/` and so on, each with `submissions/`, `db/`, `checklist.json` and its reports. `npm run demo:serve -- --new-run` creates the next number and records submissions there; `demo:serve` without it continues the latest run (for a break in the middle of a scenario). The run number is printed when the server starts and is in every submission file. `demo:score` scores every run and writes the combined counts

B) One folder per calendar day (`demo-results/2026-12-20/`); a second run on the same day gets a suffix

C) The teammate names each run (`--run rehearsal-1`)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - numbers make "SC1 met in 2 of 3 runs" easy to count and impossible to reorder, and continuing the latest run covers a scenario that is paused and resumed.

[Answer]: A. Numbered runs make "SC1 met in 2 of 3 runs" easy to count and impossible to reorder. Continuing the latest run also matters in practice, because we may pause a scenario in the middle and come back to it.

## Question 2
The scenario saves a copy of a plugin data folder after certain steps (business-logic-model.md section 2). Copying the database file while Claude Code is still running can miss changes that are still in SQLite's write-ahead log. How is a copy taken?

A) A helper, `npm run demo:save -- <name> <path to the database>`, opens the live database with `openReadOnly` and writes a complete, consistent copy into the current run's `db/` folder with SQLite's `VACUUM INTO`, then copies `jobapp.log` and `jobapp.log.1` beside it. It refuses to overwrite an existing copy. Claude Code can stay open. (That `VACUUM INTO` works on a read-only handle with Node 22.13's SQLite is confirmed by a test in Code Generation; if it does not, the helper asks the teammate to close Claude Code and copies the closed files instead.)

B) The teammate closes Claude Code and copies the files by hand into the run folder

C) The scorer reads the live data folders directly; no copies

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the copy is always complete, the scenario does not need Claude Code restarted after every step, and the file names in the run folder are always the ones the scorer expects.

[Answer]: A. Restarting Claude Code after every step would slow the demo down and invite mistakes, and a hand copy can miss what is still in the write-ahead log. I'm fine with the fallback if the test shows VACUUM INTO doesn't work on a read-only handle with Node 22.13.

## Question 3
Some criteria need a person's check (SC5 approvals, SC7 final agreement, the stop pages and instruction text). The report is regenerated on every scorer run, so ticks cannot live in the report itself. Where are they kept?

A) In `checklist.json` in the run folder. The scorer creates it with every item unticked, adds new items on later runs, and never changes an item that is already ticked. A teammate ticks an item by setting `checked`, `by` (their name) and `at` (the time); the scorer checks the file's format and reports an item with a missing name or time as unticked

B) A command `npm run demo:tick -- <item> --by "<name>"` that sets the tick and the time

C) Ticks are written in the Build and Test summary by hand; the scorer reports those criteria as `manual` only

D) Other (please describe after [Answer]: tag below)

Recommendation: A - one plain file per run, no extra command to learn, and the scorer refuses ticks without a name and time, so every manual check says who did it.

[Answer]: A. One plain file per run is easy for any teammate to edit, and refusing a tick without a name and time means every manual check is traceable to a person.

## Question 4
BR-FORM-4 asks for inputs that "behave like React controlled inputs". How exactly should they behave when a value is set by something other than typing?

A) Imitate React's own behavior: the page tracks the value set through the element's `value` property; a value set that way is put back on the next render, while a value changed through the browser's native setter followed by an `input` event is accepted (as React accepts it). Playwright tests cover typing (kept), a plain `value =` assignment (put back) and the native setter with an `input` event (kept)

B) Stricter than React: only input from real keystrokes or text entry (trusted events) changes the page's value; any value set by a script is put back

C) Only the plain `value =` case is handled; nothing else is specified

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the fixture should fail exactly where a real React site fails, no more and no less; a stricter page could fail fills that work on real sites and make SC1 look worse than the plugin is. U3's rule to type real keystrokes (your open item) works on both.

[Answer]: A. The point of the fixture is to fail where a real React site fails, not to be harder than reality. If it were stricter, SC1 would look worse than the plugin really is. The U3 rule to type real keystrokes works either way.

## Question 5
How are fixture files, submissions, database rows and the checklist validated when the checks, the fixture server and the scorer read them?

A) One set of Zod schemas in `server/demo/schemas.ts` (Zod is already a pinned dependency); the TypeScript types are taken from them; every file is parsed through its schema when read, and an invalid file is reported by file name and the field that failed, never with its value. The property generators for P20 are built to produce schema-valid data

B) TypeScript types only, with hand-written checks in the fixture tests

C) JSON Schema files with a validator package (a new dependency)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the same schemas guard every reader, U1 already validates every tool input this way, and errors name the field without echoing the content.

[Answer]: A. We already validate every tool input with Zod in U1, so using the same approach here keeps one style across the project, and errors name the field without showing personal content.

## Question 6
A top-3 counts as agreed when at least three teammates say yes in the group chat and nobody objects (CQ2 B). The record lives in the committed `fixtures/postings/expectations.json`. How does a yes from the chat get into that file?

A) Mikey He (owner) copies each yes and each objection from the chat into the file in a commit, with the person's name and the chat message time, and changes the status to `agreed` only when the rule is met. The fixture check refuses `agreed` with fewer than three names or with an open objection. Eesha Kamran checks the record against the chat when she reviews

B) Each teammate commits their own yes

C) The file records only the final status; the chat is the record of who agreed

D) Other (please describe after [Answer]: tag below)

Recommendation: A - one person keeps the file, so there are no merge conflicts across time zones; the check stops a premature `agreed`, and the reviewer can compare it with the chat.

[Answer]: A. With teammates in different time zones, one person keeping the file avoids merge conflicts. The check stops anyone marking a top-3 as agreed too early, and Eesha can compare the file with the chat when she reviews.

## Approval
Approved by Mikey He on 2026-12-15 ("I reviewed the U6 NFR design and logical components and approve them."). Eesha Kamran's review of this stage is pending (working agreement 4).
