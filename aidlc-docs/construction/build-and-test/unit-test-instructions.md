# Unit Test Execution

From `plugins/job-application-assistant/server/`, after the build instructions.

## Run Unit Tests

### 1. Execute All Unit Tests
```bash
npm run test:coverage   # Vitest projects "unit" then "performance", with coverage
```
Property tests (fast-check) run inside this command with 100 cases each. To run them as the nightly job does:
```bash
PBT_RUNS=1000 npm test                # a new random seed, printed at the start
PBT_RUNS=1000 PBT_SEED=<seed> npm test  # repeat a printed seed
```
On Windows PowerShell: `$env:PBT_RUNS = "1000"; npm test`.

### 2. Review Test Results
- **Expected**: 59 test files and 1,236 tests. On macOS and Linux all 1,236 pass. On Windows 1,222 pass and 14 are skipped: the skipped tests check POSIX file modes and log permissions (`lifecycle.test.ts`, `log.test.ts`, `demo/save.test.ts`) and cannot run there.
- **Last results**:
  - Local, Windows 11, checkpoint 6 of U3: 1,222 passed, 14 skipped. 1,000 property runs, seed 1247942111: 1,180 passed, 14 skipped.
  - CI on `main` after the U3 merge (run 49934208339, `c5aee18`): 1,236 passed on macOS and Ubuntu; 1,222 passed and 14 skipped on Windows.
- **Coverage**: CI requires 70% lines on `src/` (NFR-5.2) and each unit's own per-file thresholds (`vitest.config.ts`). Measured on `main` (run 49934208339): all files 96.67% statements, 90.39% branches, 97.6% lines (macOS and Ubuntu); 96.09%, 89.9% and 97.06% on Windows. U3 checkpoint 6 locally: `src/core` 99.8% statements, `core/plan.ts` 100%, `core/review.ts` 99.2%, `store/runs.ts` 95.6%, `tools/u3.ts` 100%.
- **Report location**: the console. Coverage is printed as a text table, and the summary goes to `coverage/coverage-summary.json`.

### 3. Fix Failing Tests
1. Read the failing test's name and message in the console.
2. For a property test, copy the printed seed and counterexample, and repeat it with `PBT_SEED`. A failing seed becomes a fixed regression test (U1-TEST-3).
3. Fix the code, not the test's expected value, unless the design changed first (working agreement 2).
4. Run `npm run test:coverage` again until everything passes.

## Known Environment Issue
On a slow, nearly full disk, a test can pass its 5-second Vitest limit for reasons unrelated to the code. Eesha Kamran's U1 review (comment 2, 2026-12-16) saw this once in "names the server as plugin.json and .mcp.json do", which only reads two small files. If a timeout fails on one machine and passes in CI, free disk space or move the project out of a cloud-synced folder, then run again. The property-test time limit grows with `PBT_RUNS` (`vitest.config.ts`).
