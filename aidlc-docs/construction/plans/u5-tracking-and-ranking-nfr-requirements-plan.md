# U5 Tracking and Ranking - NFR Requirements Plan

**Unit**: U5 Tracking and Ranking (owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u5-tracking-and-ranking`
**Stage**: CONSTRUCTION - NFR Requirements
**Approval**: Mikey He answers the questions and approves this stage gate; Eesha Kamran reviews the finished stage afterwards on `main` (working agreement 4).
**Inputs**:
- U5 functional design (approved by Mikey He 2026-12-16; plan Q1-Q19 and clarification CQ1-CQ4, all A)
- U1, U2 and U4 `nfr-requirements.md` and U1 `tech-stack-decisions.md`
- `requirements.md` NFR-1 to NFR-6 (version 2.10)
- U6's demo scenario steps 8 and 9 and the SC6 and SC7 scorer

**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Analysis (Step 1)

### Inherited from U1, U2 and U4 unchanged, not asked again

- **Performance:** U1-PERF-1 (200 ms p95 per tool call), U1-PERF-2, U1-PERF-4 and U1-PERF-5 (budgets enforced on Ubuntu with Node 26 only).
  - U1-PERF-3's season already holds U5's main volumes: 500 applications with 5 status changes each, and 300 saved jobs with rankings.
  - U1-PERF-4 already indexes the looked-up columns: `link_key`, `job_id`, `application_id` and the message ID.
- **Scale, availability and concurrency:** U1-SCALE-1 to U1-SCALE-3, U1-AVAIL-1, U1-CONC-1 to U1-CONC-3 (sessions share one database; WAL and a 2-second busy timeout).
- **Security:**
  - U1-SEC-1 to U1-SEC-12: no network and no ports; strict schemas; SQLite only in `db.ts`; no `eval`; logs without personal values; pinned dependencies; runtime dependencies limited to the MCP SDK and Zod.
  - U2-SEC-3: sensitive answers and immigration facts never reach exports or ranking. U5's BR-TPV-4 repeats it.
- **Reliability:** U1-REL-1 to U1-REL-5. Fail closed. U5 adds no table, so there is no migration.
- **Compatibility, maintainability and usability:** U1-COMP-1 to U1-COMP-3, U1-MAINT-1 to U1-MAINT-6, U1-USE-1 and U1-USE-2.
- **Tests:** U1-TEST-2 to U1-TEST-7 (100 property cases per pull request, 1,000 nightly; the shared generators; the two-process and performance tests).
- **Fixed in U5's functional design:**
  - the message hash (SHA-256 with `node:crypto`, already built into Node);
  - the export's exclusive create and its path rules;
  - the CSV formula guard;
  - the properties P-U5-1 to P-U5-14;
  - the U6 changes 10 and 11.

### New for U5, so asked below

- U5's extra data volumes and a time budget for the export, which writes a file (Q1).
- The size of a tool result: `list_applications` as designed returns every application with its whole timeline (Q2).
- Two sessions recording the same message, logging the same link or ranking the same job at once (Q3).
- The export file: its permissions, and a folder that cannot be written, such as an online-only cloud folder (Q4).
- How the CSV round trip of NFR-5.3 is tested without a new runtime package (Q5).
- Coverage targets for U5's files (Q6).
- How the two skills are checked by hand before U5 Code Generation's completion message (Q7).

## Plan

- [x] Step 1 - Analyze the functional design and the U1, U2 and U4 baselines (above, 2026-12-16)
- [x] Step 2 - Mikey He answers the questions below; answers checked for vague answers and contradictions; clarification questions if needed
  - 2026-12-16: all 7 answered A by Mikey He; Q7 adds an application whose company name starts with `=` because no fixture company does (checked). No vague answer or contradiction; no clarification questions.
- [x] Step 3 - `nfr-requirements.md`: inherited requirements by reference; U5 performance, scale, concurrency, reliability, security, test and usability requirements, each with how it is verified; traceability; extension compliance
- [x] Step 4 - `tech-stack-decisions.md`: no new runtime package; where the tracker and fit cores and services live; the CSV writer and the round-trip test; any CI change
- [x] Step 5 - Design changes the answers need, made design first (for example Q2's result shape), each recorded as usual; requirements and stories impact check (working agreement 1); completion message; Mikey He's approval recorded in `audit.md` with his name
  - 2026-12-16: design changes made first: Q2 A in U5 `domain-entities.md` 5, 7, 14, `business-rules.md` BR-NR-4, `business-logic-model.md` 3 and 4, U1 `domain-entities.md` 3.5, `component-methods.md` and the U1 changes table; Q4 A as BR-CSV-7 and BR-CSV-8. `nfr-requirements.md` and `tech-stack-decisions.md` written. Impact check: no change to `requirements.md` or `stories.md`.
  - 2026-12-16: approved by Mikey He (his review: the Q2 design change made before the documents, the Q7 addition applies, no new package).

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
What data volume must U5 handle, and what time budget do its tools get?

A) Volume and budget:
- **Test data**: U1-PERF-3's season (500 applications with 5 status changes each, 300 jobs with rankings), plus 2,000 processed messages and 100 open pending proposals.
- **Budget**: every U5 tool except `export_tracker_csv` meets U1-PERF-1 (200 ms at the 95th percentile). This includes `score_job` with a 20,000-character posting and 30 quotes, and `update_status` with its company count.
- **Export**: `export_tracker_csv` gets 1 second at the 95th percentile for all 500 applications, because it writes a file. This is the same budget as U2's document tools (U2-PERF-1).

B) As A, but the export also has to meet 200 ms

C) Twice U1's season (1,000 applications, 600 jobs)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - 500 applications is already a very heavy season for one student. A file write on a laptop, or into a synced folder, can take longer than a database read, so the export gets the budget U2 gave its file tools.

[Answer]: A. Reason: 500 applications is already more than any student will have, and writing a file can be slower than a database read, so the export gets the same 1 second U2 gave its file tools. (Mikey He, 2026-12-16)

## Question 2
As designed (U1's contract, U5 DE 7), `list_applications` returns every application with its whole timeline and evidence quotes. On the test season that is about 500 × 5 changes with quotes of up to 500 characters, over 1 MB in one tool result, far more than Claude should read at once. How large may a tracker result be?

A) Bounded, with a design change made first:
- Without `applicationId`, `list_applications` returns rows without timelines: company, role, link, display status, date applied, last change and the change count. It returns at most 200 rows per call, with `offset` and `total` for more.
- `list_applications { applicationId }` returns that one application with its whole timeline (US-11.5's "asks about one application").
- `list_pending_updates` returns at most 100 open proposals, oldest first, with `total`.
- Every U5 result stays under about 100 KB. This is a U1 contract change.

B) Keep the design: every result returns everything, and the skill asks for a filter when there are many applications

C) As A, but `list_applications` returns at most 50 rows per call

D) Other (please describe after [Answer]: tag below)

Recommendation: A - US-11.5 shows the table and one application's timeline as separate requests, so the table needs no timelines. 200 rows covers almost every student in one call, and the cap keeps a large season from flooding the conversation.

[Answer]: A. Reason: dumping every timeline at once would flood the conversation. US-11.5 already treats the table and one application's history as separate requests, so the table does not need timelines. (Mikey He, 2026-12-16)

## Question 3
How do U5's writes stay correct when two Claude Code sessions use one database at the same time (U1-CONC-1)?

A) Lock first, and check with two real processes:
- Every writing U5 tool takes U1's write lock before it reads anything it decides on (the processed message, the candidates, the identity match, the job's tracker entry), in one transaction. So the second session always sees the first one's result.
- If a unique index still refuses a write (`processed_messages`, `link_key`, `applications.job_id`), the result is the designed outcome, never `INTERNAL_ERROR`. The outcomes are `DUPLICATE_IGNORED`, the existing application, or the existing Ranked entry.
- The two-process test covers three cases: the same message sent by two sessions at once (one decision, then `DUPLICATE_IGNORED`), the same link logged twice (one application), and the same job ranked twice (two rankings, one Ranked entry).

B) Lock first, without the two-process cases

C) Other (please describe after [Answer]: tag below)

Recommendation: A - FR-12.3 and US-11.1's "no duplicate" must hold across sessions, which only the lock and the indexes guarantee; U2-CONC-1 and U4-CONC-1 set the same pattern.

[Answer]: A. Reason: "no duplicate" has to hold even with two sessions open, and U2 and U4 already test this with two real processes. (Mikey He, 2026-12-16)

## Question 4
How is the exported CSV file protected, and what happens when its folder cannot be written?

A) Permissions and failures:
- **Permissions**: the file is created owner-only (`0600`) on macOS and Linux, like the plugin's own files (U1-SEC-6). On Windows it takes the chosen folder's permissions.
- **Time limit**: a write that has not finished within 10 seconds stops, its partial file is removed, and the tool returns `FILE_MISSING` with a plain message. An online-only cloud folder that cannot be reached is one example. This is the same limit as U2-AVAIL-1.
- **Other errors**: any other write error also removes the partial file and returns a plain error. The path is never in the message.

B) As A, but the file gets the system's default permissions

C) No time limit; a stuck write waits

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the file lists every company the student applied to, so it starts private like the rest of their data, and the student can still share it. A stuck write must not hold the server, and U2 already chose 10 seconds for file reads.

[Answer]: A. Reason: the file lists every company I applied to, so it should start private like the rest of my data, and a stuck cloud folder must not hang the server. (Mikey He, 2026-12-16)

## Question 5
NFR-5.3 asks for a property test of "CSV export and re-import". U1-SEC-10 allows only the MCP SDK and Zod at run time, so the writer is written by hand. What reads the file back in the test?

A) A small parser written by hand in the test code, separate from the writer, following RFC 4180 and the formula guard rule (DE 8). It is backed by a few fixed example files checked byte for byte: the byte order mark, CRLF, quoting and the guard. No new package.

B) A pinned dev dependency such as `csv-parse`, so the reader is independent of the writer's author. It adds one package to the audit and the bill of materials.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the format is small and fixed, the byte-for-byte examples are the independent check, and opening the file in a real spreadsheet is part of Q7's walkthrough, so no package is needed.

[Answer]: A. Reason: the format is small and fixed, and the byte-for-byte example files give an independent check without adding a package. (Mikey He, 2026-12-16)

## Question 6
What test coverage do U5's files need?

A) As U2 and U4:
- At least 80% line coverage per U5 file.
- At least 90% branch coverage for the decision parts: the automatic-or-pending decision, the undo target and display status, `linkKey`, the CSV cell writer with its formula guard, the export path check, the hard constraints, the evidence check and the score.
- Enforced in CI with per-file thresholds.

B) U1's 70% line coverage for the whole server only

C) 100% branch coverage for the decision parts

D) Other (please describe after [Answer]: tag below)

Recommendation: A - these are the parts SC6 and SC7 depend on, and where a missed branch would apply a wrong status or miss a deal-breaker.

[Answer]: A. Reason: SC6 and SC7 depend on these decision parts, and a missed branch there would apply a wrong status or miss a deal-breaker. (Mikey He, 2026-12-16)

## Question 7
How are the track-applications and rank-this-job skills checked by hand before U5 Code Generation's completion message?

A) A scripted walkthrough, like U2-TEST-5 and U4-TEST-5. Mikey He runs it on Windows in a fresh data folder.

**Tracking**:
1. Add four fixture applications by hand (one confirmed as submitted).
2. Paste eight fixture messages, one per kind:
   - a confirmation, an invite, a scheduled interview, a rejection, an offer;
   - an unrelated message;
   - the two-company message 20;
   - the instruction message 24.
3. Paste one message a second time.
4. Approve and reject a pending proposal, and undo an automatic change.
5. Show the table and one timeline.
6. Export the CSV:
   - to a folder outside the repository, opened in Excel (a company name starting with `=` stays text);
   - into the repository, which must be refused.

**Ranking**, with applicant `b`'s profile and questionnaire `q2`:
1. Rank three postings: `posting-02` (must-have no), `posting-04` (must-have unknown) and `posting-03` (no deal-breaker).
2. Compare them.

**Afterwards**: Eesha Kamran repeats it on macOS on `main` after the merge (working agreement 4). The full demo steps 8 and 9 run in Build and Test.

B) No walkthrough until Build and Test runs demo steps 8 and 9

C) As A, but with all 28 messages and all 13 postings

D) Other (please describe after [Answer]: tag below)

Recommendation: A - one message of each kind and three postings reach every rule a student meets, in under an hour. The full fixture run belongs to the demo, and the U5 tests already cover the fixtures.

[Answer]: A, with one addition. If none of the fixture applications has a company name starting with "=", add one of the four applications by hand with such a name, so the Excel check actually tests the formula guard. Reason: one message of each kind and three postings reach every rule a student meets, and the full fixture run belongs to the demo in Build and Test. (Mikey He, 2026-12-16)
