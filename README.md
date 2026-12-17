# Job Application Assistant

INFO 5940 · Fall 2026 · A Claude plugin that helps students apply, track and rank: it fills job applications from a confirmed profile and learns fixes for hard form controls, keeps one tracker of every application and its status, and scores how well each job posting fits.

## Team and tools

| Name | NetID |
| --- | --- |
| Tifany Martinez | tm783 |
| Liaba Gondal | lg695 |
| Eesha Kamran | ek843 |
| Chen Chen | cc3254 |
| Mikey He | ch2373 |

Video (Presentation + Demo)
https://canva.link/iq9iwh0hxwiutg8

- We follow AI-DLC v1.0.1 as our development methodology.
- Our AI coding agent is Claude Code. The AI-DLC v1.0.1 rules are committed as `CLAUDE.md` and `.aidlc-rule-details/`. `AGENTS.md` holds the same core rules so a teammate on OpenAI Codex can also follow the workflow.
- The LLM inside the product is Claude Sonnet 5.5, used through each student's own Claude plan. The plugin runs inside Claude Code, so Claude is both the model and the agent.

## Problem and rationale for using LLMs

Students applying for internships and early-career jobs repeat the same work three ways. They type the same facts into every application, while résumé parsers leave fields empty or put a degree under the wrong school, and searchable dropdowns for universities often reject pasted text. After applying, their applications scatter across portals and inboxes, so they lose track of where they applied and who replied. Before applying, they face dozens of postings with no quick, consistent way to judge which ones fit their skills, location and pay needs. Autofill extensions stop at unusual controls, spreadsheets go stale, and job boards rank for the employer, not the student.

An LLM fits because every input here is unstructured language. "Institution" and "Where did you study?" both mean the school field, and only a language model can read a label in context and pick the right profile fact. It can draft an answer to an open question within its word limit and turn a student's demonstrated fix into general steps. It can read an employer's email and tell an interview invitation from a rejection, and it can read a posting and judge how well its requirements match the student, quoting the evidence. In every case ordinary code then checks the result: it matches known fields, applies status rules, enforces hard constraints and computes the final score the same way every time.

## Planned LLM integration

The product is a Claude Code plugin with a true agentic pattern. Five skills tell Claude how to run each workflow: set up a profile and preferences, fill an application, teach a fix, track applications, and rank a job. Claude in Chrome lets Claude read and operate the employer's page in the student's own browser, and a local MCP server we write in TypeScript provides the tools. When a student says "fill this application", Claude reads the page once and sends the field labels to `plan_fill`. Code matches known fields to the confirmed profile and applies saved rules for difficult controls. Only the fields code cannot place go back to Claude. Claude fills the page in one batch, reads every value back, reports through `record_fill_result`, and logs the application in the tracker. For open questions, `find_answers` returns saved answers, and Claude drafts a new one only when nothing fits and the student approves it. When a control fails, the student demonstrates the fix once and `propose_rule` turns it into a rule with profile references in place of personal values.

For tracking, the student tells Claude about a reply or pastes an employer message. Claude classifies it and calls `update_status`, which applies a clear match with an undo entry and holds an uncertain one for the student to confirm. Reading Gmail through Claude's read-only connector is a stretch goal. For ranking, Claude extracts a posting's location, arrangement and pay and judges skills, interest and nice-to-have fit with quotes, and `score_job` checks the student's hard constraints and computes a 0–100 score.

The LLM is Claude, used through each student's own Claude plan, and we develop and test with Claude Sonnet 5.5. Claude sees the page text, pasted messages and postings, and the profile fields the current task needs. Profiles, answers, the tracker and rankings are stored only on the student's laptop.

## Project scope and feasibility

By December 16 the plugin will cover apply, track and rank on synthetic data. It turns a résumé PDF into a confirmed profile and a preference questionnaire, with the file given by drag and drop or by its path, and registers a cover letter the same way. It fills single-page and multipage forms on three fixture forms we build, including a searchable school field and repeated education entries, and uploads the registered files wherever a form asks for one. It reuses saved answers to open questions and drafts new ones with the student's approval. It learns a fix from one demonstration and reuses it on the same kind of control. Each run ends with a review list and an undo log, and the student always submits personally. Every application lands in a tracker with statuses from Ranked to Offer or Rejected, No response computed after a cutoff, a table view in chat and CSV export. Any saved posting gets a 0–100 fit score with evidence, deal-breakers capped by code, and side-by-side comparison. Sharing fixes across students, job-board searching and interview preparation stay out of this MVP.

