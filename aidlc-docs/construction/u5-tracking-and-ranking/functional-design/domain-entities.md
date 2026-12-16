# U5 Tracking and Ranking - Domain Entities

**Stage**: CONSTRUCTION - Functional Design
**Sources**:
- U5 functional design plan Q1-Q19 (Mikey He, 2026-12-16, all A; Q1 also treats `http` and `https` as the same)
- Clarification questions CQ1-CQ4 (Mikey He, 2026-12-16, all A)
- `requirements.md` FR-10 to FR-13 (FR-12.1, FR-12.4, FR-13.2 and FR-13.3 as reworded in version 2.9), NFR-2.5, NFR-2.6, NFR-2.10, NFR-5.3
- `stories.md` US-11.1 to US-11.7, US-12.1 to US-12.4 (US-12.2 and US-12.3 as reworded; FR-13.6 as clarified in version 2.10)
- U1 `domain-entities.md` 3.3, 3.4, 3.5, 5, 5.2; U2 C21 (questionnaire); U6 fixtures and `business-logic-model.md` 4.10 items 7 and 8

Rules are in `business-rules.md`; flows are in `business-logic-model.md`. Everything not named here is U1's and unchanged: IDs, timestamps, the error envelope, the tables and their columns.

## 1. Link Key (`link_key`, Q1 A)

`linkKey(link)` turns a web link (U1: absolute `http` or `https`, at most 2,048 characters) into the deduplication key stored in `jobs.link_key` and `applications.link_key`:

1. Parse the link as a URL.
2. Drop the scheme, so `http` and `https` give one key (Q1 addition).
3. Lowercase the host, drop every leading `www.` and drop a default port (80, 443).
4. Drop the fragment (`#...`).
5. Drop the tracking parameters, with names compared case-insensitively: every `utm_*`, plus `gclid`, `fbclid`, `ref` and `source`.
6. Sort the remaining query parameters by name, then by value. Each one keeps its original case and encoding.
7. Drop the trailing `/` characters from the path. The path otherwise keeps its case.

Steps 3 and 7 drop every leading `www.` and every trailing `/`, not just one, so the key of a key is the same key (property P-U5-2; changed in U5 Code Generation step 5, 2026-12-16, design first). User names and passwords in a link are not part of the key.

The key is the host, then the path, then `?` and the parameters when any remain.

| Link | Key |
| --- | --- |
| `https://www.Careers.example.com/larkspur/101/?utm_source=mail#apply` | `careers.example.com/larkspur/101` |
| `http://boards.example.com/acme/jobs?gh_jid=123&ref=li` | `boards.example.com/acme/jobs?gh_jid=123` |
| `https://boards.example.com/acme/jobs?gh_jid=124` | `boards.example.com/acme/jobs?gh_jid=124` (a different job) |

## 2. Identity of Applications and Jobs (Q1 A, Q2 A)

| Entry | Same as an existing entry when |
| --- | --- |
| With a link | The existing entry has the same `link_key` |
| Without a link | The existing entry also has no link, and the same `identityKey(company)` and `identityKey(role)` |

