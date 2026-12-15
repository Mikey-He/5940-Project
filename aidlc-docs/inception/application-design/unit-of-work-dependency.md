# Unit of Work Dependencies

**Version 2** (after the change request): six units; U5 Tracking and Ranking added; fixtures and demo are U6. **Updated 2026-12-15** (U1 Functional Design, CQ2 and CQ8): units are built one at a time in dependency order, and the label table moves to U1.

## Dependency Matrix

Rows depend on columns ("X" = needs that unit's output).

| | U1 Foundation | U2 Profile, Prefs, Answers | U3 Fill | U4 Rules | U5 Track and Rank | U6 Fixtures and Demo |
|---|---|---|---|---|---|---|
| U1 Foundation | - | | | | | |
| U2 Profile, Prefs, Answers | X | - | | | | |
| U3 Fill | X | X | - | X | X | X |
| U4 Rules | X | | | - | | X |
| U5 Track and Rank | X | X | | | - | X |
| U6 Fixtures and Demo | X | | | | | - |

No cycles: U1 is the root; U2 and U6 depend only on U1; U4 needs U6's fixtures for replay; U5 needs U2's questionnaire and profile and U6's messages and postings; U3 depends on all of them and integrates the fill flow.

## What Each Dependency Provides

| Consumer | Provider | What is needed | Interface |
| --- | --- | --- | --- |
| U2-U6 | U1 | Shared types and Zod schemas, error codes, tool registration, repository, logger, build, CI skeleton | `types.ts`, `core/schema.ts`, `db.ts`, `log.ts` |
| U3, U4 | U1 | Rule schema, fingerprints, label normalization and synonym table | `core/schema.ts`, `core/fingerprint.ts`, `core/labels.ts` |
| U3 | U2 | Confirmed profile, sensitive guard, documents, answers | C6, C9, C7, C8 |
| U3 | U4 | Active rules, resolved steps, read-back notification | C11, C12 |
| U3 | U5 | `log_application` after a fill (Ranked to In progress) | C22 |
| U3, U4 | U6 | Fixture forms and synthetic applicants | `fixtures/forms/`, `fixtures/applicants/` |
| U5 | U2 | Questionnaire (weights, hard constraints, No response cutoff); confirmed profile for skills judgement | C21, C6 |
| U5 | U6 | Labeled messages; postings and questionnaires | `fixtures/messages/`, `fixtures/postings/` |
| U6 (scorer) | U1 | Run-log, tracker and ranking result formats | `types.ts` |

## Build Order

```mermaid
flowchart LR
    U1["Step 1: U1 Foundation and spike"] --> U6["Step 2: U6 Fixtures and Demo"]
    U6 --> U2["Step 3: U2 Profile, Prefs, Answers"]
    U2 --> U4["Step 4: U4 Rule Learning"]
    U4 --> U5["Step 5: U5 Tracking and Ranking"]
    U5 --> U3["Step 6: U3 Fill Planner and Skills"]
    U3 --> BT["Step 7: Build and Test"]
```

Text alternative:
```
Sequential (CQ2 A): Mikey He builds each unit, Eesha Kamran reviews it, then the next unit starts.
Step 1: U1 Foundation and Contracts (starts with the Chrome plus MCP spike)
Step 2: U6 Fixtures, Tests and Demo (U4 and U5 need its fixtures, messages and postings)
Step 3: U2 Profile, Preferences and Answers (U5 needs its questionnaire and profile)
Step 4: U4 Rule Learning (needs U6 fixtures for replay)
Step 5: U5 Tracking and Ranking (needs U2 and U6)
Step 6: U3 Fill Planner and Skills (integrates U2, U4, U5, U6)
Step 7: Build and Test across all units
Every unit is built after all the units it depends on, so the order has no forward dependency.
```

## Integration Approach (Q2)
- Contract first: U1 merges shared types and schemas before other units integrate; contract changes need review by every affected unit owner.
- Units integrate in-process through the C4 tool layer; there is no network boundary between units.
- With the sequential order every provider unit is merged before its consumers start, so no cross-unit test doubles are needed; unit tests may still use small fixed inputs (for example, a fixed `Questionnaire` in U5 scorer tests).

## Shared Resources
| Resource | Owner | Users |
| --- | --- | --- |
| SQLite schema and migrations | U1 | U2, U3, U4, U5 |
| `server/src/index.ts` tool registration | U1 | each unit adds its handlers |
| CI workflow | U1 (skeleton) | U4 adds the replay job |
| Fixtures, messages, postings | U6 | U3, U4, U5 |

## Risks
| Risk | Affected units | Mitigation |
| --- | --- | --- |
| Chrome plus MCP cannot run in one session | U3, U4 | Spike in U1 first; fill-sheet fallback (S3); U5 does not need the browser |
| Scope of three features | U3, U5 | Shared library removed; Gmail is a stretch goal; tracking and ranking (U5) are built before the fill integration (U3), so they are demoable even if U3 runs late |
| Contract changes late in Construction | All | Contract changes need review by all affected owners |
| Replay flakiness in CI | U4, U6 | Static fixtures served locally; deterministic `wait_for` steps |
| Ranking quality disputes | U5, U6 | Team agrees the top-3 orderings in U6 before tuning weights |
