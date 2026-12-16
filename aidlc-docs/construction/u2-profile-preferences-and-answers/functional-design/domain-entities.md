# U2 Profile, Preferences and Answers - Domain Entities

**Stage**: CONSTRUCTION - Functional Design (answers from Mikey He, 2026-12-16: plan Q1-Q20, clarifications CQ1-CQ3)
**Builds on**: U1 `domain-entities.md` sections 1 (formats), 3.2 and 3.4 (contract types), 3.5 (tool inputs), 5 (tables) and 6 (label table). U2 adds no table and no column; it decides what the stored values mean and what each tool returns. The three contract changes in section 10 are U1 changes, recorded in the U1 changes table of `aidlc-state.md` and made in U2 Code Generation.

## 1. Normalized Text

Two normalizations are used. Both are pure functions, idempotent (normalizing twice equals normalizing once).

| Name | Definition | Used for |
| --- | --- | --- |
| `normalizeLabel` (U1, BR-LBL-1) | NFKC, lowercase, trailing `*`, `(required)`, `(optional)` removed, every character that is not a letter or digit becomes a space, spaces collapsed and trimmed | Labels, sensitive questions (section 5), saved questions (section 4), option text (section 5) |
| `normalizeKeyText` (U2, new) | `normalizeLabel`, then accents removed (NFD, combining marks dropped) | Deduplication keys (section 2.2), company names (section 4.2) |

## 2. Profile Record (`profile_records`, C6)

### 2.1 Record

A `ProfileRecord` (U1 3.2): `id` (`rec_`), `section` (`contact`, `education`, `experience`), `fields` (1-50 entries, key `^[a-z][a-z0-9_]*$`, value text 1-1,000), `confirmed`. Stored with `dedupe_key`, `created_at`, `updated_at`. The table's row order (`rowid`) is the order records were first saved, which is résumé order (Q7 A).

Field keys per section. Claude sends these keys; any other key is kept as given (the student may confirm it), but only the keys below are known to the label table.

| Section | Keys | Format |
| --- | --- | --- |
| `contact` | `first_name`, `last_name`, `email`, `phone`, `street`, `city`, `state`, `postal_code`, `website` | Text as on the résumé; `state` as written there (for example `NY`); `website` as written, with or without `https://` |
| `education` | `school`, `degree`, `major`, `minor`, `start_date`, `graduation_date` | Dates `YYYY-MM` (Q8 A) |
| `experience` | `company`, `title`, `location`, `start_date`, `end_date` | Dates `YYYY-MM`; a job the student still holds has no `end_date` key (Q8 A) |

`full_name` is never stored: it is derived (section 3). A contact record that contains it is refused (BR-PRO-4).

### 2.2 Deduplication key (Q3 A)

| Section | `dedupe_key` |
| --- | --- |
| `contact` | `contact` (one contact record per install) |
| `education` | `education\|` + `normalizeKeyText(school)` + `\|` + `normalizeKeyText(degree)` + `\|` + `start_date` |
| `experience` | `experience\|` + `normalizeKeyText(company)` + `\|` + `normalizeKeyText(title)` + `\|` + `start_date` |

A missing part is the empty string, so an education record without a start date still has a key. The key is at most 512 characters (U1 5.2); a longer one is cut at 512 characters (the parts are bounded, so this only happens with very long names), or at 511 when the 512th character would split a surrogate pair, so the key stays valid text (Code Generation step 5, 2026-12-16).

### 2.3 Save result (`save_profile_records`)

| Field | Meaning |
| --- | --- |
| `added` | Records stored as new, unconfirmed |
| `duplicates` | Records whose key and fields equal a stored record (nothing changed) |
| `differing` | For each extracted record whose key matches a stored record but whose fields differ (Q4 A): the stored `id`, its `section`, its `confirmed` state, and the names of the keys that differ (added, removed or changed). No values: the skill already holds the extracted values and reads the stored ones with `get_profile` |
| `records` | The `id`, `section` and `confirmed` state of every record now stored, in résumé order, so the skill can show the review |

## 3. Flattened Profile (`get_profile`, C6 `flatten`)

`get_profile` returns two things:

| Part | Content |
| --- | --- |
| `records` | Every stored record (confirmed and unconfirmed) with its `id`, `section`, `fields` and `confirmed`, for the skill's review |
| `profile` | The flattened confirmed profile (U1 `Profile`, a map of key to text), the only part U3 fills from (FR-1.6) |