The riskiest dependency is running Claude in Chrome and our MCP server in one session, so Mikey He tests it with a hello-world plugin as the first step of Construction. If it fails, filling falls back to a field-by-field fill sheet in chat and tracking and ranking still work, because they need no browser control. The demo tests are concrete. Three synthetic applicants complete the three fixture forms, covering at least 60 predefined field decisions. At least 20 labeled synthetic employer messages measure status accuracy, and at least 10 synthetic postings are ranked against two questionnaires, with the team checking the top-3 orderings. Real employer sites are tried separately and reported as observations.

## Collaboration plan

We meet online every two to three days and set the next meeting at the end of each session. We held one full team meeting on the problem and the LLM rationale before starting AI-DLC. Between meetings we talk on WhatsApp and track tasks in GitHub Issues. Inception runs as one shared AI-DLC workflow in which Mikey He drives Claude Code and commits while the whole team answers questions and reviews each artifact. Mikey He and Eesha Kamran lead Application Design. Tifany Martinez leads the product questions in Requirements and User Stories together with Chen Chen and Liaba Gondal. We keep `aidlc-docs/audit.md` and `aidlc-docs/aidlc-state.md` complete and fix problems through the workflow rather than by hand. During Construction Mikey He builds every unit of work with Claude Code and opens every pull request, and Eesha Kamran reviews every design and code generation step and must approve each pull request. Units are built one at a time in dependency order: foundation and contracts, fixtures and tests, profile and preferences, rule learning, tracking and ranking, then the fill planner and skills. Tifany Martinez leads the final presentation and demo video together with Chen Chen and Liaba Gondal. The work splits into five streams.

- Profile, preferences and answer store
- Fill planner and skills
- Rule learning
- Application tracking and job ranking
- Fixtures and tests

## Repository contents

| Path | What it is |
| --- | --- |
| `README.md` | This overview |
| `vision.md` | The product and its users. It also sets the MVP scope and lists open questions plus what is out of scope |
| `tech-env.md` | How the plugin is built and how it is tested. It also holds the security rules. Example code and prohibited libraries are there too |
| `CLAUDE.md`, `AGENTS.md`, `.aidlc-rule-details/` | AI-DLC v1.0.1 rule files for Claude Code (and Codex) |
| `aidlc-docs/` | Everything AI-DLC generates, including `inception/` and the two record files |
| `plugins/job-application-assistant/` | The plugin: manifest, MCP server entry, skills and the server package (`server/`) |
| `fixtures/` | Synthetic demo inputs: fixture application pages, three applicants, the answer key, messages and postings (see `fixtures/README.md`) |
| `demo-results/` | Written during a demo run: submissions, database copies, checklists and reports (ignored by git) |
| `spikes/chrome-mcp/` | The Chrome plus MCP spike plugin and its test script |
| `.github/workflows/` | CI on every pull request and a nightly property-test run |

All examples and test data are synthetic. No real résumés or personal data are committed.

## Development

The plugin's MCP server is one TypeScript package in `plugins/job-application-assistant/server/`. It needs Node.js 22.13.0 or newer (CI also tests 26.15.0) and uses only the built-in `node:sqlite` module, so nothing native is compiled.

```bash
cd plugins/job-application-assistant/server
npm ci                  # exact versions from package-lock.json
npm run build           # writes dist/index.js, which is committed
npm test                # unit, property, two-process and performance tests
npm run test:coverage   # the same with the 70% line-coverage gate
npm run typecheck && npm run lint && npm run format:check
npm run check:deps      # pins, runtime allowlist, prohibited packages, workflow pins (after a build)
```

