# U6 Fixtures, Tests and Demo - Code Summary

**Unit**: U6 Fixtures, Tests and Demo (owner Mikey He, reviewer Eesha Kamran)
**Plan**: `aidlc-docs/construction/plans/u6-fixtures-tests-and-demo-code-generation-plan.md` (steps 1-19, change requests 1-3)
**Branch**: `u6-fixtures-tests-and-demo` (built on U1's branch; U1's pull request is merged first)
**Written**: 2026-12-16, Code Generation step 18. Local numbers are from Windows with Node 24; CI numbers are from run 49722598181 (commit `90fdd1c`), 7 of 7 jobs passed.

## 1. What U6 Delivers

- **Fixtures** at the repository root (`fixtures/`, described in `fixtures/README.md`): four fixture application pages and two stop pages, the form catalog, three synthetic applicants with generated résumé and cover-letter PDFs, the answer key (282 decisions since U6 change request 6; 275 at the U6 merge), labeled messages, postings, questionnaires and expectations. The top-3 records stay empty until a teammate proposes one (BR-SC7-9).
- **Fixture checks** that keep pages, catalog, key, PDFs and the synthetic-data rules consistent (BR-CHK-1 to BR-CHK-8), run by `npm test`.
- **Fixture server** (`npm run demo:serve`): serves the pages on 127.0.0.1:5940 with security headers and records each submission into a numbered run folder.
- **Copy helper** (`npm run demo:save`): a consistent, read-only copy of a plugin data folder while Claude Code may still run.
- **Scorer** (`npm run demo:score`): SC1-SC7 per run, a manual checklist, Markdown and JSON reports and a summary across runs, never echoing a value.
- **Page tests** (`npm run test:pages`): Playwright on Chromium for every control and behavior, including React-style inputs, lists at the end of the page body, delayed search results, a dependent pair, and accessible names (checkpoint 3 manual check).
- **CI**: the page tests with the Chromium download, both timed against their budgets, and traces uploaded on failure.

## 2. Files

Paths are relative to `plugins/job-application-assistant/server/` unless they start with `fixtures/`, `aidlc-docs/` or `.github/`.

### Demo programs (`demo/`, never bundled into `dist/index.js`)

| File | Purpose | Main rules |
| --- | --- | --- |
| `schemas.ts` | Zod schemas and types of every fixture file, submission, checklist and report; value-free parsing | patterns 4.3, U6-SEC-5 |
| `fixtures.ts`, `paths.ts`, `cli.ts` | Fixture readers, repository paths, entry detection | L1 |
| `checks.ts` | Fixture checks | BR-CHK |
| `key.ts` | Answer key derivation | BR-KEY |
| `writeKey.ts` | `demo:key`: writes `fixtures/answer-key.json` (step 18) | BR-KEY, BR-CHK-3 |
| `pdf.ts`, `resumes.ts` | Résumé and cover-letter PDFs (`demo:resumes`) | BR-DOC |
| `runs.ts` | Numbered run folders | patterns 1.1 |
| `serve.ts` | Fixture server | BR-SUB, patterns 1.4, 4.2 |
| `save.ts` | Copy helper | patterns 1.2 |
| `score/types.ts`, `outcomes.ts` | Shared scorer types, checklist tick rule, the provisional outcome mapping U3 confirms | patterns 1.3; section 4.10 item 1 |
| `score/normalize.ts`, `pairing.ts` | Value comparison per compare kind; runs to forms and submissions, decisions to run fields | BR-SC1-2; sections 4.1, 4.10 |
| `score/filling.ts` | SC1, with the safety checklist items | BR-SC1 |
| `score/learning.ts` | SC2 | BR-SC2 |
| `score/privacy.ts` | SC3 | BR-SC3, BR-DATA-7 |
| `score/changedControl.ts` | SC4 | BR-SC4 |
| `score/drafts.ts` | SC5 | BR-SC5 |
| `score/tracking.ts` | SC6 | BR-SC6 |
| `score/ranking.ts` | SC7 | BR-SC7 |
| `score/summary.ts` | Counts across complete runs | section 4.10 item 13 |
| `checklist.ts` | Checklist merge and atomic writes | patterns 1.3 |
| `report.ts` | Markdown and JSON report, summary | BR-RPT |
| `score.ts` | `demo:score`: reads inputs read-only, scores every run, writes reports | BR-RPT, patterns 1.5 |

### Fixtures (`fixtures/`)

