# U1 Foundation and Contracts - Code Generation Plan

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - Code Generation (Part 1 Planning, then Part 2 Generation)
**Inputs**: `construction/u1-foundation-and-contracts/functional-design/` (approved 2026-12-15, with the run-ownership change request), `nfr-requirements/` and `nfr-design/` (approved 2026-12-15), `inception/application-design/unit-of-work.md`, `unit-of-work-story-map.md`, `unit-of-work-dependency.md`, `component-methods.md`, `requirements.md` version 2.2, `tech-env.md`
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

**This plan is the single source of truth for U1 Code Generation.** Steps run in the order below; each step is checked `[x]` in the same interaction in which it is finished. A design decision made while generating is written into the design documents before more code is written (working agreement 2), and every document change is checked for impact on `requirements.md` and `stories.md` (working agreement 1).

## Planning Checklist (Part 1)

- [x] P1. Analyze unit context: design artifacts, story map, dependencies and interfaces read; unit is ready (Functional Design, NFR Requirements and NFR Design approved 2026-12-15)
- [x] P2. Create this plan with numbered steps, exact paths, story traceability and questions
- [x] P3. Team answers the questions below; answers checked for gaps and contradictions (2026-12-15: Q1 A, Q2 A, Q3 A, Q4 A, Q5 A, Q6 A, Q7 B, Q8 A; five defaults kept; no contradictions)
- [x] P4. Plan updated with the answers (done 2026-12-15); team approves the whole plan and its step sequence (approved 2026-12-15)
- [x] P5. Approval logged in `audit.md`; `aidlc-state.md` updated (Part 1 complete)

## Unit Context

**Stories**: U1 is primary for no story. It supports 13 stories as a supporting unit: US-1.1 to US-1.5, US-2.1, US-3.1, US-4.1, US-5.1, US-7.1, US-8.1, US-9.4 (through the spike) and US-10.3 (`unit-of-work-story-map.md`). Because U1 owns no acceptance criteria, no story is checked `[x]` in this stage; each supported story is checked when its primary unit finishes.

**Dependencies**: none. U1 is the root of the build order (U1, U6, U2, U4, U5, U3, then Build and Test).

**Interfaces U1 provides** (`unit-of-work-dependency.md`):

| Consumer | Interface |
| --- | --- |
| U2-U6 | `src/types.ts`, `src/core/schema.ts` (shared types, Zod schemas, `Result`, `ErrorCode`, ID regexes), `src/db.ts` (repository, `withWrite`, `withRead`, migrations), `src/log.ts`, `src/tools/registry.ts` (stub entries each unit replaces), CI skeleton |
| U3, U4 | `src/core/labels.ts`, `src/core/fingerprint.ts`, the rule schema in `src/core/schema.ts` |
| U3 | `src/core/runOwner.ts` (`ownerStatus`), the `clearKeptOriginals()` hook in the registry dependencies |
| U4 | `.github/workflows/ci.yml` (U4 adds the replay job) |
| U6 | Run-log, tracker and ranking result types in `src/types.ts`; `test/arbitraries.ts` and `test/pbt.ts` |

**Entities owned**: migration 1 creates all 15 tables of `domain-entities.md` section 5 (`profile_records`, `documents`, `answers`, `sensitive_answers`, `questionnaire`, `rules`, `runs`, `run_pages`, `run_fields`, `jobs`, `rankings`, `applications`, `status_changes`, `pending_updates`, `processed_messages`) with the indexes of `nfr-design-patterns.md` 3.2. The kept-originals map (BR-MEM) is built by U3.

**Service boundaries**: U1 provides the tool layer, the repository, the logger and the pure core modules. The only real tool handler in U1 is `delete_my_data` (confirmation, `deleteAll`, `VACUUM`); the other 28 tools are registered with their final schemas and return `NOT_IMPLEMENTED` naming their unit (BR-ERR-4).

## Code Location

Greenfield, one npm package inside a Claude Code plugin (`aidlc-state.md`, `unit-of-work.md` file tree). Application code never goes in `aidlc-docs/`.

| What | Path |
| --- | --- |
| Plugin root | `plugins/job-application-assistant/` |
| Server package | `plugins/job-application-assistant/server/` (`src/`, `test/`, `scripts/`, `dist/index.js`) |
| Skills | `plugins/job-application-assistant/skills/<name>/SKILL.md` |
| Repository-level build files | `.gitattributes`, `.gitignore`, `.github/workflows/ci.yml`, `.github/workflows/nightly.yml` |
| Spike | `spikes/chrome-mcp/` (Question 1 A), committed |
| Code summaries (markdown only) | `aidlc-docs/construction/u1-foundation-and-contracts/code/` |
| Spike result | `aidlc-docs/construction/u1-foundation-and-contracts/spike-result.md` (BR-SPIKE-2) |

## Answers Applied (2026-12-15)

- **Spike** (Q1 A, Q2 A): `spikes/chrome-mcp/`, committed, built with the pinned SDK 1.32.2 and bundled by esbuild into one committed file; added to the `unit-of-work.md` file tree.
- **Testers** (Q3 A): Mikey He on Windows, Eesha Kamran on macOS, both following `spikes/chrome-mcp/README.md`.
- **Spike timing** (Q4 A): generation continues with step 3 after step 1; step 2 must be done before the completion message.
- **Git** (Q5 A): all U1 work, including plan and audit updates, on branch `u1-foundation-and-contracts`, created before step 1; one pull request opened at the completion message for Eesha's approval.
- **Reviews** (Q6 A): Eesha reviews at checkpoints 1-4; generation pauses at each.
- **Review plan change** (team, 2026-12-15, after checkpoint 3 was pushed): because Eesha Kamran (UTC+05:00) reviews after she wakes up, generation does not pause at checkpoint 3. It continues with steps 14-18 and the step 19 local verification, then stops at checkpoint 4, before the completion message and the pull request. Checkpoint 3 stays open until her review arrives; if she requests changes, steps 14-19 are adjusted to match.
- **Local checks** (Q7 B): at each checkpoint, `npm ci`, build, type check, lint, format check and the unit and property tests run locally on the installed Node 24.12.0; the minimum Node 22.13.0 and Node 26.15.0 are covered by CI on the pull request. `@types/node` 22 still makes the type check reject APIs newer than Node 22 (U1-COMP-2).
- **Skills** (Q8 A): final `name` and `description` front matter, body saying the skill is not built yet and naming its unit.