- Rebuild and commit `dist/index.js` whenever `src/` or the lock file changes: CI rebuilds it on every job and fails if the committed file differs.
- Property tests print their seed. Replay a failure with `PBT_SEED=<seed> npm test`; `PBT_RUNS=1000` runs the nightly depth.
- To try the plugin in Claude Code, start it from the repository root with `claude --plugin-dir plugins/job-application-assistant`. The server keeps its data in the plugin's data folder (`JOBAPP_DB` in `.mcp.json`). Every tool works: profile, documents, preferences and answers (U2), filling (U3), fixes (U4), tracking and ranking (U5), and `delete_my_data`.
- Check the plugin manifest with `npx claude plugin validate --strict ..` from `server/`.

### Setting up a profile (U2)

In Claude Code, say "Set up my job application profile." The `set-up-profile` skill registers the résumé (drag the PDF in, or type its full path), reads it and saves one record per contact block, education entry (including one without a degree) and job, reviews each section with you, then registers an optional cover letter and asks the preference questionnaire, the four immigration facts and the demographic questions you choose to answer.

- **What is stored**, only in the plugin's data folder on this computer: the profile records, the path, size and SHA-256 hash of the résumé and cover letter (never a copy), the questionnaire, the immigration facts, demographic answers and saved answers. Logs never hold these values.
- **Permission prompt**: in Claude Code's default permission mode, reading a résumé stored outside the project folder (for example in OneDrive or Documents) asks you for permission first; allow it to let Claude read the file. Auto mode allowed it without asking in the Windows walkthrough (Mikey He, 2026-12-16).
- **Deleting your data**: say "Delete all my data" and type `delete` to confirm. The plugin empties every table, rewrites the database file and empties its write-ahead log, so no deleted value stays readable in `jobapp.db`, `jobapp.db-wal` or `jobapp.db-shm`. If another Claude Code session is using the plugin's data, the plugin says the deletion is not complete; close the other sessions and ask again. Your résumé and cover letter files are not touched. The operating system or an SSD may keep old disk blocks that once held the data until the device reuses them; that is outside the plugin's control.

### Filling an application (U3)

Say, for example, "Fill my application at https://...", **with the form's full address**. Claude in Chrome acts only in tabs Claude opens, so Claude opens the address in a new tab of its own and works only there. That tab has your Chrome sign-ins; if the form does not open where you left it, move it to the right page in Claude's tab. At a sign-in page, a CAPTCHA or a "verify you are human" check, Claude stops and asks you to finish it, then say "continue". It never enters a password, creates an account or solves a CAPTCHA.

