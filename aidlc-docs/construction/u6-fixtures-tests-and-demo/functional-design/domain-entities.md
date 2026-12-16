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
    a/resume.pdf, a/cover-letter.pdf, ...   generated from applicant.json (BR-FIX-6)
  answer-key.json                           expected field decisions (section 4)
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
| `FixtureField` | `fieldId` (stable submission key, for example `contact.full_name` or `education[1].school`), `label` (the visible label text), `section` (the heading the field sits under: `contact`, `education`, `experience`, `questions`, `self_identification`, `documents`, `availability`), `control` (`HardControl` or `plain_text`, `plain_select`, `plain_checkbox`), `repeat` (`education` when the field belongs to a repeated section), `wordLimit` (word-limited questions only), `sensitive` (a `SensitiveCategory` from U1, when the field asks one), `react` (true for inputs that behave like React controlled inputs, BR-FORM-4) |

`HardControl` is one of the seven of FR-9.1: `searchable_school`, `three_box_date`, `repeated_education`, `file_upload`, `sponsorship_radio`, `custom_dropdown`, `word_limited_question`.

## 3. Synthetic Applicant (`fixtures/applicants/<id>/applicant.json`)

| Field | Content |
| --- | --- |
| `applicantId` | `a`, `b` or `c` |
| `role` | What the applicant tests (Q10 B): `a` domestic, no sponsorship, two education entries, teaches the two fixes for SC2; `b` international, needs sponsorship, three education entries, one deliberately missing fact; `c` career changer with work experience, so "Start date", "End date" and "Title" appear under two sections |
| `profile` | Contact (first name, last name, e-mail, phone, city), education entries (school, degree, major, start date, graduation date), experience entries (company, title, start date, end date) in the shape U2 confirms (`ProfileRecord` sections `contact`, `education`, `experience`) |
| `missing` | The profile keys deliberately absent (applicant `b` only), with the reason |
| `sensitive` | Fixed answers per `SensitiveCategory` (sponsorship, work authorization, and "Decline to answer" or a fixed choice for gender, veteran and disability) |
| `questionnaire` | One preference questionnaire (`QuestionnaireInput` from U1) |
| `savedAnswers` | Zero or more saved answers to open questions, for the "reuse a saved answer" case |
| `documents` | File names of the generated résumé and cover letter |
| `taughtControls` | Applicant `a` only: the two hard controls `a` teaches (SC2): `searchable_school` and `custom_dropdown` |

## 4. Answer Key (`fixtures/answer-key.json`)

The key lists one `FieldDecision` for every field of every page, for every applicant on every form that applicant fills (Q8 A). All three applicants fill forms 1, 2 and 3; applicant `a` also fills `form-3-changed` for SC4. Fields of repeated sections exist once per entry the applicant has, and no more.

| Field | Content |
| --- | --- |
| `applicantId`, `formId`, `pageIndex`, `fieldId` | Which decision |
| `kind` | `value` (a profile fact), `unknown` (the applicant has no such fact: must be left blank and flagged), `draft` (a word-limited question: drafted, approved, within the limit), `file` (a registered document), `sensitive` (the applicant's fixed answer) |
| `expected` | The expected value: text, a choice label, a date as `YYYY-MM-DD`, a document file name, or absent for `unknown` and `draft` |
| `compare` | `text`, `choice`, `date`, `file` or `words` (BR-SC1-2) |
| `decidedBy` | The `DecidedBy` value U3 is expected to record (`profile`, `rule`, `sensitive`, `claude`, `answer`, `upload`), so a run that is right for the wrong reason is visible in the report |
| `note` | Why, for unusual decisions (for example "Full name: no label table entry, Claude decides from first and last name", Q4 B) |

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

