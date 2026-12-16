// Test runner configuration (U1-TEST-1): 70% line coverage for src/ and for each U1 module.
// U6-TEST-1: demo/ is covered too; each scorer file needs 80% lines, the fixture server, run
// store, copy helper and PDF generator 70% lines, each file on its own (perFile).
// Stub handlers in src/tools/registry.ts are run by test/registry.test.ts, so nothing is excluded.
import { configDefaults, defineConfig } from "vitest/config";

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
    // U1-PERF-1 timings run alone, after every other test file has finished, so parallel test
    // files do not share the CPU with them (U6 Code Generation step 16, 2026-12-16).
    projects: [
      {
        extends: true,
        test: {
          name: "unit",
          // Tests that create and copy SQLite files can take several seconds on the Windows
          // runners while other files run in parallel (CI run 49723668833); 20 s instead of
          // Vitest's 5 s default (U6 Code Generation step 19, 2026-12-16).
          testTimeout: 20_000,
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
      },
    },
  },
});
