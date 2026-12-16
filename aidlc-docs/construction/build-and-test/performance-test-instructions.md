# Performance Test Instructions

## Purpose
Check the response-time budgets of the MCP tools and the time limits of the test steps. The plugin serves one student on one laptop, so throughput, concurrent users and load or stress tests do not apply (no server, no network).

## Performance Requirements

| Id | Requirement | Budget |
| --- | --- | --- |
| U1-PERF-1 | Every tool's 95th percentile on the season data | 200 ms; `delete_my_data` 1 s (U1 change request, 2026-12-16); `register_document`, `get_document` and `export_tracker_csv` 1 s (their own budgets) |
| U1-PERF-2 | Server startup, fresh database and season data | 2 s |
| U1-PERF-3 | Seeding the test season (setup cost) | 10 s, always enforced |
| U6-PERF-1 | Fixture checks and scorer tests | under 15 s at 100 property runs |
| U6-PERF-2 | Chromium download and the page tests | under 120 s |
| U4 replay | Rule replay and executor tests | under 90 s |
| NFR-1.1 (U3-PERF-2) | A two-page fixture form, from "fill this application" to the review list, without the student's review time | under 5 minutes, measured by hand in the demo |

The budgets fail the build only on Ubuntu with Node 26.15.0 (`PERF_ENFORCE=1`, U1-PERF-5). Every other job prints its figures, and they are reported here too. Since U5, a tool that misses its budget on the enforced job is measured once more on a freshly seeded season. The test fails only if both measurements miss, and both are printed (U5 `nfr-design-patterns.md` 8).

## Setup Performance Test Environment

### 1. Prepare Test Environment
Close other heavy programs. The test seeds its own season of data in a temporary folder; nothing else is needed.

### 2. Configure Test Parameters
- `PERF_ENFORCE=1` makes the budgets fail the run, as on the enforced CI job. Without it the figures are only printed.
- Each tool is called 20 or 40 times on the season data, and the 95th percentile is taken (`test/performance.test.ts`). 42 cases in all, including the six U3 variants on a 200-field page.

## Run Performance Tests

### 1. Execute the Timing Tests
From `plugins/job-application-assistant/server/`:
```bash
npx vitest run --project performance              # figures printed as "[performance] ..."
PERF_ENFORCE=1 npx vitest run --project performance   # fail on a missed budget
```
The timed CI steps (U6-PERF-1, U6-PERF-2, U4 replay) are the commands in `.github/workflows/ci.yml`; they print `[performance] <step>: N s (budget M s)`.

### 2. Stress Tests
Not applicable: one student, one process at a time. Two-process access is covered by `test/twoProcess.test.ts` (integration instructions).

### 3. Analyze Performance Results
CI on `main` after the U3 merge (run 49934208339, `c5aee18`), 95th percentile:

| Measure | macOS Node 22 / 26 | Ubuntu Node 22 / 26 (26 enforced) | Windows Node 22 / 26 |
| --- | --- | --- | --- |
| Slowest tool other than `delete_my_data` | 36 / 42 ms (`update_status`) | 26 / 43 ms | 99 / 31 ms |
| `delete_my_data` (1 s) | 93 / 105 ms | 106 / 45 ms | 707 / 875 ms |
| Startup, fresh database (2 s) | 137 / 144 ms | 102 / 92 ms | 138 / 134 ms |
| Startup, season data (2 s) | 152 / 101 ms | 102 / 90 ms | 136 / 135 ms |
| Fixture checks and scorer tests (15 s) | 6 / 5 s | 2 / 2 s | 4 / 4 s |
| Chromium and page tests (120 s) | 40 / 37 s | 34 / 54 s | 37 / 41 s |
| Rule replay and executor tests (90 s) | 64 / 47 s | 28 / 25 s | 42 / 37 s |

The slowest such tool on Ubuntu was `register_document` on Node 22 (its own 1 s budget) and `save_answer` on Node 26. On Windows Node 22 it was `log_application`. No second measurement was printed on the enforced job.

U3's six fill variants on the 200-field page are in U3 `code/code-summary.md` section 3 (the largest is 77 ms, Windows Node 26, re-plan). The earlier `delete_my_data` and U5 Ubuntu figures are in the Build and Test summary, "Carried items".

- **Results location**: the CI job logs (`[performance]` lines) and the console locally.

## Performance Optimization
If a budget is missed on the enforced job:
1. Look at both printed measurements. A single slow measurement on a shared runner is covered by the measurement rule.
2. If both miss, profile the tool on the season data locally.
3. Do not change the product to make the test pass: `synchronous = FULL` and the 200 ms budget stay (Mikey He's U5 timebox, 2026-12-16). Fix the tool's work, then run the test again.