| File | Purpose |
| --- | --- |
| `README.md` | What each fixture is for, synthetic-data rules, changing a fixture, recording a top-3, the demo run |
| `forms/*.html`, `controls.js`, `style.css` | Fixture pages (CSP `default-src 'self'`: no inline script or style) |
| `forms.json`, `answer-key.json` | Form catalog and answer key |
| `applicants/{a,b,c}/` | `applicant.json`, `resume.pdf`, `cover-letter.pdf` |
| `messages/messages.json`, `postings/*.json` | SC6 and SC7 inputs |

### Tests

| File | Tests |
| --- | --- |
| `test/demo/schemas.test.ts` | Schemas and P20 round trip |
| `test/demo/checks.test.ts`, `key.test.ts`, `writeKey.test.ts` | Fixture checks, key derivation, `demo:key` |
| `test/demo/resumes.test.ts` | PDF generation |
| `test/demo/serve.test.ts`, `save.test.ts`, `readOnly.test.ts` | Server, copy helper, read-only opening |
| `test/demo/score.test.ts`, `scenario.ts` | Scorer core: per-criterion unit tests, P15-P19, report privacy on results (69 tests) |
| `test/demo/scoreShell.test.ts` | End to end with databases built through `db.ts` and copied by `saveCopy`; report privacy on the written files (9 tests) |
| `test/pages/*.spec.ts`, `fixture.ts`, `fill.ts`, `playwright.config.ts` | 34 page tests in Chromium |

### Build and CI

| File | Change |
| --- | --- |
| `package.json`, `package-lock.json` | `@playwright/test` 1.66.0; scripts `build:demo`, `demo:serve`, `demo:save`, `demo:score`, `demo:resumes`, `demo:key`, `test:pages` |
| `scripts/build.mjs` | Demo entries to `.build/demo/` |
| `vitest.config.ts`, `test/globalSetup.ts` | 80% per-file coverage for the scorer; the performance test runs alone after the other files (U1 change, step 16); Vitest's 5 s default time limit kept everywhere |
| `.github/workflows/ci.yml` | Timed fixture-check and scorer step (U6-PERF-1); timed Chromium and page-test step (U6-PERF-2); traces artifact |

## 3. Verification (step 19)

| Check | Result |
| --- | --- |
| Type check, lint, format | Pass |
| `npm test` with coverage | 28 files, 634 passed, 11 skipped (permission tests skipped on Windows); all files 95.5% lines; `demo/score/` 97.6%, `score.ts` 96.2%, `report.ts` 100%, `checklist.ts` 88.5% |
| Property tests at 1000 runs | 634 passed, 51 s locally (seed 519097148) |
| `npm run test:pages` | 34 passed, 11.7 s locally |
| Bundle | `dist/index.js` unchanged after `npm run build` |
| `check:deps`, `npm audit --audit-level=high` | Pass; 0 vulnerabilities |
| `claude plugin validate --strict` | Pass |
| Line endings | No CRLF in tracked or new files |

### CI timings (run 49722598181)

| Job | U6-PERF-1 (budget 15 s) | U6-PERF-2 (budget 120 s) | Page tests alone |
| --- | --- | --- | --- |
| ubuntu-26.04, Node 26.15.0 (enforced) | 3 s | 34 s | 13.0 s |
| ubuntu-26.04, Node 22.13.0 | 2 s | 30 s | 11.9 s |
| windows-2025, Node 26.15.0 | 4 s | 37 s | 15.5 s |
| windows-2025, Node 22.13.0 | 5 s | 42 s | 18.6 s |
| macos-26, Node 26.15.0 | 3 s | 44 s | 29.3 s |
| macos-26, Node 22.13.0 | 3 s | 36 s | 23.6 s |

- `--with-deps` works on `ubuntu-26.04`. The plain Chromium download meets U6-PERF-2 on every job, so no cache Action is added (tech-stack-decisions.md section 4).
- U6-PERF-3: the end-to-end scorer test builds six databases, copies them and scores twice in 0.5 s locally (budget 10 s for one scorer run). The hand timing on a teammate's laptop is in Build and Test.
- U1-PERF-1 on the enforced job: `delete_my_data` p95 146 ms (budget 200 ms) now that the performance test runs alone. On the Windows runners it measured about 1.1 s (1152 ms and 1139 ms) against the 200 ms budget; those jobs only report (U1-PERF-5). Recorded in `aidlc-state.md` under "Carried into Build and Test" so the Build and Test summary reports it.

## 4. Decisions Made During Code Generation

