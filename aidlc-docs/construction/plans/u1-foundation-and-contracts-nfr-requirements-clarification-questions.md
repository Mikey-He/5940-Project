# U1 Foundation and Contracts - NFR Requirements Clarification Questions

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements, plan step 2 (answer check)
**Source**: answers in `u1-foundation-and-contracts-nfr-requirements-plan.md`, recorded 2026-12-15

## Answer Check Summary

| Question | Answer | Finding |
| --- | --- | --- |
| Q1, Q2, Q3 | A, A, A | Clear. Q1's 200 ms budget applies to a call that does not wait for another process's write lock; with two sessions a call may wait up to the 2-second busy timeout (BR-DB-5). This is recorded in the NFR document, not asked. See CQ5 for where the budget is checked. |
| Q4 | C with a description | **Letter mismatch**: option C is "Not handled; one session at a time is assumed", but the description asks for two sessions as in A plus run ownership. See CQ1. The description also leaves three design points open (CQ2, CQ3, CQ4) and changes the approved BR-RUN-9 (CQ7). |
| Q5 | D (Node 22.13 and Node 26) | Clear. The dates match the published Node.js schedule: Node 26 enters LTS in October 2026 and Node 24 moves to maintenance on October 20, 2026. Node 26 is the last line under the old release model, so the next matrix change comes with Node 27 (LTS in October 2027). See CQ6 for the nightly run. |
| Q6 to Q12 | A | Clear. Q7 records option B as the fallback if the validator needs a login. |
| Q13 | A | Clear, except where the nightly run runs (CQ6). |
| Q14 | A | Clear. |

Contradictions found: one (Q4 against BR-RUN-9, raised by the team itself). The other answers are consistent with each other and with the approved functional design.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Clarification Question 1
Q4 is answered "C", but option C means "Not handled; one session at a time is assumed", while your description allows two sessions with run ownership. How should Q4 be recorded?

A) As D (Other) with your description: two sessions allowed as in option A (WAL, busy timeout, each process keeps its own runs and in-memory originals, a timed-out write fails closed with `INTERNAL_ERROR`), plus run ownership by server process and a two-process test

B) As C (not handled), and the description is dropped

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the description is clearly a changed option A, and recording it under C would make the plan say the opposite of what you decided.

[Answer]: A. Our letter was wrong. We meant option A plus run ownership, so record it as D with our description.

## Clarification Question 2
How should startup cleanup decide that a run's owning process "is no longer running"? A process ID (PID) alone is not reliable: after a crash or reboot, Windows and macOS can give the same PID to an unrelated process, and the old run would then look owned forever.

A) Each run stores the owner's PID and a server instance ID. At startup a run is closed as `abandoned` / `session_ended` when its owner PID is not running, or when the run has had no activity for 24 hours (a safety net for reused PIDs). No timers and no child processes are needed.

B) Each server writes a heartbeat time to its open runs every 30 seconds. At startup a run is closed when its owner PID is not running or its heartbeat is older than 2 minutes. More precise, but adds a background write, and a run can be closed by mistake right after the laptop wakes from sleep.

C) PID check only; accept that a reused PID can leave a run open until it is closed by hand

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it needs no background writes and no extra processes, a run left open by a reused PID only waits a day, and a real fill never lasts 24 hours without a tool call.

[Answer]: A. PID alone can be reused, and a 24-hour inactivity rule covers that without background writes. A real fill never sits 24 hours without a tool call.

## Clarification Question 3
What should happen when one session calls `record_fill_result`, `undo_page` or `close_run` on a run that is owned by another session that is still running? The calling process does not hold that run's original values, so it cannot undo it.

A) Refuse with `RUN_STATE_INVALID` and the message "This run belongs to another open Claude Code session; continue it there." Nothing changes. Read-only tools (history, run log) still show the run.

B) Refuse every call except `close_run` `abandoned`, so a student can give up a run from any terminal

C) Allow every call; undo returns an error only because no originals are found

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it keeps one owner per run, so the session that typed the values is always the one that can undo them, and it needs no new error code.

[Answer]: A. Only the session that typed the values holds the originals, so only that session can undo. The message tells the student where to go.

## Clarification Question 4
Should a server close its own open runs when it shuts down cleanly (Claude Code closes standard input or sends a stop signal)?

A) Yes: on a clean shutdown the server closes its own open runs as `abandoned` / `session_ended`; startup cleanup (CQ2) stays as the safety net for crashes

B) No: only startup cleanup closes runs

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the run history is correct right away instead of at the next start, and runs owned by other sessions are never touched.

[Answer]: A. The run history should be correct right away, and startup cleanup stays as the safety net for crashes.

## Clarification Question 5
Where should the performance budgets from Q1 (200 ms per call, 95th percentile) and Q2 (2-second start) be enforced? GitHub-hosted runners are shared machines and Windows and macOS runners are often slower, so a hard limit on every job could fail for reasons unrelated to our code.

A) The performance test with the Q3 data runs in every CI job; it fails the build only on the Ubuntu and Node 26 job, and the other jobs report their times without failing. Before the demo, a teammate runs it once on a laptop and the result is recorded in the build and test summary.

B) Enforced on all 6 jobs

C) Measured only on a teammate's laptop, not in CI

D) Other (please describe after [Answer]: tag below)

Recommendation: A - one stable job guards against slow queries without false failures, and the laptop run checks the number the requirement is actually about.

[Answer]: A. Shared Windows and macOS runners are slower, so we enforce the budget on one stable job and confirm the real number on a laptop before the demo.

## Clarification Question 6
Where should the nightly property-test run from Q13 (1,000 cases per property, new random seed) run?

A) On the full matrix from Q5 (Node 22.13 and Node 26 on Windows, macOS and Ubuntu); the repository is public, so GitHub Actions minutes are free

B) Only on Ubuntu with Node 26

C) Other (please describe after [Answer]: tag below)

Recommendation: A - some properties touch SQLite and file paths (P2, P11), which can differ by OS, and the extra jobs cost nothing on a public repository.

[Answer]: A. Some properties touch SQLite and file paths that differ by OS, and Actions minutes are free on a public repo.

## Clarification Question 7
The Q4 answer changes BR-RUN-9 in the approved U1 Functional Design. How should that change go through the workflow?

A) Reopen U1 Functional Design as a change request: update `domain-entities.md` (run owner fields), `business-rules.md` (BR-RUN-9 and new rules from CQ2 to CQ4), and `business-logic-model.md` (startup step 5, shutdown, a new two-process property or test); present the Functional Design completion message for Eesha's approval; then generate the NFR Requirements documents

B) Update the functional design documents during this stage and approve them together with the NFR Requirements documents in one review

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the rule was approved in Functional Design, so a separate approval keeps the audit trail clear and matches the rule that Eesha approves every design step.

[Answer]: A. BR-RUN-9 was approved in Functional Design, so the change should be reopened there with its own approval from Eesha before the NFR documents are generated.

## Sources
- Node.js release schedule: https://nodejs.org/about/releases/
- Node.js release model change: https://nodejs.org/en/blog/announcements/evolving-the-nodejs-release-schedule
