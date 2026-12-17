# Integration Test Instructions

## Purpose
Check that the six units work together: the MCP server (U1) with the profile and answers (U2), the fill planner (U3), the rules (U4), tracking and ranking (U5), and the fixtures and scorer (U6). There are no external services: everything runs on one machine against temporary SQLite files and the local fixture pages.

## Test Scenarios

| # | Units | Test | What it checks |
| --- | --- | --- | --- |
| 1 | U1 with U2, U3, U4, U5 | `test/twoProcess.test.ts` (Vitest, unit project) | Two real server processes on one database file: run ownership, locking and each unit's concurrent writes (U1-TEST-5, U2-CONC-1, U3-CONC-1, U4-CONC-1, U5-TEST-4) |
| 2 | U3 with U1, U2, U4, U6 | `test/replay/fill.spec.ts` (Playwright, replay project) | The scripted fill without Claude: for applicants a, b and c on forms 1 to 3 and `form-3-changed`, fields are read, planned by `plan_fill`, filled, read back and recorded. Every planned value is checked against `fixtures/answer-key.json`, the rule on `form-3-changed` is disabled, and a second fill adds no entry (U3-TEST-3; SC1, SC2 and SC4 in CI). Nothing is submitted |
| 3 | U4 with U6 | `test/replay/replay.spec.ts`, `executor.spec.ts` | Taught rules replayed on the fixture pages for all three applicants (NFR-5.4, U4-COMP-1) |
| 4 | U6 pages | `test/pages/*.spec.ts` (Playwright, pages project) | The fixture forms' controls, React-style inputs, read-back, stop pages and the submit capture |
| 5 | U5 with U6 | `test/u5/fixtures.test.ts` | All 28 messages replayed in date order through the real tools and scored with the SC6 scorer; all 26 posting and questionnaire pairs scored with the SC7 scorer's matching (U5-TEST-5) |
| 6 | U6 scorer with U1 to U5 data | `test/demo/score.test.ts`, `scoreShell.test.ts`, `save.test.ts`, `checks.test.ts` | Saved database copies read read-only, every criterion's outcomes from a scenario built from the fixtures, the fixture checks |

## Setup Integration Test Environment

### 1. Start Required Services
No services to start. The Playwright tests start the fixture server themselves. Install Chromium once:
```bash
npx playwright install chromium      # Linux: npx playwright install --with-deps chromium
```

### 2. Configure Service Endpoints
Nothing to configure. The fixture server listens on `127.0.0.1` only.

## Run Integration Tests

### 1. Execute Integration Test Suite
From `plugins/job-application-assistant/server/`:
```bash
npm run test:coverage   # scenarios 1, 5 and 6 (inside the unit project)
npm run test:pages      # scenario 4: 44 tests
npm run test:replay     # scenarios 2 and 3: 27 tests
npx vitest run --project unit test/demo/checks.test.ts test/demo/score.test.ts test/demo/scoreShell.test.ts   # scenario 6 alone, as CI times it
```

### 2. Verify Service Interactions
- **Expected**: 44 page tests and 27 replay tests pass; the scorer step runs 100 tests. All of these passed on all six CI jobs on `main` after the U3 merge (run 49934208339).
- **Logs**: the console. After a failure, Playwright writes traces to `test-results/` and `playwright-report/`, and CI uploads them as an artifact.

### 3. Cleanup
Nothing to clean up: every test uses its own temporary folder and removes it.
