# U2 Profile, Preferences and Answers - Business Logic Model

**Stage**: CONSTRUCTION - Functional Design
**Rules**: `business-rules.md` (BR-PRO, BR-REG, BR-SEN, BR-ANS, BR-QST, BR-DEL, BR-SKL, BR-PRIV); entities in `domain-entities.md`.

## 1. Where the Logic Lives

| Component | Kind | Logic |
| --- | --- | --- |
| C1 Set-Up-Profile Skill | Instructions for Claude (`skills/set-up-profile/SKILL.md`) | The conversation in section 2; path cleanup; section review; questionnaire; sensitive answers; delete confirmation |
| C6 Profile Service | Pure core plus one database module | Deduplication keys, comparing records, flattening; saving and confirming in transactions |
| C7 Document Registry | Shell (file system) | Path, type, size and hash checks |
| C8 Answer Service | Pure core plus one database module | Scope, content words, ranking, age, word count; saving with deduplication |
| C9 Sensitive Answer Guard | Pure core plus one database module | Phrase lists, classification, option match; storing fixed answers |
| C21 Questionnaire Service | Pure core plus one database module | Weight check and defaults; storing |

The pure parts (`normalizeKeyText`, `dedupeKey`, `diffKeys`, `flatten`, `companyKey`, `contentWords`, `rankAnswers`, `isOld`, `countWords`, `classify`, `answerFor`, `applyQuestionnaireDefaults`) take no database, file or clock; the current time is passed in. They carry the properties of `business-rules.md` section 9. Only `src/db.ts` imports `node:sqlite` (U1 rule).

## 2. The Set-Up-Profile Conversation (C1)

```mermaid
flowchart TD
    A[Student starts setup] --> B[Ask for the resume: drag the PDF or type its path]
    B --> C[Clean the path and call register_document resume]
    C -->|refused| B
    C -->|ok| D[Claude reads the PDF and calls save_profile_records]
    D --> E{Any differing records?}
    E -->|yes| F[Show stored and resume versions; student picks]
    E -->|no| G[Review contact: ask for missing street, city, state, postal code]
    F --> G
    G --> H[confirm_profile_section contact]
    H --> I[Review and confirm education]
    I --> J[Review and confirm experience]
    J --> K[Optional: register the cover letter]
    K --> L[Questionnaire: get, edit, save_questionnaire]
    L --> M[Immigration facts: four questions, then set_immigration_facts]
    M --> M2[Demographic answers: set_sensitive_answer per category the student chooses]
    M2 --> N[Summary of what is set and what is still open]
```

Text alternative: the student gives the résumé (dragged or typed path); the skill cleans the path and registers it, asking again if it is refused. Claude reads the PDF and saves the extracted records. If a stored record differs from the résumé, the skill shows both versions and the student picks. The skill reviews the contact section (asking for a missing street, city, state or postal code), then education, then experience, confirming each. Then it offers to register a cover letter, takes the questionnaire, asks the four immigration facts and saves them together, sets the demographic answers the student chooses to set, and ends with a summary.

Steps in detail:

