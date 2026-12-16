# U1 Foundation and Contracts - Tech Stack Decisions

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements
**Sources**: `tech-env.md` (fixed stack and prohibited list), NFR Requirements plan Q5-Q13 and CQ5-CQ6, `nfr-requirements.md`.
**Changed 2026-12-15 (U1 Code Generation CQ1)**: `zod` moved from 3.25.76 to 4.6.7 because every version below 4.6.6 has the high-severity advisory GHSA-mrhx-c7xc-m3w5 (memory exhaustion while validating oversized constrained collections, CVSS 7.5) and no Zod 3 release is fixed; keeping Zod 3 would fail the `npm audit --audit-level=high` gate (U1-SEC-9).
**Versions checked**: 2026-12-15, from the npm registry (`npm view`) and the Node.js release index (`nodejs.org/dist/index.json`). Code Generation pins exactly these versions with `npm install --save-exact`. If a version must change (for example a security advisory), this document is updated first (Construction working agreement 2).

## 1. Runtime

| Decision | Choice | Rationale | Rejected alternatives |
| --- | --- | --- | --- |
| Runtime | Node.js 22.13.0 or later, ES modules (`"type": "module"`, `"engines": { "node": ">=22.13.0" }`) | NFR-4.1. 22.13.0 is the first Node 22 release where `node:sqlite` works without a flag | Bun or Deno (not what Claude Code students have installed) |
| CI Node versions | 22.13.0 (the minimum) and 26.15.0 (the active LTS, latest patch on 2026-12-07) | Q5 D: test the oldest version we promise and the current active LTS | Node 24 (left active LTS on 2026-10-20); the newest Node 22 patch, 22.24.0 (it would not prove the minimum works) |
| Database | Built-in `node:sqlite` | NFR-4.2, no native module | `better-sqlite3` (prohibited: native binary) |
| MCP transport | stdio through `@modelcontextprotocol/sdk` | `tech-env.md`; no ports (NFR-2.1) | HTTP or SSE transports (would open a port) |

## 2. Libraries (exact versions)

### 2.1 Runtime dependencies (the only two allowed, Q11 A)

| Package | Version | Purpose | Notes |
| --- | --- | --- | --- |
| `@modelcontextprotocol/sdk` | 1.32.2 | MCP server and stdio transport | Accepts Zod `^3.25 \|\| ^4.0` (we use 4) and imports `zod/v4` internally. The package also lists HTTP-server dependencies (for example `express`, `hono`); `npm audit` checks them, but esbuild bundles only what the stdio server imports, and U1-SEC-10 checks the bundle |
| `zod` | 4.6.7 | Tool input and stored-record schemas; JSON Schema for `tools/list` through the built-in `z.toJSONSchema` (step 4 of the Code Generation plan confirms it covers our schemas) | Newest release; 4.6.6 is the first version without GHSA-mrhx-c7xc-m3w5. Zod 4 APIs only: strict objects with `z.strictObject`, string formats as top-level functions (for example `z.url()`), `z.ZodType` instead of `ZodTypeAny`, issue codes of Zod 4 in the `INVALID_INPUT` builder |

### 2.2 Dev dependencies