## Defaults Chosen in This Plan

The team kept all five defaults (2026-12-15). Each is written into the code summary.

1. `plugin.json`: `name` `job-application-assistant`, `version` `0.1.0`, a one-sentence description from `vision.md`, `author` `{ "name": "INFO 5940 Job Application Assistant team" }`. The MCP server name in `.mcp.json` is `job-apply`, as in `tech-env.md`.
2. Server `package.json`: `"private": true`, `"type": "module"`, `"engines": { "node": ">=22.13.0" }`, every version exact (`npm install --save-exact`) as listed in `tech-stack-decisions.md` section 2, and the scripts of `logical-components.md` section 4.
3. `.gitignore` adds `coverage/` and a temporary build-metafile path; `server/dist/index.js` stays committed.
4. A short "Development" section is added to the root `README.md`: Node version, `npm ci`, build, test and how to load the plugin with `claude --plugin-dir`.
5. Library behavior marked "(confirm in Code Generation)" in the NFR design is confirmed in step 4 before any code depends on it; anything that turns out different is changed in the design documents first.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
Where should the Chrome plus MCP spike (BR-SPIKE-1) live?

A) In the repository at `spikes/chrome-mcp/`: its own tiny plugin (`.claude-plugin/plugin.json`, `.mcp.json`, one `echo` tool), a local fixture page and a `README.md` with the exact test script and result checklist. It is committed and kept as the record of how the result was obtained, and the folder is added to the `unit-of-work.md` file tree.

B) Outside the repository (a temporary folder); only `spike-result.md` is committed

C) Inside the real plugin folder as a temporary `echo` tool that is removed after the spike

D) Other (please describe after [Answer]: tag below)

Recommendation: A - a committed spike lets anyone repeat the test on another machine (for example macOS later, or after a Claude Code update), and keeping it out of the real plugin means the 29-tool registry and `claude plugin validate` never see a temporary tool.

[Answer]: A. A committed spike can be repeated on another machine or after a Claude Code update, and it stays out of the real 29-tool plugin.

## Question 2
How should the spike's MCP server be built?

A) With the pinned `@modelcontextprotocol/sdk` 1.32.2 and the stdio transport, bundled by esbuild into one committed file, started by `.mcp.json` with `node` exactly as the real plugin will be. Testers need only Node, no `npm install`.

B) A hand-written stdio JSON-RPC server with no dependencies

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the spike should fail only for the reason it tests (Claude in Chrome and a plugin MCP server in one session), not because a hand-written protocol differs from the real SDK; it also proves the bundle-and-commit pattern on both operating systems before the real server depends on it.

[Answer]: A. Using the real SDK means the spike can only fail for the reason it tests.

## Question 3
Who runs the spike on which operating system? (BR-SPIKE-1 asks for Windows and macOS. The `claude` command is not installed on the driver's Windows machine yet; it is needed for `claude --plugin-dir <folder> --chrome`.)

A) Mikey He runs it on Windows and a teammate with a Mac runs it on macOS, both with the current Claude Code release and the Claude in Chrome extension, following the spike README; each records the versions, the yes or no answers and any limits, and Mikey writes `spike-result.md` from both reports

B) Windows only now; macOS is run in Build and Test and recorded then

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the two systems differ in exactly the places the spike tests (signals, extension messaging, paths), and running both now means U3 starts with a settled answer. Please name the macOS tester in your answer.

[Answer]: A. Mikey He runs the spike on Windows and Eesha Kamran runs it on macOS, both following the spike README. Claude Code is now installed on Mikey's machine.

## Question 4
What should Code Generation do while the spike result is pending?

A) Continue with step 3 onward right after the spike is built; the contracts do not depend on the result (BR-SPIKE-3). The result must be recorded (step 2) before the U1 completion message is presented.

B) Stop after step 1 until both spike runs are recorded

C) Other (please describe after [Answer]: tag below)

Recommendation: A - BR-SPIKE-3 says the contracts are the same either way (the fallback only changes U3's default mode), so waiting would delay U1 without changing any U1 file.

[Answer]: A. The contracts are the same either way, so waiting would not change any U1 file.

## Question 5
How should the U1 code reach `main`? (The unit definition of done requires a pull request approved by Eesha Kamran; so far design documents were committed straight to `main`.)

A) All U1 code goes on a branch `u1-foundation-and-contracts`; plan and audit updates go on the same branch; one pull request is opened when the completion message is presented, so CI runs on it and Eesha approves it before merge

B) Commit straight to `main` as for the design documents

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it is the only way to meet definition-of-done item 4, and it is also the first real run of the CI workflow U1 creates, on a pull request as later units will use it.

[Answer]: A. A branch and pull request is the only way to meet the rule that Eesha approves before merge, and it is the first real run of our CI.

## Question 6
When should Eesha Kamran review during generation?

A) At four checkpoints, where generation pauses for review: (1) after the spike and the project setup (steps 1-5), (2) after the contracts and core modules (steps 6-9), (3) after the repository, tool layer and lifecycle (steps 10-13), (4) at the completion message after build scripts, integration tests, CI and documentation (steps 14-19)

B) Only once, at the completion message

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the README says Eesha reviews every code generation step; four checkpoints keep each review to a few files of one kind, and a mistake in the contracts is caught before the repository and tools are built on top of it.

[Answer]: A. Eesha reviews at all four checkpoints; a contract mistake should be caught before the repository and tools are built on it.

## Question 7
Should builds and tests run during Code Generation? (The stage rules leave test execution to Build and Test, but the committed bundle must be built, and the driver's machine has Node 24.12.0, which is neither CI version.)

A) Yes: at each checkpoint run `npm ci`, the build, the type check, lint, format check and the unit and property tests locally, and fix failures before the checkpoint; the full 6-job matrix, the performance budgets and the nightly run stay in Build and Test. Node 22.13.0 is installed locally (for example with a Node version manager) so the minimum version is what is tested.

B) Yes, the same, but with the Node 24.12.0 already installed

C) No: generate only; nothing runs until Build and Test

D) Other (please describe after [Answer]: tag below)

