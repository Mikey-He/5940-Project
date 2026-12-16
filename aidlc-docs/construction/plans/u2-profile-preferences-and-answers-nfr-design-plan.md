# U2 Profile, Preferences and Answers - NFR Design Plan

**Unit**: U2 Profile, Preferences and Answers (owner Mikey He, reviewer Eesha Kamran)
**Branch**: `u2-profile-preferences-and-answers`
**Stage**: CONSTRUCTION - NFR Design
**Approval**: Mikey He answers the questions and approves this stage gate; Eesha Kamran reviews the finished stage afterwards on GitHub.
**Inputs**: U2 `nfr-requirements/` (approved by Mikey He 2026-12-16), U2 `functional-design/`, U1 `nfr-design/nfr-design-patterns.md` and `logical-components.md` (the baseline), U1 server code (`src/tools/wrapper.ts`, `src/tools/registry.ts`, `src/db.ts`, `eslint.config.mjs`)
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)
**Scope rule (Mikey He, 2026-12-16)**: reuse U1's NFR design patterns and logical components where they already apply, and ask only about the patterns that are new for U2: chunked hashing with the 10-second read limit, the file-type and path checks, the sensitive phrase list, and answer search.

## Reused from U1 Unchanged (not asked again)

| U1 pattern or component | How U2 uses it |
| --- | --- |
| 1.1 Write transaction under the lock (`withWrite`, `BEGIN IMMEDIATE`, synchronous callback) | Every U2 write (`save_profile_records`, `confirm_profile_section`, `set_sensitive_answer`, `save_answer`, `save_questionnaire`, the row of `register_document`) is one `withWrite`. U1 already allows a handler to do asynchronous work before or after its transaction, never inside it: `register_document` and `get_document` finish all file work first, then write or read |
| 1.1 and U2-CONC-1 | Deduplication looks up the key inside the same `withWrite`. `BEGIN IMMEDIATE` serializes writers across sessions, so a second session sees the first session's row and counts a duplicate; the unique index on `dedupe_key` stays as a backstop, and a constraint error from it is mapped to a duplicate, never `INTERNAL_ERROR` |
| 1.2 Busy database after 2 seconds | Unchanged for U2's writes |
| 1.6 Clean shutdown, 1.7 crash handling, 1.8 fail-closed wrapper | A file read still running at shutdown is abandoned; nothing was written, because the write comes after the read. Any exception in a U2 handler becomes `INTERNAL_ERROR` through the wrapper |
| 3.1 Statement cache, 3.2 indexes | U2's statements use the cache; U2 adds no table, column or index (the `dedupe_key` unique index and the `documents` and `sensitive_answers` primary keys exist) |
| 3.4 Performance test | U2's tools join it when their stubs are replaced; Q5 settles how the document tools get a real 10 MB file |
| 4 Logging pattern | U2 logs only allowlisted keys (`tool`, `outcome`, `durationMs`, `counts`) |
| 5.1 Single validation gate, 5.4 bans enforced by tools, 5.5 supply chain, 5.6 errors that reveal nothing, 5.7 tool layer | Unchanged; U2's three U1 contract changes (`remove`, label entries, `countWords`) go through the same schemas and review |
| 6 Testability, 7 Build and CI | Same generators, seeds, CI matrix and coverage tooling; U2-TEST-1's thresholds are added per file |
| Logical components: `db.ts` (only SQLite importer), `log.ts`, `tools/wrapper.ts`, `tools/registry.ts`, `core/schema.ts`, `core/labels.ts` | Reused; U2 adds its modules beside them (Q6) |

## Plan

- [x] Step 1 - Analyze U2's NFR requirements against U1's patterns (done above, 2026-12-16)
- [x] Step 2 - Mikey He answers the questions below; answers checked for gaps; clarification questions if needed
  - 2026-12-16: all 8 answered by Mikey He with "For each question, use the recommendation", so every answer is option A; his reasons are copied verbatim below. No gaps or contradictions; no clarification questions.