| Package | Version | Purpose | Notes |
| --- | --- | --- | --- |
| `typescript` | 5.9.3 | Type checking (`tsc --noEmit`, `strict`) | `tech-env.md` fixes TypeScript 5.x; `typescript-eslint` 8.76.0 supports TypeScript below 6.1 |
| `@types/node` | 22.20.8 | Node type definitions | Node 22 types so that an API newer than the minimum fails the type check (U1-COMP-2) |
| `esbuild` | 0.28.2 | Bundle `server/dist/index.js` | Exact version keeps the bundle byte-for-byte stable (U1-MAINT-4) |
| `vitest` | 5.1.2 | Test runner | Requires Node `^22.12.0 \|\| ^24.0.0 \|\| >=26.0.0`, which both CI versions meet |
| `vite` | 8.4.4 | Peer dependency of Vitest 5 | Vitest 5 does not install it, so it is pinned explicitly |
| `@vitest/coverage-v8` | 5.1.2 | Line coverage with per-file thresholds | Must equal the Vitest version |
| `fast-check` | 4.11.0 | Property-based tests (PBT-09) | Seeds and shrinking as required by BR-PBT-3 |
| `eslint` | 10.17.0 | Lint gate (U1-MAINT-2) | Requires Node `^22.13.0` or later |
| `@eslint/js` | 10.0.1 | ESLint recommended rules | Matches ESLint 10 |
| `typescript-eslint` | 8.76.0 | TypeScript lint rules | Supports ESLint 10 and TypeScript below 6.1 |
| `prettier` | 3.10.3 | Format check (U1-MAINT-3) | |
| `@anthropic-ai/claude-code` | 2.1.347 | `claude plugin validate --strict` in CI (U1-MAINT-5) | Ships per-platform binaries as optional dependencies; the lock file records all of them |
| `@playwright/test` | 1.66.0 (planned) | Rule replay tests | Added by U6 (changed 2026-12-15, U6 NFR Requirements Q3 A, Mikey He: the fixture-page tests need it first; U4 reuses it), not U1; version 1.66.0 confirmed in U6's `tech-stack-decisions.md`. Originally: added by U4, not U1; the version is checked again in U4's NFR Requirements |

No other package is added without updating this document. Any new runtime dependency needs Eesha Kamran's review as a contract change (U1-SEC-10).

## 3. Build

| Decision | Choice | Rationale |
| --- | --- | --- |
| Bundle | One ESM file `server/dist/index.js`, platform `node`, target `node22.13`, no minification, no source maps, no timestamp banners, license comments of bundled packages collected at the end of the file (`legalComments: "eof"`, NFR Design Q11 A), built with a fixed set of options from one script | Teammates install without `npm install` (`tech-env.md`); deterministic output for the CI bundle check (Q8 A) |
| Line endings | `.gitattributes` marks `server/dist/index.js` as `text eol=lf` | A Windows checkout must not differ from the CI build |
| Bundle check | CI builds with the pinned esbuild on Ubuntu with Node 26.15.0 and fails if `git diff --exit-code` shows a change in `server/dist/index.js` | Q8 A |
| Exact option values | `nfr-design/nfr-design-patterns.md` section 7 | NFR Design Q11 A |
| Build and check scripts | `server/scripts/build.mjs` and `server/scripts/check-deps.mjs`, plain JavaScript ES modules with Node built-ins only (plus the pinned `esbuild` API) | NFR Design Q14 A: they run on Node 22.13.0 without a flag or a new dependency |

## 4. Continuous Integration (GitHub Actions)

| Workflow and job | Runs on | Steps |
| --- | --- | --- |
| `ci.yml` - `test` (every pull request, every push to `main`, and every push to a unit branch `u1-*` to `u6-*`) | 6 jobs: Node 22.13.0 and 26.15.0, each on Windows, macOS and Ubuntu | `npm ci`; build; unit and property tests (100 cases, seed printed); two-process test; performance test (budgets enforced only on Ubuntu with Node 26.15.0, CQ5 A); coverage thresholds (U1-TEST-1) |
| `ci.yml` - `checks` (same triggers as `test`) | Ubuntu, Node 26.15.0 | `tsc --noEmit`; ESLint; Prettier check; bundle check; dependency check script (exact versions, runtime allowlist, prohibited packages in the bundle, pinned Actions and runner labels); `npm audit --audit-level=high`; `npm sbom --sbom-format cyclonedx` uploaded as an artifact; `claude plugin validate --strict` |
| `nightly.yml` (schedule, once a day) | Same 6 jobs | Property tests with 1,000 cases and a random seed printed in the log (Q13 A, CQ6 A) |

