// Page tests (U6 nfr-design-patterns.md section 5.2; U6-TEST-2, U6-USE-1, U6-SEC-2, U6-COMP-1).
// Chromium only, no retries (a flaky page test is a failure to fix), traces kept on failure.
// Each worker starts its own fixture server on a free port (test/pages/fixture.ts).
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testDir: "test/pages",
  testMatch: "*.spec.ts",
  retries: 0,
  forbidOnly: process.env["CI"] !== undefined,
  reporter:
    process.env["CI"] === undefined
      ? "list"
      : [["list"], ["html", { open: "never" }]],
  use: { trace: "retain-on-failure" },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
});