- [x] Step 3 - `nfr-design-patterns.md`: the reused U1 patterns by section, and U2's new patterns (file reading with the time limit, type and path checks, sensitive phrase matching, answer search, the performance test for documents), each with the requirements it satisfies
- [x] Step 4 - `logical-components.md`: U2's modules, what each may import, and how they connect to U1's components
- [x] Step 5 - Requirements and stories impact check (working agreement 1); extension compliance summary; completion message; Mikey He's approval recorded in `audit.md` with his name
  - 2026-12-16: `nfr-design-patterns.md` (reused U1 patterns by section; one-pass read under one deadline; always rehash; regular-file checks before and after opening and Windows device names; frozen phrase lists with a start-up check and the labeled wording file with a required labeler; the `node:fs` ESLint rule; answer search in memory; document timing in the performance test; injected time limit in tests; coverage thresholds; four more U1 file changes) and `logical-components.md` (U2 modules, import rules, skill, tests) written. Impact check: no change to `requirements.md` or `stories.md`. Waiting for Mikey He's approval.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How is a file read, checked and hashed (U2-SCALE-2, U2-CONC-2, U2-AVAIL-1)?

A) One pass with one deadline: `stat` the path, open it read-only, check the opened handle is still a regular file of at most 10 MB, then stream it in 64 KB chunks into SHA-256. The first chunk's bytes are checked against the kind's signature, and the read stops at once on a mismatch. Bytes are counted while reading; more than 10 MB, or a count that differs from the size seen by `stat`, stops the read with `FILE_CHANGED` (the file changed while it was being read; the student tries again), and nothing is stored. One `AbortSignal.timeout(10_000)` covers everything from open to the last chunk; on abort the stream is destroyed and the handle closed, and the call returns `FILE_MISSING` with the "keep it on this device" message

B) As A, but the 10 seconds is an inactivity limit per chunk: a read that keeps making progress may take longer than 10 seconds in total

C) Two passes: one open to read the first bytes, a second to hash

D) Other (please describe after [Answer]: tag below)

Recommendation: A - one pass means the bytes checked are the bytes hashed, one deadline is easy to test, and an online-only file usually blocks on its first read until the whole download finishes, so a per-chunk limit would protect no better.

[Answer]: One read that checks the type, counts the size and hashes under a single 10-second deadline. Reading the file once is simpler and keeps the limit honest.

## Question 2
Does `get_document` hash the file again before every upload, or may it skip the hash when the file looks unchanged?

A) Always: compare the size first (a different size is `FILE_CHANGED` without reading), then hash the whole file and compare. U2-PERF-1 allows 1 second for this

B) Skip the hash when the size and the modification time equal those stored at registration

C) Other (please describe after [Answer]: tag below)

Recommendation: A - FR-1.3 says the file is confirmed unchanged before every upload, and a modification time can be kept by copy and sync tools, so skipping the hash could upload a changed résumé.

[Answer]: get_document always hashes again before an upload. A modification time can stay the same after a file is replaced, and uploading the wrong résumé is worse than one extra second.

## Question 3
How are path and file kinds checked (U2-SEC-2)?

