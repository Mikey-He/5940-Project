// The Playwright worker fixture (U6 nfr-design-patterns.md section 5.2). It imports
// demo/serve.ts directly: Playwright's own TypeScript loader runs it, so no build is needed
// first (Code Generation step 14 settles the question left open in the plan). Every test fails
// on a console error, an uncaught page error or a content security policy violation
// (U6-SEC-2, BR-FORM-12), unless the test says the error is expected.
/// <reference lib="dom" />
import { mkdtempSync, readdirSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { test as base, expect } from "@playwright/test";
import { createRun } from "../../demo/runs.js";
import { startServer } from "../../demo/serve.js";
import {
  CapturedSubmissionSchema,
  type CapturedSubmission,
} from "../../demo/schemas.js";

export type Site = {
  url: string;
  /** The submission files written so far in this worker's run, oldest first. */
  submissions: () => CapturedSubmission[];
  clear: () => void;
};

export type Guard = {
  /** Lets console errors matching `pattern` pass (for a test that causes one on purpose). */
  allow: (pattern: RegExp) => void;
};

export const test = base.extend<{ guard: Guard }, { site: Site }>({
  site: [
    // eslint-disable-next-line no-empty-pattern -- Playwright needs the object pattern
    async ({}, use) => {
      const dir = mkdtempSync(join(tmpdir(), "jaa-pages-"));
      const run = createRun(join(dir, "demo-results"));
      const running = await startServer({ run, port: 0, log: () => {} });
      const folder = join(run.path, "submissions");
      await use({
        url: running.url,
        submissions: () =>
          readdirSync(folder)
            .sort()
            .map((file) =>
              CapturedSubmissionSchema.parse(
                JSON.parse(readFileSync(join(folder, file), "utf8")),
              ),
            ),
        clear: () => {
          for (const file of readdirSync(folder)) rmSync(join(folder, file));
        },
      });
      await running.close();
      rmSync(dir, { recursive: true, force: true });
    },
    { scope: "worker" },
  ],
  baseURL: async ({ site }, use) => {
    await use(site.url);
  },
  guard: [
    async ({ page, site }, use) => {
      site.clear();
      const problems: string[] = [];
      const allowed: RegExp[] = [];
      await page.addInitScript(() => {
        document.addEventListener("securitypolicyviolation", (e) =>
          console.error(
            `Content security policy violation: ${e.violatedDirective}`,
          ),
        );
      });
      page.on("console", (m) => {
        if (m.type() === "error") problems.push(m.text());
      });
      page.on("pageerror", (e) => problems.push(e.message));
      await use({ allow: (pattern) => allowed.push(pattern) });
      expect(
        problems.filter((p) => !allowed.some((a) => a.test(p))),
        "console errors, page errors and policy violations",
      ).toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };
