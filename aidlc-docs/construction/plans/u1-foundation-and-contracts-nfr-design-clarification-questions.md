# U1 Foundation and Contracts - NFR Design Clarification Questions

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Design, plan step 2
**Source**: answers to `u1-foundation-and-contracts-nfr-design-plan.md` (recorded 2026-12-15)

I checked all 14 answers. Questions 1-6 and 8-14 are clear and consistent with each other and with the approved documents. Two checks I made that need no question:
- Q10 A (absolute path ending in `.db`) matches the value `tech-env.md` already puts in `.mcp.json`: `${CLAUDE_PLUGIN_DATA}/jobapp.db`.
- Q5 B (`SIGHUP`) and Q13 A (synchronous log appends) fit inside the 3-second shutdown bound (U1-CONC-3), and the run-once guard covers a terminal close that also closes standard input.

Question 7 needs clarification on four points, listed below.

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Ambiguity 1: Q7 answer letter
Question 7 has options A, B and C (Other). The answer is written as "D" with a description, so it matches no option.

### Clarification Question 1
How should the Q7 answer be recorded?

A) As C (Other) with the team's description unchanged, plus a note that it was first written as "D"

B) As A (the description is a change to A)

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the description changes which tools are timed, which A does not cover; this is the same fix the team chose in NFR Requirements CQ1.

[Answer]: A. Our letter was wrong again; record Q7 as C with our description unchanged.

## Contradiction 1: Q7 against the approved U1-PERF-1, and how to change approved documents
The Q7 answer leaves stubs out of the performance test. The approved U1-PERF-1 says the budget "covers every registered tool, including `NOT_IMPLEMENTED` stubs", and U1-TEST-6 measures it on every job. Q7 therefore changes an approved NFR requirement. Five other answers also reword approved documents, as the plan said: Q5 B (`SIGHUP` in BR-RUN-12), Q6 A (BR-DB-4), Q10 A (BR-DB-1), Q11 A (`tech-stack-decisions.md` section 3) and Q12 A (U1-TEST-1 coverage list, `unit-of-work.md` file tree).

### Clarification Question 2
How should these changes to approved documents be handled?

A) Make them all in this stage at plan step 5 (U1-PERF-1, U1-TEST-6 and a new Build and Test criterion for Q7, plus the five rewordings), log each one in `audit.md`, and list every changed rule in the NFR Design completion message so Eesha approves them together with the NFR design

B) Reopen NFR Requirements as a change request for U1-PERF-1 and U1-TEST-6 with its own approval first (as with BR-RUN-9 in NFR Requirements CQ7); the other five rewordings stay in step 5

C) Reopen both Functional Design and NFR Requirements for their changes, each with its own approval, before step 3

D) Other (please describe after [Answer]: tag below)

Recommendation: A - unlike the BR-RUN-9 change, these are small rewordings that follow directly from options the team chose with the affected rule named in the plan; one review of a complete change list keeps the trail clear without three separate approval rounds.

[Answer]: A. These are small rewordings we already named when we answered, unlike BR-RUN-9, which was a new rule. One complete change list in the completion message is the clearest trail. Please list every changed rule there so Eesha can check each one.

## Ambiguity 2: What U1's performance test times now
`delete_my_data` is not a stub in U1: its handler (`deleteAll` with `VACUUM`) is built in U1 (BR-TOOL-6, BR-DEL). With method A, the first measured call deletes the heavy data, so the other 39 calls would time an empty database.

### Clarification Question 3
What should U1's performance test measure?

A) Server start (U1-PERF-2, unchanged) and `delete_my_data`; before each measured `delete_my_data` call the test seeds the U1-PERF-3 data again, and seeding is not timed. Fewer calls if the reseeding makes the test too slow: 20 measured calls, 95th percentile by nearest rank (the 19th of 20), recorded in the design.

B) Server start only; `delete_my_data` is timed from U2 on, when its skill flow is built

C) Other (please describe after [Answer]: tag below)

Recommendation: A - `delete_my_data` with `VACUUM` on a full database is the slowest U1 call and the one most likely to miss 200 ms, so it should be measured as soon as it exists; reseeding keeps every measured call realistic.

[Answer]: A. delete_my_data with VACUUM is the U1 call most likely to miss 200 ms, so it should be timed now on realistic data. Good catch that the first call would empty the database.

## Ambiguity 3: How a tool joins the performance test
The Q7 answer says each tool joins the test when its unit replaces the stub, but not how that is made sure of.

### Clarification Question 4
How should a tool join the performance test?

A) Automatically: each entry in `tools/registry.ts` (Q12 A) carries its owning unit, a flag that says whether its handler is still a stub, and one valid sample input. The performance test times every non-stub tool from the registry, so replacing a stub adds the tool without editing the test. The same sample inputs serve BR-ERR-5's check in Build and Test (no tool may still return `NOT_IMPLEMENTED`), together with the new criterion that all 29 tools meet the budget.

B) By hand: each unit adds its tools to a list in the performance test in the same pull request that replaces the stubs; Eesha checks this in review

C) Other (please describe after [Answer]: tag below)

Recommendation: A - a check that runs by itself cannot be forgotten, and one sample input per tool serves both the performance test and BR-ERR-5.

[Answer]: A. A check that runs by itself cannot be forgotten, and one sample input per tool also serves the Build and Test stub check.