Recommendation: A - generated code that has never been type-checked would push every mistake into Build and Test at once, and testing on 22.13.0 locally catches an API that the oldest supported Node lacks (U1-COMP-2) before CI does.

[Answer]: B. Run the local checks at each checkpoint, but with the Node 24.12.0 already installed. CI runs Node 22.13.0 and 26 on every pull request, so the minimum version is already checked there; a second local Node version adds setup risk without adding coverage.

## Question 8
What should the five skill folders contain in U1? (`claude plugin validate --strict` checks each `SKILL.md`.)

A) Each `SKILL.md` has its final `name` and `description` front matter (so the folder structure and validation are settled now) and a short body that tells Claude this skill is not built yet and names its unit, so Claude says so instead of improvising; each owning unit replaces the body

B) No skill folders in U1; each unit adds its own

C) Other (please describe after [Answer]: tag below)

Recommendation: A - `unit-of-work.md` puts the five folders in the U1 scaffold, strict validation runs on every pull request from U1 on, and a body that says "not built yet" matches how the 28 stub tools answer `NOT_IMPLEMENTED`.

[Answer]: A. Final names and descriptions settle the folder structure and validation now, and a "not built yet" body matches how the stub tools answer.

## Generation Steps (Part 2)

Paths below are relative to `plugins/job-application-assistant/` unless they start with `spikes/`, `.github/`, `.gitattributes`, `.gitignore`, `README.md` or `aidlc-docs/`. "Rules" names the business rules, NFRs and properties the step implements; tests cite the same IDs. Generation pauses at each checkpoint for Eesha Kamran's review (Q6 A); local checks run on Node 24.12.0 (Q7 B).

### Spike

- [x] **Step 1 - Build the Chrome plus MCP spike** (BR-SPIKE-1; Q1 A, Q2 A, Q5 A)
  - Paused 2026-12-15 because `zod` 3.25.76 has the high-severity advisory GHSA-mrhx-c7xc-m3w5; resumed after CQ1 (move to `zod` 4.6.7; design documents updated first).
  - Done 2026-12-15: plugin, `echo` tool, committed bundle (1.2 MB, LF), `page.html`, `serve.mjs` (loopback page server, spike only), README with run script and result form. `npm audit`: 0 vulnerabilities. Stdio smoke test passed (only JSON-RPC on standard output; `tools/list`, `echo` and an invalid call answered). Notes for step 4: the SDK's generated JSON Schema has no `additionalProperties: false`, and the SDK's own validation error text comes from the library; both confirm the design choice that the wrapper is the only validation gate.
  - First create branch `u1-foundation-and-contracts` from `main`.
  - Files: `spikes/chrome-mcp/.claude-plugin/plugin.json`, `spikes/chrome-mcp/.mcp.json`, `spikes/chrome-mcp/server/package.json` and `package-lock.json` (SDK 1.32.2, `zod` 4.6.7, `esbuild` 0.28.2, exact), `spikes/chrome-mcp/server/src/index.ts`, `spikes/chrome-mcp/server/build.mjs`, the committed bundle `spikes/chrome-mcp/server/dist/index.js`, `spikes/chrome-mcp/page.html`, `spikes/chrome-mcp/README.md`.
  - A hello-world plugin with one `echo` MCP tool, the same `.mcp.json` pattern as the real plugin, a local fixture page with a few labeled fields, and a `README.md` with the run script of `business-logic-model.md` section 9 and a result checklist (tools visible together, both used in one turn, permission prompts or limits, Claude Code and extension versions, operating system).
- [x] **Step 2 - Record the spike result** (BR-SPIKE-2, BR-SPIKE-3; Q3 A: Mikey He on Windows, Eesha Kamran on macOS; Q4 A: may finish any time before the completion message)
  - Write `aidlc-docs/construction/u1-foundation-and-contracts/spike-result.md` (works, works with limits with each limit listed, or fails; the fallback decision) and update `aidlc-state.md`. If the result is "fails", record that U3's fill skill starts in `fill_sheet` mode by default.
  - Progress: Windows run (Mikey He, 2026-12-15 20:09 UTC) recorded in `spike-result.md`: works with limits. macOS run (Eesha Kamran) pending at first; this step is checked only when both runs are recorded.
  - Done 2026-12-15: macOS run (Eesha Kamran, 2026-12-15 21:42 UTC, commit `b734287`) recorded as Run 2: works with limits (six prompts on first use in default mode; `read_page` gives no field values, so read-back needs JavaScript and its own prompt; a fresh Mac needed Node 22.13 or later and a PATH fix). Overall result: works with limits. Fallback decision (BR-SPIKE-3): not triggered; browser mode stays U3's default and `fill_sheet` stays the fallback. Notes for U2, U3 and U6 are in `spike-result.md`.

### Project Structure Setup

- [x] **Step 3 - Plugin and package scaffold** (U1-COMP-1 to U1-COMP-3, U1-MAINT-1 to U1-MAINT-4, U1-SEC-7)
  - `.claude-plugin/plugin.json`; `.mcp.json` (`node ${CLAUDE_PLUGIN_ROOT}/server/dist/index.js`, `JOBAPP_DB=${CLAUDE_PLUGIN_DATA}/jobapp.db`).
  - `server/package.json` and `server/package-lock.json` with the exact versions of `tech-stack-decisions.md` section 2 (runtime: `@modelcontextprotocol/sdk` 1.32.2, `zod` 4.6.7 only).
  - `server/tsconfig.json`, `server/eslint.config.mjs` (rules of `nfr-design-patterns.md` 5.4), `server/.prettierrc.json` (defaults), `server/vitest.config.ts` (per-module 70% line thresholds, stub handlers excluded).
  - Repository root: `.gitignore` additions. `.gitattributes` was created early, at plan approval (2026-12-15, team request): `* text=auto eol=lf` keeps every text file LF on every operating system (overriding a local `core.autocrlf=true`), and both committed bundles (`plugins/job-application-assistant/server/dist/index.js`, `spikes/chrome-mcp/server/dist/index.js`) are listed as `text eol=lf`. Step 3 only checks it.
  - Done 2026-12-15: `plugin.json`, `.mcp.json`, `server/package.json` and lock file (exact pins, `npm audit` 0 vulnerabilities), `tsconfig.json` (extra strictness recorded in `tech-stack-decisions.md` section 6), `eslint.config.mjs` (every ban verified to fire with temporary probe files), `.prettierrc.json`, `.prettierignore`, `vitest.config.ts`, `.gitignore` (`coverage/`, `.build/`).
