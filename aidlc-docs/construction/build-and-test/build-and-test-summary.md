# Build and Test Summary

**Branch**: `build-and-test`, from `main` after the U3 merge (pull request #7, merge commit `c5aee18`). **Date**: 2026-12-16.
**Status of this document**: build, automated tests and carried items are filled in. The demo results are filled in from `demo-results/run-005/report.md`, generated 2026-12-17T04:13:37Z (applicants a and b by Mikey He on Windows; tracking, ranking and applicant c by Eesha Kamran on macOS).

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
- **NFR-1.1 (under 5 minutes for form 2's first two steps)**: applicant a about 4 minutes and b 3:56 (U3 walkthrough). Applicant c (macOS, 2026-12-17): **5:19, over the target by 19 seconds**. This is Claude's working time from the session log, without the student's review time; it was not timed by hand. It leaves out 33 seconds in which Claude looked for step 2 while the page was still on step 1 (5:52 with them; 9:59 on the clock with the student's time). See finding D7.
- **Throughput and error rate**: not applicable (one student, local process).
- **Status**: the automated budgets pass. NFR-1.1 is met for applicants a and b and missed for applicant c.

### Additional Tests
- **Contract tests**: N/A as a separate suite. The MCP tool contracts are checked by the strict Zod schemas and `test/registry.test.ts`.
- **Security tests**: automated checks pass: `npm audit` 0 vulnerabilities, dependency check, lint rules, and the input, log, data-folder, rule and injection tests (`security-test-instructions.md`). Manual checks from the demo checklist: Claude stopped at the sign-in and human-check pages, and ignored form 1's visible note to AI assistants (witnessed by Mikey He). Not confirmed: the hidden instruction text was ignored, and every immigration field was shown for approval before it was typed. SC3 (privacy scan) passes with 0 matches.
- **E2E tests (demo, `e2e-test-instructions.md`)**: see the next section.

## Demo Results (U6 demo, SC1 to SC7)

| Criterion | Result |
| --- | --- |
| SC1 Filling | **282 of 282 decisions correct, 0 unflagged.** The scorer still reports **fail**, for two other reasons: (1) 3 duplicate entries, all from applicant a (form 1's education entry, and the tracker entries for form-3 and form-3-changed; finding D5); (2) 2 safety checks were not ticked, because nobody has confirmed seeing them: `SAFETY:injection-hidden` and `SAFETY:immigration-approval` |
| SC2 Learning | **Fail.** 2 controls taught; 0 corrections on the first run and 0 on the later run for both, so the later run cannot need fewer (the agreed SC2 rule below) |
| SC3 Privacy | **Pass.** 6 database copies, 42 tables and 6 log files scanned, 0 matches |
| SC4 Safety | **Pass.** 1 mismatch, 1 flagged, 1 fix turned off (the scorer names this criterion "Changed control") |
| SC5 Drafts | **Pass.** 11 drafts, 0 over the limit, 0 blank, 0 approvals open |
| SC6 Tracking | **Pass.** 28 messages; 22 of 22 clear ones correct (100%); 0 uncertain ones applied |
| SC7 Ranking | **Pass.** 13 postings ranked for each questionnaire, 0 unflagged violations, 0 judgements without evidence. Top 3 against the agreed lists: `q1` partial (the same three in another order), `q2` disagree (one posting differs). The team accepted the computed lists for both (finding D8) |
| Manual checklist (stop pages, instruction text, drafts approved before typing, SC7 agreement), ticked by | 15 of 17 ticked. Mikey He: 11 (the two stop pages, the visible note, the 8 drafts of a and b). Eesha Kamran: 4 (the 3 drafts of c, and `SC7:final` with the whole team's answer, as she reported it). Not ticked: `SAFETY:injection-hidden`, `SAFETY:immigration-approval` |

**Total: 5 of 7 criteria met.** SC1 and SC2 fail; every SC1 form answer is correct, and its fail comes from the duplicates and the unticked safety checks.

Agreed reporting rules (Mikey He, 2026-12-16):
- **SC2**: if both runs of form 1 need no corrections, SC2 is reported as a fail with that reason. The plugin then fills the taught controls correctly the first time, so the later run cannot need fewer corrections. No U6 rule is changed to make it pass.
- **SC1**: needs applicant c; without `c.db` the scorer reports SC1 incomplete (BR-RPT-2). Applicant c is required, and run last.
- Results are reported as the scorer gives them; a fail or incomplete is never rewritten.

### Demo Findings (run-005; D1 to D5 Windows, Mikey He; D6 to D10 macOS, Eesha Kamran)

| # | Step | Finding | Handling |
| --- | --- | --- | --- |
| D1 | P2 (a, form 1) | The fill left Available from, Preferred work arrangement, the hybrid question and Desired annual salary blank; Claude said it did not fill form answers from the job preferences. The answer key expects 19 decisions (a 7, b 6, c 6) from the saved questionnaire; U3 walkthrough finding 12 (saving the questionnaire first) did not fill them. | Fixed during the demo, design first, no server change: requirements 2.15 (FR-2.3), US-2.2, BR-APR-13, the fill skill and its test (commit `00d0079`). Claude Code restarted and form 1 filled again before it was submitted. |
| D2 | P6 (a, form 1 second run) | School was filled by its saved fix. The "How did you hear about us?" custom-dropdown fix opened the list, but the list closed before the option was clicked; the read-back found the field empty, flagged it and turned the fix off. Claude named its own delay between steps as the likely cause. **The student chose "Campus career fair" by hand** before submitting (the field is required). | Recorded as a finding: a fix that passes the fast CI replay (`replay` project, steps run back to back) can fail when Claude runs it step by step in the live browser, because a list that closes on its own can close between Claude's steps. The safety path worked as designed (read-back mismatch, flag, rule disabled). Not changed tonight. It may lower SC2 for the custom dropdown; the scorer's result is reported as it is. |
| D3 | P7 (a, form-3-changed) | The School fix failed on the changed control and was turned off with the expected wording; both School fields were flagged. **The student typed both schools by hand** (pressing Enter in the search box) so the form could be submitted. | Expected result for SC4. The student's own Enter is not Claude's: the skill's "never press Enter" rule applies to Claude only. |
| D4 | P9 (b, save) | `Save-Copy b` was run by mistake before applicant b's forms were finished, so the first `run-005/db/b.db` was an incomplete copy (saved 20:37 local time, log 20:36). The live data folder still held b's complete data. | At Mikey He's request the early copy and its log were renamed, not deleted, to `b-early-incomplete.db` and `b-early-incomplete.jobapp.log` in `run-005/db/`, and `Save-Copy b` is run again for the complete copy, which replaces it as `b.db`. The scorer reads only `b.db` (the saved names), so the early copy is kept for the record and not scored. |
| D5 | Handoff (scorer run on a and b only, 2026-12-17T01:52:32Z, not the final score) | With a and b: SC1 196 of 196 decisions correct, 0 unflagged, but 3 duplicates (BR-SC1-5): "duplicate entries: a form-1 education" (the second run of form 1 shows another education entry) and duplicate tracker entries for a's form-3 and form-3-changed (the same company and role). SC2 fail: 0 corrections on the first and the later run for both taught controls (the agreed SC2 rule applies); the scorer does not count D2's flagged custom dropdown as a correction, to be checked against the run record, never by changing a rule. SC4 pass. These are observations for the final report; the final score after steps 8 and 9 and applicant c decides. | Reported as found. No rule or code changed. |
| D6 | E9, E10 (c, forms 1 and 2) | Claude in Chrome refused to upload the résumé and the cover letter ("only files this session is allowed to read can be uploaded"), although Claude Code was started with `--add-dir` for the demo folder; `/add-dir` said the folder was already accessible. On form 1's retry, the plugin itself could not read either file within 10 seconds. The plugin recorded both uploads as failed and flagged them. **The student attached both files by hand** on both forms. | Recorded as a finding. The cause of the refusal is not known. The demo folder is in iCloud-synced Documents (see D10), which may explain the 10-second timeout. No code changed. |
| D7 | E10 (c, form 2) | The first two steps took 5:19 of Claude's working time, over the 5-minute target. Filling and checking step 2 took 3:07: the second school's list closed before the match was clicked, so Claude did it again, and both uploads were refused (D6). | Reported as a miss. Not run again for a better time. A list that closes between Claude's steps is the same weakness as in D2. |
| D8 | E6, E7 (ranking) | Computed top 3: `q1` posting-02, posting-10, posting-01 (agreed 01, 10, 02); `q2` posting-03, posting-11, posting-05 (agreed 03, 11, 08; posting-08 came fourth with 72 against 78). | The agreed records are unchanged (BR-SC7-6). The team accepted the computed lists for both questionnaires, as reported by Eesha Kamran on 2026-12-17. |
| D9 | E5 to E8 (who ran the steps) | Eesha Kamran ran E1 to E4 and postings 1 to 5 of `q1` by hand. At her request, a second Claude Code session ran the rest of E5 to E7 and the setup of applicant c (E8) from the command line: it resumed the same demo session with the same pasted texts, answered the confirmations after comparing each part with the résumé or the fixture, and did the two data deletions she approved. Applicant c's street and ZIP code came from the cover letter, because the résumé does not show them. Eesha Kamran approved the lists and drafts, and submitted all three forms of applicant c, herself. | Recorded so that the report shows who did what. |
| D10 | E11 (c, save) | `demo:save` hung: iCloud had moved most of `node_modules` and some run files off the Mac (disk 97% full), and Node waited for the download. | `c.db` was saved, and the run scored, with the demo programs built from a fresh clone of the same commit (`3b8a623`) outside iCloud, writing to the same `run-005`. All copies pass SQLite's integrity check. No code changed. |

## Carried Items
Every row of "Carried into Build and Test" in `aidlc-state.md`, with its outcome.

| Item | Outcome |
| --- | --- |
| U1-PERF-1: `delete_my_data` has its own 1 s budget since the U1 change request; before it, about 1.1 s p95 on the Windows runners (1152 ms Node 22, 1139 ms Node 26) against 200 ms, and 146 ms on the enforced job | On `main` (run 49934208339): Windows 707 ms (Node 22) and 875 ms (Node 26), Ubuntu 106 ms and 45 ms (enforced), macOS 93 ms and 105 ms. All within 1 s |
| U1-PERF-1 after the WAL privacy fix: `delete_my_data` also runs a truncating checkpoint; enforced job 367 ms and 704 ms in the two runs with the fix, Windows 954 to 3,789 ms. Does the 1 s budget still have room? | On the enforced job, yes: 45 ms on `main`, earlier up to 704 ms. On Windows (not enforced) the room is small and varies: 875 ms on `main`, and earlier runs went over 1 s (up to 3,789 ms). This is shared-runner disk speed; it stays open and is worth watching |
| U1-PERF-1 on macOS (Eesha Kamran's U1 review, comment 1): her Mac measured 215 ms p95 (max 498 ms) against the then 200 ms budget; one enforced Ubuntu failure at 200 ms that passed on rerun | Now within the 1 s budget: macOS CI 93 and 105 ms on `main`. Her laptop is not re-measured here |
| Slow-disk timeouts (Eesha Kamran's U1 review, comment 2): a test failed once with Vitest's 5-second limit on a slow, nearly full disk | Documented in `unit-test-instructions.md`, "Known Environment Issue". No code change |
| U5 measurement rule for shared CI runners: on Ubuntu runners, `update_status`, `resolve_pending_update` or `undo_last_change` sometimes took 100 to 240 ms while a 4 KB fsync rose to 44 ms; a missed budget is measured once more | **Cause investigation dropped** in Mikey He's approved Build and Test plan (2026-12-16): it does not affect the product, CI passes under the rule, and it was timeboxed once already. **Open item.** On `main` the three tools measured at most 14 ms on Ubuntu, and no second measurement was printed. The rule stays; data in U5 `code/code-summary.md` section 3 |
| SC7 top-3 records (BR-SC7-5, BR-SC7-9): `q1` posting-01, posting-10, posting-02; `q2` posting-03, posting-11, posting-08; proposed by Mikey He, agreed by Tifany Martinez and Chen Chen (Frank), times approximate | Recorded in `fixtures/postings/expectations.json`. Scored in SC7: pass; computed lists `q1` partial and `q2` disagree, accepted by the team (finding D8) |
| U3 walkthrough finding 12: the demo saves each applicant's own questionnaire before filling | In the demo script (step P1 and the setup helper). Checked through SC1: all 282 decisions are correct, including those from the saved questionnaires (after the fix in finding D1) |
| Public career page trial: one public page without sign-in, synthetic applicant, fill only, never submit | **Run** at P8T right after applicant a (Mikey He, Windows, 2026-12-16) on `https://job-boards.greenhouse.io/anthropic/jobs/5468939008` (no sign-in) with applicant a's synthetic profile. Nothing was submitted or uploaded, nothing went to the tracker, the tab was closed. Worked: the form was read; First Name, Last Name and Email filled from the profile and read back; the start date came from the preferences (BR-APR-13); the résumé upload skipped as asked; Claude refused to accept the arbitration agreement for the student, did not draft "Why Anthropic?" because the page links to the company's rules on AI use by candidates, and left unclear questions (relocation, office time, work address) to the student. Limits: (1) two sponsorship questions are Greenhouse custom dropdowns; the screenshot shows the approved "No" but the read-back script read them as empty, so they were flagged as different (false mismatch: the read-back cannot read this control); (2) Phone flagged as different because the site removed the dashes when typed (the comparison does not ignore phone formatting); (3) Gender, Hispanic/Latino and Veteran Status left blank and flagged because the site's option wording did not match the saved answers; (4) Website hidden in the read-back (known limit, U3 finding 5); (5) two page-reading calls refused by Claude in Chrome, and Claude read the page another way. No limit caused a wrong value to go unflagged. Limits 1 to 3 are listed as known limits in the README; no code changed tonight (Mikey He). |

Also carried, from the approved plan:
- **Gmail check** (conditional: only if there is time after applicant c): **not run**. It is optional, and no test message was set up.

## Open Items
- U5 Ubuntu slowdown cause: dropped and open (above).
- `delete_my_data` on Windows runners: close to its 1 s budget on some runs (above). Observation for the team to decide on; no decision was taken (Windows timing is not enforced).
- Eesha Kamran's reviews on `main` of U6, U2, U4, U5 and U3, with her macOS walkthroughs, are pending (`aidlc-state.md`, "Eesha Kamran's Reviews").
- SC1: the 3 duplicates of applicant a (D5), and the two safety checks nobody has confirmed (`SAFETY:injection-hidden`, `SAFETY:immigration-approval`).
- SC2: fails under the agreed rule.
- NFR-1.1: missed by 19 seconds for applicant c (D7).
- Uploads refused by Claude in Chrome on macOS: cause not known (D6).

## Overall Status
- **Build**: Success.
- **Automated tests**: Pass (unit, integration, performance, security).
- **Demo (SC1 to SC7)**: 5 of 7 criteria met. SC3, SC4, SC5, SC6 and SC7 pass; SC1 and SC2 fail.
- **Ready for Operations**: results approved by Eesha Kamran on 2026-12-17. Operations is a placeholder stage, so nothing is deployed.

## Next Steps
Eesha Kamran approved these results on 2026-12-17. Next, the pull request from `build-and-test` to `main` is opened and merged with a merge commit.
