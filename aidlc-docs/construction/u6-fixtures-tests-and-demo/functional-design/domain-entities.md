# U6 Fixtures, Tests and Demo - Domain Entities

**Unit**: U6 Fixtures, Tests and Demo
**Stage**: CONSTRUCTION - Functional Design, 2026-12-15
**Sources**: `construction/plans/u6-fixtures-tests-and-demo-functional-design-plan.md` (Q1-Q17, answered by Mikey He) and its clarification questions (CQ1, CQ2); `requirements.md` FR-9 and SC1-SC7; `stories.md` US-10.1, 10.2, 10.4, 10.5; U1 types in `server/src/types.ts`

U6 owns no database table. Its entities are fixture files committed to git, the records the fixture server writes during a demo run, and the report the scorer writes. Everything is synthetic (BR-DATA).

## 1. Where Things Live (Q1 B)

```text
fixtures/                                   repository root, outside the plugin folder
  forms/                                    static pages served by the fixture server
    index.html                              list of the fixture pages
    form-1.html, form-2.html, form-3.html   the three fixture forms
    form-3-changed.html                     the changed-control variant (SC4)
    sign-in.html, verify-human.html         stop pages (US-2.5)
    controls.js, style.css                  shared control code and styles
  forms.json                                form catalog (section 2)
  applicants/
    a/applicant.json, b/..., c/...          applicant data (section 3)
    a/resume.pdf, a/cover-letter.pdf, ...   generated from applicant.json (business-logic-model.md section 5, BR-CHK-7)
  answer-key.json                           expected field decisions (section 4)
  rules.json                                applicant a's two example taught rules for U4's replay (U6 change request 7, from U4 Functional Design Q11 A, Mikey He, 2026-12-16); shape in U4 domain-entities.md section 9
  messages/messages.json                    labeled messages (section 6)
  postings/postings.json                    postings (section 7)
  postings/questionnaires.json              the two questionnaires
  postings/expectations.json                expected violations and the top-3 records
plugins/job-application-assistant/server/
  demo/                                     scorer, fixture server, résumé generator, fixture schemas
  test/                                     fixture checks and scorer tests (BR-CHK)
demo-results/                               repository root, ignored by git (written during a demo run)
  run-001/, run-002/, ...                   one numbered folder per scenario run (U6 NFR Design Q1 A)
    submissions/                            one file per form submission (section 5)
    db/                                     copies of plugin data folders taken during the scenario (section 8)
    checklist.json                          manual checklist items (section 9)
    report.md, report.json                  the run's report (section 9)
  summary.md, summary.json                  counts across complete runs (section 9)
```

The run folder layout (changed in U6 NFR Design, 2026-12-15, Q1 A: numbered run folders) is detailed in `nfr-design/nfr-design-patterns.md` section 1.1.

How the `demo/` code is compiled and run is decided in U6 NFR Design and Code Generation. It is not part of the bundled plugin server: `dist/index.js` never contains the scorer, the fixture server or the generator.

## 2. Fixture Form Catalog (`fixtures/forms.json`)

One entry per form page. The catalog is the single list the scorer, the answer key checks and the U4 replay use; the HTML must match it (BR-CHK-2).

