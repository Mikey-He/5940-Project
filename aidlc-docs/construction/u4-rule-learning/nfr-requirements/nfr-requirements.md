# U4 Rule Learning - NFR Requirements

**Unit**: U4 Rule Learning (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements
**Sources**: `u4-rule-learning-nfr-requirements-plan.md` (Q1-Q6, answered A by Mikey He 2026-12-16), the approved U4 functional design (with the list fallback BR-RSH-6), U1 and U2 `nfr-requirements.md` (the baselines), `requirements.md` NFR-1 to NFR-6
**Scope rule**: U4 runs in the same server with the same database, logging and security rules as U1 and U2. It inherits their requirements unchanged (section 1) and adds only what is new for U4 (sections 2 to 7). How each requirement is built is decided in NFR Design.

Each U4 requirement has an ID (`U4-<area>-<n>`), a measurable target, how it is verified, and its source.

## 1. Inherited Unchanged

| Requirements | Applies to U4 as |
| --- | --- |
| U1-PERF-1, U1-PERF-2, U1-PERF-4, U1-PERF-5 | 200 ms p95 per tool call (U4-PERF-1 sets U4's test data); server start under 2 seconds; indexes on looked-up columns; budgets enforced only on the Ubuntu job with Node 26 |
| U1-SCALE-1 to U1-SCALE-3 | One student on one laptop; inputs bounded by the schemas; bounded log |
| U1-AVAIL-1, U1-CONC-1 to U1-CONC-3 | Sessions share one database; writes serialized by WAL and the 2-second busy timeout; clean shutdown |
| U1-SEC-1 to U1-SEC-12 | No network requests and no ports; strict schemas; SQLite only in `db.ts` with parameters; no `eval`, implied `eval` or `new Function` (NFR-2.7); logs without personal values; pinned dependencies |
| U1-REL-1 to U1-REL-5 | Fail closed with no partial writes; forward-only migrations (migration 3 is new; no merged migration is edited); `delete_my_data` deletes every rule |
| U1-COMP-1 to U1-COMP-3 | Node 22.13.0 and 26 on Windows, macOS and Ubuntu; Node 22 APIs only; one bundled file without native modules. U1-COMP-4 is changed by U4-COMP-1 |
| U1-MAINT-1 to U1-MAINT-6 | Strict TypeScript, ESLint, Prettier, reproducible bundle, plugin validation, contract changes only through reviewed pull requests |
| U1-TEST-2 to U1-TEST-7 | 100 property cases per pull request with the seed printed, 1,000 nightly; shared generators; the two-process and performance tests |
| U1-USE-1, U1-USE-2 | Plain error messages that suggest a next step |
| U2-SCALE-1 | Up to 1,000 saved answers and 200 profile records, which U4's scan reads |

## 2. Performance and Scale

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U4-SCALE-1 | U4 handles up to 200 rules, enabled and disabled together; disabled rules are kept for their history. `list_rules` returns them all (it allows up to 500). | Performance test data | Q1 A |
| U4-PERF-1 | `propose_rule` and `list_rules` meet U1-PERF-1 (200 ms at the 95th percentile) on U1's season data with U2's 1,000 answers and 200 profile records, plus 200 rules (at most one enabled per fingerprint) of up to 20 steps. `propose_rule` is timed with a 20-step proposal that the scan has to check against every profile value and saved answer. | Performance test, enforced as U1-PERF-5 | Q1 A |
| U4-PERF-2 | A step waits at most 5 seconds and a whole rule at most 20 seconds; at either limit the remaining steps are skipped and the read-back counts as failed (BR-RSH-4). For the executor (the replay and its tests) the limits are wall-clock time. For Claude (the teach-a-fix skill and, in U3, the fill) they count only time spent waiting for the page: each step waits at most 5 seconds, and the rule stops once its waits add up to 20 seconds; Claude's own response time does not count, and the server does not time Claude. *(Changed in U4 NFR Design Q1 A, Mikey He, 2026-12-16, which changes what he approved in NFR Requirements: the limits had read the same for Claude and the replay in wall-clock time; Claude's model time would then disable correct rules.)* | Executor tests with short limits passed as parameters (NFR Design Q4 A): a target that never appears stops the step; a rule of slow steps stops; both read back `null`; one test checks the defaults are 5,000 and 20,000 ms and that the skill states 5 and 20 seconds | Q3 A; NFR Design Q1 A |

## 3. Concurrency and Reliability

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U4-CONC-1 | One enabled rule per control fingerprint holds with two sessions on one database: migration 3's unique index over enabled rules refuses a second enabled rule; `propose_rule` reads the enabled rule only after taking the write lock, so the later of two proposals replaces the earlier; `noteReadBack` disables only a rule that is still enabled, in one statement. | Two-process test: two real servers propose different rules for the same field many times at once, then exactly one rule for that fingerprint is enabled and every other is disabled with `disabled_at` set; database test: inserting a second enabled rule is refused by the index | Q2 A |
| U4-REL-1 | `propose_rule` is all or nothing: disabling the earlier rule and storing the new one happen in one transaction; a refused proposal stores nothing. | Unit tests with a failure injected between the two writes | BR-LIFE-1, U1-REL-1 |
| U4-REL-2 | Fail closed on read-back: a failed or unreadable read-back always disables the rule and flags the field; nothing re-enables a rule. | Unit tests; the replay on `form-3-changed` (BR-RPL-5) | FR-5.5, BR-LIFE-3 to BR-LIFE-5 |

## 4. Security

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U4-SEC-1 | A stored rule contains no personal value: the sanitizer and the scan use the same terms SC3 searches (BR-SAN, BR-SCN). `fixtures/rules.json` is checked in CI against applicants `a`, `b` and `c`. | Property P-U4-3; fixture check | NFR-2.4, SC3 |
| U4-SEC-2 | U4's log lines and error messages carry counts and places only, never a label, value, reference or option label (BR-RPV). | Property P-U4-8; error message tests | NFR-2.4, SECURITY-03 |
| U4-SEC-3 | A rule is data, interpreted as the five step types and three fixed targets. Neither Claude nor the executor ever turns rule text into code or into a selector. | Inherited ESLint rules (U1-SEC-4); executor code review; schema tests | NFR-2.7, SECURITY-13 |
| U4-SEC-4 | No rule is accepted for a field the sensitive guard or the immigration list classifies, for an upload, or for an open question (BR-ELG). | Unit tests; every `immigration`, demographic and `ambiguous` wording in U2's labeled wording list is refused as a rule field | BR-ELG, U2-TEST-4 |
| U4-SEC-5 | Teaching treats page text as data, records only steps Claude performed, and never submits a form (BR-TCH-3, BR-TCH-6). | Skill review; the walkthrough (U4-TEST-5) | NFR-2.6 |

## 5. Compatibility

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U4-COMP-1 | The Playwright replay and the executor tests run on all six CI test jobs (Windows, macOS and Ubuntu; Node 22.13.0 and 26.15.0) next to U6's page tests, with their settings (Chromium, no retries, traces kept on failure), and in the nightly run. This changes U1-COMP-4, which said Ubuntu only. | CI matrix | Q4 A |

## 6. Testing

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U4-TEST-1 | At least 80% line coverage per U4 file. The sanitizer, the scan, `valuesMatch` and the eligibility check also need at least 90% branch coverage. | Vitest per-file thresholds in CI | Q5 A |
| U4-TEST-2 | Properties P-U4-1 to P-U4-8 (`business-rules.md` section 11) are implemented with fast-check and the shared generators, extended with rules and proposals. | Tests exist and pass at 100 cases per pull request and 1,000 nightly | PBT-02, PBT-03, NFR-5.3 |
| U4-TEST-3 | The replay of `fixtures/rules.json` for applicants `a`, `b` and `c` (BR-RPL-2 to BR-RPL-5) and the executor test of the list fallback (BR-RPL-7) pass. | CI (U4-COMP-1) | NFR-5.4, US-10.3, SC4 |
| U4-TEST-4 | The two-process test covers U4-CONC-1. | CI on all six jobs (U1-TEST-5) | Q2 A |
| U4-TEST-5 | A scripted walkthrough of the teach-a-fix skill, run before U4 Code Generation's completion message. Mikey He, on Windows, teaches the school combobox on form 3 and the degree dropdown on form 2 "on request". He compares the steps Claude shows before saving with `fixtures/rules.json`, and checks the refusals (a sensitive field, a personal value, a failed read-back), `list_rules` and re-teaching. Eesha Kamran repeats it on macOS on `main` after the merge (working agreement 4). Teaching from the review list is checked in U3. Results are recorded in U4's code summary with the name of whoever ran each. | Recorded results | Q6 A |

## 7. Usability

| ID | Requirement | Verified by | Source |
| --- | --- | --- | --- |
| U4-USE-1 | Every refusal tells the student what happened and what to do next in plain words. A field that can't have a fix says which kind of question it is. A personal value says the fix must refer to the profile instead (Claude then retries with a reference). A failed demonstration says nothing was saved and offers to try other steps. | Message tests; the walkthrough | BR-ELG-3, BR-TCH-5, NFR-6.2 |
| U4-USE-2 | The skill describes steps in plain words ("type your school"), never as references or targets, and explains a disabled rule with its label and date (BR-TCH-7). | Skill review; the walkthrough | BR-TCH-5, BR-TCH-7 |

## 8. Requirements Traceability

| Requirement | U4 NFRs |
| --- | --- |
| NFR-1 (performance) | U4-PERF-1, U4-PERF-2, U4-SCALE-1 |
| NFR-2.4 | U4-SEC-1, U4-SEC-2 |
| NFR-2.6 | U4-SEC-5 |
| NFR-2.7 | U4-SEC-3 |
| NFR-2.9 | U4-REL-1, U4-REL-2 |
| NFR-4 | U4-COMP-1 |
| NFR-4.4 | U4-CONC-1 |
| NFR-5.1 to NFR-5.4 | U4-TEST-1 to U4-TEST-5 |
| NFR-6 | U4-USE-1, U4-USE-2 |
| FR-5.1 to FR-5.6 | U4-SEC-1, U4-SEC-4, U4-REL-2, U4-CONC-1, U4-TEST-3 |
| SC2, SC3, SC4 | U4-TEST-3, U4-SEC-1, U4-REL-2 |

## 9. Extension Compliance Summary (U4 NFR Requirements)

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | Compliant (adapted) | Rules are stored with the rest of the local data (inherited U1-SEC-6) and hold no personal value (U4-SEC-1) |
| SECURITY-03 | Compliant | U4-SEC-2; inherited U1-SEC-5 |
| SECURITY-05 | Compliant | Inherited U1-SEC-2; fixed step shapes, targets and value kinds (U4-SEC-3) |
| SECURITY-09 | Compliant | Inherited U1-SEC-12; U4-USE-1 messages name places and kinds, never values |
| SECURITY-10 | Compliant | No new dependency (`tech-stack-decisions.md`); inherited U1-SEC-7 to U1-SEC-11 |
| SECURITY-11 | Compliant | Sanitizer and scan isolated in C12 (U4-SEC-1); misuse cases: personal data in a rule (U4-SEC-1), a rule on a sensitive question (U4-SEC-4), page text giving instructions (U4-SEC-5), two sessions creating two active rules (U4-CONC-1), a stuck rule (U4-PERF-2) |
| SECURITY-13 | Compliant | Rules are data interpreted as fixed step types (U4-SEC-3); nothing downloaded |
| SECURITY-15 | Compliant | U4-REL-1, U4-REL-2, U4-PERF-2 |
| SECURITY-02, 04, 06, 07, 08, 12, 14 | N/A | No network, intermediaries, web endpoints, cloud resources, authentication or deployed monitoring |
| PBT-02, PBT-03 | Compliant | U4-TEST-2 |
| PBT-07, PBT-08, PBT-09 | Compliant | Inherited U1-TEST-2 to U1-TEST-4 (shared generators, seed and shrinking, fast-check with Vitest) |
