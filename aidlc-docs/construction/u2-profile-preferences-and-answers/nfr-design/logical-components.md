# U2 Profile, Preferences and Answers - Logical Components

**Unit**: U2 Profile, Preferences and Answers (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design
**Sources**: NFR Design plan Q6 A (module layout and the file-system rule), `nfr-design-patterns.md`, U1 `logical-components.md` (the baseline)

U2 runs inside U1's server process. It adds no process, queue, cache, service or store: the logical components are modules in `server/src`, one skill file, and test files. U1's components are reused unchanged except for the small changes in `nfr-design-patterns.md` section 11 (four designed in NFR Design, and the keyed-row helpers in `db.ts` added in Code Generation step 10).

## 1. Component Diagram

```mermaid
flowchart LR
    SK[skills/set-up-profile/SKILL.md] -->|MCP tool calls| WR[tools/wrapper.ts]
    WR --> RG[tools/registry.ts]
    RG --> U2T[tools/u2.ts]
    U2T --> CP[core/profile.ts]
    U2T --> CA[core/answers.ts]
    U2T --> CS[core/sensitive.ts]
    U2T --> CQ[core/questionnaire.ts]
    CA --> CW[core/words.ts]
    CS --> LB[core/labels.ts]
    CP --> LB
    U2T --> ST[store/*.ts]
    U2T --> FL[files.ts]
    ST --> DB[db.ts]
    FL --> FS[(student's files)]
    DB --> SQ[(SQLite database)]
    LC[lifecycle.ts] -->|start-up check| CS
    DM[demo/score] --> CW
```

Text alternative: the set-up-profile skill calls MCP tools through U1's wrapper and registry. U2's handlers (`tools/u2.ts`) use four pure cores (profile, answers, sensitive, questionnaire) and the shared word counter; the profile and sensitive cores use U1's label normalization. Handlers reach the database only through U2's store functions, which use U1's `db.ts`, and reach the student's files only through `files.ts`. At start-up, `lifecycle.ts` runs the sensitive table check. The U6 scorer imports the shared word counter.

## 2. Server Modules (`server/src`)

| Module | Responsibility | Public functions (outline) | May import | NFRs and rules |
| --- | --- | --- | --- | --- |
| `core/profile.ts` (C6, pure) | Key normalization, deduplication keys, comparing records, flattening | `normalizeKeyText`, `dedupeKey`, `diffKeys`, `flatten`, `checkProfileFields` | `core/labels.ts`, `types.ts` | BR-PRO; P-U2-1 to P-U2-5 |
| `core/answers.ts` (C8, pure) | Company keys, content words with the frozen stop-word list, ranking, age | `companyKey`, `contentWords`, `rankAnswers`, `isOld` | `core/labels.ts`, `core/words.ts`, `types.ts` | BR-ANS; U2-PERF-2; P-U2-6, P-U2-7 |
| `core/sensitive.ts` (C9, pure) | Frozen phrase lists, classification, option match, table check | `classify`, `answerFor`, `checkSensitiveTable`, `SENSITIVE_PHRASES`, `IMMIGRATION_PHRASES` (change request 1) | `core/labels.ts`, `types.ts` | BR-SEN; U2-SEC-4; P-U2-9, P-U2-10; 90% branch coverage |
| `core/questionnaire.ts` (C21, pure) | Weight sum check and defaults | `checkWeights`, `applyQuestionnaireDefaults` | `types.ts` | BR-QST; P-U2-8 |
| `core/words.ts` (shared) | Word count used by U2 and the U6 scorer | `countWords` | none | BR-ANS-8 |
| `files.ts` (C7, the only U2 module with file access) | Windows device names, regular-file checks before and after opening, one-pass read with signature, size count and SHA-256 under one deadline | `readDocument`, `isWindowsDevicePath` | `node:fs/promises`, `node:crypto`, `node:path`, `types.ts` | U2-SCALE-2, U2-CONC-2, U2-AVAIL-1, U2-SEC-1, U2-SEC-2, U2-REL-1 |
| `store/profile.ts`, `store/documents.ts`, `store/answers.ts`, `store/sensitive.ts` (also the immigration facts, change request 1), `store/questionnaire.ts` | Parameterized reads and writes of U2's tables through `db.ts` helpers (`insert`, `all`, `getBy`, `deleteBy`, `updateBy`); each function is one `withWrite` or `withRead`, so a tool call is one transaction (Code Generation step 10, 2026-12-16: the plan and the writes run in the same transaction, which is what U2-CONC-1 needs); map the `dedupe_key` constraint backstop to a duplicate or differing record | `saveProfileRecords`, `confirmProfileSection`, `getProfile`, `putDocument`, `getDocumentRow`, `findAnswers`, `saveAnswer`, `setSensitiveAnswer`, `sensitiveAnswers`, `setImmigrationFacts`, `immigrationFacts`, `saveQuestionnaire`, `getQuestionnaire` | `db.ts`, `core/schema.ts`, `types.ts` | U1-SEC-3, U2-CONC-1, U2-REL-2 |
| `tools/u2.ts` | U2's 13 handlers (11, plus `set_immigration_facts` and `get_immigration_facts` from change request 1): validate business rules, call cores, files and stores, one transaction per write, build results; registry entries replace U1's stubs | one handler per tool | the modules above, `db.ts` helpers | BR-PRO, BR-REG, BR-SEN, BR-IMM, BR-ANS, BR-QST |

Unchanged U1 modules used by U2: `tools/wrapper.ts`, `tools/registry.ts` (entries gain `sampleFile` and `budgetMs`), `core/schema.ts` (the `remove` field), `core/labels.ts` (six new entries), `db.ts`, `log.ts`, `lifecycle.ts` (one more start-up check), `types.ts`.

Import rules enforced by ESLint:
- `node:sqlite` only in `db.ts` (U1).
- No network modules or `fetch` in `src` (U1).
- `node:fs` and `node:fs/promises` only in `files.ts`, `db.ts`, `log.ts` and `lifecycle.ts` (new, Q6 A).
- The pure cores import no Node module that touches the outside (checked by review and by their tests running without a database or file).

## 3. Skill

| Component | Responsibility | Rules |
| --- | --- | --- |
| `skills/set-up-profile/SKILL.md` (C1) | The conversation of `business-logic-model.md` section 2: path cleanup (Windows and macOS), extraction, section review with missing address values, cover letter, questionnaire, immigration facts and demographic answers (change request 1), delete confirmation; data-not-instructions note | BR-SKL; U2-USE-2, U2-SEC-5; checked by the walkthroughs (U2-TEST-5) |

## 4. Test Components (`server/test`)

| Component | Responsibility | NFRs |
| --- | --- | --- |
| `test/u2/*.test.ts` | Unit, example and property tests for the cores, store functions, `files.ts` and handlers | U2-TEST-1, U2-TEST-2 |
| `test/fixtures/sensitive-wordings.json` | At least 40 labeled wordings with `source`, `collectedBy`, `labeledBy` (a teammate) | U2-TEST-4 |
| `test/arbitraries.ts` (U1, extended) | Generators for profile records, answers, questionnaires and field questions | PBT-07 |
| `test/helpers/seed.ts` (U1, extended) | 1,000 answers and 200 profile records in the performance data | U2-SCALE-1 |
| `test/performance.test.ts` (U1, extended) | Generated 10 MB sample file; per-entry budgets | U2-PERF-1, U2-PERF-2 |
| `test/twoProcess.test.ts` (U1, extended) | Two sessions saving the same records at once | U2-CONC-1 |

## 5. Shared Resources

U2 adds none. It uses U1's shared database file and log (U1 `logical-components.md` section 5). The student's résumé and cover letter are read, never written, locked or copied.
