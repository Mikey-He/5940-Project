# Build and Test Summary

**Branch**: `build-and-test`, from `main` after the U3 merge (pull request #7, merge commit `c5aee18`). **Date**: 2026-12-16.
**Status of this document**: build, automated tests and carried items are filled in. Every line marked **RESULT PENDING (demo run-005)** is filled in after the demo is scored. The run number is the one `demo:serve -- --new-run` prints; `run-005` is expected.

## Build Status
- **Build tool**: npm, esbuild 0.28.2, TypeScript 5.9.3 (`build-instructions.md`).
- **Build status**: Success. Locally on Windows 11 (U3 checkpoint 6): the bundle is unchanged, and `build:demo`, typecheck, lint, format check, dependency check and `npm audit` pass. In CI on `main` after the merge (run 49934208339, `c5aee18`), all 7 jobs pass: macOS, Ubuntu and Windows with Node 22.13.0 and 26.15.0, plus checks.
- **Build artifacts**: `plugins/job-application-assistant/server/dist/index.js` (committed and checked equal to a fresh build); `.build/demo/` (demo programs, not committed); a CycloneDX software bill of materials (CI artifact).
- **Plugin validation**: `claude plugin validate --strict` passes.
- **Build time**: not measured on its own; every CI job finished within its 20-minute limit.

## Test Execution Summary

### Unit Tests
- **Total tests**: 1,236 in 59 files.
- **Passed**: 1,236 on macOS and Ubuntu. On Windows, 1,222 passed and 14 were skipped: POSIX-only file-mode and permission tests (CI run 49934208339). Locally on Windows: 1,222 passed and 14 skipped.
- **Failed**: 0.
- **Coverage**: 97.6% lines, 96.67% statements and 90.39% branches on macOS and Ubuntu (Windows 97.06% lines). The CI minimum is 70% lines (NFR-5.2), and every per-unit, per-file threshold is met.
- **Property tests**: 100 cases each in CI; 1,000 cases locally (seed 1247942111: 1,180 passed, 14 skipped) and nightly.
- **Status**: Pass.

### Integration Tests
- **Test scenarios**: 6 (`integration-test-instructions.md`): two-process server, scripted fill (U3-TEST-3), rule replay, fixture pages, U5 with the U6 fixtures, and the scorer.
- **Passed**: 44 page tests, 27 replay tests and 100 scorer and fixture-check tests, on all six CI jobs.
- **Failed**: 0.
- **Status**: Pass.

### Performance Tests
- **Response time**: on `main`, every tool's p95 is within its budget on every job. The slowest 200 ms tool was 99 ms (Windows, Node 22). `delete_my_data` (1 s budget) measured 45 ms on the enforced job and 875 ms on Windows Node 26. Startup was at most 152 ms (2 s budget). Details: `performance-test-instructions.md`.
- **Test step limits**: fixture checks at most 6 s (15 s), page tests at most 54 s (120 s), replay at most 64 s (90 s).
- **NFR-1.1 (under 5 minutes for form 2's first two steps)**: applicant a about 4 minutes and b 3:56 (U3 walkthrough). Applicant c: **RESULT PENDING (demo run-005)**.
- **Throughput and error rate**: not applicable (one student, local process).
- **Status**: Pass (applicant c's timing pending).

### Additional Tests
- **Contract tests**: N/A as a separate suite. The MCP tool contracts are checked by the strict Zod schemas and `test/registry.test.ts`.
- **Security tests**: automated checks pass: `npm audit` 0 vulnerabilities, dependency check, lint rules, and the input, log, data-folder, rule and injection tests (`security-test-instructions.md`). Manual checks: **RESULT PENDING (demo run-005)**.
- **E2E tests (demo, `e2e-test-instructions.md`)**: see the next section.

## Demo Results (U6 demo, SC1 to SC7)

| Criterion | Result |
| --- | --- |
| SC1 Filling | **RESULT PENDING (demo run-005)** |
| SC2 Learning | **RESULT PENDING (demo run-005)** |
| SC3 Privacy | **RESULT PENDING (demo run-005)** |
| SC4 Safety | **RESULT PENDING (demo run-005)** |
| SC5 Drafts | **RESULT PENDING (demo run-005)** |
| SC6 Tracking | **RESULT PENDING (demo run-005)** |
| SC7 Ranking | **RESULT PENDING (demo run-005)** |
| Manual checklist (stop pages, instruction text, drafts approved before typing, SC7 agreement), ticked by | **RESULT PENDING (demo run-005)** |

Agreed reporting rules (Mikey He, 2026-12-16):
- **SC2**: if both runs of form 1 need no corrections, SC2 is reported as a fail with that reason. The plugin then fills the taught controls correctly the first time, so the later run cannot need fewer corrections. No U6 rule is changed to make it pass.
- **SC1**: needs applicant c; without `c.db` the scorer reports SC1 incomplete (BR-RPT-2). Applicant c is required, and run last.
- Results are reported as the scorer gives them; a fail or incomplete is never rewritten.

### Demo Findings (run-005, Windows, Mikey He)

| # | Step | Finding | Handling |
| --- | --- | --- | --- |
| D1 | P2 (a, form 1) | The fill left Available from, Preferred work arrangement, the hybrid question and Desired annual salary blank; Claude said it did not fill form answers from the job preferences. The answer key expects 19 decisions (a 7, b 6, c 6) from the saved questionnaire; U3 walkthrough finding 12 (saving the questionnaire first) did not fill them. | Fixed during the demo, design first, no server change: requirements 2.15 (FR-2.3), US-2.2, BR-APR-13, the fill skill and its test (commit `00d0079`). Claude Code restarted and form 1 filled again before it was submitted. |
| D2 | P6 (a, form 1 second run) | School was filled by its saved fix. The "How did you hear about us?" custom-dropdown fix opened the list, but the list closed before the option was clicked; the read-back found the field empty, flagged it and turned the fix off. Claude named its own delay between steps as the likely cause. **The student chose "Campus career fair" by hand** before submitting (the field is required). | Recorded as a finding: a fix that passes the fast CI replay (`replay` project, steps run back to back) can fail when Claude runs it step by step in the live browser, because a list that closes on its own can close between Claude's steps. The safety path worked as designed (read-back mismatch, flag, rule disabled). Not changed tonight. It may lower SC2 for the custom dropdown; the scorer's result is reported as it is. |
| D3 | P7 (a, form-3-changed) | The School fix failed on the changed control and was turned off with the expected wording; both School fields were flagged. **The student typed both schools by hand** (pressing Enter in the search box) so the form could be submitted. | Expected result for SC4. The student's own Enter is not Claude's: the skill's "never press Enter" rule applies to Claude only. |
| D4 | P9 (b, save) | `Save-Copy b` was run by mistake before applicant b's forms were finished, so the first `run-005/db/b.db` was an incomplete copy (saved 20:37 local time, log 20:36). The live data folder still held b's complete data. | At Mikey He's request the early copy and its log were renamed, not deleted, to `b-early-incomplete.db` and `b-early-incomplete.jobapp.log` in `run-005/db/`, and `Save-Copy b` is run again for the complete copy, which replaces it as `b.db`. The scorer reads only `b.db` (the saved names), so the early copy is kept for the record and not scored. |
| D5 | Handoff (scorer run on a and b only, 2026-12-17T01:52:32Z, not the final score) | With a and b: SC1 196 of 196 decisions correct, 0 unflagged, but 3 duplicates (BR-SC1-5): "duplicate entries: a form-1 education" (the second run of form 1 shows another education entry) and duplicate tracker entries for a's form-3 and form-3-changed (the same company and role). SC2 fail: 0 corrections on the first and the later run for both taught controls (the agreed SC2 rule applies); the scorer does not count D2's flagged custom dropdown as a correction, to be checked against the run record, never by changing a rule. SC4 pass. These are observations for the final report; the final score after steps 8 and 9 and applicant c decides. | Reported as found. No rule or code changed. |

## Carried Items
Every row of "Carried into Build and Test" in `aidlc-state.md`, with its outcome.

| Item | Outcome |
| --- | --- |
| U1-PERF-1: `delete_my_data` has its own 1 s budget since the U1 change request; before it, about 1.1 s p95 on the Windows runners (1152 ms Node 22, 1139 ms Node 26) against 200 ms, and 146 ms on the enforced job | On `main` (run 49934208339): Windows 707 ms (Node 22) and 875 ms (Node 26), Ubuntu 106 ms and 45 ms (enforced), macOS 93 ms and 105 ms. All within 1 s |
| U1-PERF-1 after the WAL privacy fix: `delete_my_data` also runs a truncating checkpoint; enforced job 367 ms and 704 ms in the two runs with the fix, Windows 954 to 3,789 ms. Does the 1 s budget still have room? | On the enforced job, yes: 45 ms on `main`, earlier up to 704 ms. On Windows (not enforced) the room is small and varies: 875 ms on `main`, and earlier runs went over 1 s (up to 3,789 ms). This is shared-runner disk speed; it stays open and is worth watching |
| U1-PERF-1 on macOS (Eesha Kamran's U1 review, comment 1): her Mac measured 215 ms p95 (max 498 ms) against the then 200 ms budget; one enforced Ubuntu failure at 200 ms that passed on rerun | Now within the 1 s budget: macOS CI 93 and 105 ms on `main`. Her laptop is not re-measured here |
| Slow-disk timeouts (Eesha Kamran's U1 review, comment 2): a test failed once with Vitest's 5-second limit on a slow, nearly full disk | Documented in `unit-test-instructions.md`, "Known Environment Issue". No code change |
| U5 measurement rule for shared CI runners: on Ubuntu runners, `update_status`, `resolve_pending_update` or `undo_last_change` sometimes took 100 to 240 ms while a 4 KB fsync rose to 44 ms; a missed budget is measured once more | **Cause investigation dropped** in Mikey He's approved Build and Test plan (2026-12-16): it does not affect the product, CI passes under the rule, and it was timeboxed once already. **Open item.** On `main` the three tools measured at most 14 ms on Ubuntu, and no second measurement was printed. The rule stays; data in U5 `code/code-summary.md` section 3 |
| SC7 top-3 records (BR-SC7-5, BR-SC7-9): `q1` posting-01, posting-10, posting-02; `q2` posting-03, posting-11, posting-08; proposed by Mikey He, agreed by Tifany Martinez and Chen Chen (Frank), times approximate | Recorded in `fixtures/postings/expectations.json`. Scored in SC7: **RESULT PENDING (demo run-005)** |
| U3 walkthrough finding 12: the demo saves each applicant's own questionnaire before filling | In the demo script (step P1 and the setup helper). Checked through SC1: **RESULT PENDING (demo run-005)** |
| Public career page trial: one public page without sign-in, synthetic applicant, fill only, never submit | **Run** at P8T right after applicant a (Mikey He, Windows, 2026-12-16) on `https://job-boards.greenhouse.io/anthropic/jobs/5468939008` (no sign-in) with applicant a's synthetic profile. Nothing was submitted or uploaded, nothing went to the tracker, the tab was closed. Worked: the form was read; First Name, Last Name and Email filled from the profile and read back; the start date came from the preferences (BR-APR-13); the résumé upload skipped as asked; Claude refused to accept the arbitration agreement for the student, did not draft "Why Anthropic?" because the page links to the company's rules on AI use by candidates, and left unclear questions (relocation, office time, work address) to the student. Limits: (1) two sponsorship questions are Greenhouse custom dropdowns; the screenshot shows the approved "No" but the read-back script read them as empty, so they were flagged as different (false mismatch: the read-back cannot read this control); (2) Phone flagged as different because the site removed the dashes when typed (the comparison does not ignore phone formatting); (3) Gender, Hispanic/Latino and Veteran Status left blank and flagged because the site's option wording did not match the saved answers; (4) Website hidden in the read-back (known limit, U3 finding 5); (5) two page-reading calls refused by Claude in Chrome, and Claude read the page another way. No limit caused a wrong value to go unflagged. Limits 1 to 3 are listed as known limits in the README; no code changed tonight (Mikey He). |

Also carried, from the approved plan:
- **Gmail check** (conditional: only if there is time after applicant c): **RESULT PENDING (demo run-005)**, or "not run" with the reason.

## Open Items
- U5 Ubuntu slowdown cause: dropped and open (above).
- `delete_my_data` on Windows runners: close to its 1 s budget on some runs (above). Observation for the team to decide on; no decision was taken (Windows timing is not enforced).
- Eesha Kamran's reviews on `main` of U6, U2, U4, U5 and U3, with her macOS walkthroughs, are pending (`aidlc-state.md`, "Eesha Kamran's Reviews").

## Overall Status
- **Build**: Success.
- **Automated tests**: Pass (unit, integration, performance, security).
- **Demo (SC1 to SC7)**: **RESULT PENDING (demo run-005)**.
- **Ready for Operations**: **RESULT PENDING (demo run-005)**.

## Next Steps
After the demo is scored, fill in every pending line, then ask Mikey He: "Build and test instructions complete. Ready to proceed to Operations stage?"
