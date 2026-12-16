# U6 Fixtures, Tests and Demo - NFR Requirements

**Unit**: U6 Fixtures, Tests and Demo (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements, 2026-12-15
**Sources**: `u6-fixtures-tests-and-demo-nfr-requirements-plan.md` (Q1-Q10, answered by Mikey He); the approved U6 functional design; `requirements.md` NFR-1 to NFR-6 and SC1-SC7; `tech-env.md`; U1's `nfr-requirements.md` (inherited gates)
**Scope**: requirements for U6's own code and data: the fixtures, the fixture pages, the fixture server, the résumé generator and the scorer. U6 adds nothing to the plugin bundle, so U1's plugin requirements (U1-PERF, U1-CONC and the rest) are unchanged. How each requirement is built belongs to NFR Design; tools and versions are in `tech-stack-decisions.md`.

Each requirement has an ID (`U6-<area>-<n>`), a measurable target, how it is verified, and its source.

## 1. Inherited from U1

U6 code in `server/demo/` and `server/test/` meets every U1 code gate unchanged: TypeScript strict type check, ESLint, Prettier, `npm audit --audit-level=high`, exact dependency versions and the dependency check, the six-job CI matrix (Windows, macOS, Ubuntu; Node 22.13.0 and 26.15.0), seeded property tests (100 runs per push, 1000 nightly), and LF line endings.

## 2. Performance

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U6-PERF-1 | The fixture checks (BR-CHK) and the scorer's unit and property tests take under 15 seconds together per CI job, at 100 property runs. | Vitest timing in CI; reported in the Code Generation summary | Q6 A |
| U6-PERF-2 | The Playwright fixture-page tests take under 2 minutes per CI job, including getting Chromium. | CI step timing | Q6 A |
| U6-PERF-3 | One scorer run on the complete demo inputs (three applicant copies, the tracking copy, two ranking copies and their submissions) takes under 10 seconds on a teammate's laptop, so it can be rerun live in the demo. | Scorer test on generated inputs of demo size; timed once by hand in Build and Test | Q6 A |
| U6-PERF-4 | The fixture server answers each request in under 100 ms on 127.0.0.1. | Fixture server test | Q6 A |

The budgets in U6-PERF-1 and U6-PERF-2 fail the build only on the Ubuntu job with Node 26, like U1-PERF-5; the other jobs report their times.

## 3. Reliability

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U6-REL-1 | The scorer opens every database copy read-only, through one function in `src/db.ts`, so SQLite itself refuses any write. A copy whose schema version differs from the one the build knows is reported as an unreadable input (criterion `incomplete`), never migrated. | Test: a write through the read-only handle fails; file bytes unchanged after a scorer run; a newer-version copy gives `incomplete` | Q2 A, BR-RPT-2, BR-RPT-4 |
| U6-REL-2 | Every complete scenario run is kept under its own number in `demo-results/`. The demo and the Build and Test summary show the latest complete run and, per criterion, in how many complete runs it was met (for example "SC1 met in 2 of 3 runs"). A complete run is never left out or deleted because its result was worse. A run is complete when all inputs of its scenario steps exist. | Scorer test on two generated runs; Build and Test summary | Q10 A |
| U6-REL-3 | When port 5940 is in use, the fixture server stops with a message naming the port and exits with a non-zero code; it never moves to another port. | Fixture server test with the port taken | Q4 A |
| U6-REL-4 | Generating the résumés and cover letters twice from the same `applicant.json` gives the same bytes on every operating system and Node version in the CI matrix: no dates, random IDs or other changing data in the file. | BR-CHK-7 test on all six CI jobs | Q7 A |

## 4. Security (Security Baseline, adapted for local test tools)

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U6-SEC-1 | The fixture server listens on 127.0.0.1 only; the port is a start option with 5940 as the default; tests use a free port chosen by the system. | Fixture server test checks the bound address | Q4 A, BR-SUB-1 |
| U6-SEC-2 | Every response carries `Content-Security-Policy: default-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'` (no inline scripts or styles), `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store`. | Fixture server test; Playwright test fails on any policy violation reported by the browser | Q8 A, BR-FORM-12, SECURITY-04 |
| U6-SEC-3 | The fixture server serves only files inside `fixtures/forms/`, accepts only `POST /submit` with at most 64 KB of schema-checked JSON, and logs method, path and status only. | Fixture server tests, including path traversal, oversized and invalid bodies | BR-SUB-2 to BR-SUB-7, SECURITY-03, SECURITY-05 |
| U6-SEC-4 | Nothing in `server/demo/` reaches the plugin bundle: no file under `demo/` appears among the bundle's inputs. | Dependency check on esbuild's metafile (`check:deps`) | Q1 A, design section 1 |
| U6-SEC-5 | Reports, logs and test output carry no profile, submitted or message values (BR-RPT-3); the report privacy property runs with every property test run. | Property test | BR-RPT-3, NFR-2.4 |
| U6-SEC-6 | Only synthetic data is committed; BR-DATA-2 to BR-DATA-5 are checked in CI. | Fixture checks | FR-9.5, BR-DATA-6 |

## 5. Compatibility

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U6-COMP-1 | The fixture pages work in current stable Chrome (what Claude in Chrome drives) and in the Chromium build of the pinned Playwright version. Other browsers are not tested or supported. | Playwright tests on Chromium; Chrome in the Build and Test scenario | Q9 A |
| U6-COMP-2 | The fixture server, the scorer and the résumé generator run with plain Node on Windows and macOS (NFR-4.1), through `npm run demo:serve`, `demo:save` (added in NFR Design), `demo:score` and `demo:resumes`, with no experimental Node flag and no TypeScript runner. | CI matrix runs their tests on Windows, macOS and Ubuntu with Node 22.13.0 and 26.15.0 | Q1 A |

## 6. Maintainability and Testability (NFR-5, Property-Based Testing Partial)

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U6-TEST-1 | Line coverage: at least 80% for each scorer file in `server/demo/`, at least 70% for the fixture server and the résumé generator. `controls.js` is covered by the Playwright tests and not measured. | Coverage thresholds in CI | Q5 A, NFR-5.2 |
| U6-TEST-2 | Every script-driven control has a Playwright test of its behavior (frontend-components.md section 2), including: a React-style input puts its own value back when its value is set without typing, and keeps a typed value; the combobox accepts only a listed option; the three-box date gives `YYYY-MM-DD` only when valid; Submit records what the page holds. | Playwright tests on all six CI jobs | Q3 A, BR-FORM-3, BR-FORM-4 |
| U6-TEST-3 | Every fixture check BR-CHK-1 to BR-CHK-8 runs in `npm test` on all six CI jobs and fails the build when it fails. | CI | Q17 B (Functional Design), Q6 A |
| U6-TEST-4 | The résumé text check: every profile value of the applicant appears in the generated résumé's text in its displayed form (a month `2027-05` as "May 2027"; street and ZIP code in the cover letter's sender block, BR-DOC-8), which is stored uncompressed in a standard font; no ISO date appears on a résumé (changed by change request 2, 2026-12-16). In U2, a teammate confirms once by hand that Claude reads every value of each résumé correctly, and records it in U2's Code Generation summary. | Vitest check on all six CI jobs; U2 manual check | Q7 A |
| U6-TEST-5 | Properties P15-P20 and the report privacy property use U1's seeded property runner and generators (PBT-07, PBT-08, PBT-09). | Property tests; nightly run | Functional Design section 6 |