Each was written into the design before the code (working agreement 2):

- Change requests 1-3 (Mikey He): blank decisions, résumé blocks, the CR3 behaviors (`frontend-components.md`, `business-rules.md`, `domain-entities.md`).
- Checkpoint 3 manual check fix: accessible names on lists at the end of the page body; form 2's State list written out (BR-FORM-15, BR-KEY-7).
- Scorer details left open by the rules: `business-logic-model.md` section 4.10 items 1-13.
- The checklist is left unchanged when it does not parse (patterns 1.3); `demo:key` (patterns section 6); the C18 name mapping (`component-methods.md`).
- The performance test runs alone (U1 `nfr-design-patterns.md` 3.4).

## 5. Open Items for Other Units

| Unit | Item | Where |
| --- | --- | --- |
| U3 | The `run_fields.outcome` codes for flagged, failed and read-back mismatch (`demo/score/outcomes.ts` holds a provisional mapping); a comparable planned value for SC2; wait and re-read empty search results; open custom dropdowns by clicking and choose by name; read typed values back through the page | `unit-of-work.md` U3; `business-logic-model.md` section 7 |
| U5 | The wording of `deal_breakers` the SC7 matching reads (`demo/score/ranking.ts`); `message_id` stored for message-sourced changes | `unit-of-work.md` U5; section 7 |
| Team | Propose and agree both top-3 records (BR-SC7-9); until then SC7 reports "no agreed top-3" | `fixtures/README.md` |

## 6. Changes to U1 Files

Listed in `aidlc-state.md` ("U6 changes some U1 files"): the ESLint rule for `demo/`, `openReadOnly`, `check:deps` for demo files, the demo build and scripts, test generators, the web-link generator fix, the property time limit on "the generator reaches every table", the performance test running alone, and a 20 s time limit in the three database test files only (`test/db.test.ts`, `test/demo/save.test.ts`, `test/demo/readOnly.test.ts`) after two SQLite copy tests timed out on a Windows runner. Eesha Kamran reviews these as part of U6.

## 7. Extension Compliance Summary (U6 Code Generation)

### Security Baseline

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | N/A | No stored personal data: synthetic fixtures; `demo-results/` ignored by git; copies still get owner-only permissions on macOS and Linux (`save.ts`) |
| SECURITY-02 | N/A | No network intermediaries |
| SECURITY-03 | Compliant | Server log lines carry method, path and status only; reports, check failures and scorer errors name files, fields and rules, never values (report privacy property on results and written files) |
| SECURITY-04 | Compliant (adapted) | CSP, `nosniff`, `no-referrer`, `no-store` and `frame-ancestors 'none'` on every response (`serve.ts`) |
| SECURITY-05 | Compliant | 64 KB body limit, content type and schema on submissions; every fixture, submission, checklist and database row parsed through its schema |
| SECURITY-06 | N/A | No cloud resources |
| SECURITY-07 | Compliant | Server binds 127.0.0.1 only and serves an allowlist of files |
| SECURITY-08 | N/A | Single local user |
| SECURITY-09 | Compliant | Fixed error responses; the scorer reports error names, not messages that could hold paths or values |
| SECURITY-10 | Compliant | Only `@playwright/test` added, pinned, dev only; `check:deps` and `npm audit` pass |
| SECURITY-11 | Compliant | The scorer opens copies read-only and never writes to them or to submissions (BR-RPT-4); misuse fixtures (instruction text, stop pages, instruction messages) |
| SECURITY-12 | N/A | No authentication |
| SECURITY-13 | Compliant | Exclusive creation of runs, submissions and copies; checklist and reports written through a temporary file and a rename; an unparsable checklist is never rewritten |
| SECURITY-14 | N/A | No alerting |
| SECURITY-15 | Compliant | Missing or invalid inputs make only the criteria that need them `incomplete`; an item counts as ticked only with a name and a valid time |

### Property-Based Testing (Partial)

| Rule | Status | Rationale |
| --- | --- | --- |
| PBT-02, PBT-03 | Compliant | P15-P20 and the report privacy property (`score.test.ts`, `scoreShell.test.ts`, `schemas.test.ts`) |
| PBT-07, PBT-08, PBT-09 | Compliant | U1's seeded runner (`check`, seed printed once for both Vitest projects) and schema-valid generators in `test/arbitraries.ts`; nightly 1000 runs pass locally |
| PBT-01, 04, 05, 06, 10 | Advisory | Not blocking in Partial mode; P19 covers idempotency |