- [x] **Step 4 - Confirm library behavior and update the design first** (working agreement 2; every "(confirm in Code Generation)" item)
  - Against the installed pinned versions, confirm and record: (a) whether SDK 1.32.2 lets the wrapper own validation through low-level `tools/list` and `tools/call` handlers, and whether Zod 4's `z.toJSONSchema` (or the SDK's converter) covers our schemas, including strict objects (decides whether `src/tools/jsonSchema.ts` exists); (b) the property that carries SQLite's busy error code on errors from `node:sqlite`; (c) `BEGIN IMMEDIATE` waiting for `busy_timeout` in WAL mode; (d) WAL side files taking the database file's mode on Unix; (e) `SIGHUP` on Windows console close and which triggers the Windows two-process test can use; (f) whether `claude plugin validate --strict` needs a login in CI (U1-MAINT-5 fallback); (g) the current 40-character SHAs of `actions/checkout`, `actions/setup-node`, `actions/upload-artifact` and the available fixed runner labels.
  - Write the findings into `nfr-design-patterns.md`, `logical-components.md` and `tech-stack-decisions.md` (and any other affected document) before step 6, with the requirements and stories impact check.
  - Done 2026-12-15: findings C1-C10 in `nfr-design-patterns.md` section 10. Low-level SDK handlers; busy error `errcode & 0xff === 5`; `BEGIN IMMEDIATE` waits for the timeout; WAL side-file mode and `SIGHUP` left to CI tests (not observable on Windows); plugin validation needs no login; `z.toJSONSchema` with draft-07 covers our schemas, so `src/tools/jsonSchema.ts` is not created; metafile at `server/.build/meta.json`; Zod 4 issue codes; Action SHAs and runners `ubuntu-26.04`, `windows-2025`, `macos-26`. Updated `nfr-design-patterns.md`, `logical-components.md`, `tech-stack-decisions.md`, `nfr-requirements.md` (U1-MAINT-5), `unit-of-work.md` (file tree). Impact check: no requirement or story changes.
- [x] **Step 5 - Skill folders** (per Question 8)
  - `skills/set-up-profile/` (U2), `skills/fill-application/` (U3), `skills/teach-a-fix/` (U4), `skills/track-applications/` (U5), `skills/rank-this-job/` (U5), each with `SKILL.md`: final `name` and `description` front matter and a body saying the skill is not built yet and naming its unit (Q8 A).
  - Done 2026-12-15: five `SKILL.md` files; `claude plugin validate --strict` passes and lists all five skills and the `job-apply` server.
  - Checkpoint 1: local checks and Eesha's review of steps 1-5. Local checks passed 2026-12-15 on Node 24.12.0: `npm ci`, type check, lint, format check, `npm audit --audit-level=high`, `claude plugin validate --strict`; no CRLF in new or changed files. Not yet runnable: build (script in step 13) and tests (first tests in step 6). Review changes (two skill stubs, state line 7) applied in 508f066; approved by Eesha Kamran 2026-12-15.

### Business Logic Generation and Unit Testing (pure core modules)

- [x] **Step 6 - Shared contracts** (BR-ID, BR-TIME, BR-VAL, BR-ERR; `domain-entities.md` sections 1-3; U1-SEC-2, U1-SCALE-2)
  - `server/src/types.ts`: `Result`, `ErrorCode`, fill types (`Field`, `PlannedAction`, `ReadBack`, `Rule`, `RunState`), profile, document and answer types, tracking types (`Status`, `Application`, `StatusProposal`), ranking types (`Questionnaire`, `PostingFacts`, `Judgement`, `FitResult`).
  - `server/src/core/schema.ts`: strict, bounded Zod schemas for every shared type and stored row, the input schemas of all 29 tools, ID prefixes and `idOf(kind)` regexes, `newId(kind)`, text rules (no control characters except line break and tab), ISO time and real-date checks.
  - Tests: `server/test/arbitraries.ts` (one generator per shared type with edge cases, section headings, shared labels; BR-PBT-1), `server/test/pbt.ts` (`PBT_SEED`, `PBT_RUNS`, seed printed, shrinking on; BR-PBT-3), `server/test/schema.test.ts` (P1, P3, P4, plus example cases).
  - Done 2026-12-15: the files above, plus `server/test/globalSetup.ts`. Vitest shows a worker's console output only for failing files, so the seed is chosen and printed once per run in the main process and handed to the test files with `provide`/`inject` (BR-PBT-3). Design first (working agreement 2): `domain-entities.md` gained 3.5 (the exact input of each of the 29 tools, including `record_fill_result` as one strict object whose phase decides which list is required) and 5.2 (column types and bounds of the 15 tables). `schema.ts` also has `toTimestamp` (BR-TIME-1). Every tool schema converts to a draft-7 JSON Schema object with `additionalProperties: false`.
- [x] **Step 7 - Labels and fingerprints** (BR-LBL-1 to BR-LBL-8, BR-FP-1 to BR-FP-9; `domain-entities.md` section 6)
  - `server/src/core/labels.ts`: `normalizeLabel`, `resolveSection`, `matchProfileKey`, `labelKey`, `checkTables`, with the section and synonym tables.
  - `server/src/core/fingerprint.ts`: `controlFingerprint`, `pageFingerprint` (canonical JSON, SHA-256, `cf_` and `pf_` prefixes, `http` and `https` only).
  - Tests: `server/test/labels.test.ts` (P5, P12, P13, the BR-LBL-4 example table, table integrity), `server/test/fingerprint.test.ts` (P6, P7, "School" versus "University", education versus experience "End date").
  - Done 2026-12-15: as listed; the tables are those of `domain-entities.md` 6.1 and 6.2, with "title" as the only "section needed" label (shared labels need a section by construction). `labels.ts` also exports `normalizeHeading` and `isTableLabel` for C10 (U3).
