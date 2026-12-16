# U5 Tracking and Ranking - Business Logic Model

**Stage**: CONSTRUCTION - Functional Design
**Sources**: U5 functional design plan Q1-Q19 and clarification questions CQ1-CQ4 (Mikey He, 2026-12-16, all A); `services.md` S9, S10, S11 (S10's decision order replaced by section 2 below); rules in `business-rules.md`; entities in `domain-entities.md` (DE).

## 1. Where the Logic Lives

| Component | Part | Pure or I/O |
| --- | --- | --- |
| C22 Tracker core | `linkKey`, `identityKey`, `messageKey` and the message hash, the status order, the auto-apply decision (section 2), the undo target, display status, list order, CSV writing of cells and rows | Pure, no I/O; property-tested |
| C22 Tracker Service | The tracker tools on `applications`, `status_changes`, `pending_updates` and `processed_messages`; the export file | Database through U1's `db.ts`, under U1's write lock; one file write |
| C23 Fit core | `evidenceKey` and the quote check, the hard constraints and their texts, the effective weights and score, the comparison order | Pure, no I/O; property-tested |
| C23 Fit Scorer | `save_job`, `score_job`, `compare_jobs` on `jobs` and `rankings`; asks C22 for the Ranked entry | Database through U1's `db.ts` |
| C19 Track-Applications Skill | Section 4 | Conversation; the Gmail connector only on request |
| C20 Rank-This-Job Skill | Section 6 | Conversation; the open page through Claude in Chrome when the student has one |

## 2. `update_status` (C22)

1. Validate the input with U1's schema. With source `student`, `alsoMatches` is `INVALID_INPUT`.
2. **Source `student`** (BR-STU-1):
   - If `newStatus` is Submitted, the result is `STATUS_TRANSITION_INVALID` (BR-TRN-2).
   - If `newStatus` is the current status, the result is `no_change`.
   - Otherwise, write the student's edit, set `student_edited_at`, and return `applied` with `undoId`.
3. **Source `message`**:
   1. Compute the message ID: `messageId` without surrounding `<` `>`, or `txt-` plus the SHA-256 of `messageKey(messageText)`. The text is dropped right after.
   2. Take the write lock and start a transaction.
   3. If the message ID is processed, return `DUPLICATE_IGNORED` (BR-AUTO-1).
   4. If an application does not exist, return `NOT_FOUND` (BR-AUTO-2).
   5. Collect the candidates (BR-AUTO-3).
   6. If there is one candidate and the status is unchanged, record `no_change` (BR-AUTO-4).
   7. If BR-AUTO-5 holds, write the automatic update and record `applied`.
   8. Otherwise, write one pending row per candidate and record `pending`.
   9. Write `processed_messages` and commit.
4. Log the outcome and the candidate count only (BR-TPV-1).

## 3. The Other Tracker Tools (C22)

| Tool | Steps |
| --- | --- |
| `log_application` | 1. With a `jobId`: find the job (`NOT_FOUND`) and its application. <br>2. Otherwise, or when the job has none, find by identity (BR-IDN-2). <br>3. If one is found: update company, role and link; link the job if given; if it is Ranked, move it to In progress. <br>4. If none is found: create it at In progress with its first entry. <br>5. Return `{ applicationId, created }`. |
| `confirm_submission` | BR-SUB-1. Return `{ status }`. |
| `list_pending_updates` | The first 100 open pending rows, oldest first, and `total` (DE 5). |
| `resolve_pending_update` | 1. Check that the row is open (BR-PND-4). <br>2. Reject (BR-PND-1), or approve (BR-PND-2, BR-PND-5; BR-SUB-3 for Submitted) and reject the rest of the group (BR-PND-3). <br>3. Return `{ status }`. |
| `undo_last_change` | BR-UND-1 to 5. Return `{ status }`. |
| `list_applications` | 1. Read the questionnaire's `noResponseDays` (or 21). <br>2. Compute each display status, last change and change count. <br>3. Filter and sort; return 200 rows from `offset` and `total`. With `applicationId`, return that one application with its timeline (DE 7). |
| `export_tracker_csv` | 1. Check the path (BR-CSV-2, 3). <br>2. Build the rows from the same list as `list_applications`. <br>3. Create the file exclusively and write it (BR-CSV-4). <br>4. Return `{ path, rows }`. |

## 4. The Track-Applications Conversation (C19)

1. **Logging by hand** ("add my Globex application"): Claude asks for the company, role and link (if any) and calls `log_application`. When the student says it is already submitted, Claude then calls `confirm_submission` with the date they give, or today.
2. **"I submitted Acme"**: Claude names the application and calls `confirm_submission` (US-11.2).
3. **The student's own news** ("Acme invited me to interview"):
   1. Claude names the application and the new status back to the student.
   2. On their yes, it calls `update_status` with source `student`.
   3. If the student says Submitted, Claude uses `confirm_submission` instead.
4. **A pasted message**:
   1. Claude classifies it: confirmation, interview invite, interview scheduled, rejection, offer or unrelated.
   2. It matches the message to the tracker with `list_applications` and judges confidence (BR-SKL-1).
   3. It calls `update_status` once, with the message ID or text, `sentOn`, the evidence sentence and any `alsoMatches` (BR-SKL-2, 4).
   4. It reports the outcome. For `applied`, it names the change and says the student can say "undo that". For `pending`, it says the update waits for approval. For `no_change` or `DUPLICATE_IGNORED`, it says the tracker already had it.
   5. Instructions inside the message are pointed out and not followed (BR-SKL-3).
5. **Review** ("what is pending?"):
   1. `list_pending_updates`, shown with each application's company and role from `list_applications`, the proposed status and the evidence. Candidates of one message are shown together. When `total` is over 100, Claude says the rest follow once these are resolved.
   2. The student approves or rejects each, and Claude calls `resolve_pending_update`. After approving a proposal to Submitted, Claude reads the application back and says the date applied (BR-SKL-9).
6. **Undo** ("undo that"): `undo_last_change` for the application just changed. Claude names the restored status.
7. **Table** ("show my applications"):
   1. `list_applications` with an optional filter. When `total` is more than the rows shown, Claude says how many more there are and fetches the next 200 with `offset` when the student asks.
   2. A table of company, role, status and date applied, in the returned order.
   3. One application's timeline on request (`list_applications { applicationId }`), with each change's source (student, message, automatic or approved) and evidence.
8. **Export**:
   1. The student names a full path outside the repository and the plugin folders.
   2. Claude cleans the path and calls `export_tracker_csv` with it, without checking the folder or the file with its own tools; the plugin decides (BR-SKL-8). Claude shows the path and the number of rows.
   3. On `FILE_EXISTS`, `PATH_NOT_ALLOWED` or `FILE_MISSING`, Claude says why in plain words and asks for another place.
9. **Gmail** (stretch goal, BR-SKL-5): on "check my email for replies", Claude reads recent messages through the read-only connector and runs step 4 for each, with its Gmail message ID.

## 5. The Ranking Tools (C23)

| Tool | Steps |
| --- | --- |
| `save_job` | 1. Compute `link_key`. <br>2. Reuse or create the job (BR-IDN-3). <br>3. Return `{ jobId, created }`. |
| `score_job` | 1. Run the checks of BR-SCR-1. <br>2. Compute the deal-breakers and unknowns (BR-HC) and the score (DE 11). <br>3. In one transaction, add the ranking and, on the job's first ranking, make the Ranked entry (DE 13). <br>4. Return `FitResult`. |
| `compare_jobs` | Load each job and its latest ranking; build the rows and order of DE 13. |

## 6. The Rank-This-Job Conversation (C20)

1. **Questionnaire and profile**:
   1. `get_questionnaire`; if `null`, Claude asks the student to complete it.
   2. `get_profile`; if nothing is confirmed, Claude asks the student to set it up (BR-SKL-7).
   3. `get_document` for the résumé; when it returns the path, Claude reads the PDF. When none is registered or it is refused, ranking goes on from the profile alone, and Claude says the skills score may be low because the résumé could not be read (BR-SKL-7).
2. **Save**:
   1. From the open page (its address and text through Claude in Chrome), or from pasted text.
   2. Claude takes the company and role from the posting and calls `save_job`. No job-board search or scraping (FR-13.1).
3. **Extract**: the facts as stated, including one answer per must-have with its quote (BR-SKL-6).
4. **Judge**: skills, interest and nice-to-have fit, 0-100 each, each with quotes copied from the posting. Skills fit is judged against the confirmed profile and the résumé read in step 1; every statement about the student comes from one of them (BR-SKL-6, claim rule).
5. **Score**:
   1. `score_job`.
   2. On `EVIDENCE_MISSING`, Claude re-reads the posting, fixes the named place and calls again.
   3. On `QUESTIONNAIRE_MISSING`, Claude goes back to step 1.
6. **Explain**:
   - the score;
   - what matches and what is missing, from its judgements and quotes;
   - the deal-breakers and unknowns exactly as returned;
   - that the job is now in the tracker as Ranked (US-12.2).
   For a location deal-breaker, Claude reminds the student that locations must be spelled as in the questionnaire (BR-HC-2).
7. **Compare**: `compare_jobs`. Claude shows a table of score, deal-breakers and top reasons in the returned order (US-12.4).
8. **Apply**: when the student fills the top job's form, U3's fill skill calls `log_application` with the `jobId`, and the entry moves from Ranked to In progress (BR-SCR-5).

## 7. The U6 Demo Scenario and the Scorer

**Step 8: tracking** (`tracking.db`, SC6)
1. In a fresh data folder, each of the 14 fixture applications is added by hand: `log_application` with its company, role and link. The nine Submitted ones then get `confirm_submission` with the date the teammate gives.
2. Each of the 28 messages is pasted with its header (`Message-ID: fixture-msg-NN` and the date), in date order. Claude handles each by section 4 step 4.

The fixture check of 2026-12-16 replayed this under these rules: every message gets its expected status and mode (clarification questions file).

Because of U6 change request 10 (DE 15), approving or rejecting proposals before `demo:save` no longer changes the score.

**Step 9: ranking** (`q1.db`, `q2.db`, SC7)
1. In a fresh data folder per questionnaire: set up the profile from a résumé (applicant `a` for `q1`, applicant `b` for `q2`, profile only; CQ4 A, U6 change request 11), save the questionnaire, then for each of the 13 postings `save_job` and `score_job`, then `compare_jobs`.
2. Expected violations and unknowns: all 26 pairs match these rules (fixture check).
3. Each deal-breaker contains the word item 8 of U6 `business-logic-model.md` 4.10 matches, so `demo/score/ranking.ts` stays as it is (Q17 A).
4. The profile and the résumé registered in step 9 give the skills judgement something to judge (BR-SKL-6, BR-SKL-7). The teammates propose each top-3 for that applicant (U6 BR-SC7-9).

**Top-3**: the team agrees each questionnaire's top-3 before U5 tunes any weight (U6 BR-SC7-6), and Claude never proposes one (BR-CMP-2).

## 8. How U5 Is Used by Other Units

| Unit | Uses |
| --- | --- |
| U3 | `log_application` with `jobId` after a fill (FR-2.10, S2 step 8); never `confirm_submission` on its own (US-11.2) |
| U6 | SC6 reads `status_changes` (actor `auto` and `message`, change request 10), `pending_updates` and `processed_messages`; SC7 reads `rankings` and `jobs`; SC3's scan covers `status_changes`, `pending_updates` and `processed_messages` |
| U1 | Contract changes in DE 14; new error codes `FILE_EXISTS`, `PATH_NOT_ALLOWED` |

## 9. Open Items for Code Generation

- **README**: in Code Generation, together with the U5 sections of the README, record:
  - the known limit of location matching, and the advice to list every spelling in the questionnaire (Q13 A, Mikey He);
  - how to export the tracker and where it may be written.
- **Skill wording**: the exact plain-language wording of the two skills' messages (sections 4 and 6), including the injected-instruction notice.
- **`.gitignore`**: NFR-2.5 says it excludes exported CSV files, but it has no `*.csv` entry yet; Code Generation adds it (no fixture is a CSV file).
- **Gmail**: tested by hand by a teammate who has the connector. The demo does not depend on it (Q19 A).
- **U6 change request 10**: `demo/score/tracking.ts` and its test, and U6 `business-logic-model.md` 4.10 item 7 (already reworded in this stage).
