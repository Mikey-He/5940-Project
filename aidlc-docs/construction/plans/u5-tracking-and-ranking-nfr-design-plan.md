# U5 Tracking and Ranking - NFR Design Plan

**Unit**: U5 Tracking and Ranking (owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u5-tracking-and-ranking`
**Stage**: CONSTRUCTION - NFR Design
**Approval**: Mikey He answers the questions and approves this stage gate. Eesha Kamran reviews the finished stage afterwards on `main` (working agreement 4).
**Inputs**:
- U5 `nfr-requirements/` (approved by Mikey He 2026-12-16)
- U5 `functional-design/` (with the NFR Requirements changes BR-NR-4, BR-CSV-7, BR-CSV-8)
- U1, U2 and U4 `nfr-design/` (the baselines)

**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Analysis (Step 1)

### Reused from U1, U2 and U4, not asked again

| Pattern | Use in U5 | Satisfies |
| --- | --- | --- |
| U1 1.1: write transaction under the lock (`withWrite` with `BEGIN IMMEDIATE`, synchronous callback) | Every writing U5 tool reads what it decides on and writes inside one `withWrite`: <br>- `update_status`: the processed message, the candidates, the change or pending rows, `processed_messages`; <br>- `log_application`, `confirm_submission`, `resolve_pending_update` (with its candidate group), `undo_last_change`; <br>- `save_job`; <br>- `score_job` (the ranking and the Ranked entry). | U5-CONC-1, U5-REL-1 |
| U2 and U4: a unique index as a backstop behind `BEGIN IMMEDIATE` | Under the write lock, the unique indexes on `processed_messages`, `link_key` and `applications.job_id` cannot fire. If one ever does, the fail-closed wrapper (U1 1.8) returns `INTERNAL_ERROR` and writes nothing. The designed outcome comes from the read under the lock (U5-CONC-2). | U5-CONC-2 |
| U1 1.8: fail-closed wrapper; 5.1: single validation gate; 5.6: errors that reveal nothing | Unchanged for all 11 U5 tools | U1-REL-1, U1-SEC-2, U1-SEC-12 |
| U1 3.1 and 3.2: statement cache and indexes | U5 statements use the cache; migration 1's indexes cover every lookup (`link_key`, `job_id`, `application_id`, `status`, the message ID). No migration. | U5-PERF-1 |
| U1 3.4, U2 7, U4: performance test | The generator is extended with 2,000 processed messages, 100 open pending proposals and 20,000-character postings. The export is timed into a temporary folder. | U5-PERF-1, U5-PERF-2 |
| U1 4: logging pattern | Only `tool`, `outcome`, `durationMs` and `counts` with names that match U1's name rule. Examples: `update_status` logs `{ applied, pending, candidates }`, `score_job` logs `{ deal_breakers, unknowns }`, the export logs `{ rows }`. No new log key, so `log.ts` is unchanged. | U5-SEC-4 |
| U2 2: one deadline over a whole file operation (`AbortSignal.timeout`) | The export's path checks and write run under one 10-second deadline (BR-CSV-8). | U5-REL-2 |
| U2 9, U4: per-file coverage thresholds | 80% lines per U5 file; 90% branches for the decision parts of U5-TEST-1 | U5-TEST-1 |
| U1 6: testability (shared generators, injected `now`, two-process harness) | `now` is injected into No response, `confirm_submission`'s date check and the timestamps. The generators are extended (U5-TEST-2). The two-process test gains the three U5 cases (U5-TEST-4). | U5-TEST-2, U5-TEST-4 |

### New for U5, so asked below

- How the export runs: read, build and write, and when the file is cleaned up (Q1).
- Where the export's file access lives, given U2's rule that only `files.ts`, `db.ts`, `log.ts` and `lifecycle.ts` may use `node:fs` (Q2).
- How the company count and the identity match without a link are found, since neither is a stored column (Q3).
- How the tracker list computes display status, sorts and pages (Q4).
- How text is normalized for the keys (identity, message hash, evidence), so the same text from different sources gives the same key (Q5).
- Where the "expected Claude classifications" for the 28-message fixture test come from (Q6).

## Plan

- [x] Step 1 - Analyze the U5 NFR requirements and the U1, U2 and U4 patterns (above, 2026-12-16)
- [x] Step 2 - Mikey He answers the questions below. Check the answers for vague answers and contradictions, and ask clarification questions if needed.
  - 2026-12-16: all 6 answered A by Mikey He. No vague answer or contradiction.
- [x] Step 3 - Update the requirements and design first if an answer changes them (working agreement 2)
- [x] Step 4 - Write `nfr-design-patterns.md`:
  - the reused patterns
  - the message decision under the lock
  - the export pipeline and its file access
  - lookups and the tracker list
  - text normalization
  - result bounds
  - tests and CI (fixture tests, two-process cases, performance, sizes)
  - traceability and extension compliance
- [x] Step 5 - Write `logical-components.md`:
  - server modules (the C22 and C23 cores in `src/core/`, storage in `src/store/`, the tools in `src/tools/u5.ts`, the export's file access)
  - the two skills
  - test components (fixture tests, CSV parser and example files, generators)
  - shared resources
- [x] Step 6 - Impact check on requirements and stories (working agreement 1); completion message; record Mikey He's approval in `audit.md` with his name
  - 2026-12-16: Q5 A applied to the functional design first: the shared normalization (NFKC, `toLowerCase()`, Unicode white space) in `domain-entities.md` section 2, the message ID (section 4) and `evidenceKey` (section 10), and properties P-U5-5 and P-U5-11 in `business-rules.md`. `nfr-design-patterns.md` and `logical-components.md` written. Impact check: no change to `requirements.md` or `stories.md` (neither states how text is compared).
  - 2026-12-16: approved by Mikey He (his review: the Q5 change made in the functional design first, the export never holds the database, `score_job` re-checks the job under the lock).

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How does `export_tracker_csv` run?

A) In four phases:
1. **Read**: one `withRead` gives a consistent snapshot of the applications, their last changes and change counts, and the cutoff.
2. **Build**: the whole file is built in memory with the pure CSV writer. It is at most about 1 MB for 500 applications at their maximum text lengths.
3. **Write**: under one 10-second deadline, the path checks run, then the file is created with `wx` and mode `0o600`, written in one call and closed.
4. **Clean up**: on any failure after the create, including the deadline, the file is removed. If the removal itself fails, the error is still returned and the log records only the error class.

No database lock is held while the file is written.

B) Stream the rows to the file while reading them inside the transaction, which holds the read open during a slow write

C) Write to a temporary file in the same folder, then rename it. A crash cannot leave a half file, but the exclusive-create check then has to happen on the rename.

D) Other (please describe after [Answer]: tag below)

Recommendation: A - 1 MB fits in memory easily, and a write to a slow cloud folder never holds the database. The exclusive create is the overwrite guard, and removing the file on failure meets U5-REL-2. A crash between create and remove can leave a partial file, but in a folder the student chose and under a name they gave, so they can see it.

[Answer]: A. Reason: 1 MB fits in memory easily, and a slow cloud folder must never hold the database. I accept that a crash in the middle of the write can leave a partial file, because it sits in a folder I chose under a name I gave. (Mikey He, 2026-12-16)

## Question 2
Where does the export's file access live? U2's ESLint rule allows `node:fs` only in `src/files.ts` (documents), `src/db.ts`, `src/log.ts` and `src/lifecycle.ts`.

A) In `src/files.ts`, next to the document reads: a new `writeNewFile(path, bytes, { timeoutMs, mode })` and the export path check (`.git` search, `realpath`, the plugin and data folders). `files.ts` stays the one module that touches a student's own files, and the ESLint rule is unchanged.

B) A new `src/exportFile.ts` added to the ESLint allowlist (a U1 configuration change)

C) Other (please describe after [Answer]: tag below)

Recommendation: A - U2 made `files.ts` the single place that reads a student's files so it can be reviewed and tested as one; writing them belongs there too, and no lint rule changes.

[Answer]: A. Reason: files.ts is already the one place that touches my own files, so writing them belongs there too and the lint rule stays as it is. (Mikey He, 2026-12-16)

## Question 3
The company count (BR-AUTO-3) and the identity match without a link (BR-IDN-2, 3) compare `identityKey(company)` and `identityKey(role)`, which are not stored columns. How are they found?

A) In memory, under the same lock:
- Inside the `withWrite`, one statement reads the ID, company and role of the rows that can match: open applications for the company count, and link-less applications or jobs for the identity match.
- The pure `identityKey` compares them. On U5-SCALE-1's 500 applications and 300 jobs that is well under a millisecond.
- No column or migration is added.

B) Add stored `company_key` and `role_key` columns with an index (migration 4), filled on every write

C) Compare in SQL with `lower(trim(...))`, which does not remove punctuation as `identityKey` does

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the volume is small, the comparison stays one pure function that the properties test, and U5 keeps its "no migration" property. B is only worth it at volumes no student reaches.

[Answer]: A. Reason: at 500 applications the comparison takes far under a millisecond, so a migration is not worth it, and the rule stays one function the properties test. (Mikey He, 2026-12-16)

## Question 4
How does `list_applications` compute display status, sort and page (DE 7, BR-NR-4)?

A) Read once, then decide in memory:
- One `withRead` runs two statements: the applications, and per application its last change that is not undone and its count of changes. The second is one grouped query over `status_changes`.
- The pure tracker core computes each display status with the injected `now` and the cutoff, filters, sorts, and slices 200 rows from `offset`. `total` is the number before slicing.
- For `{ applicationId }`, a third statement reads that application's latest 100 changes.
- The export uses the same core with no slice.

B) Compute No response and the order in SQL, and page with `LIMIT` and `OFFSET`. The rules then live in SQL as well as in the core.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - No response depends on `now` and the cutoff, and the sort puts applications without a date applied last. Keeping both in the pure core means the properties (P-U5-12) test exactly what students get, and 500 rows sort in well under the budget.

[Answer]: A. Reason: No response and the order then live in one place, and the tests check exactly what I will see. (Mikey He, 2026-12-16)

## Question 5
How is text normalized for the keys (`identityKey`, `messageKey` for the message hash, `evidenceKey`), so that the same text gives the same key whatever it was copied from?

A) For all three keys, before the rules of the functional design:
- **Unicode normalization**: NFKC, so a non-breaking space, full-width letters and composed and decomposed accents become one form.
- **Lowercasing**: `toLowerCase()`, which does not depend on the computer's language setting.
- **White space**: every Unicode white space character counts as white space.

The rest is as designed:
- `evidenceKey` removes the quote marks, including the typographic ones.
- `identityKey` turns everything that is not a letter or digit (Unicode letters and digits) into a space.

B) As designed, with no Unicode normalization: text copied from a PDF or a web page can then differ invisibly from the same text typed

C) NFC instead of NFKC (composed accents only; a non-breaking space is still white space)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - postings and emails copied from browsers and PDFs often carry non-breaking spaces, ligatures and decomposed accents. Without NFKC a correct quote can be refused as `EVIDENCE_MISSING`, or the same message pasted twice can get two IDs.

[Answer]: A. Reason: I paste postings and emails from PDFs and web pages all the time. A correct quote must not be refused, and the same message pasted twice must get one ID. (Mikey He, 2026-12-16)

## Question 6
U5-TEST-5 replays all 28 U6 messages through `update_status` "with the expected Claude classifications". The fixture holds the label, the expected status and mode, and the application for clear messages, but not the exact call Claude would make for an uncertain or instruction message (for example message 20's `alsoMatches`, or no call at all for message 24). Where do those calls come from?

A) A table in the test code (`test/u5/`), one row per message: the call Claude is expected to make or "no call", built from the label and BR-SKL-1 to 4. For example: message 17 at `low` confidence, message 20 with `alsoMatches`, message 21 as a `high` proposal to Submitted, no call for messages 22, 24 and 26. A test checks that the table agrees with the fixture's labels and expected statuses, and the replay checks every expected status and mode. The fixtures are unchanged.

B) A new fixture file `fixtures/messages/calls.json` (a U6 change request), checked by U6's fixture schema

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the calls are an assumption about Claude, not a fact about the messages, so they belong with the test that relies on them. The demo (step 8) is where Claude's real classifications are measured.

[Answer]: A. Reason: how Claude calls the tools for an uncertain message is an assumption about Claude, not a fact about the message, so it belongs with the test. The demo measures Claude's real calls. (Mikey He, 2026-12-16)