Flattened keys (Q7 A):
- Contact: `contact.<key>` for each confirmed contact field.
- Education and experience: `education[i].<key>` and `experience[i].<key>`, where `i` counts confirmed records of that section from 0 in résumé order, with no gaps.
- Derived: `contact.full_name` = `contact.first_name`, one space, `contact.last_name`, present only when both are confirmed (Q1 A). It is never stored and can never disagree with them.

A section that is not confirmed contributes no key; its fields stay blank and flagged when a form asks for them (US-1.2).

## 4. Saved Answer (`answers`, C8)

### 4.1 Row

`id` (`ans_`), `question` (1-500), `text` (1-5,000), `scope_kind` and `scope_value` (U1 5.2), `word_count`, `saved_at`. `word_count` is `countWords(text)` (section 6) at save time.

### 4.2 Scope (US-4.1, Q15 A)

| Scope | Matches a request when | Order |
| --- | --- | --- |
| `application` (`app_` ID) | `applicationId` equals it | 1 |
| `company` (name) | `company` is given and `companyKey(saved) = companyKey(asked)` | 2 |
| `general` | Always | 3 |

`companyKey(name)`: `normalizeKeyText(name)`, then the last word removed while it is one of `inc`, `incorporated`, `llc`, `ltd`, `limited`, `corp`, `corporation`, `co`, `company`, `plc`, `gmbh`. If removing would leave nothing, nothing is removed ("The Company" stays).

### 4.3 Find result (`find_answers`, Q14 A)

At most 5 suggestions, each `{ id, text, scope, question, wordCount, savedAt, old, overlap }`:
- `old` is true when `savedAt` is more than 6 calendar months before now (Q16 A, section 7).
- `overlap` is the number of content words the saved question shares with the asked one (section 4.4).

Order: scope order (application, company, general), then higher `overlap`, then newer `savedAt`, then `id`.

### 4.4 Content words

`contentWords(question)` is the set of words of `normalizeLabel(question)` minus a fixed stop-word list (articles, pronouns, auxiliary verbs, prepositions and question words: `a`, `an`, `the`, `and`, `or`, `of`, `to`, `in`, `on`, `at`, `for`, `with`, `about`, `from`, `by`, `as`, `is`, `are`, `was`, `were`, `be`, `been`, `do`, `does`, `did`, `you`, `your`, `yours`, `we`, `our`, `us`, `i`, `me`, `my`, `it`, `its`, `this`, `that`, `these`, `those`, `what`, `why`, `how`, `which`, `who`, `when`, `where`, `please`, `would`, `will`, `can`, `could`, `should`). The list is fixed in code and tested.

### 4.5 Check result (`check_answer`)

`{ wordCount, wordLimit?, fits }`, where `fits` is true when no limit is given or `wordCount <= wordLimit`.

## 5. Sensitive Answer and Category Patterns (`sensitive_answers`, C9)

### 5.1 Row

