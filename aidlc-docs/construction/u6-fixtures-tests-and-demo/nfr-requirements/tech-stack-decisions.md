# U6 Fixtures, Tests and Demo - Tech Stack Decisions

**Unit**: U6 Fixtures, Tests and Demo (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements, 2026-12-15
**Sources**: NFR Requirements plan Q1-Q10 (Mikey He); `nfr-requirements.md`; `tech-env.md`; U1's `tech-stack-decisions.md` (the stack U6 inherits unchanged)
**Versions checked**: 2026-12-15, from the npm registry (`npm view`). Code Generation pins exactly these versions with `npm install --save-exact`; a change updates this document first (working agreement 2).

## 1. What U6 Adds

| Decision | Choice | Rationale | Rejected alternatives |
| --- | --- | --- | --- |
| Demo code location | `plugins/job-application-assistant/server/demo/` (TypeScript), sharing U1's `tsconfig.json`, ESLint, Prettier and Vitest setup | Functional Design Q1 B | `tools/score-demo.ts` at the root (no build or checks there) |
| Demo build | A second esbuild build in `server/scripts/build.mjs` (`npm run build:demo`): one ESM file per entry point (`serve.js`, `score.js`, `resumes.js`, and `save.js`, added in U6 NFR Design Q2 A) in `server/.build/demo/`, which git ignores; platform `node`, target `node22.13`, no minification, metafile to `server/.build/demo-meta.json` | Q1 A: esbuild is already pinned (0.28.2); runs on Node 22.13 without a flag | Node type stripping (experimental flag on 22.13; `.js` imports do not resolve to `.ts`); `tsx` (a new runner) |
| Demo commands | `npm run demo:serve`, `demo:save` (added in NFR Design), `demo:score`, `demo:resumes`: each runs `build:demo` and then plain `node .build/demo/<entry>.js` | Q1 A, U6-COMP-2 | - |
| Tests of demo code | Vitest imports the TypeScript in `server/demo/` directly, like U1's tests import `src/` | Q1 A | Testing the built files only (slower, no coverage mapping) |
| Read-only database access | New `openReadOnly(path)` in `server/src/db.ts`: `new DatabaseSync(path, { readOnly: true })`, no pragmas that write, no migrations, refuses a schema version other than the build's. It is not bundled unless the server imports it; the scorer is its only caller | Q2 A, U6-REL-1. The ESLint rule "only `src/db.ts` imports `node:sqlite`" stays unchanged | A lint exception for `demo/`; opening copies with `open` and `migrate` (writes WAL mode and migrations) |
| PDF generation | Plain TypeScript in `server/demo/`: PDF 1.4, one built-in Helvetica font, uncompressed content streams, fixed object order and no `CreationDate`, `ModDate` or document ID; `.gitattributes` marks `fixtures/applicants/**/*.pdf` as `binary` | Q7 A, U6-REL-4, U6-TEST-4. No new package | A PDF library (new dependency, changing metadata) |
| Fixture server | `node:http` in `server/demo/serve.ts`; port option with default 5940; host 127.0.0.1 | Q4 A, Q8 A. The ESLint ban on network modules covers `src/` only, so the plugin stays network-free | Any web framework (new dependency) |
| Lint and type-check scope | `demo/**/*.ts` joins the ESLint block that bans `node:sqlite` outside `src/db.ts` (today that block lists only `src/` and `test/`), so the scorer can reach SQLite only through `openReadOnly`; the network-module ban stays on `src/` only. `tsconfig.json` includes `demo/`, and Prettier checks it | Q2 A, U6-REL-1 | - |

## 2. New Dev Dependency

| Package | Version | Purpose | Notes |
| --- | --- | --- | --- |
| `@playwright/test` | 1.66.0 (checked 2026-12-15: latest; requires Node 20 or later; depends on `playwright` 1.66.0) | Fixture-page control tests in U6 (U6-TEST-2, U6-USE-1); U4 reuses it for the rule replay | Q3 A. Already approved in `tech-env.md` and planned in U1's tech stack for U4. U1's dependency check blocks Playwright only inside the plugin bundle, so a dev dependency passes; U6-SEC-4 keeps the bundle check. Browser: Chromium only (Q9 A) |

No runtime dependency is added. `RUNTIME_ALLOWLIST` stays `@modelcontextprotocol/sdk` and `zod`.

## 3. Test Settings

| Decision | Choice | Rationale |
| --- | --- | --- |
| Playwright config | `server/playwright.config.ts`: tests in `server/test/pages/`, project `chromium` only, `webServer` starts the fixture server from the built `demo:serve` entry on a free port passed through the port option, retries 0, traces kept on failure and uploaded as a CI artifact | Q3 A, Q4 A, Q9 A |
| Playwright command | `npm run test:pages` (`playwright test`) | Kept apart from `npm test` so Vitest stays fast and needs no browser |
| Coverage | `server/demo/**/*.ts` added to `coverage.include`; thresholds: each scorer file 80% lines, `serve.ts` and the PDF generator 70% lines (U6-TEST-1) | Q5 A |
| Fixture checks | Vitest tests in `server/test/fixtures/`, part of `npm test` (U6-TEST-3) | Functional Design Q17 B |
| Property tests | U1's `test/pbt.ts` runner and `test/arbitraries.ts`, extended with fixture, key and submission generators | PBT-07, PBT-08 |

## 4. Continuous Integration Changes

| Workflow and job | Change |
| --- | --- |
| `ci.yml` - `test` (6 jobs) | After the Vitest step: install Chromium for the pinned Playwright (`npx playwright install chromium`, with `--with-deps` on Ubuntu), then `npm run test:pages`; on failure, upload the Playwright traces as an artifact. **Built in Code Generation step 17 (2026-12-16)**: the download and the page tests run in one step that prints its time and fails above 120 s where `PERF_ENFORCE` is 1 (U6-PERF-2); a step before it runs the fixture checks and the scorer tests on their own (`test/demo/checks.test.ts`, `score.test.ts`, `scoreShell.test.ts`), prints the time and fails at 15 s or more where `PERF_ENFORCE` is 1 (U6-PERF-1); the traces upload names each job |
| `ci.yml` - `checks` | `check:deps` also fails if any file under `server/demo/` is an input of the plugin bundle (U6-SEC-4) |
| `nightly.yml` | No change: its property runs include U6's properties automatically |

Getting Chromium must stay inside U6-PERF-2 (2 minutes per job including the download). Whether a cache Action is needed is measured in Code Generation: if the plain download meets the budget, no cache Action is added; if one is added, it is pinned by full commit SHA like the others and recorded here first. Whether `--with-deps` works on the `ubuntu-26.04` image is also confirmed in Code Generation. **Measured in Code Generation step 17 (CI run 49722598181, 2026-12-16)**: the plain download and the page tests take 30-44 seconds per job, so no cache Action is added; `--with-deps` works on `ubuntu-26.04`.

## 5. Decisions Not Taken

| Option | Why not |
| --- | --- |
| `happy-dom` or `jsdom` for control tests | Not a real browser engine, so the React-style reset may not behave as in Chrome; `jsdom` is on U1's prohibited list |
| Testing in Firefox, Safari or Edge | The plugin works only in Chrome through Claude in Chrome (Q9 A) |
| Showing only the best scenario run | Hides real variation (Q10 A) |