- [x] **Step 8 - Run ownership** (BR-RUN-9, BR-RUN-10; U1-CONC-2)
  - `server/src/core/runOwner.ts`: pure `ownerStatus(run, self, now, processExists)` returning `OWN`, `LIVE_OTHER`, `ENDED` or `INACTIVE` (`business-logic-model.md` 5.1).
  - Tests: `server/test/runOwner.test.ts` (the `ownerStatus` half of P14).
  - Done 2026-12-15: `ownerStatus` and `closeReasonFor` (`session_ended` for `ENDED`, `inactive` for `INACTIVE`, none otherwise); exactly 24 hours is still `LIVE_OTHER`.
- [x] **Step 9 - Logger** (BR-LOG-1 to BR-LOG-7; U1-SEC-5, U1-SCALE-3, U1-REL-4)
  - `server/src/log.ts`: `openLog`, `log`, `errorMeta`; allowlist sanitizer, one synchronous append per line with mode `0600`, rotation at 5 MB before each write, copy to standard error, never standard output.
  - Tests: `server/test/log.test.ts` (P10, rotation, failure falls back to standard error, error records without messages).
  - Done 2026-12-15: as listed, plus `closeLog` and `sanitize`. Design first (working agreement 2): `nfr-design-patterns.md` section 4 now fixes the value rules BR-LOG-2 leaves open (`ts`, `pageIndex`, `durationMs`, `migration`, `errorName`, `frames`). A frame is `function@file` with only a code file's base name (`node` and `unknown` otherwise), so an email address or a folder with the student's user name can never pass as a frame.
  - Checkpoint 2: local checks and review of steps 6-9. Local checks passed 2026-12-15 on Node 24.12.0: `npm ci`, type check, lint, format check, `npm audit --audit-level=high` (0 vulnerabilities), `npm run test:coverage` (203 tests passed, 1 skipped on Windows: the `0600` file-mode check runs on macOS and Ubuntu in CI; 99% line coverage of `src/`, every step 6-9 module above 70%), one extra run with `PBT_RUNS=1000`, `claude plugin validate --strict`; no CRLF in new or changed files. Not yet runnable: build (step 13). Approved by Eesha Kamran 2026-12-15 at commit `b734287`, after her own run on macOS 26.5.2 with Node 26.15.0 (204 passed, none skipped; the `0600` test ran). Her four non-blocking comments and the team's decisions:
    1. No "Full name" or "Name" label entry: table not changed in U1; open item for U2 (profile fields) and U6 (fixture labels), recorded in `domain-entities.md` 6.2.
    2. A reused PID keeps a crashed session's run open for up to 24 hours: accepted limitation, recorded in `business-logic-model.md` 5.1, BR-RUN-9 and `nfr-design-patterns.md` 1.4.
    3. An existing `jobapp.log` keeps wider permissions: fixed. Design first (BR-LOG-3, `nfr-design-patterns.md` sections 4 and 5.2, `logical-components.md`), then `openLog` tightens an existing `jobapp.log` and `jobapp.log.1` to `0600` on macOS and Linux, with tests in `log.test.ts`.
    4. `npm ci` on macOS did not run the install scripts of `esbuild`, `fsevents` and `@anthropic-ai/claude-code`: step 13 checks that `npm run build` works on macOS, and the CI macOS jobs (step 16) build the bundle and fail if it differs from the committed file.

### Repository Layer Generation and Unit Testing (including the database migration)

- [x] **Step 10 - Repository and migration 1** (C14; BR-DB-3 to BR-DB-6, BR-MIG-1 to BR-MIG-6, BR-DEL-1 to BR-DEL-5, BR-VAL-6; U1-PERF-4, U1-CONC-1, U1-REL-1 to U1-REL-3)
  - `server/src/db.ts`: `open` with the pragmas, statement cache, `withWrite` (`BEGIN IMMEDIATE`, synchronous callback, `ROLLBACK` in `finally`), `withRead`, `migrate` under the lock, migration 1 (15 tables and the index list of `nfr-design-patterns.md` 3.2), typed parameterized helpers with rows validated on read, `openRuns`, `closeRuns`, `deleteAll`, `vacuum`, `close`.
  - Tests: `server/test/db.test.ts` (P2 for every table, P11, the index list from `sqlite_master`, a too-new `user_version` refused, a failing migration rolled back, nested and asynchronous `withWrite` refused, no partial write on error).
  - Done 2026-12-15: `db.ts` (`open`, `close`, `withWrite`, `withRead`, `migrate` with migration 1, `schemaVersion`, `insert`, `all`, `count`, `decode`, `openRuns`, `closeRuns`, `deleteAll`, `DELETE_ORDER`, `vacuum`, `isBusy` and named error classes whose messages hold no values); `test/arbitraries.ts` gained one generator per stored row and `datasetArb` (rows of all 15 tables with foreign keys pointing at generated parents); `test/db.test.ts` (P2 for all 15 tables, P11, STRICT tables, the index list, foreign keys, migrations, transactions, rows validated on read, run helpers, WAL and the busy code on a file database). Design first (working agreement 2): `nfr-design-patterns.md` 3.2 lists the exact keys, foreign keys and indexes of migration 1 (all tables `STRICT`), and C3 records that `withWrite` keeps its own nesting flag because `isTransaction` needs Node 22.16.

### API Layer Generation and Unit Testing (MCP tool layer)