One row per `SensitiveCategory` (U1 3.2): `category`, `id` (`sen_`), `question` (the wording the student answered, for display), `answer` (the student's fixed answer, 1-200), `saved_at`. Work authorization and sponsorship are separate categories with separate rows, never one (Q12 A as changed by Mikey He): they can have opposite answers (an F-1 student on OPT is authorized now and needs sponsorship later).

### 5.2 Category phrase lists (Q12 A)

A field's question (its label, normalized with `normalizeLabel`) belongs to a category when it contains one of the category's phrases as whole words. The lists are fixed in code; Claude cannot add to or remove from them.

| Category | Phrases (normalized, whole words) |
| --- | --- |
| `sponsorship` | `sponsorship`, `sponsor`, `visa sponsorship`, `h 1b`, `h1b`, `employment visa` |
| `work_authorization` | `authorized to work`, `authorised to work`, `authorization to work`, `work authorization`, `legally eligible to work`, `eligible to work`, `right to work` |
| `gender` | `gender`, `sex` |
| `race_ethnicity` | `race`, `ethnicity`, `ethnic`, `hispanic or latino`, `hispanic latino` |
| `veteran` | `veteran`, `protected veteran`, `military service` |
| `disability` | `disability`, `disabled` |

### 5.3 Classification result

`classify(field, claudeMarkedSensitive?)` returns one of:

| Result | When | Effect |
| --- | --- | --- |
| A category | The question matches exactly one category's phrases | Filled only from that category's fixed answer (section 5.4) |
| `ambiguous` | The question matches phrases of two or more categories (for example "authorized to work in the United States without sponsorship", CQ2 A) | Blank and flagged; Claude never combines answers |
| `sensitive_unknown` | No phrase matches, but Claude marked the field sensitive | Blank and flagged (Claude may only add restriction) |
| `null` | No phrase matches and Claude did not mark it | Not sensitive; the normal fill plan applies |

### 5.4 Option match (Q13 A)

`answerFor(field, category)` with saved answer `s` (normalized `n(s)`) and the field's options:
- An option `o` matches when `n(o) = n(s)`, or the original option text starts with the saved answer's text followed by a comma (both trimmed, ignoring case), and `n(s)` is a whole-word prefix of `n(o)` ("Yes" matches "Yes, I have a disability"; "No" does not match "None of the above"). Ignoring case here was decided in Code Generation step 7 (2026-12-16): `n` already ignores case, so a saved "yes" is treated like "Yes".
- Exactly one option must match; the result is that option's original text. Zero or two or more matches give `null` (blank and flagged).
- A text box (field type `text` or `textarea`) with no options is filled with the saved answer's text as is. A choice field (select, radio, combobox, checkbox) whose options are unknown is left blank and flagged (Code Generation step 7, 2026-12-16: filling it could only guess).
- No saved answer gives `null`. "I prefer not to answer" or "Decline to answer" is chosen only when that is the student's saved answer (FR-3.3).

## 6. Word Count (shared, Q17 A)

`countWords(text)` = the number of runs of non-white-space characters (`/\S+/g`). It is the same function the U6 scorer uses for SC5; it moves from `server/demo/score/normalize.ts` to `server/src/core/words.ts`, and the scorer imports it (section 10).

## 7. Answer Age (Q16 A)

`isOld(savedAt, now)` is true when `savedAt` is earlier than `now` minus 6 calendar months, computed in UTC on the calendar date and time. When the day does not exist in the earlier month (for example 31 August minus 6 months), the last day of that month is used (28 or 29 February).

## 8. Registered Document (`documents`, C7)

One row per `DocumentKind` (U1 5): `kind`, `id` (`doc_`), `path` (absolute, as given), `file_name` (the path's last part), `size_bytes`, `sha256`, `registered_at`. Registering a kind again replaces its row (US-1.4, FR-1.8). The file itself is never copied (FR-1.3).

| Kind | Accepted types (Q9 A) | Recognized by |
| --- | --- | --- |
| `resume` | PDF | Extension `.pdf` (any case) and the first bytes `%PDF-` |
| `cover_letter` | PDF or DOCX | `.pdf` with `%PDF-`, or `.docx` with the ZIP signature `PK` 0x03 0x04 |

Size 1 byte to 10 MB (10,485,760 bytes); an empty file is refused.

`get_document` result: `{ fileName, path, size, sha256 }` when the file is there and unchanged; otherwise `FILE_MISSING` or `FILE_CHANGED` (US-9.1).

## 9. Questionnaire (`questionnaire`, C21)

The stored `Questionnaire` (U1 3.4) always has `weights` and `noResponseDays`. On save (Q19 A):

| Input | Stored |
| --- | --- |
| `weights` given | As given, if each is 0-1 and they add up to 1 within 0.001; otherwise `WEIGHTS_INVALID` |
| `weights` omitted, a questionnaire stored | The stored weights |
| `weights` omitted, none stored | Defaults: skills 0.5, interest 0.3, nice-to-haves 0.2 (FR-10.2) |
| `noResponseDays` given | As given (1-365) |
| `noResponseDays` omitted | The stored value, or the default 21 when none is stored |

Every other field is replaced by the input, so the skill always sends the whole questionnaire after reading it with `get_questionnaire`. `get_questionnaire` with none stored returns `QUESTIONNAIRE_MISSING`.

## 10. Contract Changes (U1, made in U2 Code Generation)

| Change | Where | Reason |
| --- | --- | --- |
| `confirm_profile_section` gets an optional `remove`: 1-100 `rec_` IDs, unique, not also in `edits` | `src/core/schema.ts`, U1 `domain-entities.md` 3.5 | Q5 A |
| Label table entries: `contact.full_name` (`full name`), `contact.street` (`street`, `street address`, `address line 1`), `contact.city` (`city`), `contact.state` (`state`, `state province`), `contact.postal_code` (`zip`, `zip code`, `postal code`, `zip postal code`), `contact.website` (`website`, `personal website`); bare `address` stays out | `src/core/labels.ts`, U1 `domain-entities.md` 6.2 | Q1 A, CQ1 A. Integrity rule BR-LBL-5 still holds: each label maps to one key, and none is a section heading |
| `countWords` moves to `src/core/words.ts`; the U6 scorer imports it instead of its own `wordCount` | `src/core/words.ts`, `demo/score/normalize.ts` | Q17 A |

A form's State field that lists full names ("New York") while the profile holds `NY` is matched by U3's option rules, not by the label table (CQ1, Mikey He).
