// Test runner configuration (U1-TEST-1): 70% line coverage for src/ and for each U1 module.
// Stub handlers in src/tools/registry.ts are run by test/registry.test.ts, so nothing is excluded.
import { defineConfig } from "vitest/config";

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
    include: ["test/**/*.test.ts"],
    environment: "node",
    globalSetup: ["test/globalSetup.ts"],
    coverage: {
      provider: "v8",
      include: ["src/**/*.ts"],
      exclude: ["src/index.ts", "src/types.ts"],
      reporter: ["text", "json-summary"],
      thresholds: {
        lines: 70,
        ...Object.fromEntries(u1Modules.map((file) => [file, { lines: 70 }])),
      },
    },
  },
});
