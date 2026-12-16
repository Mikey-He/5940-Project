# U2 Profile, Preferences and Answers - NFR Requirements Plan

**Unit**: U2 Profile, Preferences and Answers (owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u2-profile-preferences-and-answers`
**Stage**: CONSTRUCTION - NFR Requirements
**Approval**: Mikey He answers the questions and approves this stage gate; Eesha Kamran reviews the finished stage afterwards on GitHub.
**Inputs**: U2 `functional-design/` (approved by Mikey He 2026-12-16), U1 `nfr-requirements/nfr-requirements.md` and `tech-stack-decisions.md` (the baseline), `requirements.md` NFR-1 to NFR-6, U6 `nfr-requirements.md` (U6-TEST-4)
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)
**Scope rule (Mikey He, 2026-12-16)**: U2 runs in the same server with the same database, logging and security rules, so U2 builds on U1's NFR baseline. The plan states what U2 inherits unchanged and asks only about what is new or different for U2.

## Inherited from U1 Unchanged (not asked again)

These U1 requirements apply to every U2 tool and module exactly as written in U1 `nfr-requirements.md`. U2's `nfr-requirements.md` will list them by ID with "inherited" and add nothing to them.

| Area | U1 requirements inherited | What it means for U2 |
| --- | --- | --- |
| Performance | U1-PERF-1, U1-PERF-2, U1-PERF-4, U1-PERF-5 | Every U2 tool call under 200 ms at the 95th percentile on the heavy season (except where Q1 decides otherwise for documents); server start under 2 seconds; indexes on looked-up columns; budgets enforced on Ubuntu with Node 26 only |
| Scalability | U1-SCALE-1, U1-SCALE-2, U1-SCALE-3 | One student, one laptop; inputs bounded by the schemas; bounded log |
| Availability and concurrency | U1-AVAIL-1, U1-CONC-1, U1-CONC-2, U1-CONC-3 | Two sessions share one database; writes serialized by WAL and the 2-second busy timeout; clean shutdown |
| Security | U1-SEC-1 to U1-SEC-12 | No network and no ports; strict input schemas; only `db.ts` uses SQLite with parameters; no `eval`; logs without personal values; owner-only data folder; pinned dependencies, `npm audit`, SBOM; runtime dependencies only the MCP SDK and Zod (U2 adds none: hashing uses the built-in `node:crypto`, and no PDF library is used because Claude reads the résumé) |
| Reliability | U1-REL-1, U1-REL-2, U1-REL-3, U1-REL-4, U1-REL-5 | Fail closed with no partial writes; forward-only migrations (U2 adds none); `delete_my_data` all or nothing; standard output for MCP only |
| Compatibility | U1-COMP-1, U1-COMP-2, U1-COMP-3 | Node 22.13.0 and 26 on Windows, macOS and Ubuntu; Node 22 APIs only; one bundled file |
| Maintainability | U1-MAINT-1 to U1-MAINT-6 | Strict TypeScript, ESLint, Prettier, reproducible bundle, plugin validation, contract changes only through reviewed pull requests (U2's three U1 contract changes go through this) |
| Testability | U1-TEST-2, U1-TEST-3, U1-TEST-4, U1-TEST-5, U1-TEST-6, U1-TEST-7 | 100 property cases per pull request with the seed printed, 1,000 nightly; shared generators; the two-process test; the performance test times every non-stub tool, so U2's tools join it automatically when built |
| Usability | U1-USE-1, U1-USE-2 | Plain error messages with a next step |

New for U2 without a question (they follow from the approved design):
- **Concurrent saves**: two sessions saving the same extracted record at once must not fail. The unique `dedupe_key` makes the second insert collide; that collision is treated as a duplicate (or a differing record), never as `INTERNAL_ERROR`. Checked by the two-process test.
- **No file contents leave the server**: `register_document` and `get_document` read the file only to check its first bytes, size and hash; no tool returns or logs file contents (BR-PRIV-1, BR-REG).

## Plan

- [x] Step 1 - Analyze the U2 functional design against U1's NFR baseline (done above, 2026-12-16)
- [x] Step 2 - Mikey He answers the questions below; answers checked for gaps; clarification questions if needed
  - 2026-12-16: all 11 answered by Mikey He (Q8 D: Claude may collect the wordings, a teammate labels and checks each one, and the file records who labeled it; Q11: Mikey He does the Windows walkthrough and Eesha Kamran the macOS one). No contradictions and no vague answers, so no clarification questions. Two details settled in the documents from the answers: Q3's 10-second read limit is a failure ceiling, separate from Q1's 1-second budget measured on a local file; the wordings for Q8 come only from pages that need no sign-in, with nothing filled or submitted.
- [x] Step 3 - `nfr-requirements.md`: the inherited U1 requirements by ID, and U2's own requirements (documents, profile, answers, sensitive guard, skill, tests), each with how it is checked and its source
- [x] Step 4 - `tech-stack-decisions.md`: what U2 uses (`node:crypto` for SHA-256, `node:fs` for file checks, no new package), and what it explicitly does not use (no PDF or DOCX library)
- [x] Step 5 - Requirements and stories impact check (working agreement 1); extension compliance summary; completion message; Mikey He's approval recorded in `audit.md` with his name
  - 2026-12-16: `nfr-requirements.md` (inherited U1 requirements by ID; U2-PERF-1 to 3, U2-SCALE-1 and 2, U2-CONC-1 and 2, U2-AVAIL-1, U2-SEC-1 to 5, U2-REL-1 and 2, U2-TEST-1 to 5, U2-USE-1 and 2; traceability; compliance summary) and `tech-stack-decisions.md` (no new package; Node built-ins only) written in `construction/u2-profile-preferences-and-answers/nfr-requirements/`. Impact check: no change to `requirements.md` or `stories.md`. Waiting for Mikey He's approval.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How fast must `register_document` and `get_document` be? Both hash the whole file (up to 10 MB) on every call, and `get_document` runs before every upload. U1-PERF-1 (200 ms at the 95th percentile) was set for database work.

A) The same 200 ms budget, measured with a 10 MB file in the performance test (hashing 10 MB with SHA-256 normally takes well under 100 ms on a laptop)

B) A separate, looser budget for the two document tools: under 1 second at the 95th percentile with a 10 MB file; every other U2 tool keeps 200 ms

C) No budget for the document tools; only report their times

D) Other (please describe after [Answer]: tag below)

Recommendation: B - disk speed varies much more than database speed (a slow laptop disk, antivirus scanning on Windows, a file in a synced folder), and a file check before an upload that takes under a second is not noticeable; the database tools keep U1's budget.

[Answer]: B. Disk speed varies far more than database speed, especially with antivirus scanning on Windows and synced folders, and a file check under a second before an upload isn't noticeable. The database tools keep 200 ms.

## Question 2
How should the server read a file to hash it?

A) As a stream in chunks (for example 64 KB) with `node:crypto`, asynchronously, so memory stays small and other calls are not blocked while a large file is read

B) Read the whole file into memory at once (at most 10 MB) and hash it; simpler code

C) Other (please describe after [Answer]: tag below)

Recommendation: A - memory stays constant whatever the file size, and a second session's call is not held up while a file is hashed; the size check happens before reading, so a file over 10 MB is never read at all.

[Answer]: A. Memory stays small whatever the file size, and a second session isn't blocked while a file is hashed.

## Question 3
Some students keep their résumé in a synced cloud folder (OneDrive, iCloud Drive, Dropbox). With "files on demand", a file can be online-only: opening it makes the operating system download it, which can be slow or fail offline. The server itself still makes no network request (U1-SEC-1). What should happen?

A) Accept it: reading an online-only file is allowed. If reading does not finish within 10 seconds, or fails, the call returns `FILE_MISSING` with a plain message suggesting the student make the file available offline (for example "Always keep on this device") or copy it to a local folder; nothing is stored

B) Refuse online-only files up front by checking the file's attributes (this needs operating-system-specific checks for each sync service)

C) No special handling: a slow read simply takes as long as it takes

D) Other (please describe after [Answer]: tag below)

Recommendation: A - many students' files are under OneDrive (your Q10 note), so refusing them would block setup, and a time limit with a clear message avoids a call that hangs.

[Answer]: A. Many students keep their résumé in OneDrive, so refusing online-only files would block setup. A time limit with a clear message is better than a call that hangs.

## Question 4
Which file paths must the server refuse for safety? The server reads only the first bytes, the size and the hash, never returns contents, and accepts any absolute path the student gives.

A) Refuse anything that is not a regular file (folders, devices, named pipes, sockets), because reading those can hang or never end; follow symbolic links to a regular file; no folder restriction, because students keep files anywhere (Desktop, Downloads, OneDrive)

B) As A, and also allow only paths inside the student's home folder

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a device or pipe is the real risk (an endless read), while a home-folder restriction would refuse files on a second drive or a mounted share and adds nothing, because the server never returns contents.

[Answer]: A. A device or pipe is the real risk because the read never ends. Limiting to the home folder would refuse files on a second drive and adds nothing, since the server never returns contents.

## Question 5
What is the capacity U2 must handle? U1-PERF-3's heavy season has 200 saved answers and no profile records.

A) Up to 1,000 saved answers and 200 profile records (a student who saves many company-specific answers over two seasons); the performance test data is extended with 200 profile records, and `find_answers` is timed against 1,000 answers within U1-PERF-1

B) U1-PERF-3 as it is (200 answers) and 50 profile records

C) Other (please describe after [Answer]: tag below)

Recommendation: A - `find_answers` reads and ranks every stored answer, so its cost grows with the number of answers; testing at five times the typical volume shows there is room, and it is still far below anything that needs an index or a search engine.

[Answer]: A. find_answers reads every saved answer, so testing at five times the normal volume shows we have room to spare.

## Question 6
Is there a time target for the set-up-profile conversation itself (registering, extraction by Claude, review, questionnaire, sensitive answers)? Most of the time is Claude reading the résumé and the student reviewing, not the server.

A) No hard target; at the Build and Test demo a teammate times setup once per fixture applicant and records it, and the server's part is covered by the tool budgets

B) A target of under 10 minutes for a one-page résumé, measured at Build and Test; over that is recorded as a usability problem to fix

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the time depends mostly on the model and on how long the student takes to review, which the plugin cannot control; recording it gives the team the number without a pass mark that tests Claude's speed.

[Answer]: A. Setup time depends mostly on the model and on how long the student reviews, which the plugin can't control. Recording it at Build and Test gives us the number honestly.

## Question 7
How accurate must extraction be, and how is it checked? (U6-TEST-4 already asks a teammate to check once by hand that Claude reads every value of each fixture résumé.)

A) Every value of the three fixture résumés is extracted exactly as `applicant.json` holds it (dates as `YYYY-MM`, no current-job end date), checked by hand once in U2 Code Generation (U6-TEST-4) and again in the Build and Test demo run, where SC1 also measures it; any wrong value is fixed in the skill's instructions and rechecked. No real person's résumé is used or committed

B) As A, and also one teammate's real résumé, checked privately and never committed, with only the pass or fail recorded

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the fixture résumés were written to look like real student résumés (U6 change request 2), they have a known answer, and nothing personal has to be handled; the section review is the safety net for real résumés.

[Answer]: A. The fixture résumés now look like real student résumés and have a known answer, so no real person's data has to be handled.

## Question 8
How is the sensitive phrase list (C9) checked beyond the fixture forms? A missed phrase leaves a field to the normal fill plan; a wrong match fills a field from a sensitive answer.

A) A committed list of at least 40 question wordings, written by a teammate from public application pages (no personal data), each labeled with its expected category, `ambiguous` or "not sensitive" (for example "Emergency contact relationship", "Name of sponsor for this program"). A unit test requires every labeled wording to classify as labeled; a new wording that fails is fixed in the phrase list, not removed from the test

B) Only the fixture forms' questions (BR-SEN-7)

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the fixture forms have only a handful of sensitive questions, while real forms word them in many ways; a labeled list with negative examples catches both misses and false matches.

[Answer]: D, a variation of A: Claude may collect the 40 or more question wordings from public application pages, but a teammate labels each one with its expected category, "ambiguous" or "not sensitive", and checks it. The labeling is the human judgment the test depends on, so it must not come from Claude. The file records who labeled it. Everything else as in A.

## Question 9
What test coverage should U2's modules have? (U1 used 70% line coverage for its modules; U6 used 80% per file for the scorer.)

A) At least 80% line coverage per file for U2's modules, and at least 90% branch coverage for the sensitive guard (C9), because a wrong branch there puts a wrong answer on a real application; enforced in CI by Vitest thresholds

B) 80% line coverage per file for all U2 modules, no branch target

C) 70% as in U1

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the same per-file bar as U6, with a branch target only where a mistake is most costly.

[Answer]: A. A wrong branch in the sensitive guard puts a wrong answer on a real application, so that code gets the stricter branch target.

## Question 10
Should sensitive answers get stronger protection at rest than the rest of the profile? Today all personal data relies on the operating system's full-disk encryption and owner-only files (NFR-2.2, U1-SEC-6).

A) No extra protection: the same as the profile. Encrypting the column would need a key stored on the same laptop, so it adds complexity without stopping anyone who can already read the student's files; sensitive answers stay out of logs, exports, rules and ranking (FR-3.4)

B) Encrypt the `sensitive_answers.answer` column with a key kept in the operating system's credential store (Windows Credential Manager, macOS Keychain, Linux Secret Service), which needs a native module or a new dependency

C) Other (please describe after [Answer]: tag below)

Recommendation: A - B breaks U1-COMP-3 (no native modules) and U1-SEC-10 (runtime dependencies), and the threat it guards against already has the student's whole profile and résumé.

[Answer]: A. A key stored on the same laptop doesn't stop anyone who can already read the student's files, and option B would break our no-native-modules and no-new-dependency rules.

## Question 11
How is the set-up-profile skill (`SKILL.md`, instructions for Claude) checked? It cannot be unit-tested like the server.

A) A scripted manual walkthrough in U2 Code Generation: one teammate runs setup for each fixture applicant, on Windows (with a dragged, quoted OneDrive-style path containing spaces) and on macOS, including a re-run, a refused `.txt` file, a moved résumé, and the delete confirmation; the results are recorded in U2's code summary. The server side of every step is covered by tests

B) The same walkthrough on one operating system only, with the other checked at Build and Test

C) Other (please describe after [Answer]: tag below)

Recommendation: A - path handling is the part most likely to differ between Windows and macOS (your Q10 note), and the walkthrough also does U6-TEST-4's résumé check at the same time.

[Answer]: A. I'll do the Windows walkthrough with a quoted OneDrive-style path, and Eesha will do the macOS walkthrough.
