# AI-DLC State Tracking

## Project Information
- **Project Name**: Job Application Assistant (INFO 5940, Fall 2026)
- **Project Type**: Greenfield
- **Start Date**: 2026-11-24T23:39:26Z
- **Current Stage**: CONSTRUCTION - U1 Foundation and Contracts - Code Generation COMPLETE (approved by Mikey He 2026-12-16; checkpoints 3 and 4 reviewed and approved by Eesha Kamran 2026-12-16); pull request from `u1-foundation-and-contracts` to `main`
- **Methodology**: AI-DLC v1.0.1
- **Rule Details Directory**: `.aidlc-rule-details/`
- **Workflow Scope**: Final project - CONSTRUCTION (resumed 2026-12-14). Inception was completed for the mid-semester milestone.
- **Driver**: Mikey He (ch2373) runs Claude Code, records the team's answers and approvals, and commits to `main`

## Workspace State
- **Existing Code**: No
- **Programming Languages**: None yet (planned: TypeScript 5.x on Node.js 22.13+, per `tech-env.md`)
- **Build System**: None yet (planned: npm + esbuild, per `tech-env.md`)
- **Project Structure**: Empty (documentation and AI-DLC rule files only)
- **Reverse Engineering Needed**: No
- **Workspace Root**: C:\github\5940-Project

## Input Documents
- `README.md` - team, problem, LLM rationale, scope, collaboration plan
- `vision.md` - users, MVP features, out-of-scope list, demo success criteria, open questions
- `tech-env.md` - plugin architecture, MCP tools, data locations, security rules, prohibited libraries, test stack

## Code Location Rules
- **Application Code**: Workspace root (NEVER in aidlc-docs/); plugin code goes under `plugins/job-application-assistant/`
- **Documentation**: aidlc-docs/ only
- **Structure patterns**: See code-generation.md Critical Rules

## Extension Configuration
| Extension | Enabled | Decided At |
|---|---|---|
| Security Baseline | Yes | Requirements Analysis |
| Resiliency Baseline | No | Requirements Analysis |
| Property-Based Testing | Yes (Partial: PBT-02, 03, 07, 08, 09 blocking) | Requirements Analysis |

## Construction Working Agreements (set 2026-12-14)
1. Every document update is checked for impact on `inception/requirements/requirements.md` and `inception/user-stories/stories.md`; the driver is told whenever there is an impact.
2. A design decision made during Code Generation is written into the documentation before code generation continues.
3. Question and plan files give a suggestion on a separate "Recommendation:" line under each question and leave every `[Answer]:` blank; the team writes its own answers and reasons.
4. Review rule (changed 2026-12-15 by Mikey He, after U1 checkpoint 4, because Eesha Kamran works in UTC+05:00): Mikey He, as owner, answers the questions and approves each stage gate himself, and every approval in `audit.md` names who gave it. Eesha Kamran reviews each finished stage afterwards, in order, on GitHub; her reviews are recorded when they arrive, and any change she asks for is handled as a change request. Her review is still required before any pull request is merged to `main`. Work stops at each stage gate for Mikey He, not for Eesha Kamran. Before this change, `audit.md` records Eesha Kamran's review for the U1 run-ownership change request, NFR Requirements, NFR Design and Code Generation checkpoints 1 and 2; the first U1 Functional Design approval and the Code Generation plan approval were given by the team ("we").
   - Rule change (agreed by Mikey He and Eesha Kamran in the team's group chat, 2026-12-16 about 07:37 EST, 12:37 UTC; recorded at Mikey He's request): for U6 and every later unit, Mikey He reviews and merges each unit's pull request himself when the unit is complete, and Eesha Kamran reviews the merged unit afterwards on `main`. Anything she finds is fixed in a follow-up commit recorded under her name. U1 was reviewed by Eesha Kamran before merging (checkpoints 1 to 4), so the earlier rule "her review is still required before any pull request is merged to `main`" applies to U1 only.