Pinning rules (Q6 A):
- Every Action, for example `actions/checkout`, `actions/setup-node`, `actions/upload-artifact`, is referenced by a full 40-character commit SHA with the version in a comment. The SHAs are looked up and recorded in Code Generation.
- Runner labels name a fixed image version: `ubuntu-26.04`, `windows-2025` and `macos-26` (confirmed in Code Generation step 4, 2026-12-15; `nfr-design-patterns.md` section 10 C10). `-latest` is never used.
- Action SHAs recorded in step 4: `actions/checkout` v7.0.1 `3d3c42e5aac5ba805825da76410c181273ba90b1`, `actions/setup-node` v7.2.0 `8fccf151e3ba8038c300f83b40c8fd1e94f9c5ce`, `actions/upload-artifact` v7.0.2 `cf430e030ddbb5b0abf93d22962f4752f3646cd9`.
- `actions/setup-node` gets the exact Node versions above, never `22.x` or `lts/*`.
- The repository is public, so the macOS and Windows jobs cost no Actions minutes (CQ6 A).
- Unit branches (changed 2026-12-15, Mikey He, after U1 checkpoint 4): `ci.yml` also runs on pushes to `u1-*` to `u6-*`, so a unit's results exist on GitHub for the reviewer before its pull request is opened. Once the pull request exists, a push runs CI twice (once for the push, once for the pull request); both runs must pass.

## 5. Test Tools and Settings

| Decision | Choice | Rationale |
| --- | --- | --- |
| Unit and integration tests | Vitest 5.1.2 | `tech-env.md` |
| Property tests | fast-check 4.11.0; 100 runs per property on pull requests, 1,000 nightly; seed from `PBT_SEED` or random, always printed | Q13 A, PBT-08 |
| Coverage | `@vitest/coverage-v8`, line thresholds per U1 module and for `server/src` (70%), stub handlers excluded | Q14 A |
| Two-process test | Vitest test that starts the built server as child processes over stdio on a temporary database file | Q4 D |
| Performance test | Vitest test with generated U1-PERF-3 data; p95 per non-stub tool from `durationMs`, tools taken from `tools/registry.ts` with their sample inputs, data reseeded where flagged (`delete_my_data`); startup time to the `initialize` answer; `PERF_ENFORCE=1` only on the Ubuntu and Node 26.15.0 job | Q1 A, Q2 A, Q3 A, CQ5 A; NFR Design Q7 C, CQ3 A, CQ4 A |

## 6. Code Quality Configuration

| Gate | Configuration |
| --- | --- |
| TypeScript | `strict: true`, `noEmit` for the check, `module` and `moduleResolution` `NodeNext`; added in Code Generation step 3 (2026-12-15): `target` and `lib` `ES2023` (what Node 22 supports), `types: ["node"]`, `noUncheckedIndexedAccess` (an array or map lookup may be `undefined`, which matters for label tables and run pages), `noImplicitOverride`, `isolatedModules` and `verbatimModuleSyntax` (each file compiles alone, as esbuild needs), `skipLibCheck` |
| ESLint | `@eslint/js` recommended, `typescript-eslint` recommended, `no-eval`, `no-implied-eval`, `no-new-func`; `no-restricted-imports` for `node:sqlite` in every file except `db.ts`; `no-restricted-imports` for `node:http`, `node:https`, `node:net`, `node:tls`, `node:dgram`, `node:http2` and `no-restricted-globals` for `fetch` in `server/src` |
| Prettier | Default settings, checked with `prettier --check` |

## 7. Decisions Not Taken

| Option | Why not |
| --- | --- |
| TypeScript 7.0.2 (newest release) | `tech-env.md` fixes TypeScript 5.x, and `typescript-eslint` 8.76.0 supports only TypeScript below 6.1 |
| Zod 3.25.76 (newest 3.x) | Affected by the high-severity advisory GHSA-mrhx-c7xc-m3w5 with no fixed 3.x release; an audit exception would weaken the gate on its first run (CQ1, 2026-12-15). Originally chosen only because `tech-env.md` named Zod 3 |
| `@types/node` 26 | It would let code use APIs that Node 22.13.0 lacks |
| Jest or Mocha | `tech-env.md` fixes Vitest |
| Caret or tilde ranges | SECURITY-10 and Q6 A require exact versions |
| Committing the SBOM | Q12 A: kept as a CI artifact |
| Dependabot or Renovate automatic updates | Not requested; versions change only by a reviewed pull request that updates this document |
