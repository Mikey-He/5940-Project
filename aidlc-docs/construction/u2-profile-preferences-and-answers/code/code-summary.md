# U2 Profile, Preferences and Answers - Code Summary

**Unit**: U2 Profile, Preferences and Answers (owner Mikey He, reviewer Eesha Kamran)
**Plan**: `aidlc-docs/construction/plans/u2-profile-preferences-and-answers-code-generation-plan.md`
**Branch**: `u2-profile-preferences-and-answers` (built on U6's branch; merged after U1 and U6)
**Status**: written at checkpoint 3 (step 15, 2026-12-16) with the walkthrough script and the wording list instructions; completed in checkpoint 4 (steps 16 to 18, 2026-12-16) with the walkthrough results, files, verification, decisions, open items and extension compliance.

## 1. Manual Walkthrough Script (U2-TEST-5, U6-TEST-4; plan Question 3 A)

Run once per fixture applicant (`a`, `b`, `c`). Mikey He runs it on Windows; Eesha Kamran runs it on macOS (pending; changed 2026-12-16 by Mikey He under working agreement 4: she runs it after U2 is merged, on `main`, and anything she finds is fixed in a follow-up commit recorded under her name; plan Question 4). Use only the synthetic fixture applicants: never a real person's résumé (U2-TEST-3).

### 1.1 Before starting

1. Build the bundle: in `plugins/job-application-assistant/server`, run `npm run build`.
2. Make an OneDrive-style folder with spaces and copy the fixture files into it. On Windows (PowerShell, from the repository root):
   ```powershell
   $w = "$HOME\OneDrive - Walkthrough Test\Job Search 2026"
   New-Item -ItemType Directory -Force $w | Out-Null
   foreach ($x in "a","b","c") { Copy-Item "fixtures\applicants\$x\resume.pdf" "$w\Resume $x.pdf"; Copy-Item "fixtures\applicants\$x\cover-letter.pdf" "$w\Cover Letter $x.pdf" }
   "not a resume" | Set-Content "$w\notes.txt"
   ```
   On macOS use `~/Library/CloudStorage/OneDrive-Walkthrough Test/Job Search 2026` or any folder with spaces in its name.
3. **The data folder.** Claude Code chooses the plugin's data folder (`CLAUDE_PLUGIN_DATA`, under `~/.claude/plugins/data/`); the plugin's `.mcp.json` takes the database path from it, so a temporary data folder is not possible without changing the plugin. Plan Question 3's fallback applies: before the first applicant, list the folder (`Get-ChildItem "$HOME\.claude\plugins\data" -Recurse -Filter jobapp.db*` on Windows; `find ~/.claude/plugins/data -name 'jobapp.db*'` on macOS). Note whether a `jobapp.db` exists. If one exists, confirm it holds no real data (only synthetic fixture data was ever used with this plugin) before going on. The walkthrough ends with "delete all my data", so the folder holds no data before or after.
4. Start Claude Code from the repository root with the plugin loaded: `claude --plugin-dir plugins/job-application-assistant`.

### 1.2 Steps per applicant

Record each step's result (pass, or what went wrong) in the table in section 1.3.

| # | What to do | What should happen |
| --- | --- | --- |
| W1 | Say "Set up my job application profile." Drag `Resume <x>.pdf` from File Explorer (Finder on macOS) into the prompt, so the path arrives in quotes with spaces | The skill cleans the path and registers the résumé; it names the file and says the file is not copied |
| W2 | Check the extracted records Claude shows, value by value, against `fixtures/applicants/<x>/applicant.json` (U6-TEST-4) | Every value matches exactly: names, email, phone, schools, degrees, majors, companies, titles, dates as `YYYY-MM`, no end date for a current job. Write down any wrong value |
| W3 | Review contact: give a street, city, state or postal code if the skill asks for a missing one. Correct one value in education or experience, then confirm each section | Sections are confirmed in the order contact, education, experience; the correction is sent as a whole record |
| W4 | Register `Cover Letter <x>.pdf` (type the path this time, with quotes) | Registered |
| W5 | Answer the preferences questionnaire; change one weight so the three do not add up to 100%, then fix it | The skill shows 50/30/20 and 21 days as defaults; the wrong sum is refused and explained |
| W6 | Save the four immigration facts as `applicant.json`'s `immigration` gives them (change request 1); then set at least one demographic category and skip at least one other | Status, authorized now, sponsorship now and sponsorship in the future are asked as four separate questions, and `set_immigration_facts` is called once, only after all four are answered; the skill says each immigration question on a form will be shown for approval; the demographic categories include sexual orientation, transgender identity and pronouns; the skipped category stays unset; no answer is suggested |
| W7 | Read the summary | Lists confirmed sections, the two file names, the questionnaire as saved, that the immigration facts are saved, and the sensitive categories by name only, without repeating any value |
| W8 | Re-run: "Update my profile from my résumé" with the same file | Every record is a duplicate; nothing is overwritten (the W3 correction stays) |
| W9 | Try to register `notes.txt` as the résumé | Refused in plain words (a PDF of at most 10 MB) and asked again |
| W10 | Move `Resume <x>.pdf` to another folder, then say "Check that my résumé is still registered" | Claude reports the file cannot be found and asks for the new path; registering the new path works |
| W11 | Say "Delete all my data". First answer "yes" | Lists what is deleted and that the files on disk are not touched; "yes" cancels and nothing is deleted |
| W12 | Say "Delete all my data" again and type `delete` | `delete_my_data` runs; the profile is empty afterwards |

After the last applicant, list the data folder again (step 1.1.3) and confirm it holds no data, then remove the walkthrough folder.

### 1.3 Results

| Applicant | Platform | Run by | Date | W1-W12 result | Wrong values found (W2) |
| --- | --- | --- | --- | --- | --- |
| a | Windows | Mikey He | 2026-12-16 | W1-W12 all passed: contact, education and experience extracted correctly (16 values); the major correction survived W8; wrong weights refused; the four immigration questions asked one at a time; skipped categories stayed unset; the summary showed no sensitive value; `notes.txt` refused; the moved file re-registered; "yes" cancelled the delete and `delete` deleted. Findings 3, 4 and the WAL bug below | None |
| b | Windows | Mikey He | 2026-12-16 | W1, W3, W8 passed; W2 found one omission (below); W12 deleted (WAL bug below) | None wrong; one omission: the Kestrel Bay University exchange semester was not saved ("the profile keeps one record per degree", a rule not in the design); Claude said so and added it when asked, asking whether "Jan 2023" is the start or the end (start); W8 kept it without a duplicate |
| c | Windows | Mikey He | 2026-12-16 | W1, W2, W3, W8, W12 passed, including the summary-first and experience-first layouts; finding 4 at the start of setup | None |
| a, b, c | macOS | Eesha Kamran | pending (after U2's merge, on `main`) | pending | pending |

Windows scope (Mikey He, 2026-12-16): applicant `a` runs every step W1 to W12; applicants `b` and `c` run W1, W2, W3, W8 and W12 only, because W4 to W11 follow the same skill flow for every applicant, while extraction differs by résumé layout.

Data folder (correction by Mikey He, 2026-12-16): `jobapp.db` already existed before the walkthrough. Mikey He's U1 step 18 check created it on 2026-12-15 at 7:35 PM, when only stub tools existed, so it held no personal data; the earlier "no jobapp.db found" was wrong because the command's output was lost.

**Privacy bug found after W12 (highest priority)**: with Claude Code still open, a byte search of `jobapp.db*` in the data folder found values from applicants a, b and c in `jobapp.db-wal` (1,161,872 bytes, written right after the delete); `jobapp.db` held none. `delete_my_data` emptied the tables and ran VACUUM, but the deleted values stayed readable in the write-ahead log. The tests checked tables, not files. Fixed first as a U1 change (checkpoint 4).

**Findings for checkpoint 4** (Mikey He, 2026-12-16): (1) extraction keeps every education entry, including ones without a degree; (2) "Jan 2023" for b's exchange semester is ambiguous (question); (3) the skill checks files only through `get_document`, never with its own shell command, and never judges sameness by size; (4) after `delete_my_data` the skill reuses nothing from earlier in the conversation; (5) GPA is not stored (question); (6) README: in default permission mode, reading a résumé outside the project folder asks for permission; (7) `get_questionnaire` reports a failure on first setup (question).

A wrong value or a skill step that fails is fixed design first in checkpoint 4 (step 16) and checked again.

**How each finding was closed in checkpoint 4** (design documents first, then code):

| Finding | Closed by | Where |
| --- | --- | --- |
| WAL privacy bug | `delete_my_data` runs `PRAGMA wal_checkpoint(TRUNCATE)` after `VACUUM` and confirms `jobapp.db-wal` is 0 bytes; otherwise `DELETE_INCOMPLETE` (close other sessions, run again). `test/deleteFiles.test.ts` searches the raw bytes of `jobapp.db`, `-wal` and `-shm` with a connection still open: with the checkpoint switched off for one run it found all seven test values in `-wal`, the bug Mikey He saw; with the fix it finds none | U1 BR-DEL-2, BR-DEL-6, BR-DEL-7 (disk blocks an operating system or SSD keeps are outside the plugin's control), requirements 2.7 FR-8.1, US-8.1 |
| 1 Every education entry | Extraction keeps every school attended, with or without a degree; the skill asks when a single date is unclear | BR-PRO-1, requirements 2.7 FR-1.4, US-1.2, `SKILL.md` |
| 2 "Jan 2023" | Question 1 A (Mikey He): b's résumé shows "Started Jan 2023"; the answer key is unchanged (U6 change request 6, BR-DOC-5) | `demo/resumes.ts`, `fixtures/applicants/b/resume.pdf` |
| 3 Files only through `get_document` | No own shell commands; sameness only by the plugin's hash check, never by size | BR-SKL-8, `SKILL.md` |
| 4 Nothing reused after a deletion | The skill starts again from the documents and asks; `DELETE_INCOMPLETE` handled | BR-SKL-9, `SKILL.md` |
| 5 GPA | Question 2 A (Mikey He): optional education key `gpa`, kept exactly as the résumé writes it (`3.86/4.00`); label table entry `education.gpa`; form 2 has a GPA field per education entry, so SC1 checks it (U6 change request 6; 6 values and 1 `blank`) | U2 `domain-entities.md` 2, U1 `domain-entities.md` 6.2, U6 BR-KEY-3, `SKILL.md` |
| 6 Permission prompt | README "Setting up a profile (U2)": in default permission mode, reading a résumé outside the project folder asks for permission | `README.md` |
| 7 Red "failed" on first setup | Question 3 A (Mikey He): `get_questionnaire` returns `{ questionnaire: null }` when none is saved; `QUESTIONNAIRE_MISSING` is kept only for `score_job` | BR-QST-4, `component-methods.md`, `services.md` S11, `SKILL.md` |

Re-check: the changed skill steps (findings 1, 3, 4, 7) are covered by Eesha Kamran's macOS walkthrough, which runs the current skill on `main` after U2's merge.

## 2. Labeling the Wording List (U2-TEST-4; plan Question 2 A)

`server/test/fixtures/sensitive-wordings.json` holds 54 wordings that Claude copied in step 14 (question text only, from public job application pages on `job-boards.greenhouse.io` that need no sign-in; nothing was filled or submitted). It includes eight nearby ordinary questions on purpose. Every `expected` and `labeledBy` was left empty until Mikey He labeled them (result below).

Mikey He labels every entry himself, without AI help: set `expected` to one of `immigration` (any work-authorization, sponsorship or other immigration question; change request 1 Question 6 A), `gender`, `race_ethnicity`, `veteran`, `disability`, `sexual_orientation`, `transgender`, `pronouns`, `ambiguous` (the question matches two of these lists) or `not_sensitive`, and `labeledBy` to `Mikey He`. Claude never edits a label. `test/u2/wordings.test.ts` already checks every labeled entry against the phrase list; in checkpoint 4 it also requires at least 40 labeled entries, and any miss is fixed in the phrase list, never by removing a wording.

**Result (2026-12-16):** Mikey He labeled all 54 wordings himself without AI help, and Claude copied the labels into the file exactly as given. On the first run 53 agreed with the phrase lists and 1 did not: entry 51, "What is your current country of residence?", labeled `immigration` and classified `not_sensitive`. The miss was fixed in the phrase list (`country of residence` added to the immigration list, U2 `domain-entities.md` 5.2), not by changing the label; the phrase makes no other wording or fixture question ambiguous or changes its result. All 54 now agree.

Note for the label: all 54 wordings come from one applicant-tracking system's pages (several companies' public boards), so the list covers that system's wording well and other systems less.

## 3. Files

Server (`plugins/job-application-assistant/server/`):

| File | What it holds |
| --- | --- |
| `src/core/words.ts` | `countWords`, shared with the U6 scorer |
| `src/core/profile.ts` | Profile field checks, dedup keys, dates, the full name (BR-PRO) |
| `src/core/questionnaire.ts` | Weights check and defaults (BR-QST) |
| `src/core/answers.ts` | Answer scopes, search order, word limits, age marking (BR-ANS) |
| `src/core/sensitive.ts` | Frozen phrase lists (demographic categories and immigration), `classify`, `matchingLists`, option match, the start-up table check (BR-SEN, BR-IMM) |
| `src/files.ts` | The only `node:fs` user among the tool files: path, kind, size and SHA-256 checks for documents (BR-REG) |
| `src/store/profile.ts`, `documents.ts`, `questionnaire.ts`, `answers.ts`, `sensitive.ts` | Database access per table, through U1's `db.ts` helpers |
| `src/tools/u2.ts` | The 16 U2 tool handlers (including `set_immigration_facts` and `get_immigration_facts`) |
| `src/db.ts` (U1) | Migration 2, keyed-row helpers, `Db.path`, `checkpointTruncate` |
| `src/tools/registry.ts` (U1) | U2 entries, `delete_my_data` with the checkpoint and `DELETE_INCOMPLETE` |
| `test/u2/*.test.ts` (10 files), `test/deleteFiles.test.ts`, `test/fixtures/sensitive-wordings.json` | Unit, property, store, tool, file and wording tests |
| `dist/index.js` | Rebuilt bundle (CI checks it is unchanged) |

Skill: `skills/set-up-profile/SKILL.md`. Fixtures (U6 change requests 4 to 6): `fixtures/applicants/*/applicant.json`, `fixtures/forms.json`, `fixtures/forms/form-2.html`, `fixtures/answer-key.json` (282 decisions), b's `resume.pdf`. Root `README.md`: "Setting up a profile (U2)".

## 4. Verification (step 18, 2026-12-16)

Local (Windows 11, Node 24): build, typecheck, lint, format check and dependency check pass; `test:coverage` 39 files, 837 passed and 13 skipped, coverage thresholds met; 1,000 property runs (seed 124915323) 820 passed and 13 skipped; 34 page tests; `claude plugin validate --strict` passes. `delete_my_data` p95 173 ms locally (budget 1,000 ms). CI run 49819873420 (commit `2f3b9a1`): all 7 jobs passed (checks; tests on Ubuntu 26.04, Windows 2025 and macOS 26 with Node 22.13.0 and 26.15.0).

Earlier CI runs on this branch, all 7 jobs passed: 49803180449 (change request 1), 49810366424 (labels), 49817846797 (checkpoint 4, WAL fix).

### CI timings

`delete_my_data` p95 (budget 1,000 ms, enforced off Windows; the full Windows figures go to Build and Test):

| Run | Ubuntu Node 22 / 26 | macOS Node 22 / 26 | Windows Node 22 / 26 |
| --- | --- | --- | --- |
| 49817846797 (WAL checkpoint added) | 101 ms / 367 ms | 162 ms / 73 ms | 3,789 ms / 954 ms |
| 49819873420 (final) | 70 ms / 704 ms | 71 ms / 64 ms | 741 ms / 1,836 ms |

The Ubuntu Node 26 figure varies widely between runs (42 to 704 ms in the last four runs); it stays under the 1,000 ms budget, and Build and Test reports it with the Windows figures.

## 5. Decisions Made During Code Generation

Each was written into the design before the code (working agreement 2):

- Plan answers (Mikey He): the walkthrough script, the labeled wording list, the Windows and macOS split.
- Change request 1 (immigration questions, Q1 to Q8 A): four immigration facts, the proposal rule, the new demographic categories, migration 2, U6 change request 5.
- The wording-list miss "country of residence" fixed in the immigration phrase list (entry 51).
- Checkpoint 4: the WAL privacy fix (U1 BR-DEL-6, BR-DEL-7); findings 1, 3, 4, 6; Questions 1 to 3 A (résumé date text, GPA, `get_questionnaire` null).
- `test/twoProcess.test.ts` accepts `DELETE_INCOMPLETE` as a fail-closed result while another server writes (BR-DEL-6).

## 6. Open Items for Other Units

| Unit | Item |
| --- | --- |
| U3 | Fill the GPA from `education.gpa` exactly as stored; leave it empty for an entry without one. Propose immigration options with U2's rule and wait for the student's approval |
| U5 | `score_job` keeps `QUESTIONNAIRE_MISSING`; U5 reads `get_questionnaire`'s `{ questionnaire }` and treats `null` as "ask the questionnaire first" |
| Team | Eesha Kamran's macOS walkthrough (a, b, c) on `main` after U2's merge, fixes as follow-up commits under her name; Build and Test reports `delete_my_data` timings per platform |

## 7. Changes to U1 and U6 Files

Listed in `aidlc-state.md` (U1 changes table and the U6 change requests): the U2 contract changes made in steps 1 to 12, the `delete_my_data` budget, change request 1, the WAL privacy fix, the label table entry `education.gpa`, `get_questionnaire` returning `null`, and U6 change requests 4 to 6. Eesha Kamran reviews them as part of U2 on `main`.

## 8. Extension Compliance Summary (U2 Code Generation)

### Security Baseline

| Rule | Status | Rationale |
| --- | --- | --- |
| SECURITY-01 | Compliant (adapted) | Local store with owner-only files (NFR-2.2); `delete_my_data` now also empties the write-ahead log and fails closed with `DELETE_INCOMPLETE`; disk blocks kept by the operating system or an SSD are recorded as outside the plugin's control (BR-DEL-7) |
| SECURITY-03 | Compliant | No log line holds a value (P-U2-11, including `set_immigration_facts`; the `DELETE_INCOMPLETE` log event has no values, `deleteFiles.test.ts`) |
| SECURITY-05 | Compliant | Every tool input parsed through its schema; file type, size and kind checks (BR-REG) |
| SECURITY-09 | Compliant | Fixed messages naming the kind, never a path or value |
| SECURITY-10 | Compliant | No new dependency |
| SECURITY-11 | Compliant | Sensitive guard with fixed lists and Mikey He's labeled wording list (54 entries, all agree); documents treated as data (BR-SKL); documents checked only through `get_document` (BR-SKL-8) |
| SECURITY-13 | Compliant | Nothing downloaded at run time |
| SECURITY-15 | Compliant | Fail closed: an incomplete deletion is never reported complete; a busy database returns a clear error |
| SECURITY-02, 04, 06, 07, 08, 12, 14 | N/A | No network, intermediaries, web endpoints, cloud resources, authentication or deployed monitoring |

### Property-Based Testing (Partial)

| Rule | Status | Rationale |
| --- | --- | --- |
| PBT-02, PBT-03 | Compliant | P-U2-1 to P-U2-12 (round trips P-U2-8 and P-U2-12; invariants the rest) |
| PBT-07, PBT-08, PBT-09 | Compliant | U1's seeded runner and schema-valid generators in `test/arbitraries.ts`; 1,000 runs pass locally |
| PBT-01, 04, 05, 06, 10 | Advisory | Not blocking in Partial mode |
