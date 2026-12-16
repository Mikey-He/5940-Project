# Build Instructions

All commands run from `plugins/job-application-assistant/server/` unless a step says otherwise. They are the commands CI runs (`.github/workflows/ci.yml`).

## Prerequisites
- **Build tool**: npm with esbuild 0.28.2 (`scripts/build.mjs`), TypeScript 5.9.3 for type checking.
- **Node.js**: 22.13.0 or later (`engines`); CI uses 22.13.0 and 26.15.0. `node:sqlite` is built in; no database server is needed.
- **Runtime dependencies**: `@modelcontextprotocol/sdk` 1.32.2 and `zod` 4.6.7 only (U1-SEC-10). Everything else is a dev dependency with an exact version in `package-lock.json` (U1-SEC-7).
- **Environment variables**: none for the build. Tests read `PBT_RUNS`, `PBT_SEED` and `PERF_ENFORCE` (see the test instructions).
- **System**: Windows, macOS or Linux. The page and replay tests need Chromium from Playwright (downloaded once).

## Build Steps

### 1. Install Dependencies
```bash
npm ci
```

### 2. Configure Environment
Nothing to configure. The plugin keeps its data in the folder Claude Code gives it; the build needs no secrets (NFR-2.5).

### 3. Build All Units
```bash
npm run build        # bundles the MCP server (all six units) into dist/index.js
npm run build:demo   # builds the demo programs (U6) into .build/demo/
```

### 4. Verify Build Success
```bash
git diff --exit-code -- dist/index.js   # the committed bundle must equal the new build (U1-MAINT-4)
npm run typecheck
npm run lint
npm run format:check
npm run check:deps
npm audit --audit-level=high
```
From the repository root, check the plugin itself:
```bash
claude plugin validate --strict plugins/job-application-assistant
```
- **Expected output**: every command exits 0; `git diff` prints nothing; the validator prints "Validation passed".
- **Build artifacts**: `dist/index.js` (committed; the plugin's `.mcp.json` runs it), `.build/demo/*.js` and `.build/demo-meta.json` (ignored by git).
- **Acceptable warnings**: none expected.

## Troubleshooting

### `git diff` shows a change in `dist/index.js`
- **Cause**: source changed without rebuilding, or a different esbuild version.
- **Solution**: run `npm ci` (exact versions), then `npm run build`, and commit `dist/index.js` with the source change.

### Install or dependency check fails
- **Cause**: an edited `package.json` with a range (`^`, `~`), a new runtime dependency, or a lock file out of step.
- **Solution**: use exact versions, keep runtime dependencies to the two above, run `npm install` once to update the lock file, then `npm ci` and `npm run check:deps`.

### Type check or lint fails
- **Cause**: a type error, or a restricted import (only `db.ts` may import `node:sqlite`; no `eval` or `new Function`; no network modules in server source).
- **Solution**: fix the reported file and line; the restrictions are security rules (U1-SEC-1, U1-SEC-3, U1-SEC-4), not style.