## 7. Usability

| ID | Requirement | Verification | Source |
| --- | --- | --- | --- |
| U6-USE-1 | Every fixture control has an accessible name from a visible label, and each section has a heading, so Claude in Chrome's page reading and U1's section-aware label matching see what a student sees. | Playwright test reads the accessibility tree and checks every catalog field's name | frontend-components.md section 5 |
| U6-USE-2 | The scorer's Markdown report states every criterion's result, the numbers behind it, the run count of U6-REL-2, and the open manual checklist items, so a teammate can read the result in the demo without opening the JSON. | Report test | BR-RPT, Q10 A |

## 8. Requirements Traceability

| Project requirement | U6 NFRs |
| --- | --- |
| NFR-1 Performance | U6-PERF-1 to U6-PERF-4 (U6 tools only; the plugin's budgets stay U1's) |
| NFR-2 Security and privacy | U6-SEC-1 to U6-SEC-6 |
| NFR-3 Reliability | U6-REL-1 to U6-REL-4 |
| NFR-4 Compatibility | U6-COMP-1, U6-COMP-2 |
| NFR-5 Maintainability | U6-TEST-1 to U6-TEST-5 |
| NFR-6 Usability | U6-USE-1, U6-USE-2 |
| FR-9, SC1-SC7 | U6-REL-2 (honest reporting), U6-TEST-2 to U6-TEST-4 |

## 9. Extension Compliance Summary (U6 NFR Requirements)

### Security Baseline

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | N/A | No stored personal data; fixtures and demo results are synthetic, and `demo-results/` is ignored by git |
| SECURITY-02 | N/A | No network intermediaries |
| SECURITY-03 | Compliant | U6-SEC-3, U6-SEC-5: value-free logs and reports |
| SECURITY-04 | Compliant (adapted) | U6-SEC-2: content security policy and the other headers on a local test server |
| SECURITY-05 | Compliant | U6-SEC-3 size limit and schema checks; BR-CHK-1 fixture schemas |
| SECURITY-06 | N/A | No cloud resources |
| SECURITY-07 | Compliant | U6-SEC-1: 127.0.0.1 only; the plugin stays network-free (U6-SEC-4) |
| SECURITY-08 | N/A | Single local user, no accounts |
| SECURITY-09 | Compliant | Fixed error responses; U6-REL-3 names the port only |
| SECURITY-10 | Compliant | One dev dependency added (`@playwright/test`, already approved in `tech-env.md`), pinned exactly and covered by `npm audit` and the SBOM |
| SECURITY-11 | Compliant | Misuse fixtures from the Functional Design; U6-REL-1 makes the scorer unable to change its inputs |
| SECURITY-12 | N/A | No authentication |
| SECURITY-13 | Compliant | U6-REL-4 byte-identical generated files; pinned CI actions |
| SECURITY-14 | N/A | No alerting |
| SECURITY-15 | Compliant | U6-REL-1: unreadable inputs give `incomplete`, never a guess |

### Property-Based Testing (Partial)

| Rule | Status | Rationale |
| --- | --- | --- |
| PBT-02, PBT-03 | Compliant | U6-TEST-5: P15-P20 |
| PBT-07, PBT-08, PBT-09 | Compliant | U6-TEST-5: U1's generators, seeded runner and fast-check |
| PBT-01, 04, 05, 06, 10 | Advisory | Not blocking in Partial mode |
