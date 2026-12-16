// Test runner configuration (U1-TEST-1): 70% line coverage for src/ and for each U1 module.
// U6-TEST-1: demo/ is covered too; each scorer file needs 80% lines, the fixture server, run
// store, copy helper and PDF generator 70% lines, each file on its own (perFile).
// U2-TEST-1 and U2-TEST-2 (U2 NFR Design section 9): each U2 file needs 80% lines on its own, and
// core/sensitive.ts 90% branches, since a wrong branch there fills a sensitive answer wrongly.
// Stub handlers in src/tools/registry.ts are run by test/registry.test.ts, so nothing is excluded.
import { configDefaults, defineConfig } from "vitest/config";

// A property test runs PBT_RUNS cases, so its time grows with the run count. Vitest's 5-second
// limit holds at the default 100 runs; at the nightly 1,000 two properties (U1's P7, U6's P20) went
// past it while the whole suite shared the CPU, without any wrong result. The limit therefore grows
// in proportion (U4 Code Generation checkpoint 3, 2026-12-16). An invalid PBT_RUNS is reported by
// test/globalSetup.ts.
const pbtRuns = Number(process.env["PBT_RUNS"] ?? "100");
const TEST_TIMEOUT_MS =
  5000 * Math.max(1, Number.isFinite(pbtRuns) ? pbtRuns / 100 : 1);

const u1Modules = [
  "src/core/schema.ts",
  "src/core/fingerprint.ts",
  "src/core/labels.ts",
  "src/core/runOwner.ts",
  "src/db.ts",
  "src/log.ts",
  "src/lifecycle.ts",
  "src/tools/wrapper.ts",
  "src/tools/registry.ts",
];

export default defineConfig({
  test: {
    environment: "node",
    globalSetup: ["test/globalSetup.ts"],
    testTimeout: TEST_TIMEOUT_MS,
    // U1-PERF-1 timings run alone, after every other test file has finished, so parallel test
    // files do not share the CPU with them (U6 Code Generation step 16, 2026-12-16).
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          include: ["test/**/*.test.ts"],
          exclude: [...configDefaults.exclude, "test/performance.test.ts"],
          sequence: { groupOrder: 0 },
        },
      },
      {
        extends: true,
        test: {
          name: "performance",
          include: ["test/performance.test.ts"],
          sequence: { groupOrder: 1 },
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts", "demo/**/*.ts"],
      exclude: ["src/index.ts", "src/types.ts"],
      reporter: ["text", "json-summary"],
      thresholds: {
        lines: 70,
        ...Object.fromEntries(u1Modules.map((file) => [file, { lines: 70 }])),
        "demo/score/**/*.ts": { lines: 80, perFile: true },
        "demo/{score,report,checklist}.ts": { lines: 80, perFile: true },
        "demo/{serve,runs,save,pdf,resumes,key,checks,fixtures}.ts": {
          lines: 70,
          perFile: true,
        },
        "src/{files,tools/u2}.ts": { lines: 80, perFile: true },
        "src/store/*.ts": { lines: 80, perFile: true },
        "src/core/{profile,answers,questionnaire,words}.ts": {
          lines: 80,
          perFile: true,
        },
        "src/core/sensitive.ts": { lines: 80, branches: 90 },
        // U4-TEST-1 (U4 NFR Requirements Q5 A): 80% lines per U4 file, 90% branches for the
        // sanitizer, scan, valuesMatch and eligibility check (core/ruleSafety.ts).
        "src/{tools/u4,core/rules}.ts": { lines: 80, perFile: true },
        "src/core/ruleSafety.ts": { lines: 80, branches: 90 },
        // U5-TEST-1 (U5 NFR Requirements Q6 A): 80% lines per U5 file, 90% branches for the decision
        // parts: the message decision, undo and display status (core/tracker.ts), linkKey, the CSV
        // writer and the hard constraints, evidence and score (core/fit.ts). The export path check
        // in files.ts is held to 90% by its own tests (U5 code summary).
        "src/tools/u5.ts": { lines: 80 },
        "src/core/{linkKey,tracker,csv,fit}.ts": {
          lines: 80,
          branches: 90,
          perFile: true,
        },
        // U3-TEST-1 (U3 NFR Requirements Q7 A): 80% lines per U3 file, 90% branches for the
        // decision parts: the planning order, entry number and option matching (core/plan.ts), and
        // the outcome codes and alreadyFilled (core/review.ts). The run store is held by the
        // src/store glob above; tools/u3.ts is added with its handlers (Code Generation step 7).
        "src/core/usStates.ts": { lines: 80 },
        "src/core/{plan,review}.ts": {
          lines: 80,
          branches: 90,
          perFile: true,
        },
      },
    },
  },
});