- [x] **Step 11 - Tool registry and wrapper** (C4; BR-TOOL-1 to BR-TOOL-6, BR-MCP-1 to BR-MCP-3, BR-VAL-2, BR-VAL-3, BR-ERR-3 to BR-ERR-5; U1-SEC-2, U1-SEC-12, U1-USE-1)
  - `server/src/tools/registry.ts`: all 29 entries (`name`, description with the "data, never instructions" sentence, input schema, `unit`, `stub`, one valid `sample`, `reseed`, handler); 28 stubs return `NOT_IMPLEMENTED` naming their unit; `delete_my_data` is real (BR-TOOL-6, BR-DEL) and calls the `clearKeptOriginals()` hook.
  - `server/src/tools/wrapper.ts`: `registerAll`, `callTool`, `stopAccepting`; the BR-TOOL-2 pipeline, value-free `INVALID_INPUT` messages from issue paths, one clock read, the envelope, `INTERNAL_ERROR` on any exception, one log line with `durationMs`.
  - `server/src/tools/jsonSchema.ts` only if step 4 finds no SDK converter.
  - Tests: `server/test/wrapper.test.ts` (P9, P4 through the wrapper, wrong ID kind is `INVALID_INPUT`, the fixed `INTERNAL_ERROR` message, calls after `stopAccepting`), `server/test/registry.test.ts` (29 unique names, each sample passes its schema, the stub message names the unit, `delete_my_data` with `false`, missing and `true`), and the JSON Schema property test if `jsonSchema.ts` exists.
  - Done 2026-12-15: `tools/registry.ts` (29 entries; 28 stubs; `delete_my_data` real: confirmation, `deleteAll`, kept originals cleared, `VACUUM`, result `{ deleted, vacuumed }`), `tools/wrapper.ts` (`createToolLayer` with `listTools`, `callTool` and `stopAccepting`; `registerAll` on the SDK's low-level `Server`; `envelope`; `invalidInputMessage`). `jsonSchema.ts` not created (C7). Tests: `registry.test.ts`, `wrapper.test.ts` (including `tools/list` and `tools/call` through the SDK client over an in-memory transport); `test/pbt.ts` gained `checkAsync`. Design first (working agreement 2): `nfr-design-patterns.md` 5.7 fixes the `INVALID_INPUT` message format, the description sentence, the `tool_call` log line, the unknown-tool answer, the handler shape and the `delete_my_data` result; `logical-components.md` notes that stub handlers are covered, not excluded.

### Server Lifecycle

- [x] **Step 12 - Startup, cleanup and shutdown** (BR-DB-1, BR-DB-2, BR-RUN-9, BR-RUN-12, BR-TOOL-4, BR-LBL-5; U1-PERF-2, U1-AVAIL-1, U1-CONC-2, U1-CONC-3, U1-SEC-6, U1-REL-5, U1-USE-2)
  - `server/src/lifecycle.ts`: `main` (startup steps 1-9 of `nfr-design-patterns.md` 1.5), `checkDbPath`, `prepareFiles` (owner-only permissions, tightening with a `warn` line), `startupCleanup`, `shutdown` (run-once guard, 3-second timer, own runs only), `processExists`, process error handlers.
  - `server/src/index.ts`: calls `main()` only.
  - Tests: `server/test/lifecycle.test.ts` (`checkDbPath` cases, `prepareFiles` on macOS and Linux, `startupCleanup` half of P14 with an in-memory database, shutdown runs once and closes only its own runs, busy cleanup logs and continues).
  - Done 2026-12-15: `lifecycle.ts` (`main` with injectable streams, clock and exit for tests; `checkDbPath`; `prepareFiles`; `processExists`; `startupCleanup`; `createShutdown`; fixed startup sentences), `index.ts` (calls `main()` only), `lifecycle.test.ts` (also `main` failing closed with one sentence, starting and shutting down when standard input ends, the WAL side-file mode on macOS and Linux, and the server name and version matching `plugin.json` and `.mcp.json`). Design first (working agreement 2): `nfr-design-patterns.md` 5.6 lists the startup sentences; 1.6 and finding C11 record that the SDK's stdio transport ignores the end of standard input, so `lifecycle.ts` listens for it.
- [x] **Step 13 - Build script and committed bundle** (U1-MAINT-4, U1-COMP-3)
  - `server/scripts/build.mjs`: the fixed esbuild options of `nfr-design-patterns.md` section 7, metafile to a temporary path.
  - Build `server/dist/index.js` and commit it with LF line endings.
  - macOS build check (checkpoint 2 comment 4): confirm that `npm run build` works on macOS after `npm ci`, where npm reported that the `esbuild` install script did not run, and that the CI macOS jobs (step 16) run the build and the bundle comparison.
  - Done 2026-12-15: `scripts/build.mjs` (the fixed options of section 7, `absWorkingDir` set to `server/`, metafile to `server/.build/meta.json`); `dist/index.js` built (1.1 MB, LF). Smoke test of the built file over standard input and output: `initialize` answered in about 0.2 s, only JSON-RPC on standard output, 29 tools listed, a stub answered `NOT_IMPLEMENTED (unit U2)`, `delete_my_data` deleted and vacuumed, and closing standard input logged `server_stopped` and exited with code 0. macOS build check (comment 4): a clean copy in another folder installed with `npm ci --ignore-scripts` builds a byte-identical bundle (same SHA-256), so the build does not depend on install scripts or the folder; the macOS run itself is asked of Eesha at checkpoint 3 and is covered by the CI macOS jobs (step 16, `nfr-design-patterns.md` section 7).
  - Checkpoint 3: local checks and review of steps 10-13. Review status: committed and pushed as `d25ea0e` on 2026-12-15; generation continued without pausing (review plan change above). Approved by Eesha Kamran on 2026-12-16 (macOS 26.5.2 on Apple silicon, Node.js 26.15.0; `npm ci` 0 vulnerabilities; build unchanged; `check:deps` passed; 377 tests passed, 0 skipped): "I approve checkpoint 3." Her full review is in `audit.md` ("U1 Code Generation - Eesha Kamran's Review of Checkpoints 3 and 4"). Local checks passed 2026-12-15 on Node 24.12.0: `npm ci`, type check, lint, format check, `npm audit --audit-level=high` (0 vulnerabilities), `npm run build` (bundle unchanged by a rebuild), `npm run test:coverage` (326 tests passed, 7 skipped on Windows: the file-mode tests run on macOS and Ubuntu; 92% line coverage of `src/`, every module above 70%, `lifecycle.ts` lowest at 73% on Windows), one run with `PBT_RUNS=1000` (passed after the property tests that build a database per run got a 120-second limit, `PROPERTY_TIMEOUT_MS` in `test/pbt.ts`; they had hit Vitest's 5-second default, not a counterexample), `claude plugin validate --strict`; no CRLF in new or changed files.

### Integration Tests, Supply Chain Checks and CI

- [x] **Step 14 - Child-process test harness and integration tests** (U1-TEST-5, U1-TEST-6, U1-REL-4, U1-PERF-1 to U1-PERF-3; `business-logic-model.md` 8.1 U1 part)
  - `server/test/helpers/spawnServer.ts`, `server/test/helpers/seed.ts` (U1-PERF-3 season in one transaction).
  - `server/test/stdout.test.ts` (every standard-output line is a protocol message; startup failures print one fixed sentence), `server/test/twoProcess.test.ts` (seeded runs and startup cleanup; 200 concurrent inserts per server; standard-input close, `SIGTERM`, `SIGHUP` where available; hard kill then restart), `server/test/performance.test.ts` (registry-driven, `PERF_ENFORCE=1` only on Ubuntu with Node 26.15.0; startup time).
  - Done 2026-12-15: `test/helpers/spawnServer.ts` (raw newline-delimited JSON-RPC, log lines from standard error, exit within a limit), `test/helpers/seed.ts` (U1-PERF-3 season from one generated row per table, about 0.3 s; open runs; run-and-pages groups), `stdout.test.ts`, `twoProcess.test.ts`, `performance.test.ts`. Design first (working agreement 2): `business-logic-model.md` 8.1 and `nfr-design-patterns.md` section 6 record that U1's concurrent writes are `delete_my_data` calls plus test-process inserts, and that a server closing its own runs is checked end to end only from U3. Windows run: 12 passed, the `SIGTERM` and `SIGHUP` tests skipped (they run on macOS and Ubuntu). Numbers on Windows: start 136 ms fresh and 120 ms on the season data (budget 2,000 ms); `delete_my_data` p95 132 ms (budget 200 ms); 400 of 400 concurrent deletes ok, 200 groups inserted, `integrity_check` ok; shutdown after standard input closed 13 ms.
- [x] **Step 15 - Dependency check script** (U1-SEC-7, U1-SEC-8, U1-SEC-10)
  - `server/scripts/check-deps.mjs`: exact versions; runtime allowlist; prohibited packages in the esbuild metafile; Actions pinned by SHA, no `-latest` runners, exact Node versions in workflow files.
  - Tests: `server/test/checkDeps.test.ts` with small fixed inputs for each failure case.
  - Done 2026-12-15: `scripts/check-deps.mjs` (pure checks `checkPackage`, `checkMetafile`, `checkWorkflow`, plus `main` that reads `package.json`, `package-lock.json`, `.build/meta.json` and `.github/workflows/*.yml`; also refuses `.node` native modules in the bundle and optional or bundled dependencies; the prohibited names follow `tech-env.md`: native database modules, browser automation, model SDKs, `axios`, `node-fetch`, scraping libraries), `scripts/check-deps.d.mts` (types for the test), `test/checkDeps.test.ts` (29 tests, including the real `package.json` and metafile). Before step 16 the script reported only that no workflow file exists.
- [x] **Step 16 - CI workflows** (U1-COMP-1, U1-SEC-9, U1-SEC-11, U1-MAINT-5, U1-TEST-3; `tech-stack-decisions.md` section 4)
  - `.github/workflows/ci.yml`: `test` (Node 22.13.0 and 26.15.0 on Windows, macOS and Ubuntu: `npm ci`, build, unit and property tests with the seed printed, two-process test, performance test, coverage thresholds) and `checks` (Ubuntu, Node 26.15.0: type check, ESLint, Prettier, bundle check with `git diff --exit-code`, `check-deps.mjs`, `npm audit --audit-level=high`, CycloneDX SBOM artifact, `claude plugin validate --strict` or the recorded fallback).
  - `.github/workflows/nightly.yml`: property tests with 1,000 runs and a new printed seed on all 6 jobs.
  - Actions pinned by the SHAs found in step 4.
  - Done 2026-12-15: `.github/workflows/ci.yml` (`test` on the 6 jobs: `npm ci`, build, bundle compared with `git diff --exit-code` on every job so macOS and Windows prove the build too (review comment 4), `npm run test:coverage` with all unit, property, two-process and performance tests, `PERF_ENFORCE=1` only on Ubuntu with Node 26.15.0; `checks` on Ubuntu with Node 26.15.0: type check, lint, format check, build and bundle check, `npm run check:deps`, `npm audit --audit-level=high`, CycloneDX SBOM uploaded as an artifact, `claude plugin validate --strict` with an empty configuration folder) and `.github/workflows/nightly.yml` (daily and on demand, all tests with `PBT_RUNS=1000` on the 6 jobs). Read-only `contents` permission, `fail-fast: false`. `check-deps.mjs` passes on both files. Not yet run on GitHub: the first run happens when the branch is pushed (checkpoint 4). Changed after checkpoint 4 (2026-12-15, Mikey He): the push trigger also covers the unit branches `u1-*` to `u6-*` (`tech-stack-decisions.md` section 4), because a push to a branch without a pull request had started no run.

### Documentation and Deployment Artifacts

- [x] **Step 17 - Code summary and documentation**
  - `aidlc-docs/construction/u1-foundation-and-contracts/code/code-summary.md`: files created, the decisions taken during generation (step 4 findings, the defaults above), business-rule and NFR to file and test traceability, the supported stories, and the Security Baseline and PBT compliance summary.
  - Root `README.md`: the "Development" section (default 4).
  - Requirements and stories impact check for every document changed in this stage.
  - Done 2026-12-15: `code/code-summary.md` (files, defaults, findings CQ1 and C1-C11, review-comment decisions, open items for later units, rule and NFR traceability, supported stories, test results, Security Baseline and PBT compliance); root `README.md` "Development" section (Node version, `npm ci`, build, tests, seed replay, dependency check, loading with `claude --plugin-dir`, plugin validation) and three new rows in "Repository contents". Impact check of every document changed in steps 14-17 (`business-logic-model.md` 8.1, `nfr-design-patterns.md` 6 and 7, the plan, `code-summary.md`, `README.md`): no change to `requirements.md` or `stories.md`. NFR-4.4 is still tested (the two-process test shows a shutdown leaves other sessions' runs open), and the US-7.2 criteria for two sessions belong to U3, which adds its part of the test.
- [x] **Step 18 - Deployment artifacts and local plugin check**
  - The deployable artifacts are the plugin folder with the committed bundle; no other packaging. Load the plugin with `claude --plugin-dir plugins/job-application-assistant`, confirm the 29 tools are listed, `delete_my_data` works on a temporary database and a stub answers `NOT_IMPLEMENTED`; run `claude plugin validate --strict` locally.
  - Finished 2026-12-15 by Mikey He in Claude Code: from the repository root `claude --plugin-dir plugins/job-application-assistant` (browser tools off), folder trusted; `/mcp` showed `job-apply` connected with 29 tools; asked to call a tool that is not built yet, Claude called `get_profile`, which answered `NOT_IMPLEMENTED` with "This tool is not built yet (unit U2)." Claude's own summary said 28 tools, but its list had 11 names under a U2 heading that said 10: a counting slip in Claude's answer, not a missing tool (`registry.ts` and `/mcp` both show 29). No files changed.
  - Checked before that, 2026-12-15: with the pinned CLI 2.1.347 and an empty temporary configuration folder, `claude --plugin-dir <absolute path> mcp list` finds the plugin and resolves its server to `node .../server/dist/index.js`, but does not start it until the folder is trusted ("Not checked (folder not trusted)"); accepting the trust prompt and listing the tools inside Claude needs an interactive, logged-in session, so it is left to Mikey He at checkpoint 4. Checked here instead: the exact resolved command run over standard input and output with `JOBAPP_DB` in a temporary plugin data folder answers `initialize`, lists 29 tools, a stub answers `NOT_IMPLEMENTED (unit U2)`, `delete_my_data` deletes and vacuums, and closing standard input exits with code 0; `claude plugin validate --strict` passes.
- [x] **Step 19 - Final local verification and completion**
  - Local checks on Node 24.12.0, coverage report, all plan steps checked, the spike result recorded (step 2), `aidlc-state.md` updated, the pull request from `u1-foundation-and-contracts` to `main` opened (Q5 A), and the standard completion message with its two options presented.
  - Checkpoint 4: review at the completion message. Approved by Eesha Kamran on 2026-12-16 together with the follow-up commits `0b64f8d` and `071099b` (all four commits reviewed together): "I approve checkpoint 4." Non-blocking comments: (1) `delete_my_data` p95 215 ms (max 498 ms) on her Mac, above the 200 ms budget, not enforced there; (2) one 5-second timeout of "names the server as plugin.json and .mcp.json do" on a slow, nearly full disk; (3) checkpoint summaries should list all their commits (working agreement 5); (4) the "Full name" label entry, tracked for U2 and U6; (5) reviews finished before anything is merged to `main` (met for U1; from U6 on, the rule change of 2026-12-16 under working agreement 4 applies). Comments 1 and 2 are carried into Build and Test.
  - Done 2026-12-16: U1 Code Generation approved by Mikey He ("I approve U1 Code Generation."); completion message presented; pull request from `u1-foundation-and-contracts` to `main` opened with this record, to be merged with a merge commit once its CI passes (the merge itself is recorded in `audit.md` on the U6 branch, after `main` is merged into it). Commits of checkpoint 4: `011eb3b`, `0b64f8d`, `071099b` and the review record commit.
  - Local verification done 2026-12-15 on Node 24.12.0 (the box stays open: under the review plan change the pull request and the completion message wait for checkpoint 4): `npm ci`, type check, lint, format check, `npm audit --audit-level=high` (0 vulnerabilities), `npm run build` (bundle unchanged, SHA-256 `6dd0cdd2...c069`), `npm run check:deps` (passed, 2 workflow files), `npm run test:coverage` (13 files; 367 tests passed, 9 skipped on Windows; 92% line coverage of `src/`, every U1 module above 70%), one run with `PBT_RUNS=1000` (seed 1299511630, all passed), `claude plugin validate --strict`; no CRLF in new or changed files. All plan steps are checked except this step (step 18 finished later the same day by Mikey He). Spike result recorded (step 2). Not yet run: the CI workflows on GitHub (first run when the branch is pushed). Checkpoint 3 review from Eesha Kamran not yet received. First CI run on GitHub (run 49685620343, after the unit-branch trigger, 2026-12-15): the `checks` job and both Windows jobs passed; the four macOS and Ubuntu jobs each failed one test, `log.test.ts` "writes to standard error when the file cannot be written". Cause: the checkpoint 2 change (review comment 3) tightened anything at a log path, so a folder used there was changed and logged `permissions_tightened`, giving a second standard-error line. Fixed design first (`nfr-design-patterns.md` section 4: only regular files are tightened), then `log.ts`, with a new macOS and Linux test; Windows skips both tests, so CI is the check. Bundle rebuilt.

## Story Traceability

| Supported story | What U1 provides | Step |
| --- | --- | --- |
| US-1.1, US-1.3, US-1.4 | Document and profile record schemas, `documents` and `profile_records` tables, `dedupe_key` unique column | 6, 10 |
| US-1.2 | Profile section schema and `confirmed` column | 6, 10 |
| US-1.5 | `Questionnaire` schema and `questionnaire` table | 6, 10 |
| US-2.1 | Fill types, label table, fingerprints, tool envelope | 6, 7, 11 |
| US-3.1 | Sensitive answer schema and table | 6, 10 |
| US-4.1 | Answer schema with scope and table | 6, 10 |
| US-5.1 | Rule schema, control fingerprints, `rules` table | 6, 7, 10 |
| US-7.1 | Run, page and field tables; run state types | 6, 10 |
| US-8.1 | `delete_my_data` with confirmation, `deleteAll` and `VACUUM` | 10, 11 |
| US-9.4 | Chrome plus MCP spike and its recorded result; `mode` in the `plan_fill` schema | 1, 2, 6 |
| US-10.3 | CI skeleton with build, tests, audit and validation | 15, 16 |

## Extension Rules Checked in This Stage

| Rule | Where it is met |
| --- | --- |
| SECURITY-01, 03, 05, 09, 15 | Steps 9-12 (file permissions, allowlisted log, validation gate, fixed messages, fail closed) |
| SECURITY-07 | Step 3 (lint bans network modules and `fetch`) |
| SECURITY-10 | Steps 3, 15, 16 (exact pins, lock file, allowlist, pinned Actions, audit, SBOM) |
| SECURITY-11, 13 | Steps 7, 8, 10-12 (isolated security-critical modules, stored JSON validated on read, no `eval`), step 13 (bundle checked against the committed file) |
| SECURITY-02, 04, 06, 08, 12, 14 | N/A, as justified in the U1 functional and NFR design |
| PBT-02 | Steps 6 and 10 (P1, P2) |
| PBT-03 | Steps 6-12 (P3-P14) |
| PBT-07, PBT-08 | Step 6 (`arbitraries.ts`, `pbt.ts`), step 16 (nightly run) |
| PBT-09 | Step 3 (fast-check with Vitest) |

The compliance summary is presented with the completion message; a non-compliant applicable rule blocks completion.