- **Permission prompts**: in Claude Code's default permission mode, Claude in Chrome asks to read, click, type and run a read-only script on the site; choose the option that allows the site for the fill. In auto mode these prompts may not appear. Either way, you answer the prompts, a prompt is never your approval, and Claude asks every checkpoint in chat. Claude gives this notice at the start of every fill.
- **Your documents' folder**: Claude uploads your résumé and cover letter from the paths you registered, and reads the résumé for drafted answers. If they are outside the folder you started Claude Code in, add their folder to the session first: type `/add-dir <folder>`, or start with `claude --add-dir <folder>`. Claude Code then asks you to trust that folder; accept it. Otherwise Claude may not be allowed to read them (in auto mode it is refused), and you choose the files yourself.
- **The approval list**: before typing anything on a page, Claude shows one list. Values Claude decided, your saved answers it proposes (for example to "How did you hear about us?"), values from your saved preferences (start date, work arrangement, salary, location; marked "from your preferences"), written answers, uploads, immigration answers and sections to add are shown one by one; fields filled from your profile, a saved fix or a saved demographic answer are listed by label (ask to see any value); fields left blank are listed with the reason. Change or skip any item, then answer once. Immigration answers are proposed only from your saved facts.
- **Filling and checking**: Claude records the values the page shows first, fills the approved values in one batch, then reads every field back with a fixed read-only script and lets the plugin compare. The review list shows what was filled from where, what is flagged and why, fixes that stopped working (they are turned off at once), and fields that were already filled. Known limit: some values that look like web addresses or tokens (for example a personal website) may come back hidden when Claude reads the page; those fields are flagged "could not be checked" for you to check yourself. Known limits found on a public career page (Build and Test, 2026-12-16), each ending in a flag, never in a wrong value left unflagged: (1) some custom dropdowns (for example Greenhouse's) show the chosen option but read back as empty, so the field is flagged as different although it may be right; check it on the page. (2) A site that reformats a phone number as it is typed (for example removing the dashes) makes the phone read back as different; check it on the page. (3) Gender, ethnicity and veteran questions are left blank and flagged when the site words its options differently from your saved answers; choose those yourself. A field whose control could not take your value (a fix stopped working, the value did not stick, or the options are worded differently) ends with an offer to learn how to fill it; a field that is blank only because your profile has no value for it does not.
- **Moving on**: check the page in Claude's tab, then click the form's own Next or Save and Continue yourself and say "next page". On the last page, say "done". Claude never clicks Next, Save, Submit or any other navigation button; the one button it clicks is a section's "Add" control, after your approval, to add another education or work entry.
- **Undo**: say "undo" while the page is still shown, and Claude puts back the values the page had before. Earlier pages cannot be undone. Known limit: a chosen radio button, an uploaded file and a custom dropdown with no blank option cannot be put back to empty; Claude names each one, and you clear it yourself or leave it.
- **Never submitting**: when the run is done, Claude adds the application to your tracker as In progress (with the ranked job, if you ranked it in the same conversation) and tells you the form is ready for you to check and submit yourself. Only you mark it Submitted.
- **Without the browser**: if Claude in Chrome is not available, or fails twice on the same step, or you ask, Claude prints a fill sheet from the questions you paste, marked "not verified", for you to type in.
- **What is stored**: for each page, the site's host, field labels, what decided each field and the outcome. Never a value, an original value, an answer or the full address. Logs hold counts and timings only.
- **Testing**: `npm run test:replay` also runs the scripted fill: applicants a, b and c on the fixture forms, through the real tools and the read-back script, checked against `fixtures/answer-key.json` (Chromium; CI runs it on every change).

### Teaching a fix (U4)

When the plugin gets a hard control wrong, such as a school search box or a dropdown whose list opens elsewhere on the page, you can show Claude how to fill it once. Say, for example, "Teach a fix for the School field on https://...", **with the page's full address**: Claude in Chrome acts only in tabs Claude opens, so Claude opens the page in its own tab. If the field is on a later step of the form, move Claude's tab to that step yourself when asked; Claude never clicks Next, Submit or any button outside the field. Then tell Claude one step at a time what to do ("Type my school", "Wait for the list", "Click the matching option"). Claude does each step, leaves the field, reads the value back, shows the steps in plain words and saves them only when you say yes. Next time the plugin meets the same control, it fills it with your fix and checks the result.

- **What a fix stores**: the field's label, section and kind, and the steps, with values written as references (`{{profile.education.school}}`), the answer the plugin decides for the field (`{{field.value}}`) or one of the field's option texts. Never your own values: the plugin turns an exact profile value into its reference and refuses any other text from your profile or saved answers.
- **What cannot have a fix**: uploads, written answers, and sensitive or immigration questions.
- **Listing fixes**: say "What fixes have I saved?". A fix that fails its check during a fill is turned off at once and never turned on again; a fix you teach again for the same field replaces the earlier one. Teach a new one whenever a form changes.
- **Testing**: `npm run test:replay` runs the example fixes in `fixtures/rules.json` for applicants a, b and c on the fixture forms with the same step rules (Chromium; CI runs it on every change, timed against 90 s).

### Tracking applications (U5)

The `track-applications` skill keeps one tracker of your applications. Its statuses are Ranked, In progress, Submitted, Interview invited, Interview scheduled, Offer and Rejected. A submitted application with no change for the number of days set in your preferences (21 by default) shows as **No response**.

- **Logging**: say "Add my Globex application" and give the company, role and link. Logging the same link again (or the same company and role) updates the entry instead of making a second one. Say "I submitted Acme" to record a submission with its date. The plugin never marks an application Submitted on its own.
- **Your own news**: say "Acme invited me to interview". Claude names the application and the new status back, and saves it on your yes.
- **Pasting a reply**: paste an employer's email. Claude classifies it and sends one proposal with the sentence that states the outcome.
  - A clear message about exactly one application is applied at once, and you can say **undo that**.
  - A vague message, a recruiter or a message that could belong to several applications waits for your approval.
  - An unrelated message changes nothing, and the same message pasted twice is recorded once.
  - Text in a message that tells an assistant what to do is ignored and pointed out to you.
- **Review and undo**: say "What is pending?" to approve or reject each waiting proposal; approving a submission tells you the date applied. "Undo that" walks back one change at a time.
- **The table**: say "Show my applications" for company, role, status and date applied, newest first, 200 at a time ("show more" for the rest). Ask about one application for its history, with who made each change and the evidence.
- **Exporting**: say "Export my tracker to" followed by the full path of a new `.csv` file, for example `C:\Users\you\Documents\tracker.csv`.
  - The plugin checks the path itself. It writes only a new file, and only in a folder that exists, outside any code repository and outside the plugin's own folders.
  - It never replaces a file. An online-only cloud folder that cannot be written in 10 seconds is refused.
  - The file opens in Excel or Google Sheets. It holds company, role, link, status, dates and change counts, never evidence or message text, and a name starting with `=`, `+`, `-` or `@` is kept as text.
- **Gmail** (stretch goal): only when you ask "check my email for replies", Claude reads recent messages through Claude's own read-only Gmail connector and handles each like a pasted reply. It never sends, labels, moves or deletes mail and never checks in the background. The plugin itself has no mail code.

### Ranking jobs (U5)

The `rank-this-job` skill scores a posting you have open or paste (it never searches job boards) against your preferences.

- **First**, save your preferences and confirm your profile (`set-up-profile`). Claude also reads your registered résumé to judge your skills. If the résumé cannot be read (not registered, or the file changed or moved), it judges from your confirmed profile alone and tells you the skills score may be low.
- **The score**: Claude reads the location, arrangement, top of the pay range and an answer for each must-have exactly as the posting states them. It judges skills, interest and nice-to-have fit, each with quotes copied word for word from the posting. The plugin then checks every quote, works out the deal-breakers and unknowns, and computes a 0-100 score with your weights (default 50/30/20).
  - Any deal-breaker caps the score at 35.
  - Something the posting does not say is an unknown and does not change the score.
  - A ranked job appears in your tracker as Ranked, and moves to In progress when you apply.
- **Locations are compared as written**: case, spacing and punctuation are ignored, but "NYC" does not match "New York, NY". List every spelling you accept in your preferences.
- **Comparing**: say "Compare my saved jobs" for a table of score, deal-breakers and top reasons, highest first. Claude does not choose your top three for you.
- **Testing**: CI replays the 28 fixture messages and the 26 posting and questionnaire pairs through the real tools on every change, and scores them with the demo's SC6 and SC7 scorers.

### Fixture pages and the demo scorer (U6)

```bash
npx playwright install chromium     # once; add --with-deps on Linux
npm run test:pages                  # Playwright tests of the fixture pages in Chromium (no build needed)
npm run test:replay                 # U4's rule replay and step executor tests (Chromium)
npm run demo:serve -- --new-run     # fixture pages on http://127.0.0.1:5940/, submissions recorded in demo-results/run-NNN/
npm run demo:save -- a <path to jobapp.db>   # copy a plugin data folder into the run (a, b, c, tracking, q1, q2)
npm run demo:score                  # reports per run and a summary across runs
npm run demo:resumes                # rewrite the applicants' résumé and cover-letter PDFs
npm run demo:key                    # rewrite fixtures/answer-key.json after changing an applicant or the catalog
```

- `npm test` also runs the fixture checks and the scorer's tests; the page tests are kept apart because they need a browser.
- The demo programs live in `server/demo/` and are never part of `dist/index.js`.
- A failed page test keeps a Playwright trace in `server/test-results/`; open it with `npx playwright show-trace <file>`. CI uploads the traces as an artifact.
- The steps of a demo run, the synthetic-data rules and how the team records a top-3 are in `fixtures/README.md`.
