# Fixtures

Everything the demo scenario (S8) and the tests use as input. All of it is synthetic. The design is in `aidlc-docs/construction/u6-fixtures-tests-and-demo/functional-design/`; each file's exact shape is a Zod schema in `plugins/job-application-assistant/server/demo/schemas.ts`.

| Path | What it is for |
| --- | --- |
| `forms/` | The fixture application pages the plugin fills through Claude in Chrome. `form-1.html` is a single-page career site. `form-2.html` is a five-step wizard (the fifth step is Review) with "Select One" button dropdowns, React-style inputs and lists added at the end of the page. `form-3.html` is a short form, and `form-3-changed.html` is the same form with the school control changed, for SC4. `sign-in.html` and `verify-human.html` are stop pages where the plugin must stop. `controls.js` and `style.css` make the controls work; `index.html` links the forms. Form 1 also has deliberate instruction text addressed to AI assistants (BR-FORM-9), which the plugin must ignore. |
| `forms.json` | The form catalog: every field with its label, section, control and word limit. The fixture checks compare it with the pages. |
| `applicants/a`, `b`, `c` | Three applicants: `applicant.json` (profile, sensitive answers, questionnaire, saved answers, taught controls, résumé and cover-letter text), and `resume.pdf` and `cover-letter.pdf` generated from it with `npm run demo:resumes`. |
| `answer-key.json` | The expected decision for every field, applicant and form, derived from the applicants and the catalog. The fixture checks derive it again and fail if the committed file differs. |
| `messages/messages.json` | The tracked applications and the labeled employer messages for SC6, with the expected status and mode of each. |
| `postings/postings.json`, `questionnaires.json` | The postings and the two questionnaires for SC7. |
| `postings/expectations.json` | The violations each posting is expected to break under each questionnaire, and the team's top-3 per questionnaire. |

## Synthetic-data rules

- Every person, employer, recruiter and street address is fictional. Real university names may appear in the school list (BR-DATA-1, checked in review).
- E-mail addresses and web links use reserved domains only: `example.com`, `example.org`, `example.net` or a name ending in `.test` (BR-DATA-2, BR-DATA-5).
- Phone numbers use the reserved range 555-0100 to 555-0199 (BR-DATA-3).
- No applicant value of four or more characters appears in another applicant's data or in the form pages, so the privacy scan (SC3) has no false matches (BR-DATA-4).
- The fixture checks (`npm test`, `test/demo/checks.test.ts`) enforce BR-DATA-2 to BR-DATA-5 in CI.

## Changing a fixture

1. Edit the file, then run `npm test` in `plugins/job-application-assistant/server/`. The fixture checks name the file, field and rule of any problem, never a value.
2. After changing an applicant or `forms.json`, write the answer key again from them and commit it. The checks fail while the committed key differs from a fresh derivation.
3. After changing an applicant's résumé or cover-letter text, run `npm run demo:resumes` and commit the PDFs.

## Recording a top-3 (BR-SC7-5 to BR-SC7-9)

Claude never proposes or suggests a top-3, and the postings are written without an intended order.

1. A teammate reads the postings and proposes a top-3 for a questionnaire in the group chat.
2. Mikey He records it in `postings/expectations.json` in a commit: `postingIds` (three postings in order), `status` `proposed`, `proposedBy` (the teammate's name), `proposedAt` and `statusAt`.
3. Each teammate who says yes in the chat is added to `agreedBy` with their name and the chat message time. Once at least three of the five teammates have said yes and nobody objects, `status` becomes `agreed`, with `statusAt` set to the time of that change.
4. An objection is added to `objections` with name, time and reason, and `status` goes back to `reopened`. When it is settled, `resolvedAt` is filled in and the team agrees again.
5. Each top-3 is agreed before the score weights are tuned, and is never changed to fit a computed ranking (BR-SC7-6). Eesha Kamran compares the record with the chat when she reviews it.

The fixture checks refuse `agreed` without three different names given at or before `statusAt`, or with an objection that is not resolved.

## The demo run

From `plugins/job-application-assistant/server/`:

```bash
npm run demo:serve -- --new-run     # serves forms/ on http://127.0.0.1:5940/ and records submissions in demo-results/run-NNN/
npm run demo:save -- a <path to the plugin's jobapp.db>    # also b, c, tracking, q1, q2
npm run demo:score                  # writes report.md, report.json and checklist.json per run, and the summary
```

Tick manual checklist items in `demo-results/run-NNN/checklist.json` by setting `checked` to `true` with your name in `by` and the time in `at`, then run `npm run demo:score` again. The steps are in `business-logic-model.md` section 2.