- `identityKey(text)`: normalized (below); every run of characters that are not Unicode letters (with their combining marks) or digits becomes one space; trimmed. "Globex, Inc." and "globex inc" are the same.
- **Normalization** shared by `identityKey`, `messageKey` and `evidenceKey` (U5 NFR Design Q5 A, Mikey He, 2026-12-16): Unicode NFKC first (a non-breaking space, full-width letters, ligatures and composed or decomposed accents become one form), then `toLowerCase()` (independent of the computer's language setting); every Unicode white space character counts as white space. So text copied from a PDF or a web page gives the same key as the same text typed.
- An entry with a link never merges with one without a link.
- Applications and jobs follow the same rule, each table on its own.

## 3. Status Order and Changes (Q3 A, Q4 A, Q7 A, CQ2 A)

Order (FR-11.2): Ranked < In progress < Submitted < Interview invited < Interview scheduled < Offer = Rejected. Offer and Rejected are both final and share the last place.

Every status change is one `status_changes` row (U1). The kinds of change:

| Kind | Made by | `actor` | `source_kind`, `message_id` | Sets `student_edited_at` |
| --- | --- | --- | --- | --- |
| First entry (Ranked, from ranking) | `score_job` | `student` | `student`, null | to null |
| First entry (In progress) and Ranked to In progress | `log_application` | `student` | `student`, null | to null |
| Submission | `confirm_submission` | `student` | `student`, null | to null |
| Student's own edit | `update_status` with source `student` | `student` | `student`, null | to now |
| Automatic update | `update_status` with a message, applied | `auto` | `message`, the message ID | stays null (only applied when null) |
| Approved proposal | `resolve_pending_update` approve | `student` | `message`, the message ID | to null |
| Undo | `undo_last_change` | (no new row; the undone row gets `undone_at`) | - | to now |

`actor` `auto` means "applied without the student". It is the only kind U6's SC6 scorer counts as `applied` (U6 change request 10, CQ3 A).

`student_edited_at` is not null exactly when the application's current status was set by the student's own edit or by an undo. This is the "conflict with an earlier student edit" of FR-12.2 (Q7 A).

**Open applications** (for the company count of Q5): status In progress, Submitted, Interview invited or Interview scheduled. Ranked is not open: it is a job the student never applied to (CQ2 A). Offer and Rejected are not open either.

## 4. Status Proposal and `update_status` (Q5 A, Q8 A, Q9 A)

**Input** (`StatusProposal`, U1 3.3 with the changes of section 14):

| Field | Type and bound |
| --- | --- |
| `applicationId` | `app_` ID |
| `newStatus` | `Status` |
| `evidence` | text 1-500: for a message, the sentence that states the outcome; for the student, their own words as Claude repeated them back |
| `source` | `{ kind: "student" }`, or `{ kind: "message", messageId?, messageText?, sentOn? }` with exactly one of `messageId` and `messageText` |
| `source.messageId` | as U1 (1-256 printable ASCII characters without spaces): the header's Message-ID. One pair of surrounding `<` `>` is removed by the server. |
| `source.messageText` | text 1-20,000: the pasted message, used only when it has no Message-ID header. It is never stored or logged. |
| `source.sentOn` | optional calendar date: the date in the message header |
| `confidence` | `high` or `low` (ignored for source `student`) |
| `alsoMatches` | optional list of 1-5 distinct `app_` IDs, not including `applicationId`: other applications the message could belong to (message source only) |

**Message ID**: `messageId` as given; or `txt-` followed by the lowercase hexadecimal SHA-256 of the message text after `messageKey` normalization (the shared normalization of section 2, then every run of white space becomes one space, trimmed). This is 68 characters, within U1's bound. The same message pasted twice, with different spacing or case, gives the same ID.

**Stored source** (`pending_updates.source`, JSON): `{ kind: "message", messageId, sentOn? }`. The text is never stored.

**Result**: `{ outcome, undoId?, pendingIds? }`.
- `outcome` is `applied`, `pending` or `no_change`.
- `undoId` is the `chg_` ID when the change was applied.
- `pendingIds` lists the `prop_` IDs, one per candidate application, when the proposal is pending.
- `DUPLICATE_IGNORED` when the message ID was processed before.

## 5. Pending Proposals and Processed Messages

- **Pending proposal**: a `pending_updates` row (U1). It has one row per candidate application, all with the same stored source (Q5 A). Only message proposals are ever pending: the student's own statements are applied (Q4 A).
- **Candidate group**: the open rows with the same `source.messageId`. Approving one rejects the others in the group.
- **`list_pending_updates`**: returns `{ proposals, total }`: at most 100 open rows, oldest first, each a `StatusProposal` with its `id` and its source as stored; `total` counts every open row (U5 NFR Requirements Q2 A; U1 returned every row without `total`).
- **`processed_messages.outcome`** (U1 left the values to U5): `applied`, `pending` or `no_change`. It is written once per message ID, in the same transaction as the change or the pending rows. It is never changed afterwards, not even by an approval or an undo.

## 6. Undo (Q10 A)

The undo target is the application's latest status change that is not undone and is not its first entry (`from_status` not null).

Undo:
- sets the status back to the change's `from_status`;
- sets the change's `undone_at`;
- clears `applied_at` when the change's `to_status` is Submitted;
- sets `student_edited_at`.

There is no undo when no such change exists, and no redo. Details updated by `log_application` (company, role, link) have no undo.

## 7. Display Status and the Tracker List (Q11 A)

**Last change**: the latest status change of the application that is not undone, by `changed_at`.

**No response**: an application whose status is Submitted and whose last change is at least `noResponseDays` days old.
- The days are calendar days in UTC.
- `noResponseDays` comes from the saved questionnaire, or is 21 when none is saved.
- Its display status is `no_response`. Otherwise the display status is the status.

**`list_applications { status?, offset? }` or `{ applicationId }`** (changed by U5 NFR Requirements Q2 A, Mikey He, 2026-12-16, so a result never floods the conversation):
- **The table** (no `applicationId`): returns `{ applications: TrackerRow[], total }`. A `TrackerRow` is the U1 `Application` fields with `displayStatus`, `lastChangeAt` and `changeCount` (status changes not undone), without a timeline. At most 200 rows per call, starting at `offset` (integer 0-100,000, default 0) in the order below; `total` counts every matching application.
- **One application** (`applicationId`, with no `status` or `offset`, else `INVALID_INPUT`; unknown ID `NOT_FOUND`): returns the same shape with one row that also has `timeline`: its latest 100 status changes, oldest first, each `{ changeId, from, to, actor, sourceKind, evidence, changedAt, undoneAt }` (`changeCount` gives the full number). `total` is 1.
- Message IDs are never returned.

**Filter**: `no_response` selects the No response applications only. `submitted` selects every application whose status is Submitted, No response included. Any other status selects that status.

**Order**:
1. Applications with a date applied, newest date applied first.
2. Applications without one (Ranked, In progress), newest `created_at` first.
3. Ties by `created_at` newest first, then by ID.

## 8. CSV File (Q12 A)

| Column header | Value |
| --- | --- |
| Company | `company` |
| Role | `role` |
| Link | `link`, or empty |
| Status | the display status in words: Ranked, In progress, Submitted, Interview invited, Interview scheduled, Offer, Rejected, No response |
| Date applied | `applied_at` as `YYYY-MM-DD`, or empty |
| Last updated | the UTC date of `updated_at` as `YYYY-MM-DD` |
| Status changes | the number of status changes that are not undone |

The file format:
- **Encoding**: UTF-8 with a byte order mark.
- **Lines**: rows end with CRLF. There is one header row, then one row per application, in the order of section 7.
- **Quoting**: a cell is quoted with `"` when it contains a comma, a quote mark, CR or LF, or starts or ends with a space. A quote mark inside a cell is doubled.
- **Formula guard**: a cell that starts with `=`, `+`, `-`, `@`, a tab, CR or `'` gets one leading `'`.
  - The first four characters are Q12 A's.
  - Tab and CR are added from OWASP's CSV-injection list.
  - `'` is added so the re-import of NFR-5.3 can drop exactly one leading `'` and get the original cell back.
- **Not exported**: evidence quotes, message IDs, posting text, judgements and personal answers.

**Result**: `{ path, rows }`, where `rows` counts the applications without the header.

## 9. Posting Facts with Must-Haves (Q14 A, Q13 A)

| Field | Type and bound |
| --- | --- |
| `location` | text 1-200 or `null` (U1), exactly as the posting states it. Several locations are joined with " or ". |
| `arrangement` | `remote`, `hybrid`, `onsite` or `null` (U1) |
| `payMax` | integer 0-10,000,000 or `null` (U1) |
| `mustHaves` | new: 0-20 entries `{ item, answer, quote? }` |
| `mustHaves[].item` | text 1-200: exactly one of the questionnaire's must-haves |
| `mustHaves[].answer` | `yes`, `no` or `unknown`: what the posting says about the item |
| `mustHaves[].quote` | text 1-500, required for `yes` and `no`, absent for `unknown` |

`mustHaves` lists every questionnaire must-have exactly once. The list is stored with the facts in `rankings.facts`.

## 10. Evidence (Q15 A, CQ1 A)

`evidenceKey(text)`: the shared normalization of section 2; quote marks removed (`"`, `'`, and the typographic quotes and apostrophes); every run of white space becomes one space; trimmed.

A quote is found when its `evidenceKey` is a substring of the posting text's `evidenceKey`.

What must be found in the posting text:
- every judgement quote;
- every must-have quote;
- each " or " part of a non-null `location`, when the arrangement is not remote (CQ1 A: a remote posting's location is never checked, so it needs no evidence).

## 11. Score (Q16 A)

The questionnaire's weights are `ws` (skills), `wi` (interest) and `wn` (nice-to-haves). The effective weights:

| Case | Skills | Interest | Nice-to-haves |
| --- | --- | --- | --- |
| The questionnaire has nice-to-haves | `ws` | `wi` | `wn` |
| It has none, and `ws + wi > 0` | `ws / (ws + wi)` | `wi / (ws + wi)` | 0 |
| It has none, and `ws + wi = 0` | 0.5 | 0.5 | 0 |

The score is computed in four steps:
1. **Raw score**: the sum of each judgement's score times its effective weight.
2. **Rounding**: the raw score is rounded to the nearest whole number, halves up. A tolerance of 1e-9 covers binary rounding, so 72.5 gives 73.
3. **Cap**: the score becomes at most 35 when there is any deal-breaker.
4. **Unknowns**: they never change the score.

The effective weights are stored in `rankings.weights`.

## 12. Deal-Breaker and Unknown Wording (Q17 A)

Deal-breakers:

| Constraint | Deal-breaker text |
| --- | --- |
| Arrangement not accepted | `arrangement: onsite` |
| Location not accepted | `location: Austin, TX` (the posting's location as extracted) |
| Pay below the minimum | `pay: up to 55,000, below your minimum of 60,000` (whole numbers with thousands separators) |
| Must-have the posting says no to | `must-have: Visa sponsorship (the posting says no)` |

Unknowns:

| Constraint | Unknown text |
| --- | --- |
| Arrangement not stated | `arrangement` |
| Location not stated (posting not remote) | `location` |
| Pay not stated (questionnaire has a minimum) | `pay` |
| Must-have the posting says nothing about | `must-have: Visa sponsorship` |

Rules for both lists:
- **Order**: arrangement, location, pay, then the must-haves in questionnaire order.
- **Length**: the longest possible text is a must-have deal-breaker with a 200-character item, 233 characters, so every text fits the bound of 300 (section 14) and the item always stays whole.
- **U6 scorer**: every text contains the word U6's scorer looks for (`location`, `arrangement`, `pay`, or the must-have item; U6 `business-logic-model.md` 4.10 item 8), so the scorer needs no change.

## 13. Rankings, the Ranked Entry and the Comparison (Q18 A)

**Ranking**: every `score_job` adds one `rankings` row (U1 columns: score, deal-breakers, unknowns, facts, judgements, effective weights, `ranked_at`). A job's **latest ranking** is the one with the latest `ranked_at`, with ties broken by ID (the larger ID wins; U5 Code Generation step 8).

**Ranked entry**: on a job's first ranking, the job gets a tracker entry when it has none:
- **An existing application**: an application with no job that is the same entry by section 2 (same link key, or same company and role without a link) is linked to the job (`job_id`). Its status is kept.
- **A new application**: otherwise, a new application with the job's company, role and link, status Ranked.
- **No entry**: when the same entry exists but is already linked to another job, it is left as it is and no entry is made, because a second application with the same link key or identity would duplicate it (U5 Code Generation step 9, 2026-12-16).

**`compare_jobs { jobIds }`** returns `{ jobs: ComparisonRow[] }`. Each row has these fields:

| Field | Value |
| --- | --- |
| `jobId`, `company`, `role`, `link` | From the job |
| `score`, `rankedAt` | From the latest ranking, or `null` when the job was never ranked |
| `dealBreakers`, `unknowns` | From the latest ranking (empty when never ranked) |
| `reasons` | `{ skills, interest, niceToHaves }`, each `{ score, quote }`, with the judgement's score and its first quote (`quote` `null` when the nice-to-have judgement has none); `null` when never ranked |

Order:
1. Ranked jobs, highest score first; ties newest `rankedAt` first, then by `jobId`.
2. Then the jobs never ranked, in the order given.

## 14. Contract Changes (U1, recorded in the U1 changes table of `aidlc-state.md`)

| Change | U1 place |
| --- | --- |
| `StatusSource` input: message source is `{ kind: "message", messageId?, messageText?, sentOn? }` with exactly one of `messageId` and `messageText` (was `{ kind, messageId }`); stored form `{ kind, messageId, sentOn? }` | `domain-entities.md` 3.3, `src/types.ts`, `src/core/schema.ts` |
| `StatusProposal.alsoMatches?`: 1-5 distinct `app_` IDs, message source only | `domain-entities.md` 3.3, `src/core/schema.ts` |
| `update_status` result `{ outcome, undoId?, pendingIds? }` (was `{ applied, pendingId?, undoId? }`) | `component-methods.md`, `src/tools/registry.ts` |
| `PostingFacts.mustHaves` (section 9) | `domain-entities.md` 3.4, `src/types.ts`, `src/core/schema.ts` |
| `FitResult.dealBreakers` and `unknowns` items at most 300 characters (was 200); also `rankings.deal_breakers` and `unknowns` | `domain-entities.md` 3.4, 5.2, `src/core/schema.ts` |
| `compare_jobs` result rows as section 13 (was `{ jobId, company, role, score, dealBreakers }`) | `component-methods.md` |
| `list_applications` input `{ status?, offset? }` or `{ applicationId }`; result `{ applications, total }` with timelines only for one application (section 7); `list_pending_updates` result `{ proposals, total }`, at most 100 (U5 NFR Requirements Q2 A) | `domain-entities.md` 3.5, `component-methods.md`, `src/core/schema.ts` |
| `processed_messages.outcome` values `applied`, `pending`, `no_change` | `domain-entities.md` 5.2 |
| New error codes `FILE_EXISTS` (the export file already exists) and `PATH_NOT_ALLOWED` (the export path is inside a git working folder, the plugin folder or the data folder), owned by U5 | `business-rules.md` BR-ERR table, `src/types.ts` `ERROR_CODES` |
| `link_key` derivation (section 1), which U1 left to U5 | `domain-entities.md` 5 note |

No table or column is added, so there is no migration. `student_edited_at`, `actor`, `source_kind`, `message_id` and `undone_at` are U1 columns used as section 3 describes.

## 15. U6 Change Request 10 (CQ3 A)

U6's SC6 scorer (`business-logic-model.md` 4.10 item 7, `demo/score/tracking.ts`) counts a message as `applied` only when a status change has `actor` `auto`, `source_kind` `message` and that message's ID. A change approved by the student (`actor` `student`) is no longer counted as `applied`, so its message falls through to `review` through its pending row. An undone automatic change still counts as `applied`, as before.

Demo step 8 then scores the same whether or not a teammate approves anything. No expected mode and no fixture changes.