1. **Résumé** (US-1.1, BR-SKL-1, BR-SKL-2). The skill asks for the résumé and says the path can be typed if dragging fails. It cleans the path (quotes, Windows backslashes and spaces such as OneDrive folders, `~` and `\ ` on macOS and Linux) and calls `register_document` with `kind: resume`. A refusal (`FILE_TYPE_REJECTED`, `FILE_TOO_LARGE`, `FILE_MISSING`, `INVALID_INPUT` for a relative path) is explained in plain words and the student tries again.
2. **Extraction** (US-1.2, BR-PRO-1). Claude reads the PDF and sends one record per education entry (every school attended, with or without a degree; `degree` is the credential line the résumé gives, such as "Exchange Semester") and per job, and one contact record, in résumé order, with dates as `YYYY-MM` and no `end_date` for a current job.
3. **Differences** (US-1.3, BR-SKL-5). For each record in `differing`, the skill reads the stored record with `get_profile` and shows both versions; taking the résumé's version is an edit in the section's confirmation.
4. **Section review** (US-1.2, BR-SKL-3, BR-SKL-4). For each section in order, the skill shows the records, takes corrections (whole records, so a wrong key can be dropped), removals, and, for contact, the missing address values, then calls `confirm_profile_section` with `edits` and `remove`. The student can stop and leave a section unconfirmed; its fields are then never filled.
5. **Cover letter** (US-1.4). Optional; same path handling; PDF or DOCX; replaces an earlier one.
6. **Questionnaire** (US-1.5, BR-QST). The skill reads the current questionnaire (if any), asks the FR-10.1 questions, shows the weights as percentages (default 50/30/20) and the No response cutoff (default 21 days), shows the whole questionnaire back and saves it on the student's yes (BR-QST-6).
7. **Immigration facts and demographic answers** (US-3.1, BR-IMM-1, BR-SEN-1, BR-SEN-2; rewritten by change request 1). The skill asks four separate questions: the current status in the student's own words, authorized to work now (yes or no), needs sponsorship now (yes or no), will need sponsorship in the future (yes or no). It saves them together with `set_immigration_facts` only when all four are answered, and explains that every immigration question on a form will be shown for approval before anything is typed. The student may skip the facts; immigration fields are then left blank and flagged. Then, for each demographic category the student chooses to answer (gender, race or ethnicity, veteran status, disability, sexual orientation, transgender identity, pronouns), the skill records the question as the student saw it and their answer. Categories the student skips stay unset; the skill does not offer a default.
8. **Summary**. What is confirmed, what is unconfirmed, which documents are registered, whether the questionnaire is saved, whether the immigration facts are saved (without their values), which demographic categories are set. No values are repeated beyond what the student just confirmed.

Re-running setup (US-1.3) follows the same steps: unchanged records are duplicates, a new job is a new unconfirmed record in an already confirmed section (it is used only after that section is confirmed again), and a corrected record is never overwritten.

Deleting (US-8.1, BR-DEL): the skill lists what is deleted and what is not, asks the student to type `delete`, and only then calls `delete_my_data` with `confirm: true`. On success it says the data is deleted and, from then on, reuses nothing from earlier in the conversation (BR-SKL-9). On `DELETE_INCOMPLETE` it says the deletion is not complete and asks the student to close every other Claude Code session and ask again (U1 BR-DEL-6).

Checking a document (US-1.1, BR-SKL-8): when the student asks whether a document is still registered, or a step needs it, the skill calls `get_document` and reports its answer; `FILE_MISSING` and `FILE_CHANGED` lead to registering the file again. It never runs its own command to look at the file.

## 3. Tool Logic

### 3.1 `save_profile_records` (C6)
1. Refuse `full_name` in a contact record and any date not `YYYY-MM` (BR-PRO-4, BR-PRO-6).
2. In one write transaction, for each record in order: compute its key; look it up (stored rows, then earlier records of this call).
3. No match: insert a new unconfirmed row with a new `rec_` ID. Equal fields: count a duplicate. Different fields: add `{ id, section, confirmed, keys }` to `differing` and change nothing.
4. Return `added`, `duplicates`, `differing` and the list of stored records' IDs, sections and states.

### 3.2 `confirm_profile_section` (C6)
1. Check every `remove` and `edits` ID exists, belongs to the section, and is not in both lists (BR-PRO-8).
2. In one write transaction: delete the removed records; replace each edited record's fields and recompute its key (BR-PRO-9: a clash fails the call); mark every remaining record of the section confirmed and set `updated_at`.
3. Return the numbers confirmed, removed and edited (BR-PRO-7).

### 3.3 `get_profile` (C6)
Read all records in `rowid` order; return them, and `flatten` of the confirmed ones (contact keys, numbered education and experience keys, derived `contact.full_name`).

### 3.4 `register_document` and `get_document` (C7)
`register_document`: stat the path (missing, folder), check the size limits, read the first 5 bytes and compare with the kind's accepted signatures and extension, hash the whole file with SHA-256 while reading it once, and store the row (replacing that kind). `get_document`: read the row (`NOT_FOUND` if none), stat the file (`FILE_MISSING`), compare size, then hash and compare (`FILE_CHANGED`), then return the path.

### 3.5 `set_sensitive_answer`, `set_immigration_facts`, `get_immigration_facts` (C9)
`set_sensitive_answer`: store or replace the demographic category's row with a new `sen_` ID when there was none. Return nothing personal (`{ category }`).

