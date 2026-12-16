// Page tests (U6 nfr-design-patterns.md section 5.2; U6-TEST-2, U6-USE-1, U6-SEC-2, U6-COMP-1) and
// the rule replay (U4 nfr-design-patterns.md section 6; U4-COMP-1, U4-TEST-3), as two projects
// with the same settings: Chromium only, no retries (a flaky test is a failure to fix), traces kept
// on failure. Each worker starts its own fixture server on a free port (test/pages/fixture.ts).
// `npm run test:pages` runs `pages`, `npm run test:replay` runs `replay` (U4 plan Question 2 A).
import { defineConfig, devices } from "@playwright/test";

export default defineConfig({
  testMatch: "*.spec.ts",
  retries: 0,
  forbidOnly: process.env["CI"] !== undefined,
  reporter:
    process.env["CI"] === undefined
      ? "list"
      : [["list"], ["html", { open: "never" }]],
  use: { trace: "retain-on-failure" },
  projects: [
    {
      name: "pages",
      testDir: "test/pages",
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "replay",
      testDir: "test/replay",
      use: { ...devices["Desktop Chrome"] },
    },
  ],
});