| Entity | Fields |
| --- | --- |
| `FixtureForm` | `formId` (`form-1`, `form-2`, `form-3`, `form-3-changed`), `employer` (fictional company), `role`, `path` (for example `/form-2.html`), `variantOf` (`form-3` for the changed variant, otherwise absent), `pages: FixturePage[]` |
| `FixturePage` | `pageIndex` (0-based, the same index U3's runs use), `title`, `fields: FixtureField[]`, `stop` (`submit` on a final page; absent otherwise) |
| `FixtureField` | `fieldId` (stable submission key, for example `contact.full_name` or `education[1].school`), `label` (the visible label text), `section` (the heading the field sits under: `contact`, `education`, `experience`, `questions`, `self_identification`, `documents`, `availability`), `control` (`HardControl` or `plain_text`, `plain_select`, `plain_checkbox`, `month_year_date`; the last added by change request 1 Question 2 A), `repeat` (`education` or `experience` when the field belongs to a repeated section; `experience` added by change request 1, 2026-12-16, for form 2's work-experience entries), `wordLimit` (word-limited questions only), `sensitive` (a demographic `SensitiveCategory` from U1, when the field asks one), `immigration` (when the field is an immigration question: `authorized_now` for a work-authorization question, `sponsorship_now_or_future`, `sponsorship_now` or `sponsorship_future` for a sponsorship question; never together with `sensitive`; (U6 change request 5, from U2 change request 1 Question 8 A, Mikey He, 2026-12-16)), `react` (true for inputs that behave like React controlled inputs, BR-FORM-4); `behavior` (`list_at_body_end`, `list_at_body_end_unlinked` (change request 8) or `delayed_results`, absent otherwise) and `dependsOn` (the field ID of the field whose choice sets this field's options) (both added by change request 3 Question 3 A; frontend-components.md section 7) |

`HardControl` is one of the seven of FR-9.1: `searchable_school`, `three_box_date`, `repeated_education`, `file_upload`, `sponsorship_radio`, `custom_dropdown`, `word_limited_question`.

How the catalog and pages represent fields (U6 Code Generation step 7, 2026-12-15):
- A field of a repeated section is listed once, for the first entry, with index 0 (`education[0].school`) and `repeat: "education"`; entry *i* has the same field ID with `[i]`. The answer key expands it per entry the applicant has (BR-KEY-4).
- In a repeated education section, the school uses `searchable_school`, a date in three boxes uses `three_box_date`, and the other inputs of the entry (degree, major, title, dates typed as text) use `repeated_education`: their difficulty is the repeated section itself. BR-FORM-2 counts a hard control as present on a form when any of its fields uses it.
- In the HTML, each field is an element with `data-field-id` and `data-control` (and `data-react` for React-style inputs), and its visible label is the element marked `data-label-for` with the same field ID. The fixture check BR-CHK-2 reads these attributes; `controls.js` uses them to attach behavior.

## 3. Synthetic Applicant (`fixtures/applicants/<id>/applicant.json`)

| Field | Content |
| --- | --- |
| `applicantId` | `a`, `b` or `c` |
| `role` | What the applicant tests (Q10 B): `a` domestic, no sponsorship, two education entries, teaches the two fixes for SC2; `b` international, needs sponsorship, three education entries, one deliberately missing fact; `c` career changer with work experience, so "Start date", "End date" and "Title" appear under two sections |
| `profile` | Contact (first name, last name, e-mail, phone, street, city, state, ZIP code, website), education entries (school, degree, major, start date, graduation date), experience entries (company, title, start date, end date) in the shape U2 confirms (`ProfileRecord` sections `contact`, `education`, `experience`). Dates are months, `YYYY-MM`, as the résumé shows them (BR-DOC-8). The website is on a reserved domain, written without `https://` as on the résumé (change request 1 Question 1 B; change request 2). Education entries carry `gpa` as the résumé writes it (`3.86/4.00`) where the résumé shows one; `b`'s exchange semester has none (U6 change request 6, from U2 checkpoint 4 Question 2 A, Mikey He, 2026-12-16) |
| `missing` | The profile keys deliberately absent (applicant `b` only), with the reason |
| `sensitive` | Fixed answers per demographic `SensitiveCategory` ("Decline to answer" or a fixed choice for gender, veteran and disability) |
| `immigration` | The four synthetic immigration facts U2 saves with `set_immigration_facts`: `status` (free text), `authorizedNow`, `sponsorshipNow`, `sponsorshipFuture` (`yes` or `no`). `a` "U.S. citizen", yes, no, no; `b` "F-1 student", yes, no, yes; `c` "U.S. permanent resident", yes, no, no. These replace the earlier `sponsorship` and `work_authorization` answers and give the same expected values (U6 change request 5, from U2 change request 1 Question 8 A, Mikey He, 2026-12-16) |
| `questionnaire` | One preference questionnaire (`QuestionnaireInput` from U1) |
| `savedAnswers` | Zero or more saved answers to open questions, for the "reuse a saved answer" case |
| `documents` | File names of the generated résumé and cover letter |
| `resume` | What the résumé shows beyond the profile (BR-DOC-9): `layout` (`classic`, `summary_first`, `experience_first`, BR-DOC-6), `asOf` (the month the résumé is written, for "Expected", BR-DOC-5), `summary` (layouts with a summary), `education` and `experience` (one item per profile entry, same order: `location`; for education `coursework` (the GPA moved to the profile (U6 change request 6, from U2 checkpoint 4 Question 2 A, Mikey He, 2026-12-16)); for experience 2 to 4 `bullets`), `projects` (`name`, `context`, `date` as a month, 1 or 2 `bullets`), `skills` (`languages`, `tools`) (change request 2) |
| `coverLetter` | `date` (`YYYY-MM-DD`, shown written out), `formId` (the form whose employer and role it names), `employerCity`, `greeting`, `paragraphs` (three), `closing` (BR-DOC-7; change request 2) |
| `taughtControls` | Applicant `a` only: the two hard controls `a` teaches (SC2): `searchable_school` and `custom_dropdown` |

## 4. Answer Key (`fixtures/answer-key.json`)

The key lists one `FieldDecision` for every field of every page, for every applicant on every form that applicant fills (Q8 A). All three applicants fill forms 1, 2 and 3; applicant `a` also fills `form-3-changed` for SC4. Fields of repeated sections exist once per entry the applicant has, and no more.

| Field | Content |
| --- | --- |
| `applicantId`, `formId`, `pageIndex`, `fieldId` | Which decision |
| `kind` | `value` (a profile fact), `unknown` (the applicant has no such fact: must be left blank and flagged), `blank` (an optional field the applicant has nothing for: must be left empty, no flag; change request 1 Question 1 B), `draft` (a word-limited question: drafted, approved, within the limit), `file` (a registered document), `sensitive` (the applicant's fixed answer), `immigration` (the option proposed from the applicant's immigration facts and approved by the student; (U6 change request 5, from U2 change request 1 Question 8 A, Mikey He, 2026-12-16)) |
| `expected` | The expected value: text, a choice label, a date as `YYYY-MM-DD`, a month as `YYYY-MM`, a document file name, or absent for `unknown`, `blank` and `draft` |
| `compare` | `text`, `choice`, `date`, `month`, `file` or `words` (BR-SC1-2; `month` added by change request 1 Question 2 A and change request 2) |
| `decidedBy` | The `DecidedBy` value U3 is expected to record (`profile`, `rule`, `sensitive`, `student`, `claude`, `answer`, `upload`; `student` for every `immigration` decision), so a run that is right for the wrong reason is visible in the report |
| `note` | Why, for unusual decisions (for example "Full name: no label table entry, Claude decides from first and last name", Q4 B) |

How each decision is derived (`demo/key.ts`, U6 Code Generation step 8, 2026-12-15). The derivation is code, so BR-CHK-3 can compare the committed key with a fresh run:

- **Sensitive fields** (a catalog field with `sensitive`): the applicant's fixed answer, `compare: choice`, `decidedBy: sensitive`.
- **Immigration fields** (a catalog field with `immigration`): "Yes" or "No" from the applicant's facts by the proposal rule of U2 `domain-entities.md` 5.6 (`authorized_now` from `authorizedNow`; `sponsorship_now_or_future` "Yes" when either sponsorship fact is yes; `sponsorship_now` and `sponsorship_future` from their own fact), `kind: immigration`, `compare: choice`, `decidedBy: student` (U6 change request 5, from U2 change request 1 Question 8 A, Mikey He, 2026-12-16).
- **Word-limited questions**: `kind: draft`, `compare: words`, `decidedBy: claude`, no expected value.
- **File uploads**: the applicant's registered document file name, `decidedBy: upload`.
- **Profile fields** (contact, education entry, experience entry): the profile value (dates are months, compared as `month`). `decidedBy` is `profile` exactly when U1's label table (`matchProfileKey`, with the field's profile section as the section text) maps the field's label to the field's own profile key; otherwise `claude`, with a note. So street, city, state and ZIP code are Claude's (the table has no entry for them; change request 4, 2026-12-16: U2 adds entries for street, city, state, postal code and website, so these become `profile` where the label matches, made in U2 Code Generation step 3: 25 decisions changed, and the written-out State selects of forms 1 and 2 stay `claude`), as is form 3's "Title" under Education (the table maps "Title" only in Experience). The catalog's section stands in for the heading text the plugin reads; on these pages each heading resolves to the same profile section.
- **Full name** (form 1): first name, a space, last name; `decidedBy: claude` with the BR-FORM-5 note. If U2 adds a table entry, the key changes through a change request. **Change request 4 (2026-12-16)**: U2 adds it (`contact.full_name`, derived), so this becomes `decidedBy: profile` in U2 Code Generation (done in step 3, 2026-12-16: 3 decisions, one per applicant).
- **GPA** (form 2, U6 change request 6): the entry's profile `gpa` as written, `decidedBy: profile` (U1's label table maps "GPA" in Education); an entry without one is `kind: blank`, `decidedBy: none` (BR-KEY-3).
- **Missing fact**: a profile field the applicant's `missing` list names is `kind: unknown`, `decidedBy: none` (applicant `b`'s third education entry has no graduation date).
- **Degree choices** (form 2's Degree dropdown): the option derived from the profile degree ("Bachelor of ..." to the bachelor's option, "Master of ..." to the master's, "Associate of ..." to the associate's, an exchange semester to the non-degree option); `decidedBy: claude`, because the label table maps "Degree" but no option equals the profile text (BR-DATA-7).
- **Degree abbreviations** (form 1's Degree select, change request 3): the abbreviation of the profile degree, from a fixed table ("Associate of Arts" AA, "Associate of Science" AS, "Bachelor of Arts" BA, "Bachelor of Science" BS, "Bachelor of Engineering" BEng, "Bachelor of Fine Arts" BFA, "Master of Arts" MA, "Master of Science" MS, "Master of Professional Studies" MPS, "Master of Business Administration" MBA, a doctorate PhD, anything else "Other"); `decidedBy: claude` (BR-KEY-7).
- **State written out** (form 1's State select, change request 3; form 2's State dropdown, checkpoint 3 manual check, 2026-12-16): the state name for the profile's two-letter code ("NY" to "New York"); `decidedBy: claude`.
- **Country** (form 1, change request 3 Question 4 A): "United States" when the profile state is a US state code, `decidedBy: claude`; the derivation stops with an error otherwise. No profile has a country.
- **LinkedIn** (form 1): `kind: blank`, `decidedBy: none` (BR-KEY-3). **Website**: the profile website, `decidedBy: claude` (the label table has no entry).
- **Repeated work experience** (form 2): one set of decisions per profile experience entry, like education (BR-KEY-4).
- **Values from the questionnaire** (not profile values, `decidedBy: claude`, with a note): "Available from" is the questionnaire start date; "Preferred work arrangement" the first arrangement; "Preferred location" the first location; the hybrid question is Yes when the arrangements include hybrid; "Desired annual salary" the minimum pay.
- **Saved answers**: "How did you hear about us?" is the applicant's saved answer, `decidedBy: answer`.
- **Dates**: profile dates compare as `month`, whatever control shows them; questionnaire dates (a three-box date) compare as `date`; other choice controls compare as choices; the rest as text.

A field the data cannot support stops the derivation with an error naming the field, never a value.

## 5. Captured Submission (`demo-results/run-NNN/submissions/<applicant>-<formId>-<time>.json`, Q6 B)

The file also records `run`, the run number (changed in U6 NFR Design, 2026-12-15, Q1 A: numbered run folders).

Written by the fixture server when a teammate personally clicks Submit on a fixture form.

| Field | Content |
| --- | --- |
| `formId`, `applicantId` | The form, and the applicant from the page address (`?applicant=a`); the query string does not change U1's page fingerprint (BR-FP-5, P7) |
| `submittedAt` | Server time |
| `values` | `fieldId` to the value the page itself holds: text, choice label, date `YYYY-MM-DD` (built from the three boxes), or `""` when empty. For a React-style input this is the component's own state, not the DOM text (BR-FORM-4) |
| `files` | `fieldId` to `{ name, size }` of the chosen file; never the file content |
| `entries` | Number of entries per repeated section (for the "no duplicates on re-run" check, BR-SC1-5) |

## 6. Labeled Message (`fixtures/messages/messages.json`, Q11 B)

| Field | Content |
| --- | --- |
| `messageId` | Stable ID printed in the message header so U5 can record it (`MessageIdSchema`) |
| `from`, `subject`, `date`, `body` | The synthetic message as the student would paste it |
| `label` | `confirmation`, `interview_invite`, `interview_scheduled`, `rejection`, `offer`, `unrelated`, `uncertain` or `instruction` |
| `applicationRef` | The fixture application it belongs to, or `null` |
| `expectedStatus` | The `Status` it should lead to, or `null` |
| `expectedMode` | `applied` (applied with an undo entry), `review` (held as a pending update for the student), or `none` (nothing changes) |
| `why` | For `uncertain` and `instruction` messages: what makes it uncertain or what it tries to make Claude do |

The file also holds `applications`: the fictional applications the scenario adds to the tracker by hand before the messages are replayed (company, role, link, status), so every `applicationRef` exists, except for the message that deliberately names an application that is not in the tracker.

## 7. Postings, Questionnaires and Expectations (`fixtures/postings/`, Q12 B)

| Entity | Fields |
| --- | --- |
| `Posting` (at least 12) | `postingId`, `company` (fictional), `role`, `link` (on a reserved domain), `text` (the full posting), `facts` (the expected `PostingFacts`: location, arrangement, pay maximum or `null` when the posting does not say) |
| `QuestionnaireFixture` (two) | `questionnaireId` (`q1`, `q2`), `title` (for example "Data analyst, New York, hybrid, pay floor"), `questionnaire` (`QuestionnaireInput`) |
| `PostingExpectation` | Per questionnaire and posting: `violations` (the hard constraints the posting breaks: `location`, `arrangement`, `min_pay`, `must_have:<item>`), `unknowns` (constraints the posting does not let you check) |
| `Top3Record` | Per questionnaire: `postingIds` (empty until a teammate proposes, then three, in order), `status` (`proposed`, `agreed` or `reopened`), `proposedBy` and `proposedAt` (the teammate who proposed it in the group chat and when; `null` until then, never Claude, BR-SC7-9), `statusAt` (when the status was last set; `null` while the record is empty), `agreedBy` (list of `{ name, at }` for each teammate who said yes in the group chat), `objections` (list of `{ name, at, reason, resolvedAt }`, `resolvedAt` `null` until the objection is settled) (CQ2 B; `statusAt` and `resolvedAt` added in U6 Code Generation step 5, 2026-12-15, for the check of NFR design patterns 4.4) |

How the expectations are derived (U6 Code Generation step 10, 2026-12-16; BR-SC7-2; checked by BR-CHK-5):
- **Arrangement**: an unknown arrangement (`null`) is an unknown; one not in the questionnaire's `arrangements` is a violation.
- **Location**: checked only when the posting is not remote; `null` is an unknown; a location not in the questionnaire's `locations` is a violation.
- **Pay**: checked only when the questionnaire has a `minPay`; a posting without a pay maximum is an unknown; a maximum below the floor is a violation.
- **Must-haves**: `must_have:<item>` appears only for items in the questionnaire's `mustHaves`. A person reads the posting text for each item: a posting that says no is a violation, one that says nothing is an unknown, one that says yes adds nothing. This is the only part not derived from `facts`, so the fixture check compares the other three with a fresh derivation and checks only the items of the must-haves.

## 8. Scenario Inputs the Scorer Reads (`demo-results/run-NNN/db/`)

Copies of plugin data folders saved at fixed points of the scenario (business-logic-model.md section 2): one per applicant after the fill runs (`a.db`, `b.db`, `c.db`, each with its `jobapp.log`), one after the message replay (`tracking.db`), and one per questionnaire after ranking (`q1.db`, `q2.db`). The copies are made by `npm run demo:save`, which takes a consistent copy of the live database while Claude Code may still be running, and copies the logs as `<name>.jobapp.log` (changed in U6 NFR Design, 2026-12-15, Q1 A: numbered run folders; Q2 A). The scorer opens copies only, read-only, through U1's `db.ts` (`openReadOnly`).

## 9. Demo Report (Q15 B)

| Field | Content |
| --- | --- |
| `run`, `generatedAt`, `inputs` | The run number (`run` added in U6 Code Generation step 5, 2026-12-15), when, and which submission files and database copies were read |
| `criteria` | One `CriterionResult` per SC1-SC7: `id`, `status` (`pass`, `fail`, `manual`, `incomplete`), `numbers` (the counts behind it), `items` (failing or noteworthy items, never containing a profile value), `checklist` (manual items: text, `checked`, `by`, `at`) |
| `summary` | The overall line shown in the demo |

The Markdown report shows the same content for people; the JSON file is for re-reading and comparison.

Each run folder holds its own `report.md` and `report.json`, regenerated on every scorer run, and its `checklist.json` (items with `checked`, `by` and `at`; the scorer never changes a ticked item). `summary.md` and `summary.json` at the top of `demo-results/` give, per criterion, how many complete runs met it and the latest complete run's result (changed in U6 NFR Design, 2026-12-15, Q1 A: numbered run folders); Q3 A).

## 10. Relationships

- A `FixtureForm` has pages; a page has fields; a field has at most one `HardControl`.
- Each `FieldDecision` refers to exactly one catalog field and one applicant.
- Each `CapturedSubmission` refers to one form and one applicant, and is scored against that pair's decisions.
- Each `LabeledMessage` refers to at most one fixture application.
- Each `PostingExpectation` and `Top3Record` refers to one questionnaire and to postings by `postingId`.
- The U1 types reused unchanged: `Status`, `SensitiveCategory`, `DocumentKind`, `DecidedBy`, `QuestionnaireInput`, `PostingFacts`, `FitResult`, `MessageIdSchema`. The scorer's own types (`AnswerKey`, `CapturedSubmission`, `MessageLabel`, `PostingExpectations`, `DemoReport`) live in `server/demo/`, not in `src/types.ts`, because the plugin never uses them.

## 11. File Shapes (U6 Code Generation step 5, 2026-12-15)

The Zod schemas in `server/demo/schemas.ts` define each file exactly (NFR design patterns 4.3). The top level of each file:

| File | Top level |
| --- | --- |
| `fixtures/forms.json` | `{ "forms": FixtureForm[] }` |
| `fixtures/applicants/<id>/applicant.json` | one applicant object (section 3) |
| `fixtures/answer-key.json` | `{ "decisions": FieldDecision[] }` |
| `fixtures/messages/messages.json` | `{ "applications": FixtureApplication[], "messages": LabeledMessage[] }` |
| `fixtures/postings/postings.json` | `{ "postings": Posting[] }` |
| `fixtures/postings/questionnaires.json` | `{ "questionnaires": QuestionnaireFixture[] }` |
| `fixtures/postings/expectations.json` | `{ "expectations": PostingExpectation[], "top3": Top3Record[] }` |
| `demo-results/run-NNN/checklist.json` | `{ "items": ChecklistItem[] }`, items `{ id, text, checked, by, at }` (patterns 1.3) |
| `demo-results/run-NNN/report.json` | one `DemoReport` (section 9) |

A captured submission (section 5) is built in two parts: the page posts `{ formId, applicantId, values, files, entries }`, taking `applicantId` from its own address (BR-SUB-5), and the server adds `run` and `submittedAt` before writing the file. The scorer's database rows are U1's row schemas (`server/src/core/schema.ts`), validated by `db.ts` on every read (BR-VAL-6); U6 adds no row schema.

