# U5 Tracking and Ranking - NFR Requirements

**Unit**: U5 Tracking and Ranking (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements
**Sources**: `u5-tracking-and-ranking-nfr-requirements-plan.md` (Q1-Q7, answered A by Mikey He 2026-12-16; Q7 with one addition), the approved U5 functional design (with the Q2 and Q4 changes made design first), U1, U2 and U4 `nfr-requirements.md` (the baselines), `requirements.md` NFR-1 to NFR-6 (version 2.10)
**Scope rule**: U5 runs in the same server with the same database, logging and security rules as U1, U2 and U4. It inherits their requirements unchanged (section 1) and adds only what is new for U5 (sections 2 to 7). How each requirement is built is decided in NFR Design.

Each U5 requirement has an ID (`U5-<area>-<n>`), a measurable target, how it is verified, and its source.

## 1. Inherited Unchanged

| Requirements | Applies to U5 as |
| --- | --- |
| U1-PERF-1, U1-PERF-2, U1-PERF-4, U1-PERF-5 | 200 ms p95 per tool call (U5-PERF-1 sets U5's test data and the export's exception); server start under 2 seconds; the looked-up columns are already indexed in migration 1 (`link_key`, `job_id`, `application_id`, `status`, the message ID); budgets enforced only on the Ubuntu job with Node 26 |
| U1-PERF-3 | The season already holds U5's main volume: 500 applications with 5 status changes each, 300 jobs with rankings |
| U1-SCALE-1 to U1-SCALE-3 | One student on one laptop; inputs bounded by the schemas; bounded log |
| U1-AVAIL-1, U1-CONC-1 to U1-CONC-3 | Sessions share one database; writes serialized by WAL and the 2-second busy timeout; clean shutdown |
| U1-SEC-1 to U1-SEC-12 | No network requests and no ports; strict schemas; SQLite only in `db.ts` with parameters; no `eval`, implied `eval` or `new Function`; logs without personal values; pinned dependencies; runtime dependencies limited to the MCP SDK and Zod |
| U2-SEC-3 | Sensitive answers and immigration facts never reach exports, rankings or logs (U5 BR-TPV-4) |
| U1-REL-1 to U1-REL-5 | Fail closed with no partial writes; U5 adds no table and no migration; `delete_my_data` already empties U5's tables |
| U1-COMP-1 to U1-COMP-3 | Node 22.13.0 and 26 on Windows, macOS and Ubuntu; Node 22 APIs only; one bundled file without native modules |
| U1-MAINT-1 to U1-MAINT-6 | Strict TypeScript, ESLint, Prettier, reproducible bundle, plugin validation, contract changes only through reviewed pull requests |
| U1-TEST-2 to U1-TEST-7 | 100 property cases per pull request with the seed printed, 1,000 nightly; shared generators; the two-process and performance tests |
| U1-USE-1, U1-USE-2 | Plain error messages that suggest a next step |

## 2. Performance and Scale

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U5-SCALE-1 | U5 handles U1-PERF-3's season (500 applications with 5 status changes each, 300 jobs with rankings) plus 2,000 processed messages and 100 open pending proposals. | The performance test data | Q1 A |
| U5-PERF-1 | Every U5 tool except `export_tracker_csv` meets U1-PERF-1 (200 ms at the 95th percentile) on U5-SCALE-1's data. This includes `score_job` with a 20,000-character posting and 30 quotes, `update_status` with its candidate count, and `list_applications` sorting all 500 applications. | U1's performance test, extended | Q1 A |
| U5-PERF-2 | `export_tracker_csv` takes under 1 second at the 95th percentile for all 500 applications, written to a local temporary folder, as U2-PERF-1 gives U2's file tools. | The performance test | Q1 A |
| U5-SCALE-2 | Every U5 tool result is bounded, so no result floods the conversation. Each stays under about 100 KB on U5-SCALE-1's season data, and under 1 MB even with every text at its schema bound (200 rows with 2,048-character links are about 520 KB): <br>- the tracker table returns at most 200 rows per call without timelines; <br>- one application's result has its latest 100 changes; <br>- `list_pending_updates` returns at most 100 proposals; <br>- `compare_jobs` returns at most 20 rows. <br>Each paged result gives `total` (U5 BR-NR-4). | A test of the result sizes on the season data and with maximum-length texts | Q2 A |

## 3. Concurrency and Reliability

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U5-CONC-1 | Every writing U5 tool takes U1's write lock before it reads anything it decides on, in one transaction: the processed message, the candidates, the identity match, the job's tracker entry. | Code review in NFR Design; the two-process test | Q3 A |
| U5-CONC-2 | A unique index that refuses a write (`processed_messages`, `link_key`, `applications.job_id`) gives the designed outcome, never `INTERNAL_ERROR`: <br>- `DUPLICATE_IGNORED` for a processed message; <br>- the existing application for an existing link; <br>- the existing Ranked entry for a job that has one. | Unit tests that force the collision | Q3 A |
| U5-REL-1 | Every U5 tool that writes is all or nothing (BR-AUTO-7, BR-PND-3, BR-SCR-3): a refused or failed call leaves the database unchanged. | Unit tests that fail inside the transaction | U1-REL-1, NFR-2.9 |
| U5-REL-2 | The export leaves no partial file: <br>- a write that has not finished within 10 seconds stops and returns `FILE_MISSING` with a plain message (BR-CSV-8); <br>- any other write error also removes the file and returns a plain error; <br>- the path is never in a message. | Tests with an unwritable folder and a stalled write | Q4 A, U2-AVAIL-1 |

## 4. Security

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U5-SEC-1 | The exported CSV file is owner-only (`0600`) on macOS and Linux; on Windows it takes the chosen folder's permissions (BR-CSV-7). | A file-mode test on macOS and Ubuntu | Q4 A |
| U5-SEC-2 | The export never overwrites a file and never writes inside a git working folder, the plugin's install folder or its data folder (BR-CSV-3, BR-CSV-4). | Unit tests; the walkthrough's refused export into the repository | US-11.6, NFR-2.5 |
| U5-SEC-3 | A cell that starts with `=`, `+`, `-`, `@`, a tab, CR or `'` is guarded with a leading `'`, so no spreadsheet runs it as a formula (DE 8). | Property test P-U5-4; the walkthrough's Excel check | Q12 A (functional design), SECURITY-13 |
| U5-SEC-4 | Pasted message text is hashed in memory and never stored or logged. U5 log lines and error messages hold only counts, outcome codes and places, never a company, role, link, evidence, quote, message ID, message or posting text, or path (BR-TPV-1 to 3). | Property test P-U5-13; a test that searches the log and the database for a pasted message's text | NFR-2.4 |
| U5-SEC-5 | Message and posting text is data (NFR-2.6): one message gives at most one decision, and its instructions are pointed out, never followed (BR-SKL-3, BR-AUTO-7). | The U6 instruction messages in tests and in the walkthrough | NFR-2.6, SC6 |
| U5-SEC-6 | Gmail is read only through Claude's own read-only connector, on the student's request; the plugin has no mail code (BR-SKL-5). | Code review (no network imports, U1-SEC-1) | NFR-2.10 |

## 5. Compatibility

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U5-COMP-1 | `linkKey` uses Node's built-in `URL`, the message hash `node:crypto`, and the export `node:fs` with an exclusive create. All three are available in Node 22.13.0, and their tests run on all six CI jobs. | CI | U1-COMP-1, U1-COMP-2 |
| U5-COMP-2 | The export's path checks work with Windows paths (drive letters, backslashes, folders with spaces such as OneDrive) and with macOS and Linux paths. | Unit tests on all six jobs; the walkthrough | U2-USE-2 |

## 6. Testing

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U5-TEST-1 | At least 80% line coverage per U5 file. At least 90% branch coverage for the decision parts: <br>- the automatic-or-pending decision; <br>- the undo target and display status; <br>- `linkKey`; <br>- the CSV cell writer with its formula guard, and the export path check; <br>- the hard constraints, the evidence check and the score. <br>Enforced by Vitest per-file thresholds in CI. | CI | Q6 A |
| U5-TEST-2 | Properties P-U5-1 to P-U5-14 (functional design `business-rules.md` section 14) are implemented with fast-check and the shared generators, extended with links, messages, applications, proposals, postings, facts and judgements. | CI | PBT-02, PBT-03, NFR-5.3 |
| U5-TEST-3 | The CSV round trip (P-U5-3) reads the file back with a small RFC 4180 parser written by hand in the test code, separate from the writer. Fixed example files are compared byte for byte: the byte order mark, CRLF, quoting and the formula guard. | CI | Q5 A, NFR-5.3 |
| U5-TEST-4 | The two-process test covers three cases with two real servers: <br>- the same message sent by both at once (one decision, then `DUPLICATE_IGNORED`); <br>- the same link logged by both (one application); <br>- the same job ranked by both (two rankings, one Ranked entry). | CI on all six jobs | Q3 A |
| U5-TEST-5 | The fixture tests: <br>- all 28 U6 messages, replayed through `update_status` with the expected Claude classifications, give their expected status and mode; <br>- all 26 posting and questionnaire pairs, scored with the fixture facts, give their expected violations and unknowns, and every deal-breaker contains the word U6's scorer matches; <br>- the U6 SC6 scorer with change request 10 scores an approved proposal as `review`. | CI | SC6, SC7, BR-SC6, BR-SC7 |
| U5-TEST-6 | A scripted walkthrough of both skills, run before U5 Code Generation's completion message. Mikey He runs it on Windows in a fresh data folder; Eesha Kamran repeats it on macOS on `main` after the merge (working agreement 4). The full demo steps 8 and 9 run in Build and Test. See below. | `code-summary.md` | Q7 A |

**U5-TEST-6 walkthrough**:
- **Tracking**:
  1. Add four fixture applications by hand, one confirmed as submitted. No fixture company starts with `=`, so one of the four is added by hand with a company name that starts with `=` (Q7 addition).
  2. Paste eight fixture messages: a confirmation, an invite, a scheduled interview, a rejection, an offer, an unrelated message, the two-company message 20 and the instruction message 24.
  3. Paste one message a second time.
  4. Approve one pending proposal, reject another, and undo an automatic change.
  5. Show the table and one timeline.
  6. Export the CSV to a folder outside the repository and open it in Excel: the `=` company name shows as text. Then try an export into the repository, which must be refused.
- **Ranking**, with applicant `b`'s profile and questionnaire `q2`:
  1. Rank `posting-02` (must-have no), `posting-04` (must-have unknown) and `posting-03` (no deal-breaker).
  2. Compare them.

## 7. Usability

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U5-USE-1 | Every outcome is told in plain words: <br>- `applied` names the change and offers "undo that"; <br>- `pending` says the update waits for approval; <br>- `no_change` and `DUPLICATE_IGNORED` say the tracker already had it. <br>A refused export says what to do (choose another name or another folder); `EVIDENCE_MISSING` leads Claude to rescore, not the student. | The walkthrough | U1-USE-1, US-11.3, US-12.2 |
| U5-USE-2 | When a list has more than it shows, Claude says how many more there are (`total`) and fetches the next page when the student asks. | The walkthrough | Q2 A |
| U5-USE-3 | The README records that location matching ignores only case, spacing and punctuation ("NYC" does not match "New York, NY"), and tells students to list every spelling they accept in their questionnaire. | Review of the README in Code Generation | Q13 A (functional design) |

## 8. Requirements Traceability

| Requirement | U5 NFRs |
| --- | --- |
| NFR-1 (performance) | U5-PERF-1, U5-PERF-2, U5-SCALE-1, U5-SCALE-2 |
| NFR-2.4 | U5-SEC-4 |
| NFR-2.5 | U5-SEC-2 |
| NFR-2.6 | U5-SEC-5 |
| NFR-2.9 | U5-REL-1, U5-REL-2 |
| NFR-2.10 | U5-SEC-6 |
| NFR-4 | U5-COMP-1, U5-COMP-2 |
| NFR-4.4 | U5-CONC-1, U5-CONC-2, U5-TEST-4 |
| NFR-5.1 to NFR-5.3 | U5-TEST-1 to U5-TEST-5 |
| NFR-6 | U5-USE-1 to U5-USE-3 |
| FR-11, FR-12 | U5-CONC-1, U5-CONC-2, U5-SEC-1 to U5-SEC-5, U5-TEST-5, U5-TEST-6 |
| FR-13 | U5-PERF-1, U5-TEST-5, U5-TEST-6, U5-USE-3 |
| SC6, SC7 | U5-TEST-5, U5-SEC-5 |

## 9. Extension Compliance Summary (U5 NFR Requirements)

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | Compliant (adapted) | Tracker and ranking data are stored with the rest of the local data (inherited U1-SEC-6); the exported file is owner-only (U5-SEC-1) |
| SECURITY-03 | Compliant | U5-SEC-4; inherited U1-SEC-5 |
| SECURITY-05 | Compliant | Inherited U1-SEC-2; must-have list and quotes checked against the questionnaire and posting; export path rules (U5-SEC-2) |
| SECURITY-09 | Compliant | Inherited U1-SEC-12; messages name places, never values or paths (U5-SEC-4, U5-REL-2) |
| SECURITY-10 | Compliant | No new dependency (`tech-stack-decisions.md`); inherited U1-SEC-7 to U1-SEC-11 |
| SECURITY-11 | Compliant | Misuse cases: instructions inside messages (U5-SEC-5), a formula in a company name (U5-SEC-3), an export over the student's files or into the repository (U5-SEC-2), two sessions recording one message twice (U5-CONC-1, U5-CONC-2) |
| SECURITY-13 | Compliant | No data is run as code; the formula guard stops spreadsheet execution (U5-SEC-3) |
| SECURITY-15 | Compliant | U5-REL-1, U5-REL-2; doubtful status updates go to review (functional design BR-AUTO-5) |
| SECURITY-02, 04, 06, 07, 08, 12, 14 | N/A | No network, intermediaries, web endpoints, cloud resources, authentication or deployed monitoring; Gmail is Claude's own connector (U5-SEC-6) |
| PBT-02, PBT-03 | Compliant | U5-TEST-2, U5-TEST-3 |
| PBT-07, PBT-08, PBT-09 | Compliant | Inherited U1-TEST-2 to U1-TEST-4 (shared generators, seed and shrinking, fast-check with Vitest) |
