# U5 Tracking and Ranking - NFR Design Patterns

**Unit**: U5 Tracking and Ranking (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design
**Sources**: NFR Design plan Q1-Q6 (Mikey He, 2026-12-16, all A); U5 `nfr-requirements.md` (approved by Mikey He 2026-12-16); U5 functional design (with the Q5 normalization added design first); U1, U2 and U4 `nfr-design-patterns.md` (the baselines)

U5 runs inside U1's server process with U1's database, logging and security patterns. Section 1 lists what it reuses; sections 2 to 8 add only what is new.

## 1. Reused Patterns

| Pattern | Use in U5 | Satisfies |
| --- | --- | --- |
| U1 1.1: write transaction under the lock (`withWrite`, `BEGIN IMMEDIATE`, synchronous callback) | Every writing U5 tool reads what it decides on and writes inside one `withWrite` (section 2) | U5-CONC-1, U5-REL-1 |
| U2 and U4: unique index as a backstop | The unique indexes on `processed_messages.message_id`, `link_key` and `applications.job_id` cannot fire under the lock. If one ever does, the fail-closed wrapper returns `INTERNAL_ERROR` and nothing is written. | U5-CONC-2 |
| U1 1.8, 5.1, 5.6: fail-closed wrapper, single validation gate, errors that reveal nothing | Unchanged for all 11 U5 tools | U1-REL-1, U1-SEC-2, U1-SEC-12 |
| U1 3.1, 3.2: statement cache and migration 1's indexes | Every U5 lookup has an index. No migration. | U5-PERF-1 |
| U1 4: logging | `tool`, `outcome`, `durationMs` and `counts` only. `outcome` stays `ok` or an error code; U5's decisions go into counts (section 7). `log.ts` is unchanged. | U5-SEC-4 |
| U2 2: one deadline over a file operation (`AbortSignal.timeout`) | The export's path checks and write (section 3) | U5-REL-2 |
| U2 5: file-system access in one place | The export's file access goes in `src/files.ts` (Q2 A). The ESLint rule is unchanged. | U5-SEC-2 |
| U1 6: testability | Injected `now`, shared generators, the two-process harness (section 8) | U5-TEST-2, U5-TEST-4 |
| U2 9, U4: per-file coverage thresholds | Section 8 | U5-TEST-1 |

## 2. Decisions Under the Write Lock

```text
updateStatus(input, now):                           (tools/u5.ts -> store/tracker.ts)
  id = input.source is message ? messageIdOf(input.source) : null      (core: hash in memory, text dropped)
  withWrite(tx =>
    if id and tx.processed(id):            return DUPLICATE_IGNORED
    target = tx.application(input.applicationId)      else NOT_FOUND
    also   = tx.applications(input.alsoMatches)       else NOT_FOUND
    open   = tx.openApplicationsCompanies()           (id, company of In progress .. Interview scheduled)
    d = decide(input, target, also, open, now)         (pure core: BR-AUTO-3 to 6, BR-STU-1)
    write d (change row, or pending rows), and tx.markProcessed(id, d.outcome) when id
    return d.result)
  log counts { applied | pending | no_change: 1, candidates: d.candidateCount }
```

- The pure `decide` gets everything it needs as plain values. The properties P-U5-6 and P-U5-7 test it, and a store test checks that the same decision is written.
- The other writing tools follow the same shape:
  - `log_application`: reads the link match or the link-less rows, then inserts or updates;
  - `save_job`: the same as `log_application`;
  - `resolve_pending_update`: reads the row and its group;
  - `undo_last_change`: reads the undo target;
  - `score_job`: checks the job and its tracker entry, then adds the ranking and any Ranked entry.
- `score_job` runs every check (BR-SCR-1) and computes the result before `withWrite`, from one `withRead` of the questionnaire and the posting. Inside `withWrite` it confirms that the job still exists, then writes. A job removed in between gives `NOT_FOUND`.

## 3. Export Pipeline (Q1 A, Q2 A)

```text
exportTrackerCsv({ path, status }, now):            (tools/u5.ts)
  check path is absolute and ends in .csv            else INVALID_INPUT       (before any file access)
  snapshot = withRead(tx => rows, lastChanges, counts, cutoff)                  (one consistent read)
  bytes = csvFile(trackerRows(snapshot, status, now))                            (pure core; about 1 MB at most)
  result = files.writeNewFile(path, bytes, {
             timeoutMs: 10_000, mode: 0o600,
             forbidden: [pluginRoot, dataFolder], refuseInsideGit: true })
  -> { path, rows } | FILE_MISSING | FILE_EXISTS | PATH_NOT_ALLOWED
```

`files.writeNewFile` runs under one `AbortSignal.timeout(10_000)`:
1. `realpath` of the parent folder (a missing folder gives `FILE_MISSING`).
2. The folder must not be inside a forbidden folder (compared after `realpath`, case-insensitively on Windows and macOS) and must have no `.git` entry in itself or any parent up to the root (`PATH_NOT_ALLOWED`).
3. `open(path, "wx", 0o600)`. An existing file gives `FILE_EXISTS`.
4. One `write` of all bytes, then `close`.
5. On any failure after step 3, including the deadline: close, remove the file, and return a plain error (`FILE_MISSING` with "the folder could not be written" for the deadline and write errors). A failed removal is logged by error class only, and the error is still returned.

Further points:
- **Folders**: `pluginRoot` is `CLAUDE_PLUGIN_ROOT` when set, otherwise the plugin folder that contains `server/dist/index.js`. `dataFolder` is the folder of `JOBAPP_DB`.
- **No lock during the write**: no database lock is held while the file is written. A slow cloud folder can only delay this one call (U5-REL-2).
- **Crash during a write**: a partial file may remain, in the student's chosen folder under their name. Mikey He accepted this (Q1 A).
- **Windows**: the mode is ignored, so the folder's permissions apply (BR-CSV-7).

## 4. Lookups Without Stored Keys (Q3 A)

| Lookup | Statement (inside the tool's `withWrite`) | Then |
| --- | --- | --- |
| Company count (BR-AUTO-3) | ID and company of applications with status In progress to Interview scheduled | `identityKey` equality with the target's company |
| Application without a link (BR-IDN-2) | ID, company and role of applications with `link_key` null | `identityKey` equality on company and role |
| Job without a link (BR-IDN-3) | ID, company and role of jobs with `link_key` null | The same |
| Ranked entry for a job (DE 13) | The application with `job_id`, else by `link_key`, else by the link-less match without a job | The first found is linked |

At U5-SCALE-1's volume each read is at most 500 short rows. No column or migration is added.

## 5. The Tracker List (Q4 A)

```text
listApplications(input, now):
  withRead(tx =>
    apps   = tx.applications()                                     (all, with applied_at and created_at)
    stats  = tx.changeStats()     (one grouped query: last changed_at not undone, count not undone, per application)
    cutoff = tx.questionnaire()?.noResponseDays ?? 21
    timeline = input.applicationId ? tx.latestChanges(id, 100) : none)
  rows = trackerRows(apps, stats, cutoff, now)          (pure core: display status, filter, sort, DE 7)
  page = input.applicationId ? [the one row + timeline] : rows.slice(offset, offset + 200)
  return { applications: page, total: rows.length }
```

The export (section 3) uses the same `trackerRows` with no slice. `list_pending_updates` reads at most 100 open rows, oldest first, plus a count.

## 6. Text Normalization (Q5 A)

One pure function, `normalizeText(s)`, is shared by `identityKey`, `messageKey` and `evidenceKey`:
1. `s.normalize("NFKC")`
2. `toLowerCase()`
3. White space is matched with `\s` under the `u` flag, which covers every Unicode white space character.

Each key then applies its own rule from the functional design (DE 2, DE 4, DE 10). `identityKey` keeps combining marks with their letters (`\p{L}\p{M}\p{N}`), so a word in a script with marks stays whole (U5 Code Generation step 5). The quote marks `evidenceKey` removes are listed once in code: `"`, `'`, U+2018, U+2019, U+201A, U+201B, U+201C, U+201D, U+201E, U+201F, U+2032 and U+2033.

## 7. Result Bounds and Logs

- **Result sizes**: the caps of BR-NR-4 are applied in the tool before the result is built: 200 table rows, 100 changes, 100 pending proposals and 20 comparison rows. A size test checks each listing tool on the season data and at maximum text lengths (U5-SCALE-2).
- **Log counts**, with names checked by U1's name rule:

  | Tool | Counts |
  | --- | --- |
  | `update_status` | `applied`, `pending` or `no_change`, and `candidates` |
  | `log_application` | `created` |
  | `resolve_pending_update` | `approved` or `rejected`, and `group_rejected` |
  | `undo_last_change` | `undone` |
  | `list_applications` | `returned`, `total` |
  | `list_pending_updates` | `returned`, `total` |
  | `export_tracker_csv` | `rows` |
  | `save_job` | `created` |
  | `score_job` | `deal_breakers`, `unknowns` |
  | `compare_jobs` | `returned` |

  No count carries text. Every line has the event `tool_counts` and the tool's name, because U1's name rule allows only lowercase letters and `_` (U5 Code Generation step 11).

## 8. Tests and CI

| Test | Design | Satisfies |
| --- | --- | --- |
| Properties | P-U5-1 to P-U5-14 on the pure cores with the shared generators: links with tracking parameters, fragments, `www.`, ports and schemes; message texts with NFKC variants; status sequences; postings with quotes taken from them | U5-TEST-2 |
| CSV round trip | A hand-written RFC 4180 parser in `test/u5/csvParse.ts`, separate from the writer, plus byte-for-byte example files in `test/u5/csv/` (byte order mark, CRLF, quoting, guard) | U5-TEST-3 |
| Fixture tests | **Messages**: `test/u5/fixtureCalls.ts` is a table of one expected Claude call (or "no call") per fixture message (Q6 A). A test checks the table against the fixture labels and expected statuses. The replay of all 28 messages in date order then checks each expected status and mode, using U6's SC6 scorer with change request 10. **Postings**: all 26 posting and questionnaire pairs are scored with the fixture facts. Must-have answers come from the posting sentences; quotes are taken from the posting text. | U5-TEST-5 |
| Two-process | U1's harness with two servers and three cases: one message sent at once, one link logged twice, one job ranked twice | U5-TEST-4 |
| Export failures | `writeNewFile` takes `timeoutMs` and an opener as parameters (as U2's `readDocument`). Tests pass `timeoutMs: 50` with a stalled write, and a write that fails after opening: both must leave no file. Further cases: an existing file, a folder inside a temporary git repository, the data folder, and on macOS and Ubuntu the `0600` mode. | U5-REL-2, U5-SEC-1, U5-SEC-2 |
| Performance | U1's generator plus 2,000 processed messages, 100 open pending proposals and 20,000-character postings with 30 quotes. Every U5 tool is timed; the export writes 500 rows to a temporary folder. **Measurement rule for shared CI runners** (Mikey He, 2026-12-16): where budgets are enforced (Ubuntu, Node 26.15.0), when a timed tool misses its budget, the test measures it once more on a freshly prepared season (same server, season deleted and seeded again) and fails only if the second measurement also misses. Both measurements are reported. The rule applies to the per-tool timings; the budgets (200 ms, U1-PERF-1) and the product (`synchronous = FULL`) are unchanged. Evidence (step 19, 2026-12-16): only on the Ubuntu runners, in about half of the jobs, one of the tools that write (`update_status`, `resolve_pending_update`, `undo_last_change`) took 100 to 240 ms per call for a stretch of calls, while the same tools measured about 1 ms in the other jobs and under 50 ms on Windows and macOS. Enforced failures: run 49872988738 (`update_status` 224 ms), 49879125871 (`resolve_pending_update` 225 ms) and 49883197302 (`undo_last_change` 236 ms). A diagnostic (run 49881278800) found the server's first read after a reseed at 1 to 4 ms, and the slow calls together with a 4 KB fsync in the same folder rising from 1 to 44 ms, so each commit's fsync waits on the shared runner's disk. Two measurement changes did not remove it, and both were reverted: truncating the write-ahead log after each reseed (`c3fad91`), and timing on one season with a target per call (`c342f0f`, run 49883197302). The cause is to be looked at again in Build and Test. | U5-PERF-1, U5-PERF-2 |
| Result sizes | The serialized result of each listing tool, measured as in section 7 | U5-SCALE-2 |
| Coverage | Vitest v8 per-file thresholds: 80% lines for every U5 file; 90% branches for `core/tracker.ts`, `core/linkKey.ts`, `core/csv.ts`, `core/fit.ts` and the export path check in `files.ts` | U5-TEST-1 |
| CI | No new job or step: the existing test step on all six jobs and the nightly run | U1-COMP-1 |

## 9. Traceability

| NFR | Pattern |
| --- | --- |
| U5-SCALE-1, U5-PERF-1 | 1 (indexes, statement cache), 4, 5, 8 (performance) |
| U5-PERF-2 | 3, 8 (performance) |
| U5-SCALE-2 | 5, 7 |
| U5-CONC-1, U5-CONC-2 | 1, 2, 8 (two-process) |
| U5-REL-1 | 1, 2 |
| U5-REL-2 | 3, 8 (export failures) |
| U5-SEC-1, U5-SEC-2 | 3, 8 (export failures) |
| U5-SEC-3 | Functional design DE 8; 8 (properties, CSV round trip) |
| U5-SEC-4 | 2 (text dropped after hashing), 7 (logs) |
| U5-SEC-5, U5-SEC-6 | Skills (`logical-components.md` section 3) |
| U5-COMP-1, U5-COMP-2 | 3, 6; tests on all six jobs |
| U5-TEST-1 to U5-TEST-5 | 8 |
| U5-TEST-6, U5-USE-1 to U5-USE-3 | Code Generation (walkthrough, skills, README) |

## 10. Changes to Earlier Files (made in U5 Code Generation)

| File | Change | Reason |
| --- | --- | --- |
| `src/files.ts` (U2) | Adds `writeNewFile` and the export path check | Q2 A: the one module that touches the student's files |
| `src/store/questionnaire.ts` (U2) | Adds `storedQuestionnaire`, the same read inside the caller's transaction | The tracker list and `score_job` read the questionnaire with their other rows (U5 Code Generation step 11) |
| `src/db.ts` (U1) | The tracker and jobs statements of sections 2, 4 and 5, beside U4's rule statements | Statements stay in the one module that builds SQL (U5 Code Generation step 9) |
| `test/helpers/seed.ts`, `test/registry.test.ts` (U1) | The season's sample application, proposal and job carry the registry's sample IDs; U5's tools listed as built | The performance test runs every built tool's sample (U5 Code Generation step 11) |
| `src/types.ts`, `src/core/schema.ts`, `src/tools/registry.ts` (U1) | The contract changes of U5 DE 14 and the NFR Requirements Q2 change; the two new error codes | U1 changes table in `aidlc-state.md` |
| `test/twoProcess.test.ts`, `test/performance.test.ts`, `test/arbitraries.ts` (U1) | The U5 cases, data and generators | U5-TEST-2, U5-TEST-4, U5-PERF-1 |
| `demo/score/tracking.ts` and its test (U6) | Change request 10 | U6 change request 10 |
| `vitest.config.ts` | U5's coverage thresholds | U5-TEST-1 |
| `.gitignore` | `*.csv` (NFR-2.5) | Functional design open item |
| `skills/set-up-profile/SKILL.md`, U2 `business-rules.md` and `business-logic-model.md`, `requirements.md` 2.11 (U2) | The degree is the résumé's credential line; the questionnaire is shown back before saving (BR-QST-6) | Walkthrough Clarification Questions 2 and 3 A (Mikey He, 2026-12-16) |
| U4 `code/code-summary.md` | The walkthrough script gives the résumé's full path | Walkthrough finding 2 (Mikey He, 2026-12-16) |

## 11. Extension Compliance Summary (U5 NFR Design)

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | Compliant (adapted) | Local data as U1-SEC-6; the export is owner-only (section 3) |
| SECURITY-03 | Compliant | Section 7: counts only; message text never logged (section 2) |
| SECURITY-05 | Compliant | U1's validation gate; path checks before any write (section 3) |
| SECURITY-09 | Compliant | Plain errors without paths or values (section 3, U1 5.6) |
| SECURITY-10 | Compliant | No new dependency |
| SECURITY-11 | Compliant | Decisions isolated in pure cores (sections 2, 5, 6); misuse cases tested (formula in a name, instruction messages, export into a repository, a duplicate message from two sessions) |
| SECURITY-13 | Compliant | No data run as code; CSV formula guard |
| SECURITY-15 | Compliant | All-or-nothing writes (section 2); the export removes its partial file and never holds the database (section 3) |
| SECURITY-02, 04, 06, 07, 08, 12, 14 | N/A | No network, intermediaries, web endpoints, cloud resources, authentication or deployed monitoring |
| PBT-02, PBT-03 | Compliant | Section 8 (properties, CSV round trip) |
| PBT-07, PBT-08, PBT-09 | Compliant | Shared generators extended (section 8); U1's seed and shrinking; fast-check with Vitest |
