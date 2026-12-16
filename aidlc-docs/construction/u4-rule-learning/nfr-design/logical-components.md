# U4 Rule Learning - Logical Components

**Unit**: U4 Rule Learning (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design
**Sources**: `nfr-design-patterns.md`, NFR Design plan Q1-Q5 (Mikey He, 2026-12-16), U1 and U2 `logical-components.md` (the baselines), `component-methods.md` C11, C12 and C17

U4 runs inside U1's server process. It adds no process, queue, cache, service or store. Its logical components are modules in `server/src`, one skill file, and test files. U1's and U2's components are reused, with the changes listed in `nfr-design-patterns.md` section 9.

## 1. Component Diagram

```mermaid
flowchart LR
    SK["skills/teach-a-fix/SKILL.md"] -->|MCP tool calls| WR["tools/wrapper.ts"]
    WR --> RG["tools/registry.ts"]
    RG --> U4T["tools/u4.ts"]
    U4T --> CR["core/rules.ts"]
    U4T --> CRS["core/ruleSafety.ts"]
    CRS --> CS["core/sensitive.ts"]
    CRS --> CR
    U4T --> FP["core/fingerprint.ts"]
    U4T --> SR["store/rules.ts"]
    U4T --> SP["store/profile.ts and store/answers.ts"]
    SR --> DB["db.ts"]
    SP --> DB
    DB --> SQ[("SQLite database")]
    RP["test/replay"] --> CR
    RP --> CRS
    RP --> FP
    RP --> SR
    RP --> PW["Playwright and fixture server"]
```

Text alternative:
- The teach-a-fix skill calls `propose_rule` and `list_rules` through U1's wrapper and registry.
- U4's handlers (`tools/u4.ts`) use:
  - the rule core (`core/rules.ts`: schema, references, `resolveSteps`, the time-limit constants);
  - the safety core (`core/ruleSafety.ts`: eligibility, sanitizer, scan, `valuesMatch`), which uses U2's sensitive classifier;
  - U1's fingerprint;
  - the rule store, plus U2's profile and answer stores for the scan terms.
- All stores reach SQLite only through `db.ts`.
- The replay (`test/replay`) imports the same cores, the fingerprint and the rule store, and drives Chromium on U6's fixture server.

## 2. Server Modules (`server/src`)

| Module | Responsibility | Public functions (outline) | May import | NFRs and rules |
| --- | --- | --- | --- | --- |
| `core/rules.ts` (C12, pure) | Rule and step schemas, the reference syntax, step shapes, resolving references for a profile and entry, the limit constants | `RuleSchema`, `RuleStepInputSchema`, `parseReference`, `resolveSteps`, `STEP_LIMIT_MS`, `RULE_LIMIT_MS`, `LIST_SETTLE_MS` | `core/labels.ts`, `types.ts`, `zod` | BR-RSH, BR-STV, BR-USE-2; U4-PERF-2; P-U4-1, P-U4-2 |
| `core/ruleSafety.ts` (C12, pure) | Eligibility, sanitizer, scan terms and scan, `valuesMatch` (shared with U3) | `checkEligible`, `sanitize`, `checkOptionLabels`, `termsFor` (also used by U6's SC3 scorer), `scanTerms`, `scanPersonalData`, `valuesMatch` | `core/rules.ts`, `core/sensitive.ts`, `types.ts` | BR-ELG, BR-SAN, BR-SCN; U4-SEC-1, U4-SEC-4; 90% branch coverage (U4-TEST-1); P-U4-3 to P-U4-7 |
| `store/rules.ts` (C11) | Parameterized reads and writes of `rules` through `db.ts` helpers (`insert`, and the rule helpers `enabledRule`, `disableRule`, `failRule`, `newestRules`); it assumes the caller's `withWrite` | `enabledFor`, `scanSources` (the confirmed profile for the sanitizer; every profile value and saved answer for the scan), `replaceRule` (BR-LIFE-1 and BR-LIFE-2: keeps an identical enabled rule, otherwise disables it and inserts the new one), `noteReadBack`, `listRules` | `db.ts`, `core/profile.ts`, `types.ts` | BR-LIFE; U4-CONC-1, U4-REL-2 |
| `tools/u4.ts` | The `propose_rule` and `list_rules` handlers: eligibility, one `withWrite` (read terms, sanitize, scan, replace), results and log counts | one handler per tool | the modules above, `store/profile.ts`, `store/answers.ts`, `core/fingerprint.ts`, `db.ts`, `log.ts` | U4-PERF-1, U4-REL-1, U4-SEC-2, U4-USE-1 |
| `db.ts` (U1) | Migration 3 | unchanged helpers | unchanged | U1-REL-2, U4-CONC-1 |

`ruleFor` (component-methods C11) is `store/rules.ts`'s `enabledFor`. U3's `plan_fill` calls it with `resolveSteps`, and U3's `record_fill_result` calls `noteReadBack` with `valuesMatch`.

Import rules, unchanged from U1 and U2 and enforced by ESLint: `node:sqlite` only in `db.ts`; no network modules or `fetch` in `src`; `node:fs` only in `files.ts`, `db.ts`, `log.ts` and `lifecycle.ts`. `core/rules.ts` and `core/ruleSafety.ts` import no Node module.

## 3. Skill

| Component | Responsibility | Rules |
| --- | --- | --- |
| `skills/teach-a-fix/SKILL.md` | The teaching conversation (`business-logic-model.md` section 4). It covers: <ul><li>the eligibility check</li><li>the student guiding while Claude acts</li><li>recording only Claude's own steps, with references and option labels</li><li>the time limits as page-waiting time: 5 seconds per step, 20 seconds per rule (`nfr-design-patterns.md` section 4.3)</li><li>the list fallback's second look (section 5)</li><li>the read-back, the plain-words summary and the save question</li><li>refusals, and disabled rules explained from `list_rules`</li><li>page text treated as data; filling but never submitting</li></ul> | BR-TCH-1 to BR-TCH-7; U4-SEC-5, U4-USE-1, U4-USE-2; checked by U4-TEST-5 |

## 4. Test Components (`server/test`)

| Component | Responsibility | NFRs |
| --- | --- | --- |
| `test/u4/*.test.ts` | Unit, example and property tests for the cores, the store and the handlers. This includes the all-or-nothing test with a temporary trigger (7.1) and the constants and skill-text test (4.1). | U4-TEST-1, U4-TEST-2, U4-REL-1 |
| `test/replay/readField.ts` (C17) | The field reading rules of `nfr-design-patterns.md` 6.1 in code (`readField`, `controlOf`) | U4-TEST-3; Code Generation plan Question 1 A |
| `test/replay/exampleRules.ts` | Reads `fixtures/rules.json` with its schema, and the applicants' profiles with every record confirmed | BR-RPL-1, BR-RPL-2 |
| `test/replay/executor.ts` (C17) | `executeRule` and `findList`: runs resolved steps with Playwright under the step and rule limits passed as parameters | U4-PERF-2, BR-RSH-6 |
| `test/replay/executor.spec.ts` | Fallback cases on `setContent` pages; time-limit cases with short limits | BR-RPL-7, U4-PERF-2 |
| `test/replay/replay.spec.ts` (C17) | Replays `fixtures/rules.json` for applicants `a`, `b` and `c` on every fixture form, plus `form-3-changed` with C11 on a temporary database; writes `test-results/replay-report.jsonl` | BR-RPL-1 to BR-RPL-6, U4-TEST-3, SC4 |
| `test/arbitraries.ts` (extended) | References, step values, steps, rules, proposals | PBT-07 |
| `test/helpers/seed.ts`, `test/performance.test.ts` (extended) | 200 rules; `propose_rule` and `list_rules` budgets | U4-PERF-1 |
| `test/twoProcess.test.ts` (extended) | Two servers proposing for one fingerprint | U4-CONC-1, U4-TEST-4 |

## 5. Shared Resources

U4 adds none. It uses U1's shared database file and log, and in tests U6's fixture pages and per-worker fixture server. `fixtures/rules.json` is read-only test data (U6 change request 7).