5. Commit lists (Eesha Kamran's U1 review, comment 3, 2026-12-16): from now on every checkpoint summary lists all commits that belong to the checkpoint, including later follow-up commits.

## Eesha Kamran's Reviews (rule 4)
| Item | Status |
| --- | --- |
| U1 Code Generation checkpoint 3 (steps 10-13, commit `d25ea0e`) | Approved by Eesha Kamran 2026-12-16 (macOS 26.5.2, Node.js 26.15.0; 377 tests passed; review in `audit.md`, "U1 Code Generation - Eesha Kamran's Review of Checkpoints 3 and 4") |
| U1 Code Generation checkpoint 4 (steps 14-19, commit `011eb3b`, with follow-ups `0b64f8d` (CI on unit branches, working agreement 4) and `071099b` (log fix for regular files only)) | Approved by Eesha Kamran 2026-12-16, all four commits reviewed together; five non-blocking comments (`audit.md`) |
| Later stages | Added here as each stage is approved by Mikey He |

## Execution Plan Summary
- **Total Stages to Execute**: 11
- **Stages to Execute**: Workspace Detection, Requirements Analysis, User Stories, Workflow Planning, Application Design, Units Generation; per unit in Construction: Functional Design, NFR Requirements, NFR Design, Code Generation; then Build and Test
- **Stages to Skip**: Reverse Engineering (greenfield); Infrastructure Design (local plugin, no cloud resources; CI built in Code Generation)

## Stage Progress
### INCEPTION PHASE
- [x] Workspace Detection - COMPLETED
- [x] Reverse Engineering - SKIPPED (greenfield)
- [x] Requirements Analysis - COMPLETED (version 2 approved after change request)
- [x] User Stories - COMPLETED (version 2 approved after change request)
- [x] Workflow Planning - COMPLETED (version 2 approved after change request)
- [x] Application Design - COMPLETED (version 2 approved after change request)
- [x] Units Generation - COMPLETED (version 2 approved after change request)

### CONSTRUCTION PHASE (final project)
- Units (version 2): U1 Foundation and Contracts, U2 Profile, Preferences and Answers, U3 Fill Planner and Skills, U4 Rule Learning, U5 Tracking and Ranking, U6 Fixtures, Tests and Demo. Build order (sequential, CQ2 A, 2026-12-15): U1, U6, U2, U4, U5, U3, then Build and Test. Owner of every unit: Mikey He; reviewer: Eesha Kamran
- [ ] Functional Design - EXECUTE (per unit) - U1 COMPLETED 2026-12-15; U1 change request (run ownership for two sessions) APPROVED 2026-12-15
- [ ] NFR Requirements - EXECUTE (per unit) - U1 COMPLETED 2026-12-15 (`construction/u1-foundation-and-contracts/nfr-requirements/`)
- [ ] NFR Design - EXECUTE (per unit) - U1 COMPLETED 2026-12-15 (`construction/u1-foundation-and-contracts/nfr-design/`; approved with its change list to approved documents and twelve extra choices)
- [ ] Infrastructure Design - SKIP
- [ ] Code Generation - EXECUTE (per unit) - U1 Part 1 Planning COMPLETED 2026-12-15 (plan approved); U1 Part 2 Generation COMPLETED 2026-12-16 (approved by Mikey He; checkpoints 1 to 4 approved by Eesha Kamran; `construction/plans/u1-foundation-and-contracts-code-generation-plan.md`)
- [ ] Build and Test - EXECUTE

### OPERATIONS PHASE
- [ ] Operations - PLACEHOLDER

## Current Status
- **Lifecycle Phase**: CONSTRUCTION
- **Current Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
- **Current Stage**: U1 Code Generation COMPLETE (approved by Mikey He 2026-12-16; checkpoints 1 to 4 approved by Eesha Kamran, the last two on 2026-12-16)
- **Completed for U1**: Functional Design (approved 2026-12-15 after one change request; run-ownership change request approved 2026-12-15); NFR Requirements (approved 2026-12-15); NFR Design (approved 2026-12-15)
- **Next Step**: merge the U1 pull request into `main` with a merge commit after CI passes (Mikey He, 2026-12-16), then open U6's pull request and stop for Mikey He's review; U6 and later units follow the rule change under working agreement 4
- **Roles (plan Q1 A, CQ1 A; review rule changed 2026-12-15, working agreement 4)**: Mikey He builds, answers the questions, approves each stage gate and opens every pull request; Eesha Kamran reviews each finished stage afterwards; she reviewed U1 before its merge, and from U6 on she reviews each merged unit on `main` (working agreement 4, rule change of 2026-12-16); Tifany Martinez leads the presentation and demo video with Chen Chen and Liaba Gondal
- **Status**: U1 Code Generation complete; local checks and CI passed; reviewed by Eesha Kamran on macOS (her non-blocking comments 1 and 2, `delete_my_data` p95 215 ms on her Mac and a 5-second timeout on a slow disk, are carried into Build and Test on the U6 branch, where that section is). Spike complete: works with limits on Windows and macOS; fallback not triggered (browser mode stays U3's default, `fill_sheet` the fallback). Open items for later units: a "Full name" label entry (U2 profile fields, U6 fixture labels); spike notes for U2, U3 and U6 in `spike-result.md`. Accepted limitation: a crashed session whose PID is reused keeps its run open up to 24 hours
