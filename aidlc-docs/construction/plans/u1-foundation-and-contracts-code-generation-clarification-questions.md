# U1 Foundation and Contracts - Code Generation Clarification Questions

**Unit**: U1 Foundation and Contracts (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - Code Generation, Part 2, step 1 (paused)
**Raised**: 2026-12-15, while installing the spike's pinned dependencies

## What was found

Installing the pinned versions of `tech-stack-decisions.md` section 2.1 (`@modelcontextprotocol/sdk` 1.32.2, `zod` 3.25.76) makes `npm audit` report one high-severity advisory:

| Package | Advisory | Severity | Affected | First fixed |
| --- | --- | --- | --- | --- |
| `zod` | GHSA-mrhx-c7xc-m3w5, "Zod can exhaust memory while validating oversized constrained collections" (CWE-770) | High, CVSS 7.5 (availability only) | every version below 4.6.6 | 4.6.6 (newest: 4.6.7) |

There is no fixed Zod 3 release: the newest 3.x is 3.25.76, which is affected. Consequences for the approved design:
- The `checks` job runs `npm audit --audit-level=high` (U1-SEC-9, SECURITY-10), so CI would fail on the first pull request.
- `tech-env.md` and `tech-stack-decisions.md` (sections 2.1 and 7) fix Zod 3, and section 7 says a move to Zod 4 "would be a reviewed contract change".
- The SDK 1.32.2 accepts `zod` `^3.25 || ^4.0`, so either major version works with it.
- No U1 code has been written yet, so the schemas can still be written for either version at no extra cost.

## Clarification Question 1
Which Zod version should U1 use?

A) Move to `zod` 4.6.7 now (exact pin), before any schema is written. Update `tech-env.md`, `tech-stack-decisions.md` (2.1, 7), and any design text that names Zod 3 first (working agreement 2). Zod 4 also has a built-in JSON Schema converter, which step 4 checks; if it covers our schemas, `src/tools/jsonSchema.ts` is not needed.

B) Stay on `zod` 3.25.76 and record a reviewed exception for GHSA-mrhx-c7xc-m3w5: the `checks` job's audit step ignores only this advisory, with the reason (the only input source is Claude Code on the same machine over stdio, and every array and string has a maximum size) written in `tech-stack-decisions.md`; revisit when a Zod 3 fix appears

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the switch costs nothing today because no schema exists yet, it keeps the `npm audit` gate strict with no exceptions (SECURITY-10), and a bounded-input argument for option B would have to be proven against the advisory's details rather than assumed. It is still a contract change, so it needs Eesha Kamran's review like any other.

[Answer]: Move to zod 4.6.7. No schema code exists yet, so switching costs almost nothing today, and the MCP SDK supports Zod 4. We only picked Zod 3 because tech-env.md said so, not for a technical reason. Keeping 3.25.76 with an exception would weaken the audit gate we set in NFR Requirements on its very first run.

## What happens after the answer

- Answer A: the design documents are updated first and checked for impact on `requirements.md` and `stories.md`; then the spike is built with `zod` 4.6.7 and step 1 continues.
- Answer B: the exception and its reason are written into `tech-stack-decisions.md` and step 16's audit step first; then step 1 continues with `zod` 3.25.76.
