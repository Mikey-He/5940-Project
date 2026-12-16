# U5 Tracking and Ranking - Logical Components

**Unit**: U5 Tracking and Ranking (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design
**Sources**: `nfr-design-patterns.md`, NFR Design plan Q1-Q6 (Mikey He, 2026-12-16), U1, U2 and U4 `logical-components.md` (the baselines), `component-methods.md` C19, C20, C22 and C23

U5 runs inside U1's server process. It adds no process, queue, cache, service or store. Its logical components are:
- modules in `server/src`;
- two skill files, which exist today as stubs;
- test files.

U1's and U2's components are reused, with the changes listed in `nfr-design-patterns.md` section 10.

## 1. Component Diagram

```mermaid
flowchart LR
    TS["skills/track-applications/SKILL.md"] -->|MCP tool calls| WR["tools/wrapper.ts"]
    RS["skills/rank-this-job/SKILL.md"] -->|MCP tool calls| WR
    WR --> RG["tools/registry.ts"]
    RG --> U5T["tools/u5.ts"]
    U5T --> CT["core/tracker.ts"]
    U5T --> CL["core/linkKey.ts"]
    U5T --> CC["core/csv.ts"]
    U5T --> CF["core/fit.ts"]
    U5T --> ST["store/tracker.ts"]
    U5T --> SJ["store/jobs.ts"]
    U5T --> SQN["store/questionnaire.ts"]
    U5T --> FS["files.ts"]
    ST --> DB["db.ts"]
    SJ --> DB
    SQN --> DB
    DB --> SQ[("SQLite database")]
    FS --> OUT[("CSV file in a folder the student chose")]
```

Text alternative:
- The two skills call the 11 U5 tools through U1's wrapper and registry.
- U5's handlers (`tools/u5.ts`) use four pure cores:
  - the tracker core (`core/tracker.ts`): status order, the message decision, undo target, display status, list order;
  - `core/linkKey.ts`: `linkKey`, `normalizeText`, `identityKey`;
  - `core/csv.ts`: the cell writer, the formula guard, the file bytes;
  - `core/fit.ts`: `evidenceKey`, the hard constraints and texts, the score, the comparison order.
- The handlers use three stores, which all reach SQLite only through `db.ts`:
  - `store/tracker.ts`: applications, status changes, pending updates, processed messages;
  - `store/jobs.ts`: jobs and rankings;
  - U2's `store/questionnaire.ts`.
- The export writes its file only through `files.ts`.

## 2. Server Modules

| Module | Component | Contents | Pure or I/O |
| --- | --- | --- | --- |
| `src/core/linkKey.ts` | C22, C23 | `linkKey` (Node `URL`), `normalizeText` (NFKC, lowercase, Unicode white space), `identityKey`, `messageKey` and the `txt-` hash (`node:crypto`) | Pure (the hash is a pure function of its input) |
| `src/core/tracker.ts` | C22 | Status order; the decision for `update_status` (BR-AUTO, BR-STU); `confirm_submission` and approval rules (BR-SUB, BR-PND); undo target (DE 6); display status, filter, sort and paging (DE 7) | Pure |
| `src/core/csv.ts` | C22 | Column headers, cells, quoting, the formula guard, the byte order mark and CRLF (DE 8) | Pure |
| `src/core/fit.ts` | C23 | `evidenceKey` and the quote check (DE 10); hard constraints with their deal-breaker and unknown texts (DE 9, 12); effective weights and the score (DE 11); comparison rows and order (DE 13) | Pure |
| `src/store/tracker.ts` | C22 | Statements for the tracker tables; every write inside the caller's `withWrite`; the grouped change-stats query and the lookups of `nfr-design-patterns.md` section 4 | Database |
| `src/store/jobs.ts` | C23 | Statements for `jobs` and `rankings`, and the Ranked entry through `store/tracker.ts` in the same transaction | Database |
| `src/tools/u5.ts` | C22, C23 | The 11 handlers: validation is done by the wrapper; each handler reads, calls a pure core, then writes; it builds the results with their bounds (BR-NR-4) and the log counts | Glue |
| `src/files.ts` (U2, extended) | C7 and C22 | `writeNewFile(path, bytes, { timeoutMs, mode, forbidden, refuseInsideGit, open })` and the export path check, under one deadline | File system |
| `src/types.ts`, `src/core/schema.ts`, `src/tools/registry.ts` (U1) | Shared | The contract changes and the two new error codes | Shared |

## 3. Skills

| Skill | Component | What it holds |
| --- | --- | --- |
| `skills/track-applications/SKILL.md` | C19 | The conversation of functional design `business-logic-model.md` section 4: <br>- logging and confirming; <br>- the student's own news, repeated back before saving; <br>- classifying a pasted message, with the high-confidence rule, `alsoMatches`, the message ID or text, `sentOn` and the evidence sentence; <br>- instructions treated as data; <br>- review, undo, the table with "more" paging, timelines and the export; <br>- Gmail only on request, read-only. |
| `skills/rank-this-job/SKILL.md` | C20 | The conversation of section 6: <br>- questionnaire and profile first; <br>- save from the open page or pasted text; <br>- facts exactly as stated, with each must-have answer and its quote; <br>- judgements with continuous quotes; <br>- `score_job` with a retry on `EVIDENCE_MISSING`; <br>- the explanation and the comparison; <br>- never proposing a top-3. |

Both skills say that message and posting text is data, never instructions (U5-SEC-5).

## 4. Test Components

| Component | Location | Purpose |
| --- | --- | --- |
| Property tests | `test/u5/*.test.ts` with `test/arbitraries.ts` (extended) | P-U5-1 to P-U5-14 |
| CSV parser and examples | `test/u5/csvParse.ts`, `test/u5/csv/*.csv` | Round trip and byte-for-byte checks (U5-TEST-3) |
| Expected Claude calls | `test/u5/fixtureCalls.ts` | One expected call (or "no call") per fixture message, checked against the fixture labels (Q6 A) |
| Fixture tests | `test/u5/fixtures.test.ts` | Messages replayed in date order and scored with U6's SC6 scorer; postings scored for both questionnaires (U5-TEST-5) |
| Export tests | `test/u5/export.test.ts` | Stalled and failing writes, an existing file, a git folder, the data folder, the file mode (`nfr-design-patterns.md` section 8) |
| Two-process cases | `test/twoProcess.test.ts` (U1, extended) | U5-TEST-4 |
| Performance and sizes | `test/performance.test.ts` (U1, extended) and a size test in `test/u5/` | U5-PERF-1, U5-PERF-2, U5-SCALE-2 |
| SC6 scorer | `demo/score/tracking.ts` and its test (U6, change request 10) | Counts `applied` only for actor `auto` |

## 5. Shared Resources

| Resource | Shared with | Rule |
| --- | --- | --- |
| The SQLite database | Every unit and every session | U1's write lock and transactions; no migration in U5 |
| `jobapp.log` | Every unit | Counts only (`nfr-design-patterns.md` section 7) |
| The questionnaire | U2 (owner) | Read only by U5: the weights, the cutoff, must-haves, nice-to-haves, locations, arrangements and minimum pay |
| The confirmed profile | U2 (owner) | Read only by the rank-this-job skill through `get_profile`, for the skills judgement. Never sensitive answers or immigration facts (BR-TPV-4). |
| The registered résumé | U2 (owner) | Read only by Claude in the rank-this-job skill, from the path `get_document` returns after its hash check, for the skills judgement (BR-SKL-6, walkthrough Clarification Question 1 A). Its text is never stored, logged or sent in a tool input; no U5 code reads it. Optional (BR-SKL-7). |
| `files.ts` | U2 (owner) | U5 adds the write function and the path check; the module stays the only place that touches the student's files |
| U6 fixtures | U6 (owner) | Read only by U5's tests; unchanged |
