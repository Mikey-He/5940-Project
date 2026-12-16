# U6 Fixtures, Tests and Demo - Logical Components

**Unit**: U6 Fixtures, Tests and Demo (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design, 2026-12-15
**Sources**: `nfr-design-patterns.md`; NFR Design plan Q1-Q6 (Mikey He); the approved U6 functional design and NFR requirements
**Scope**: U6 adds no infrastructure (no cache, queue, database or service of its own). Its components are fixture data, a page script, four small command-line programs, the scorer's core, and tests. Paths are relative to `plugins/job-application-assistant/server/` unless they start with `fixtures/` or `demo-results/`.

## 1. Component Diagram

```mermaid
flowchart LR
  subgraph Fixtures["fixtures/ (committed)"]
    Forms["forms/ pages and controls.js"]
    Data["forms.json, applicants, answer-key.json,<br/>messages, postings, expectations.json"]
  end
  subgraph Demo["server/demo/ (not bundled)"]
    Schemas["schemas.ts"]
    Serve["serve.ts fixture server"]
    Save["save.ts copy helper"]
    Resumes["resumes.ts and pdf.ts"]
    Runs["runs.ts run folders"]
    Core["score/ core functions"]
    Shell["score.ts shell and report.ts"]
  end
  subgraph U1["server/src (U1)"]
    DbRO["db.ts openReadOnly"]
  end
  Results["demo-results/run-NNN/"]
  Chrome["Chrome with Claude in Chrome"]
  Live["plugin data folder (JOBAPP_DB)"]

  Chrome -->|"GET pages, POST /submit"| Serve
  Serve --> Forms
  Serve --> Runs
  Runs --> Results
  Save --> DbRO
  Live --> Save
  Save --> Results
  Resumes --> Data
  Shell --> Schemas
  Shell --> DbRO
  Shell --> Data
  Shell --> Results
  Shell --> Core
```

Text alternative: Chrome loads the fixture pages from the fixture server and posts each submission to it; the server writes submissions into the current run folder. The copy helper reads the live plugin database through U1's read-only handle and writes copies into the run folder. The résumé generator writes PDFs next to the applicant data. The scorer's shell reads the fixture data and the run folders (database copies through the read-only handle), validates everything through the schemas, calls the pure core functions, and writes reports into the run folders.

## 2. Components

| ID | Component | Location | Inputs | Outputs | Patterns |
| --- | --- | --- | --- | --- | --- |
| L1 | Fixture data | `fixtures/forms.json`, `fixtures/applicants/`, `fixtures/answer-key.json`, `fixtures/messages/`, `fixtures/postings/` | Written by hand (Code Generation), PDFs by L7 | Read by L3, L8, L9, the checks and U2-U5 | Synthetic only (BR-DATA) |
| L2 | Fixture pages and page runtime | `fixtures/forms/*.html`, `controls.js`, `style.css` | Browser events | `POST /submit` with the page's own state | React-style tracking (patterns 5.1); no inline script or style (4.2) |
| L3 | Fixture server | `demo/serve.ts` | HTTP requests on 127.0.0.1 | Pages from memory; submission files via L4 | Allowlist and headers (4.2); failure table (1.4) |
| L4 | Run store | `demo/runs.ts` | `--new-run` or none | Run folder paths; next or latest run number | Exclusive folder creation (1.1) |
| L5 | Copy helper | `demo/save.ts` | Name and live database path | `db/<name>.db` and logs in the latest run | `VACUUM INTO` through L6, then a read-only check of rollback journal mode (1.2) |
| L6 | Read-only database handle | `src/db.ts` `openReadOnly` (U1 file, U6 change) | Database path | Read-only `Db` | Version check, no writes (4.1) |
| L7 | Résumé generator | `demo/resumes.ts`, `demo/pdf.ts` | `applicant.json` | `resume.pdf`, `cover-letter.pdf` | Fixed bytes, uncompressed text (U6-REL-4) |
| L8 | Schemas | `demo/schemas.ts` | - | Zod schemas and types for every file | One validation style; value-free errors (4.3) |
| L9 | Scorer shell | `demo/score.ts`, `demo/report.ts`, `demo/checklist.ts` | L1, run folders via L4 and L6 | `report.md`, `report.json`, `checklist.json` per run; `summary.md`, `summary.json` | Missing input gives `incomplete` (1.5); atomic checklist writes (1.3) |
| L10 | Scorer core | `demo/score/` (`pairing.ts`, `normalize.ts`, `filling.ts`, `learning.ts`, `privacy.ts`, `changedControl.ts`, `drafts.ts`, `tracking.ts`, `ranking.ts`, `runs.ts` for counts across runs) | Parsed inputs | `CriterionResult` values | Pure functions; C18 methods (`component-methods.md`) |
| L11 | Fixture checks | `test/fixtures/*.test.ts` | L1, L2 HTML, L7 | Pass or fail in `npm test` | BR-CHK-1 to BR-CHK-8 |
| L12 | Scorer and server tests | `test/demo/*.test.ts` | Generated inputs (`test/arbitraries.ts`) | Pass or fail; coverage | P15-P20, report privacy, timing (5.3) |
| L13 | Page tests | `test/pages/*.spec.ts`, `playwright.config.ts` | L2 through L3 on port 0 | Pass or fail in `npm run test:pages`; traces on failure | Worker fixture, policy and console listeners (5.2) |

## 3. Connections to U1 and Later Units

| Connection | Direction | Contract |
| --- | --- | --- |
| U1 `src/db.ts` | U6 adds `openReadOnly` and `SchemaTooOldError`; uses `SchemaTooNewError` | Listed in `aidlc-state.md` "U1 Material Changed on the U6 Branch"; reviewed by Eesha Kamran with U6 |
| U1 `eslint.config.mjs`, `scripts/check-deps.mjs`, `vitest.config.ts`, `tsconfig.json` | U6 extends | `demo/` under the `node:sqlite` rule; bundle must not contain `demo/`; coverage thresholds; type check includes `demo/` |
| U1 `test/pbt.ts`, `test/arbitraries.ts` | U6 reuses and extends | Seeded runs; new generators |
| U2 | Reads L1 applicants and PDFs | Manual reading check (U6-TEST-4); "Full name" decision |
| U3 | Fills L2 pages through Claude in Chrome | Real keystrokes on React-style inputs; outcome code mapping for L10 |
| U4 | Reuses L13's Playwright setup and L3 for the replay | Taught rules point at 127.0.0.1:5940 |
| U5 | Reads L1 messages and postings | `message_id` stored for message-sourced changes |
| Build and Test | Runs the scenario with L3, L5, L9 | Copies `summary.md` into the Build and Test summary |

## 4. Shared Resources

| Resource | Shared by | Rule |
| --- | --- | --- |
| Port 5940 on 127.0.0.1 | One fixture server at a time | Stops if busy, never moves (1.4) |
| `demo-results/` | Fixture server, copy helper, scorer | Server and helper only create new files; the scorer writes only reports, summaries and the checklist |
| Live plugin database | Claude Code (writer) and the copy helper (reader) | The helper reads through a read-only handle; SQLite's WAL lets it read while Claude Code writes |
