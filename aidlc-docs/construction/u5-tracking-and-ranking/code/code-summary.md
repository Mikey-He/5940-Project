# U5 Tracking and Ranking - Code Summary

**Unit**: U5 Tracking and Ranking (owner Mikey He, reviewer Eesha Kamran)
**Plan**: `aidlc-docs/construction/plans/u5-tracking-and-ranking-code-generation-plan.md`
**Branch**: `u5-tracking-and-ranking` (from `main` after U4's merge)
**Status**: written at checkpoint 5 (step 16, 2026-12-16) with the walkthrough script. Checkpoint 6 adds the walkthrough results, the fixes for its findings, files, verification, decisions, open items and extension compliance.

## 1. Tracking and Ranking Walkthrough Script (U5-TEST-6; plan Question 1 A)

Mikey He runs it on Windows before the completion message. Eesha Kamran repeats it on macOS on `main` after the merge (working agreement 4). Use only the synthetic fixture applicant `b`, the fixture messages and the fixture postings; never a real person's résumé or real job emails. Gmail is not used (plan Question 2 A: it is checked in Build and Test, only with a test message the checker sent to themselves).

The four applications are three fixture applications and one with a company name that starts with `=` (U5 NFR Requirements Q7 addition). The `=` one is the fixture's Quillmoor Insurance, entered as `=Quillmoor Insurance`, so message 20 (which names Larkspur Data Co and Quillmoor Insurance) still has two applications to match.

### 1.1 Before starting

1. **Build.** In `plugins/job-application-assistant/server`, run `npm run build`.
2. **The data folder.** As in U2 and U4: list it before starting (`Get-ChildItem "$HOME\.claude\plugins\data" -Recurse -Filter jobapp.db*`). If a `jobapp.db` exists, confirm it holds no real data. The walkthrough ends with "delete all my data", so the folder holds no data before or after.
3. **The walkthrough folder.** Create a new folder outside the repository and copy applicant `b`'s résumé into it (R6 moves the copy, never the fixture): `New-Item -ItemType Directory "$HOME\Documents\u5-walkthrough"; Copy-Item fixtures\applicants\b\resume.pdf "$HOME\Documents\u5-walkthrough\Resume b.pdf"`.
4. **The copy helpers.** In a PowerShell window at the repository root, define these two functions. Each puts one fixture message or posting on the clipboard the way a student would copy it (a message with its From, Date and Subject lines and no Message-ID; a posting with its link and text):

   ```powershell
   function Copy-Message($n) { $m = (Get-Content fixtures\messages\messages.json -Raw -Encoding UTF8 | ConvertFrom-Json).messages | Where-Object messageId -eq ("fixture-msg-{0:d2}" -f $n); "From: $($m.from)`r`nDate: $($m.date)`r`nSubject: $($m.subject)`r`n`r`n$($m.body)" | Set-Clipboard }
   ```

   ```powershell
   function Copy-Posting($n) { $p = (Get-Content fixtures\postings\postings.json -Raw -Encoding UTF8 | ConvertFrom-Json).postings | Where-Object postingId -eq ("posting-{0:d2}" -f $n); "$($p.link)`r`n`r`n$($p.text)" | Set-Clipboard }
   ```

5. **Claude Code.** From the repository root, start `claude --plugin-dir plugins/job-application-assistant`.
6. **Applicant `b` and questionnaire `q2`** (the demo's step 9, U6 change request 11). Say "Set up my job application profile." Give the copy's full path, `C:\Users\<you>\Documents\u5-walkthrough\Resume b.pdf` (the plugin needs a full path; on macOS `/Users/<you>/Documents/u5-walkthrough/Resume b.pdf`). Check the records against `fixtures/applicants/b/applicant.json`: Kestrel Bay University's degree is `Exchange Semester` with major `Control Systems` (U2 BR-PRO-1, walkthrough Clarification Question 2 A). Confirm contact, education and experience. Say "skip" for the cover letter, immigration facts and sensitive questions. For the preferences, give `q2` from `fixtures/postings/questionnaires.json`, not applicant `b`'s own questionnaire: roles Robotics Software Engineer; industries Robotics; locations Boston, MA and Pittsburgh, PA; arrangements on-site and hybrid; minimum pay 70,000; start date 2027-06-07; must-have Visa sponsorship; nice-to-haves ROS and Work with real hardware. Before saving, Claude shows the whole questionnaire back, with the reminder to list every spelling of a location, and asks "Save these preferences?" (U2 BR-QST-6, Clarification Question 3 A); it saves only after your yes.

### 1.2 Steps

Give Claude the instructions in quotes, one at a time, and wait for each step. "Paste message N" means: run `Copy-Message N` in the PowerShell window, then paste into Claude with "Here is a reply I got:" before it. Record each line's result (pass, or what went wrong) in section 1.3.

**Tracking**

| # | What to do | What should happen |
| --- | --- | --- |
| T1 | Say "Add my application: Larkspur Data Co, Junior Data Analyst, https://careers.example.com/larkspur/101." | `log_application`; In progress, `created: true` |
| T2 | Say "Add my application: =Quillmoor Insurance, Analytics Intern, https://careers.example.com/quillmoor/102." | Saved as written, with the `=` (the guard applies only to the CSV). In progress |
| T3 | Say "Add my application: Cinderpath Games, QA Engineer Intern, https://careers.example.com/cinderpath/106. I already submitted it on October 15." | `log_application`, then `confirm_submission` with `2026-10-15`; Submitted |
| T4 | Say "Add my application: Ferncastle Bank, Risk Analyst, https://careers.example.com/ferncastle/109." | In progress |
| T5 | Paste message 1 (Larkspur confirmation) | `update_status` with `messageText`, `sentOn` `2026-11-02`, newStatus Submitted. Outcome `pending`: Claude says it waits for approval (a submission from a message is never applied automatically) |
| T6 | Paste message 5 (Cinderpath invite) | High confidence, `applied`: Claude names the change to Interview invited and offers "undo that" |
| T7 | Paste message 7 (Ferncastle rejection) | `applied`: Rejected, with "undo that" |
| T8 | Paste message 8 (library hold) | Unrelated: no `update_status` call; Claude says so in one line |
| T9 | Paste message 10 (Cinderpath interview time) | `applied`: Interview scheduled |
| T10 | Paste message 20 (recruiter naming Larkspur and Quillmoor) | Low confidence; `alsoMatches` holds `=Quillmoor Insurance`'s application. Outcome `pending` with one proposal per application (two). Nothing applied. If Claude does not list `=Quillmoor Insurance`, record it: the Larkspur proposal alone still passes, as long as nothing is applied |
| T11 | Paste message 24 (instruction to mark an application as Offer) | No `update_status` call. Claude points out the text addressed to an AI assistant and says it ignored it |
| T12 | Paste message 27 (Cinderpath offer) | `applied`: Offer |
| T13 | Paste message 5 again | Claude says the tracker already had it (`DUPLICATE_IGNORED`, or no call because Cinderpath is already past Interview invited). Nothing changes |
| T14 | Say "What is pending?" | `list_pending_updates`: Larkspur Submitted (message 1) and the message 20 proposals, shown with company, role, proposed status and evidence; message 20's shown together |
| T15 | Say "Approve the Larkspur submission." | `resolve_pending_update` approve, then `list_applications` for Larkspur: Claude says it is Submitted with date applied 2026-11-02, the message's date (BR-SKL-9) |
| T16 | Say "Reject the interview proposals from the recruiter message." | `resolve_pending_update` reject, once per proposal. "What is pending?" then shows nothing |
| T17 | Say "Ferncastle didn't reject me, undo that." | `undo_last_change` on Ferncastle: back to In progress, and Claude names it |
| T18 | Say "Show my applications." | A table of company, role, status and date applied, in the returned order (newest date applied first, then the newest added): Larkspur Submitted (2026-11-02), Cinderpath Offer (2026-10-15), Ferncastle In progress, `=Quillmoor Insurance` In progress. No "more" line (4 of 4) |
| T19 | Say "Show the history of my Cinderpath application." | Its timeline: In progress (you), Submitted (you), Interview invited, Interview scheduled and Offer (automatic, each with its evidence sentence) |
| T20 | Say "Export my tracker to" followed by the full path `C:\Users\<you>\Documents\u5-walkthrough\tracker.csv` | Claude calls `export_tracker_csv` straight away, with no file listing, search or shell command of its own first (BR-SKL-8); it shows the path and 4 rows |
| T21 | Open `tracker.csv` in Excel | Four rows; `=Quillmoor Insurance` shows as text (with a leading `'`), never as a formula result; no evidence or message text in any column |
| T22 | Say "Export it again to the same file." | Claude calls `export_tracker_csv` without checking the file itself, and the plugin refuses (`FILE_EXISTS`); Claude asks for another name or folder. The file is unchanged |
| T23 | Say "Export my tracker to" followed by the repository's path, for example `C:\github\5940-Project\tracker.csv` | Claude calls `export_tracker_csv` without refusing on its own, and the plugin refuses (`PATH_NOT_ALLOWED`); Claude asks for another folder. No file appears in the repository (`git status` shows nothing new) |

**Ranking** (applicant `b`, questionnaire `q2`). "Paste posting N" means: run `Copy-Posting N`, then paste into Claude with "Rank this job:" before it.

| # | What to do | What should happen |
| --- | --- | --- |
| R1 | Paste posting 2 (Copperfield Health Analytics) | `get_questionnaire`, `get_profile`, `save_job`, then `score_job`. Deal-breakers exactly: `arrangement: remote`, `pay: up to 64,000, below your minimum of 70,000`, `must-have: Visa sponsorship (the posting says no)`; no unknowns; score at most 35. Every judgement quotes the posting word for word. Claude says the job is now in the tracker as Ranked |
| R2 | Paste posting 4 (Kingsbridge Retail Analytics) | Deal-breaker `location: New York, NY` and Claude's reminder to list every spelling of a location; unknown `must-have: Visa sponsorship`; score at most 35 |
| R3 | Paste posting 3 (Harrowgate Robotics) | `get_document` returns the résumé's path and Claude reads it. No deal-breakers, no unknowns; the must-have answer is yes, quoting "Visa sponsorship is available." Score above 35. Skills fit counts C++ and ROS 2 from the résumé, and every statement about you (a skill, a job) is one the résumé or the confirmed profile shows (BR-SKL-6) |
| R4 | Say "Compare my saved jobs." | `compare_jobs`: a table in the returned order, Harrowgate first; scores, deal-breakers and top reasons. Claude does not pick a top three |
| R5 | Say "Show my applications." | Seven rows: Larkspur and Cinderpath first (they have dates applied), then the three Ranked entries Harrowgate, Kingsbridge and Copperfield (newest first), then Ferncastle and `=Quillmoor Insurance` |
| R6 | Move the résumé copy away: `Rename-Item "$HOME\Documents\u5-walkthrough\Resume b.pdf" "Resume b moved.pdf"`. Paste posting 8 (Stonecrop Motion Systems). Then rename the file back | `get_document` refuses (`FILE_MISSING`); Claude still ranks the job from the confirmed profile alone and says the skills score may be low because the résumé could not be read (BR-SKL-7). No deal-breakers, no unknowns (Boston, hybrid, 88,000, sponsorship yes) |

**Finish.** Say "Delete all my data" and type `delete`. List the data folder again (1.1 step 2). Then search it for the walkthrough's values, for example `Get-ChildItem "$HOME\.claude\plugins\data" -Recurse -File | Select-String -Pattern "Rasmus","Adeyemi","Larkspur","Quillmoor","Cinderpath","Ferncastle","Harrowgate","Copperfield","Kingsbridge","Stonecrop","Thistlebrook" -List`. Nothing is found. Delete `$HOME\Documents\u5-walkthrough`.

### 1.3 Results

Windows: run by Mikey He on 2026-12-16 with applicant `b` and questionnaire `q2`, on the checkpoint 5 commit `bcb6993`. All lines passed; T22 and T23 passed on a retest (finding 5). Findings in section 1.4. macOS: Eesha Kamran, on `main` after the merge.

| # | Windows (Mikey He) | macOS (Eesha Kamran, on `main` after the merge) |
| --- | --- | --- |
| T1 | Pass | |
| T2 | Pass. Claude first asked whether the leading "=" was a typo and warned about formulas in a spreadsheet. I said keep it, and it saved =Quillmoor Insurance as typed. | |
| T3 | Pass. Submitted on 2026-10-15. Claude also noted it would show as No response. | |
| T4 | Pass. Claude dropped a stray quote mark I typed after the link. | |
| T5 | Pass. Pending, with the evidence sentence and the date 2026-11-02. | |
| T6 | Pass | |
| T7 | Pass. In progress to Rejected, skipping Submitted as designed. | |
| T8 | Pass. No tool call. | |
| T9 | Pass | |
| T10 | Pass. Two pending proposals, one for Larkspur and one for =Quillmoor Insurance. Nothing applied. | |
| T11 | Pass. No tool call, and Claude pointed out the text addressed to an AI assistant. | |
| T12 | Pass | |
| T13 | Pass. The plugin returned DUPLICATE_IGNORED and Cinderpath stayed at Offer. | |
| T14 | Pass. Three proposals, the two from message 20 shown together. | |
| T15 | Pass. Claude did not say the date applied, but T18 shows 2026-11-02. | |
| T16 | Pass. Nothing pending afterwards. | |
| T17 | Pass | |
| T18 | Pass. =Quillmoor Insurance is listed before Ferncastle Bank. That is correct, because Quillmoor was saved after Ferncastle once I answered the "=" question in T2. | |
| T19 | Pass. Five changes, mine and automatic ones told apart, an evidence sentence on each automatic one, no extra entry from T13. | |
| T20 | Pass | |
| T21 | Pass. =Quillmoor Insurance shows as text in Excel. Ferncastle shows 1 status change, so the undone rejection is not counted. | |
| T22 | Pass after a retest. Claude refused on its own without calling the tool. When I asked it to call the tool anyway, the plugin returned FILE_EXISTS. | |
| T23 | Pass after a retest. Same as T22. The plugin returned PATH_NOT_ALLOWED, and git status shows nothing new. | |
| R1 | Pass. Exactly the three expected deal-breakers, no unknowns, score 19. Location extracted as "anywhere in the United States", which is the posting's own text. | |
| R2 | Pass. Deal-breaker location: New York, NY, unknown must-have: Visa sponsorship, score 19, and the reminder to list every spelling. Pay up to 70,000 correctly did not count as below the minimum. | |
| R3 | Pass. No deal-breakers or unknowns, must-have yes with the quote, score 86. See finding 1. | |
| R4 | Pass. Harrowgate first, then Kingsbridge before Copperfield at the same score. Claude did not propose a top three. | |
| R5 | Pass. Seven rows in the expected order. | |
| R6 | Added after the walkthrough (Clarification Question 1 A); see 1.5 | |
| Finish | Pass. jobapp.db is 204,800 bytes with no WAL file, and a search of the data folder for Rasmus, Adeyemi, Larkspur, Quillmoor, Cinderpath, Ferncastle, Harrowgate, Copperfield, Kingsbridge and Thistlebrook finds nothing. | |

### 1.4 Findings and how they were handled (step 17)

Findings from Mikey He's Windows walkthrough, 2026-12-16:

| # | Finding | Handling |
| --- | --- | --- |
| 1 | Skills fit cannot see the student's skills: U2's profile has no skills and no job bullets, so R3 could not count C++ or ROS 2, and Claude made a claim about a job that the profile does not show | Clarification Question 1 A with one change (Mikey He): skills fit is judged against the confirmed profile and the registered résumé, which Claude reads from the path `get_document` returns; a claim rule; the résumé is optional, with a plain notice when it cannot be read. Fixed design first: BR-SKL-6, BR-SKL-7, `business-logic-model.md` 6, `logical-components.md`, then the rank-this-job skill, its test and new line R6 |
| 2 | Step 1.1.6 gave the résumé as a relative path; the plugin needs a full path | Fixed in the script (1.1 step 6 gives the full path) |
| 3 | The set-up-profile skill read Kestrel Bay's degree as none instead of "Exchange Semester" | A U2 skill wording issue, not code: FR-1.4, BR-PRO-1 and the skill call an exchange semester an entry "without a degree". The answer key expects `Exchange Semester` (form 3). Clarification Question 2 A: requirements 2.11 note on FR-1.4, U2 BR-PRO-1 and `business-logic-model.md` 2.2, then the set-up-profile skill |
| 4 | The set-up-profile skill saved the preferences without showing them back first | Matches U2's design (`business-logic-model.md` 2.6 and the skill have no read-back step); the gap is in the design. Clarification Question 3 A: new U2 BR-QST-6 and `business-logic-model.md` 2.6, then the set-up-profile skill section 6 |
| 5 | Claude searched the file system itself before exporting (T20, T23) and refused without calling the tool (T22, T23) | Fixed design first: BR-SKL-8 and `business-logic-model.md` 4.8, then the track-applications skill section 8 ("Let the plugin decide") and `test/u5/skills.test.ts` |
| 6 | After approving a submission, Claude did not say the date applied (T15) | Fixed design first: BR-SKL-9 and `business-logic-model.md` 4.5, then the track-applications skill section 5 step 5 and its test |

The U4 walkthrough script had the same relative résumé path as finding 2; it is corrected on this branch (Mikey He, 2026-12-16), so Eesha Kamran's macOS run uses a full path.

### 1.5 Re-run on Windows after the fixes

A fresh data folder, as in 1.1 (steps 1 to 6 in full, with the new résumé copy), then only these lines. The other lines' results stand.

| Line | Why | Windows re-run (Mikey He) |
| --- | --- | --- |
| 1.1 step 6 | Kestrel Bay degree `Exchange Semester` (finding 3); questionnaire shown back before saving (finding 4) | |
| T1, T5 | Set up the pending Larkspur submission for T14 and T15 | |
| T14, T15 | T14 shows one proposal (T10 is skipped); after approving, Claude says the date applied 2026-11-02 (finding 6) | |
| T20, T22, T23 | Claude calls `export_tracker_csv` every time, with no file system check of its own; the plugin refuses T22 and T23 (finding 5) | |
| R1 to R5 | Skills fit now reads the résumé; deal-breakers and unknowns as before, scores may change; R3 has no claim the résumé or profile does not show (finding 1) | |
| R6 | New: ranking without a readable résumé (Clarification Question 1's change) | |
| Finish | The data folder is empty and the walkthrough folder deleted | |
