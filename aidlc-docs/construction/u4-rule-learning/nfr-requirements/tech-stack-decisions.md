# U4 Rule Learning - Tech Stack Decisions

**Unit**: U4 Rule Learning (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements
**Sources**: U1 and U2 `tech-stack-decisions.md` (the baselines), U6 `tech-stack-decisions.md` (`@playwright/test`), U4 NFR Requirements plan Q1-Q6 (Mikey He, 2026-12-16), U4 `nfr-requirements.md`

U4 uses U1's stack unchanged: Node.js 22.13.0 or later (CI on 22.13.0 and 26.15.0), TypeScript, ES modules, built-in `node:sqlite`, and `@modelcontextprotocol/sdk` and `zod` as the only runtime dependencies. The tooling is also U1's: esbuild, Vitest with v8 coverage, fast-check, ESLint and Prettier. U4 adds no package. The replay reuses `@playwright/test` 1.66.0 with Chromium, which U6 added as a dev dependency.

## 1. What U4 Uses

| Need | Choice | Rationale | Rejected alternatives |
| --- | --- | --- | --- |
| Rule schema, references, sanitizer, scan, `valuesMatch`, eligibility | Plain TypeScript in `server/src/core/` (C12) with Zod schemas, a fixed reference regular expression, and U2's `classify` | Pure and bundled, shared by the server and the tests (NFR-2.7) | A template engine for references (a new dependency, and it would evaluate text) |
| Rule storage and lookup | The `rules` table through U1's `db.ts` helpers; migration 3 adds `label`, `field_type` and a unique index on `control_fingerprint` over enabled rules | The database keeps one enabled rule per control even with two sessions (U4-CONC-1, Q2 A) | A check in code only (Q2 B) |
| Read-and-replace in `propose_rule` | One write transaction that takes the write lock before reading the enabled rule | The later of two proposals replaces the earlier instead of failing on the index (U4-CONC-1) | Reading before taking the write lock (the two sessions would race) |
| Month date reading in `valuesMatch` | Plain parsing of `YYYY-MM`, `MM/YYYY`, `M/YYYY` and English month names or three-letter abbreviations | Built in; only the formats the design names (U4 `domain-entities.md` section 7) | A date library (a new dependency) |
| Step executor for the replay | Test code in `server/test/replay/` that drives `@playwright/test` from the resolved steps: `control` is the field's own element, `list` is found as BR-RSH-6 says, `option` is matched with `valuesMatch` | Runs exactly what C12 resolves; not bundled into `dist/index.js`, so the plugin gains no browser dependency | A copy of the step logic separate from C12 |
| Step and rule time limits | Playwright's per-action timeout of 5 seconds, and a 20-second time limit around the whole rule | U4-PERF-2, Q3 A | No limit for the whole rule (Q3 B) |
| Test-only pages for the executor test | Playwright's `page.setContent`, with no file in `fixtures/` | The fallback cases that must fail stay out of the fixture forms, so SC1 is unaffected (BR-RPL-7) | A new fixture page |

## 2. Tests and CI

| Need | Choice | Notes |
| --- | --- | --- |
| Coverage thresholds | Vitest v8 per-file thresholds: 80% lines for U4's files, and 90% branches for the sanitizer, the scan, `valuesMatch` and the eligibility check | U4-TEST-1, Q5 A |
| Replay in CI | A Playwright project for the replay and the executor tests, run in the existing test step on all six jobs after the page tests, with no retries and traces kept on failure; also run in `nightly.yml` | U4-COMP-1, Q4 A; U1-COMP-4 changed |
| Performance data | U1's performance generator, extended with 200 rules beside U2's 1,000 answers and 200 profile records | U4-PERF-1, U4-SCALE-1 |
| Two-process test | U1's two-process harness with two real servers proposing rules for one fingerprint at once | U4-CONC-1, U4-TEST-4 |
| Property generators | `test/arbitraries.ts` extended with references, step values of each kind, steps of every allowed shape, rules and proposals | U4-TEST-2 |

## 3. Changes to Earlier Decisions

| Earlier decision | Change | Recorded in |
| --- | --- | --- |
| U1-COMP-4: the replay runs on Ubuntu only | It runs on all six test jobs and in the nightly run | U1 `nfr-requirements.md`; the U1 changes table in `aidlc-state.md` |
| U1 `tech-stack-decisions.md`: `@playwright/test` "planned" for rule replay tests | Already added by U6 (1.66.0); U4 reuses it unchanged | U6 `tech-stack-decisions.md` (already recorded) |
