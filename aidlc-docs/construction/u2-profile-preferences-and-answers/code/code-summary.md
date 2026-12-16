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
| a | Windows | Mikey He | pending | pending | pending |
| b | Windows | Mikey He | pending | pending | pending |
| c | Windows | Mikey He | pending | pending | pending |
| a, b, c | macOS | Eesha Kamran | pending (before U2's merge) | pending | pending |

A wrong value or a skill step that fails is fixed design first in checkpoint 4 (step 16) and checked again.

## 2. Labeling the Wording List (U2-TEST-4; plan Question 2 A)

`server/test/fixtures/sensitive-wordings.json` holds 54 wordings that Claude copied in step 14 (question text only, from public job application pages on `job-boards.greenhouse.io` that need no sign-in; nothing was filled or submitted). It includes eight nearby ordinary questions on purpose. Every `expected` and `labeledBy` is empty.

Mikey He labels every entry himself, without AI help: set `expected` to one of `immigration` (any work-authorization, sponsorship or other immigration question; change request 1 Question 6 A), `gender`, `race_ethnicity`, `veteran`, `disability`, `sexual_orientation`, `transgender`, `pronouns`, `ambiguous` (the question matches two of these lists) or `not_sensitive`, and `labeledBy` to `Mikey He`. Claude never edits a label. `test/u2/wordings.test.ts` already checks every labeled entry against the phrase list; in checkpoint 4 it also requires at least 40 labeled entries, and any miss is fixed in the phrase list, never by removing a wording.

Note for the label: all 54 wordings come from one applicant-tracking system's pages (several companies' public boards), so the list covers that system's wording well and other systems less.
