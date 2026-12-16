# U2 Profile, Preferences and Answers - Code Summary

**Unit**: U2 Profile, Preferences and Answers (owner Mikey He, reviewer Eesha Kamran)
**Plan**: `aidlc-docs/construction/plans/u2-profile-preferences-and-answers-code-generation-plan.md`
**Branch**: `u2-profile-preferences-and-answers` (built on U6's branch; merged after U1 and U6)
**Status**: written at checkpoint 3 (step 15, 2026-12-16) with the walkthrough script and the wording list instructions. Sections on files, verification, decisions and extension compliance are added in step 17.

## 1. Manual Walkthrough Script (U2-TEST-5, U6-TEST-4; plan Question 3 A)

Run once per fixture applicant (`a`, `b`, `c`). Mikey He runs it on Windows; Eesha Kamran runs it on macOS (pending, recorded under her name before U2's pull request is merged, plan Question 4 A). Use only the synthetic fixture applicants: never a real person's résumé (U2-TEST-3).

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
| a, b, c | macOS | Eesha Kamran | pending (before U2's merge) | pending | pending |

Windows scope (Mikey He, 2026-12-16): applicant `a` runs every step W1 to W12; applicants `b` and `c` run W1, W2, W3, W8 and W12 only, because W4 to W11 follow the same skill flow for every applicant, while extraction differs by résumé layout.

Data folder (correction by Mikey He, 2026-12-16): `jobapp.db` already existed before the walkthrough. Mikey He's U1 step 18 check created it on 2026-12-15 at 7:35 PM, when only stub tools existed, so it held no personal data; the earlier "no jobapp.db found" was wrong because the command's output was lost.

**Privacy bug found after W12 (highest priority)**: with Claude Code still open, a byte search of `jobapp.db*` in the data folder found values from applicants a, b and c in `jobapp.db-wal` (1,161,872 bytes, written right after the delete); `jobapp.db` held none. `delete_my_data` emptied the tables and ran VACUUM, but the deleted values stayed readable in the write-ahead log. The tests checked tables, not files. Fixed first as a U1 change (checkpoint 4).

**Findings for checkpoint 4** (Mikey He, 2026-12-16): (1) extraction keeps every education entry, including ones without a degree; (2) "Jan 2023" for b's exchange semester is ambiguous (question); (3) the skill checks files only through `get_document`, never with its own shell command, and never judges sameness by size; (4) after `delete_my_data` the skill reuses nothing from earlier in the conversation; (5) GPA is not stored (question); (6) README: in default permission mode, reading a résumé outside the project folder asks for permission; (7) `get_questionnaire` reports a failure on first setup (question).

A wrong value or a skill step that fails is fixed design first in checkpoint 4 (step 16) and checked again.

## 2. Labeling the Wording List (U2-TEST-4; plan Question 2 A)

`server/test/fixtures/sensitive-wordings.json` holds 54 wordings that Claude copied in step 14 (question text only, from public job application pages on `job-boards.greenhouse.io` that need no sign-in; nothing was filled or submitted). It includes eight nearby ordinary questions on purpose. Every `expected` and `labeledBy` was left empty until Mikey He labeled them (result below).

Mikey He labels every entry himself, without AI help: set `expected` to one of `immigration` (any work-authorization, sponsorship or other immigration question; change request 1 Question 6 A), `gender`, `race_ethnicity`, `veteran`, `disability`, `sexual_orientation`, `transgender`, `pronouns`, `ambiguous` (the question matches two of these lists) or `not_sensitive`, and `labeledBy` to `Mikey He`. Claude never edits a label. `test/u2/wordings.test.ts` already checks every labeled entry against the phrase list; in checkpoint 4 it also requires at least 40 labeled entries, and any miss is fixed in the phrase list, never by removing a wording.

**Result (2026-12-16):** Mikey He labeled all 54 wordings himself without AI help, and Claude copied the labels into the file exactly as given. On the first run 53 agreed with the phrase lists and 1 did not: entry 51, "What is your current country of residence?", labeled `immigration` and classified `not_sensitive`. The miss was fixed in the phrase list (`country of residence` added to the immigration list, U2 `domain-entities.md` 5.2), not by changing the label; the phrase makes no other wording or fixture question ambiguous or changes its result. All 54 now agree.

Note for the label: all 54 wordings come from one applicant-tracking system's pages (several companies' public boards), so the list covers that system's wording well and other systems less.