A) `stat` (which follows a symbolic link) must report a regular file before the file is opened; after opening, `fstat` on the handle must still report a regular file (so a path swapped between the two calls is caught). On Windows, a path whose last part is a reserved device name (`CON`, `PRN`, `AUX`, `NUL`, `COM1`-`COM9`, `LPT1`-`LPT9`, with or without an extension) and a `\\.\` or `\\?\` device path are refused before any file call. Every refusal of a non-regular file is `FILE_TYPE_REJECTED`

B) `stat` only, no check on the opened handle and no Windows name list

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the second check closes the gap between checking and opening, and on Windows a device name can look like a normal file name (`C:\Users\maya\nul.pdf` opens the null device), which `stat` alone does not always reveal.

[Answer]: Re-check after opening that it is still a regular file, and refuse Windows device names like NUL and COM1. I use Windows, and a path like C:\...\nul.pdf opening the null device is exactly the kind of thing a student could hit by accident.

## Question 4
How is the sensitive phrase list stored and matched (U2-SEC-4, BR-SEN-3)?

A) In `core/sensitive.ts` as frozen data: each phrase is stored as its normalized word list, and a question matches a phrase when the phrase's words appear consecutively in the question's normalized words (whole words only). At server start, a table check like U1's `checkTables` confirms that every phrase is already normalized and that no phrase belongs to two categories; a failed check stops the server with a plain message (fail closed, as U1-AVAIL-1 does for the label table). The labeled wording list (U2-TEST-4) is checked by a unit test

B) As A, but the table is checked only by unit tests, not at start

C) One regular expression per category

D) Other (please describe after [Answer]: tag below)

Recommendation: A - word lists match exactly what BR-SEN-3 says (whole words), and a start-up check means a bad edit to the list can never run silently, the same protection the label table already has.

[Answer]: Fixed whole-word phrase lists, checked at server start, so a broken list stops the server the same way a broken label table does.

## Question 5
How does the performance test (U1 pattern 3.4) time `register_document` and `get_document`, which need a real file?

A) A registry entry may declare that its sample input needs a file. The test generates a 10 MB file with a PDF signature in a temporary folder before timing and puts its path into the sample input; the same mechanism serves BR-ERR-5's Build and Test check. The 1-second budget (U2-PERF-1) is read from the entry, so the test loop stays generic

B) A separate test file for the two document tools, outside the generic loop

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it keeps U1's rule that tools join the performance test from the registry without editing the test, and puts each tool's budget next to its sample.

[Answer]: Time the document tools in the existing performance test with a generated 10 MB file, and keep each tool's budget next to its sample input in the registry.

## Question 6
How are U2's modules laid out, and who may touch the file system?

A) Pure cores in `src/core/`: `profile.ts` (C6), `answers.ts` (C8), `sensitive.ts` (C9), `questionnaire.ts` (C21), `words.ts`; database functions for U2's tables beside U1's in a new `src/store/` folder that calls `db.ts`'s helpers (only `db.ts` imports `node:sqlite`); file work only in a new `src/files.ts` (C7); handlers in `src/tools/u2.ts`. A new ESLint rule allows `node:fs` and `node:fs/promises` only in `files.ts`, `db.ts`, `log.ts` and `lifecycle.ts`, so no other module can read a student's files

B) The same files, without the new ESLint rule

C) One file per component containing its pure logic, database calls and handler together

D) Other (please describe after [Answer]: tag below)

Recommendation: A - pure cores keep the properties easy to test, and the ESLint rule turns "only the registry reads documents" into something CI enforces, like U1's rule for `node:sqlite`.

[Answer]: An ESLint rule that allows file-system access only in files.ts and the U1 modules that already need it, so file reading stays in one place we can review.

## Question 7
How does `find_answers` search (U2-PERF-2: within 200 ms at 1,000 answers)?

A) One read of all stored answers (`withRead`), then the pure core filters by scope and word limit, computes content-word overlap, sorts and takes 5. No new column, index or search engine; content words of saved questions are computed on each call (1,000 short questions)

B) Store each answer's content words in a new column at save time (a migration), and filter with SQL

C) SQLite full-text search (FTS5) in a new virtual table (a migration; FTS5 must be available in every Node build we support)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - 1,000 short questions are tiny for one process, the scope rule for company names cannot be expressed in SQL anyway, and A needs no migration; the performance test proves the budget at 1,000 answers.

[Answer]: Read all answers once and rank them in memory. At 1,000 answers that is fast enough, and it adds no column or index.

## Question 8
How are the 10-second limit and the slow-read behavior tested without making the tests slow or depending on a real cloud folder?

A) `files.ts` takes the time limit and the stream opener as parameters with production defaults; tests pass a short limit (for example 50 ms) and a stream that never ends or ends with an error. One test on macOS and Ubuntu uses a real named pipe with no writer to show a non-regular file is refused before any read. No test uses OneDrive or the network

B) Tests use the real 10-second limit with a real slow file

C) Other (please describe after [Answer]: tag below)

Recommendation: A - fast and deterministic, and it tests the same code path the online-only case takes; the Windows walkthrough (U2-TEST-5) covers a real OneDrive path by hand.

[Answer]: Test the time limit with a short injected timeout and a stream that never ends, so the test is fast and doesn't depend on a real cloud folder.
