# U2 Profile, Preferences and Answers - NFR Design Patterns

**Unit**: U2 Profile, Preferences and Answers (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design
**Sources**: `u2-profile-preferences-and-answers-nfr-design-plan.md` (Q1-Q8, all option A, Mikey He 2026-12-16), U2 `nfr-requirements/`, U2 `functional-design/`, U1 `nfr-design/` (the baseline)
**Scope rule (Mikey He, 2026-12-16)**: U1's patterns are reused where they apply (section 1); only the patterns new for U2 are designed here (sections 2 to 7).

## 1. Reused U1 Patterns

| U1 pattern (U1 `nfr-design-patterns.md`) | Use in U2 | Satisfies |
| --- | --- | --- |
| 1.1 Write transaction under the lock | Every U2 write is one `withWrite` with a synchronous callback. File reading and hashing run before the transaction (`register_document`) or instead of one (`get_document` only reads); never inside it | U2-REL-2, U1-CONC-1 |
| 1.1 and the unique `dedupe_key` index | The key is looked up and the row inserted inside the same `withWrite`; `BEGIN IMMEDIATE` makes a second session wait and then see the first row. A unique-constraint error from the index (a backstop) is caught in the store function and counted as a duplicate or differing record, never `INTERNAL_ERROR` | U2-CONC-1 |
| 1.2 Busy database after 2 seconds | Unchanged | U1-CONC-1 |
| 1.5 Startup sequence | One more fail-closed check: the sensitive phrase table (section 4.3), right after the label table check | U2-SEC-4, U1-AVAIL-1 |
| 1.6 Clean shutdown, 1.7 crash handling | A read in progress at shutdown is abandoned; nothing has been written yet, because the write follows the read | U1-CONC-3, U1-REL-1 |
| 1.8 Fail-closed wrapper | U2 handlers return `Result`; any exception is `INTERNAL_ERROR` | U1-REL-1 |
| 3.1 Statement cache, 3.2 indexes | U2 statements use the cache; no new table, column or index | U1-PERF-4 |
| 3.4 Performance test | Extended as in section 6 | U2-PERF-1, U2-PERF-2 |
| 4 Logging pattern | Only `tool`, `outcome`, `durationMs` and `counts` (`added`, `duplicates`, `differing`, `confirmed`, `removed`, `returned`) | U2-SEC-1, U1-SEC-5 |
| 5.1 Single validation gate, 5.4 bans, 5.5 supply chain, 5.6 errors that reveal nothing, 5.7 tool layer | Unchanged; one more ESLint ban (section 5) | U1-SEC-2 to U1-SEC-12 |
| 6 Testability, 7 Build and CI | Same generators, seeds and matrix; U2's coverage thresholds added per file (section 7) | U2-TEST-1, U2-TEST-2 |

## 2. File Reading: One Pass Under One Deadline (Q1 A)

`files.ts` reads a document once and returns its size, its signature check and its SHA-256:

```text
readDocument(path, kind, { timeoutMs = 10_000, open = defaultOpen }):
  refuse device paths (section 3.2)                     -> FILE_TYPE_REJECTED
  signal = AbortSignal.timeout(timeoutMs)              (one deadline for everything below)
  st = stat(path)                                       missing -> FILE_MISSING
  st is not a regular file                              -> FILE_TYPE_REJECTED
  st.size == 0                                          -> FILE_TYPE_REJECTED
  st.size > 10 MB                                       -> FILE_TOO_LARGE (nothing read)
  extension not accepted for kind                       -> FILE_TYPE_REJECTED
  handle = open(path, read-only)
  try:
    fstat(handle) is not a regular file                 -> FILE_TYPE_REJECTED (section 3.1)
    hash = sha256(); count = 0; first = true
    for each chunk of at most 64 KB from the handle, with signal:
      if first: check the kind's signature on the first bytes; mismatch -> FILE_TYPE_REJECTED; first = false
      count += chunk length
      if count > 10 MB                                  -> FILE_CHANGED (file grew while read)
      hash.update(chunk)
    if count != st.size                                 -> FILE_CHANGED (file changed while read)
    return { size: count, sha256: hash.hex }
  on abort (deadline)                                   -> FILE_MISSING with the "keep it on this device" message
  on any read error                                     -> FILE_MISSING
  finally: destroy the stream and close the handle
```

- The bytes checked for the signature are the bytes hashed, because there is only one read (Q1 A).
- Signatures: PDF `%PDF-` (5 bytes); DOCX `PK` 0x03 0x04 (4 bytes). A first chunk shorter than the signature is a mismatch.
- The deadline covers stat, open and every chunk. An online-only cloud file normally blocks on its first read until the operating system has downloaded it, so one total deadline protects as well as a per-chunk limit and is simpler to test.
- The read is asynchronous (`node:fs/promises` handle and its read stream), so the process can answer other calls while it waits (U2-CONC-2). The size check before opening means a file over 10 MB is never read (U2-SCALE-2).
- Nothing is stored until `readDocument` has returned; `register_document` then writes the row in one `withWrite` (U2-REL-1).

Satisfies: U2-SCALE-2, U2-CONC-2, U2-AVAIL-1, U2-REL-1, U2-SEC-1, BR-REG-2 to BR-REG-4, BR-REG-8.

### 2.1 `get_document` always hashes again (Q2 A)

```text
getDocument(kind):
  row = the stored document for kind                    none -> NOT_FOUND
  st = stat(row.path)                                   missing -> FILE_MISSING
  st.size != row.size_bytes                             -> FILE_CHANGED (no read)
  r = readDocument(row.path, kind)                      same checks and deadline as registration
  r.sha256 != row.sha256                                -> FILE_CHANGED
  return { fileName, path, size, sha256 }
```

The modification time is never trusted: copy and sync tools can keep it while the content changes, and FR-1.3 requires the file to be confirmed unchanged before every upload. U2-PERF-1 allows 1 second at the 95th percentile for this.

## 3. File Kind and Path Checks (Q3 A)

### 3.1 Regular file before and after opening

`stat` follows a symbolic link and must report a regular file before `open`; `fstat` on the opened handle must report a regular file again. The file is opened read-only, and with `O_NONBLOCK` where the platform has it (macOS and Linux), so even a pipe that slipped past `stat` cannot make `open` wait (Code Generation step 9, 2026-12-16). A path swapped between the two calls (for example replaced by a named pipe) is caught by the second check before any byte is read. Folders, devices, named pipes and sockets are `FILE_TYPE_REJECTED`. There is no folder restriction (Q4 A of NFR Requirements).

### 3.2 Windows device names

On Windows, before any file call, the path is refused (`FILE_TYPE_REJECTED`) when:
- it starts with `\\.\` or `\\?\`, or the same with forward slashes (device and raw paths), or
- its last part, cut at its first dot or colon (an extension or a stream name) and without trailing spaces, is a reserved device name, compared without regard to case: `CON`, `PRN`, `AUX`, `NUL`, `COM1` to `COM9`, `LPT1` to `LPT9` (and the superscript forms `COM¹`, `COM²`, `COM³`, `LPT¹`, `LPT²`, `LPT³`).

So `C:\Users\maya\nul.pdf`, which Windows opens as the null device, is refused by name. The check is a pure function (`isWindowsDevicePath`) tested on every platform; it runs only when `process.platform` is `win32`. UNC paths to a share (`\\server\share\resume.pdf`) are allowed.

## 4. Sensitive Phrase Matching (Q4 A)

### 4.1 Storage

`core/sensitive.ts` holds the phrase lists of the functional design (`domain-entities.md` 5.2) as frozen data: one immigration list and one list per demographic category (change request 1, Mikey He, 2026-12-16), each a frozen list of phrases, each a frozen array of normalized words (`visa sponsorship` is `["visa", "sponsorship"]`). The stop-word list for answer search is frozen the same way in `core/answers.ts`. Nothing at run time can change them (U2-SEC-4).

### 4.2 Matching

`classify` normalizes the field's question with `normalizeLabel`, splits it into words, and for each list checks whether any phrase's words appear as consecutive words of the question. Whole words only: `race` does not match `embrace`, `sponsor` does not match `sponsored` (the list has `sponsorship` and `sponsor` as separate phrases). One list gives `immigration` or that demographic category; two or more give `ambiguous`; none gives `sensitive_unknown` if Claude marked the field, otherwise `null`.

### 4.3 Start-up check (fail closed)

`checkSensitiveTable()` returns problems, like U1's `checkTables()`: every phrase must equal its own normalization, no phrase may be empty, and no phrase may appear in two lists. `lifecycle.ts` runs it right after `checkTables()`; any problem stops the server with one plain sentence on standard error ("The plugin's sensitive question list is invalid. Reinstall the plugin.") and exit code 1, the same way a broken label table does (U1-AVAIL-1). This adds one call to U1's `lifecycle.ts`, recorded in the U1 changes table.

### 4.4 The labeled wording list

`server/test/fixtures/sensitive-wordings.json`: at least 40 entries `{ wording, expected, source, collectedBy, labeledBy }`, where `expected` is `immigration`, a demographic category name or `not_sensitive` (label set changed by change request 1, Mikey He, 2026-12-16; `ambiguous` is no longer a label, so a wording the lists find ambiguous fails against any label and is a finding for the phrase lists). A unit test classifies every wording and requires the label. `labeledBy` must name a teammate; the test fails on an entry without it, so a label cannot come from Claude (U2-TEST-4, Q8 D of NFR Requirements).

Satisfies: U2-SEC-4, U2-TEST-4, BR-SEN-3, BR-SEN-4, BR-SEN-7.

## 5. File-System Access in One Place (Q6 A)

A new ESLint `no-restricted-imports` entry for `src/**/*.ts` bans `node:fs`, `node:fs/promises`, `fs` and `fs/promises`, with an override that allows them only in:
- `src/files.ts` (U2, C7: documents),
- `src/db.ts`, `src/log.ts`, `src/lifecycle.ts` (U1, which already need them for the database file, the log and the data folder).

So the only server code that can read a student's files is `files.ts`. Tests and `demo/` are not covered by the rule (they create temporary files). This is a change to U1's `eslint.config.mjs`, recorded in the U1 changes table.

Satisfies: U2-SEC-1, U2-SEC-2, U1-MAINT-2.

## 6. Answer Search in Memory (Q7 A)

```text
findAnswers(input, now):
  rows = all rows of answers, one withRead            (at most about 1,000 in the design load)
  candidates = rows filtered by scope (application ID, companyKey, general)
               and by word_count <= wordLimit when a limit is given
  for each: overlap = |contentWords(saved question) ∩ contentWords(asked question)|
  drop overlap 0
  sort by scope order, overlap desc, saved_at desc, id
  take 5; mark old with isOld(saved_at, now)
```

- The pure part (`rankAnswers(rows, input, now)`) is in `core/answers.ts` and carries property P-U2-6; the store function only reads rows.
- No new column, index, migration or full-text search. Company scope uses `companyKey`, which SQL cannot express, so filtering in memory is also the only place that rule can live.
- `contentWords` of the asked question is computed once per call; each saved question's words are computed on each call (short texts).

Satisfies: U2-PERF-2, BR-ANS-1 to BR-ANS-3.

## 7. Performance Test for Documents (Q5 A)

- A registry entry may carry `sampleFile: { kind, sizeBytes }` and `budgetMs`. `register_document` and `get_document` declare `sampleFile: { kind: "resume", sizeBytes: 10_485_760 }` and `budgetMs: 1000`; every other entry has no `budgetMs` and keeps U1-PERF-1's 200 ms.
- Before timing, the performance test generates the file in a temporary folder (`%PDF-` followed by deterministic filler, exactly the given size), puts its absolute path into the sample input, and registers it once so `get_document` has a row. BR-ERR-5's Build and Test check uses the same mechanism.
- The test data generator adds U2-SCALE-1's data: 1,000 saved answers (instead of 200) and 200 profile records, some confirmed.
- The test loop stays generic: it reads the budget from the entry (U1 CQ4 A: tools join from the registry without editing the test). This is a change to U1's registry entry type and performance test, recorded in the U1 changes table.

Satisfies: U2-PERF-1, U2-PERF-2, U2-SCALE-1.

## 8. Testing the Read Limit (Q8 A)

- `readDocument` takes `timeoutMs` and `open` as parameters with production defaults (10,000 ms, the real file opener). Tests pass `timeoutMs: 50` and an opener whose stream never yields a chunk, and one whose stream fails after the first chunk; both must return `FILE_MISSING`, store nothing and close the handle.
- On macOS and Ubuntu one test creates a real named pipe (`mkfifo`) with no writer and shows it is refused by the `stat` check before any read; a second test swaps a regular file for a pipe between `stat` and `open` (through the injected opener) and shows the `fstat` check refuses it.
- No test uses a cloud folder or the network; the Windows walkthrough (U2-TEST-5, Mikey He) covers a real OneDrive path by hand.

Satisfies: U2-AVAIL-1, U2-SEC-2, U2-TEST-1.

## 9. Coverage Thresholds (U2-TEST-1)

`vitest.config.ts` gets per-file thresholds of 80% lines for `src/files.ts`, `src/store/*.ts`, `src/tools/u2.ts` and `src/core/{profile,answers,sensitive,questionnaire,words}.ts`, and 90% branches for `src/core/sensitive.ts`.

## 10. Traceability

| U2 requirement | Pattern |
| --- | --- |
| U2-PERF-1 | 2, 2.1, 7 |
| U2-PERF-2 | 6, 7 |
| U2-PERF-3 | Build and Test record (no pattern) |
| U2-SCALE-1 | 7 |
| U2-SCALE-2 | 2 |
| U2-CONC-1 | 1 (transaction and backstop) |
| U2-CONC-2 | 2 |
| U2-AVAIL-1 | 2, 8 |
| U2-SEC-1 | 2, 5, 1 (logging) |
| U2-SEC-2 | 3, 5, 8 |
| U2-SEC-3 | 1 (storage unchanged); functional design BR-SEN-6 |
| U2-SEC-4 | 4.1, 4.3 |
| U2-SEC-5 | Skill instructions (functional design BR-SKL-7) |
| U2-REL-1, U2-REL-2 | 1, 2 |
| U2-TEST-1 | 9 |
| U2-TEST-2 to U2-TEST-5 | 4.4, 8; U1 testability patterns |
| U2-USE-1, U2-USE-2 | Message texts in the functional design; skill path cleanup (BR-SKL-2) |

## 11. Changes to U1 Files (made in U2 Code Generation)

| Change | File |
| --- | --- |
| Start-up check of the sensitive phrase table after the label table check | `src/lifecycle.ts` |
| ESLint ban of `node:fs` in `src` outside `files.ts`, `db.ts`, `log.ts`, `lifecycle.ts` | `eslint.config.mjs` |
| Generic keyed-row helpers `getBy`, `deleteBy`, `updateBy` and `isUniqueViolation`, used by `src/store/*.ts` (decided in Code Generation step 10, 2026-12-16: the stores may not import `node:sqlite`, and U1's `db.ts` had only `insert`, `all` and `count`; the key column must be a column of the row schema, so statements are still built from schema names only) | `src/db.ts` |
| Registry entries may declare `sampleFile` and `budgetMs`; the performance test generates the file and reads the budget; the test data grows to 1,000 answers and 200 profile records | `src/tools/registry.ts`, `test/performance.test.ts`, `test/helpers/seed.ts` |
| Per-file coverage thresholds for U2's files | `vitest.config.ts` |

These join the three contract changes from Functional Design (`remove`, the label table entries, `countWords`) in the U1 changes table of `aidlc-state.md`.

## 12. Extension Compliance Summary (U2 NFR Design)

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-03 | Compliant | Logging pattern reused; no path, value or file content in logs (sections 1, 2) |
| SECURITY-05 | Compliant | Validation gate reused; file kind, signature and size checks (sections 2, 3) |
| SECURITY-09 | Compliant | Errors name the document kind only (section 2) |
| SECURITY-10 | Compliant | No new dependency |
| SECURITY-11 | Compliant | Security-critical code isolated: file reading only in `files.ts`, enforced by ESLint (section 5); sensitive lists frozen and checked at start (section 4) |
| SECURITY-13 | Compliant | No downloaded code; fixed data only |
| SECURITY-15 | Compliant | Fail closed on read errors, deadlines, changed files and a broken phrase table (sections 2, 4.3) |
| SECURITY-01, 02, 04, 06, 07, 08, 12, 14 | N/A | No network, intermediaries, endpoints, cloud resources, authentication or deployed monitoring |
| PBT-02, PBT-03 | Compliant | Properties live in the pure cores (sections 4, 6) |
| PBT-07, PBT-08, PBT-09 | Compliant | U1 testability patterns reused |