`set_immigration_facts` (change request 1): replace the single row (`id` 1) with the four facts and `saved_at`, in one write transaction. Return `{ saved: true }`. `get_immigration_facts`: return the row as `{ facts: { status, authorizedNow, sponsorshipNow, sponsorshipFuture, savedAt } }`, or `{ facts: null }` when none is saved.

The guard's `classify` and `answerFor` are used by U3's fill planner (C10) when planning a field: a field in a demographic category is filled only by `answerFor`; `ambiguous`, `sensitive_unknown` and a null answer give a blank, flagged field marked `decidedBy: sensitive`. A field classified `immigration` is planned as action `immigration` (no value): Claude proposes from `get_immigration_facts` (`domain-entities.md` 5.6), the student approves before the batch, and the approved value is read back with `decidedBy: student` (change request 1).

### 3.6 `find_answers`, `check_answer`, `save_answer` (C8)
`find_answers`: read all answers; keep those in scope and within the word limit; compute `overlap` with `contentWords`; drop zero overlap; sort (scope, overlap, newer, id); take 5; mark `old`. `check_answer`: `countWords` and the limit. `save_answer`: check the application exists for an application scope; in one write transaction look for an equal answer (normalized question, scope, exact text) and refresh its date, or insert a new one.

### 3.7 `save_questionnaire`, `get_questionnaire` (C21)
`save_questionnaire`: check the weights' sum; fill omitted weights and cutoff from the stored questionnaire or the defaults; store row 1 with `saved_at`. `get_questionnaire`: `{ questionnaire }`, row 1's data or `null` (BR-QST-4, checkpoint 4 Question 3 A).

## 4. Flows for Changed and Missing Files (US-9.1)

| Situation | `get_document` | What Claude does |
| --- | --- | --- |
| File unchanged | Path returned | U3 uploads it |
| File edited | `FILE_CHANGED` | The upload field is left blank and flagged; Claude tells the student the résumé changed since it was registered and asks whether to register the current file (BR-REG-7). Nothing is uploaded until it is registered again |
| File moved or deleted | `FILE_MISSING` | The field is flagged; Claude asks for the new path and registers it |
| No document of that kind | `NOT_FOUND` | The field is flagged; Claude offers to register one |

## 5. How U2 Is Used by Other Units

| Unit | Uses |
| --- | --- |
| U3 Fill Planner and Skills | `get_profile` (flattened confirmed profile and the new label table entries), `classify` and `answerFor` for sensitive fields, the planned action `immigration`, `get_immigration_facts` for the proposal, the approval step before the fill batch, the review-list group "approved by you" and the run-log counts (change request 1), `get_document` before uploads, `find_answers`, `check_answer` and `save_answer` in the drafting flow |
| U5 Tracking and Ranking | `get_questionnaire` (weights, preferences, No response cutoff); application IDs for application-scoped answers |
| U6 Fixtures, Tests and Demo | SC1 (the answer key now expects "Full name" and the five contact fields from the label table, change request 4; the immigration fields become `student` decisions derived from each applicant's facts, change request 5), SC3 (no profile values in logs), SC5 (shared `countWords`), SC7 (questionnaire) |
| U1 | The contract changes of `domain-entities.md` section 10 (three from Functional Design, five from change request 1) |

## 6. Open Items for Code Generation

- U6-TEST-4 (from U6 NFR Requirements, Mikey He, 2026-12-15): a teammate checks once by hand that Claude reads every value of each fixture résumé correctly, and records it in U2's Code Generation summary.
- U6 change request 4 (raised with this design, Q1 A and CQ1 A): the answer key's "Full name" field and the street, city, state, postal code and website fields change to `decidedBy: profile` where the field's label is in the new table entries; form 1's written-out State select stays `claude` (option matching is U3's, CQ1). Made in U2 Code Generation after the label table entries, with the fixture checks rerun.
- U6 change request 5 (from U2 Code Generation change request 1, Q8 A, Mikey He, 2026-12-16): `applicant.json` replaces the `sponsorship` and `work_authorization` answers with four synthetic immigration facts; the 20 immigration decisions of the answer key (the questions file said 16; the regenerated key also counts applicant `a`'s two on `form-3-changed`) change from kind `sensitive` to kind `immigration`, decided by `student`, with the expected option derived from the facts by `demo/key.ts` (`domain-entities.md` 5.6); the expected values do not change, so SC1 stays comparable; the manual checklist gains "every immigration field was shown for approval before it was typed".
