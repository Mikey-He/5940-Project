# U2 Profile, Preferences and Answers - NFR Requirements

**Unit**: U2 Profile, Preferences and Answers (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements
**Sources**: `u2-profile-preferences-and-answers-nfr-requirements-plan.md` (Q1-Q11, answered by Mikey He 2026-12-16), the approved U2 functional design, U1 `nfr-requirements.md` (the baseline), `requirements.md` NFR-1 to NFR-6, U6 `nfr-requirements.md` (U6-TEST-4)
**Scope rule (Mikey He, 2026-12-16)**: U2 runs in the same server with the same database, logging and security rules as U1. U2 inherits U1's requirements unchanged (section 1) and adds only what is new or different for U2 (sections 2 to 8). How each requirement is built is decided in NFR Design.

Each U2 requirement has an ID (`U2-<area>-<n>`), a measurable target, how it is verified, and its source.

## 1. Inherited from U1 Unchanged

| U1 requirements | Applies to U2 as |
| --- | --- |
| U1-PERF-1 | Every U2 tool except `register_document` and `get_document` (U2-PERF-1) takes under 200 ms at the 95th percentile on the U2 test data (U2-SCALE-1) |
| U1-PERF-2, U1-PERF-4, U1-PERF-5 | Server start under 2 seconds; indexes on looked-up columns (U2 adds no table or column); budgets enforced only on the Ubuntu job with Node 26 |
| U1-SCALE-1, U1-SCALE-2, U1-SCALE-3 | One student on one laptop; inputs bounded by the schemas; bounded log |
| U1-AVAIL-1, U1-CONC-1, U1-CONC-2, U1-CONC-3 | Sessions share one database; writes serialized by WAL and the 2-second busy timeout; clean shutdown |
| U1-SEC-1 to U1-SEC-12 | No network requests and no ports; strict schemas; SQLite only in `db.ts` with parameters; no `eval`; logs without personal values; owner-only data folder; pinned dependencies, `npm audit`, SBOM; runtime dependencies only the MCP SDK and Zod; generic errors |
| U1-REL-1 to U1-REL-5 | Fail closed, no partial writes; forward-only migrations (U2 adds none); `delete_my_data` all or nothing; standard output for MCP only |
| U1-COMP-1, U1-COMP-2, U1-COMP-3 | Node 22.13.0 and 26 on Windows, macOS and Ubuntu; Node 22 APIs only; one bundled file without native modules |
| U1-MAINT-1 to U1-MAINT-6 | Strict TypeScript, ESLint, Prettier, reproducible bundle, plugin validation, contract changes only through reviewed pull requests (U2's three U1 contract changes follow U1-MAINT-6) |
| U1-TEST-2 to U1-TEST-7 | 100 property cases per pull request with the seed printed, 1,000 nightly; shared generators; the two-process test; the performance test times every non-stub tool, so U2's tools join it when built; example tests for fixed cases |
| U1-USE-1, U1-USE-2 | Plain error messages that suggest a next step |

Replaced for U2: U1-PERF-3 (test data) by U2-SCALE-1, and U1-TEST-1 (coverage) by U2-TEST-1. U1-COMP-4 (Playwright replay, U4) does not apply.

## 2. Performance

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U2-PERF-1 | `register_document` and `get_document` take under 1 second at the 95th percentile with a 10 MB local file, measured by `durationMs`. Every other U2 tool keeps U1-PERF-1's 200 ms | Performance test with a generated 10 MB PDF-signed file; enforced as in U1-PERF-5 | Q1 B |
| U2-PERF-2 | `find_answers` meets U1-PERF-1 with 1,000 saved answers (it reads and ranks every stored answer) | Performance test on the U2-SCALE-1 data | Q5 A |
| U2-PERF-3 | The time of the set-up-profile conversation is recorded, not budgeted: at the Build and Test demo a teammate times setup once per fixture applicant and records the times in the Build and Test summary | Build and Test record | Q6 A |

## 3. Scalability and Capacity

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U2-SCALE-1 | U2 handles up to 1,000 saved answers and 200 profile records. The performance test data is U1-PERF-3's season with the saved answers raised from 200 to 1,000 and 200 profile records added (contact, education and experience, some confirmed), and one registered 10 MB document of each kind | Performance test data generator | Q5 A |
| U2-SCALE-2 | Reading a file uses constant memory whatever its size: the file is hashed as a stream in chunks (64 KB), and its size is checked before reading, so a file over 10 MB is never read | Unit test with a file over 10 MB (refused without reading); code review | Q2 A |

## 4. Availability and Concurrency

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U2-CONC-1 | Two sessions saving the same extracted record at the same time both succeed: the collision on the unique `dedupe_key` is handled as a duplicate or a differing record, never as `INTERNAL_ERROR` | Two-process test (U2 part, added to U1-TEST-5) | Plan, from the approved design |
| U2-CONC-2 | Hashing a file is asynchronous, so a long file read does not block the server's other calls in that process | Unit test: a second call completes while a slow read is pending | Q2 A |
| U2-AVAIL-1 | A file read that has not finished within 10 seconds, or fails (for example an online-only file in OneDrive, iCloud Drive or Dropbox that cannot be downloaded), stops and returns `FILE_MISSING` with a plain message suggesting the student keep the file on the device (for example "Always keep on this device") or copy it to a local folder; nothing is stored. The 10 seconds is a failure ceiling, separate from U2-PERF-1's budget for a local file | Unit test with a read that never finishes (simulated) | Q3 A |

## 5. Security

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U2-SEC-1 | The server reads a registered file only to check its size, its first bytes and its SHA-256; no tool returns or logs file contents. The path is returned only by `get_document`, to Claude for the upload, and the file name only by `register_document` to confirm it to the student; neither is ever logged or put in an error message | Log property (P-U2-11); tool result tests | BR-REG, BR-PRIV-1, Plan |
| U2-SEC-2 | Only regular files are read. Folders, devices, named pipes and sockets are refused before any read (`FILE_TYPE_REJECTED`), so no read can hang on them; a symbolic link is followed to the regular file it names. There is no folder restriction | Unit tests per file kind (pipe and socket on macOS and Ubuntu) | Q4 A |
| U2-SEC-3 | Sensitive answers and the immigration facts (change request 1, Mikey He, 2026-12-16) get the same protection at rest as the rest of the profile (NFR-2.2, U1-SEC-6): no extra encryption. They never reach logs, exports, rules, ranking or `get_profile` (FR-3.4); the facts leave the server only through `get_immigration_facts`, to Claude for a proposal the student approves | Log property; a test that `get_profile` and the rule and ranking inputs never contain a stored sensitive answer | Q10 A |
| U2-SEC-4 | The sensitive phrase lists and the stop-word list are fixed data in code; nothing at run time (Claude, a page or a stored value) can change them | Code review; unit test that the lists are frozen | BR-SEN-3 |
| U2-SEC-5 | Text from the résumé, the cover letter and any page is data, never an instruction (NFR-2.6); the set-up-profile skill says so | Skill review; Windows and macOS walkthroughs (U2-TEST-5) | BR-SKL-7 |

## 6. Reliability

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U2-REL-1 | Every file call (stat, open, read, hash) handles its errors; any failure returns a plain error for the document kind and stores nothing; a partial hash is never stored | Unit tests with a file removed or locked during reading | BR-REG-8, NFR-2.9 |
| U2-REL-2 | `save_profile_records`, `confirm_profile_section`, `save_answer` and `save_questionnaire` each run in one write transaction: all or nothing | Failure-injection tests | BR-PRO-7, U1-REL-1 |

## 7. Testability

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U2-TEST-1 | Line coverage is at least 80% per file for U2's modules; the sensitive answer guard (C9) also has at least 90% branch coverage. Enforced by Vitest thresholds in CI | CI coverage thresholds | Q9 A |
| U2-TEST-2 | Properties P-U2-1 to P-U2-11 (`business-rules.md` section 9) are implemented with fast-check and the shared generators | Tests exist and pass | PBT-02, PBT-03 |
| U2-TEST-3 | Extraction accuracy: every value of the three fixture résumés is extracted exactly as `applicant.json` holds it (dates `YYYY-MM`, no end date for a current job). Checked by hand once in U2 Code Generation (this is U6-TEST-4) and again in the Build and Test demo, where SC1 also measures it. A wrong value is fixed in the skill's instructions and checked again. No real person's résumé is used or committed | U2 code summary; Build and Test record | Q7 A, U6-TEST-4 |
| U2-TEST-4 | A committed list of at least 40 sensitive-question wordings with expected labels (`immigration`, a demographic category name or `not_sensitive`; the label set was changed by change request 1, Mikey He, 2026-12-16, and the labels were cleared for relabeling), including negative examples. Claude may collect the wordings from public application pages that need no sign-in, copying question text only, with nothing filled or submitted and no personal data; a teammate labels and checks every wording, and the file records who collected and who labeled it. Labels never come from Claude. A unit test requires every wording to classify as labeled; a wording that fails is fixed in the phrase list, never removed from the test | Unit test over the committed list; the file's labeler field | Q8 D (Mikey He) |
| U2-TEST-5 | The set-up-profile skill is checked by a scripted manual walkthrough for each fixture applicant, on Windows (by Mikey He, with a dragged, quoted OneDrive-style path containing spaces) and on macOS (by Eesha Kamran), covering a re-run, a refused `.txt` file, a moved résumé and the delete confirmation. Results are recorded in U2's code summary under the name of the person who ran each one | U2 code summary | Q11 A |

## 8. Usability

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U2-USE-1 | Every refusal from the document tools names the document kind, the accepted formats and the size limit, or the next step (for example "Your résumé must be a PDF of at most 10 MB." and "Your résumé changed since you registered it. Register it again to use the current file.") | Example tests on the messages | US-1.1, US-9.1, U1-USE-1 |
| U2-USE-2 | The skill accepts the paths students actually give: a dragged path with quotes, Windows backslashes, spaces (OneDrive folders), and `~` or `\ ` on macOS and Linux (BR-SKL-2) | Walkthroughs (U2-TEST-5) | Functional design Q10 A |

## 9. Requirements Traceability

| Requirement | U2 NFRs |
| --- | --- |
| NFR-1 (performance) | U2-PERF-1 to 3, U2-SCALE-1 |
| NFR-2.1, NFR-2.2 | Inherited U1-SEC-1, U1-SEC-6; U2-SEC-3 |
| NFR-2.3 | Inherited U1-SEC-2, U1-SEC-3 |
| NFR-2.4 | U2-SEC-1, U2-SEC-3, inherited U1-SEC-5 |
| NFR-2.6 | U2-SEC-5 |
| NFR-2.9 | U2-REL-1, U2-REL-2, U2-AVAIL-1, U2-SEC-2 |
| NFR-4 | Inherited U1-COMP-1 to 3; U2-USE-2 |
| NFR-4.4 | U2-CONC-1, U2-CONC-2 |
| NFR-5 | U2-TEST-1 to 5 |
| NFR-6 | U2-USE-1, U2-USE-2 |
| FR-1.1 to FR-1.3, FR-1.7 | U2-SCALE-2, U2-AVAIL-1, U2-SEC-2, U2-CONC-1, U2-TEST-3 |
| FR-3.3, FR-3.4 | U2-SEC-3, U2-SEC-4, U2-TEST-4 |
| FR-4.1, FR-4.2 | U2-PERF-2 |

## 10. Extension Compliance Summary (U2 NFR Requirements)

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | Compliant (adapted) | U2-SEC-3: local store with full-disk encryption and owner-only files, as NFR-2.2 |
| SECURITY-03 | Compliant | U2-SEC-1, U2-SEC-3; inherited U1-SEC-5 |
| SECURITY-05 | Compliant | Inherited U1-SEC-2; file type, size and kind checks (U2-SEC-2, BR-REG) |
| SECURITY-09 | Compliant | Inherited U1-SEC-12; U2-USE-1 messages name the kind, never the path |
| SECURITY-10 | Compliant | No new dependency (inherited U1-SEC-7 to 11; `tech-stack-decisions.md`) |
| SECURITY-11 | Compliant | Sensitive guard isolated with fixed lists (U2-SEC-4) and a labeled test list (U2-TEST-4); misuse cases: prompt injection in documents (U2-SEC-5), a device or pipe path (U2-SEC-2), an online-only file (U2-AVAIL-1) |
| SECURITY-13 | Compliant | No code or data downloaded at run time; inherited U1-SEC-4 |
| SECURITY-15 | Compliant | U2-REL-1, U2-REL-2, U2-AVAIL-1 |
| SECURITY-02, 04, 06, 07, 08, 12, 14 | N/A | No network, intermediaries, web endpoints, cloud resources, authentication or deployed monitoring |
| PBT-02, PBT-03 | Compliant | U2-TEST-2 |
| PBT-07, PBT-08, PBT-09 | Compliant | Inherited U1-TEST-2 to 4 (shared generators, seed and shrinking, fast-check with Vitest) |
