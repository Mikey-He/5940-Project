# U6 Fixtures, Tests and Demo - NFR Requirements Plan

**Unit**: U6 Fixtures, Tests and Demo (owner Mikey He, reviewer Eesha Kamran)
**Stage**: CONSTRUCTION - NFR Requirements
**Inputs**: `construction/u6-fixtures-tests-and-demo/functional-design/` (approved by Mikey He 2026-12-15); `requirements.md` NFR-1 to NFR-6 and SC1-SC7; `tech-env.md`; U1's `nfr-requirements/` and `nfr-design/` (the shared stack, CI and test setup)
**Enabled extensions**: Security Baseline (full); Property-Based Testing (Partial: PBT-02, 03, 07, 08, 09 blocking)

## Plan

- [x] Step 1 - Analyze the U6 functional design (below, 2026-12-15)
- [x] Step 2 - Mikey He answers the questions below; answers checked for gaps and contradictions; clarification questions if needed
  - 2026-12-15: all 10 answered A by Mikey He; no vague answers or contradictions, so no clarification questions.
- [x] Step 3 - `construction/u6-fixtures-tests-and-demo/nfr-requirements/nfr-requirements.md`: performance, reliability, security, compatibility, maintainability, testability and usability requirements for the fixtures, fixture server and scorer, with traceability
- [x] Step 4 - `construction/u6-fixtures-tests-and-demo/nfr-requirements/tech-stack-decisions.md`: how `server/demo/` is built and run, test tools, any dependency added, CI changes
- [x] Step 5 - Requirements and stories impact check (working agreement 1); extension compliance summary; completion message; Mikey He's approval
  - 2026-12-15: both documents written. Impact check: no change to `requirements.md` or `stories.md` (U6's 80% scorer coverage is stricter than NFR-5.2's 70% minimum; nothing else touches a requirement). Follow-on updates: U1 `tech-stack-decisions.md` notes that `@playwright/test` arrives with U6, not U4; `unit-of-work.md` carries the manual résumé check (U6-TEST-4) and the "Full name" decision into U2. Waiting for Mikey He's approval.

## Analysis of the Functional Design (Step 1)

Already fixed and not asked again:
- **Stack and checks from U1**: TypeScript 5.9 strict on Node 22.13 or later, ES modules; Vitest and fast-check with seeded runs (100 per pull request, 1000 nightly); ESLint, Prettier, `npm audit`, the dependency check and the six-job CI matrix (Windows, macOS, Ubuntu; Node 22.13.0 and 26.15.0). U6 code in `server/demo/` and `server/test/` falls under all of them.
- **From the U6 design**: the fixture server listens on 127.0.0.1 port 5940 only, serves one folder and accepts one size-limited write (BR-SUB); fixture pages use plain JavaScript and load nothing from the network (BR-FORM-3, BR-FORM-12); fixture checks fail CI (Q17 B); all data is synthetic (BR-DATA); reports carry no values (BR-RPT-3).
- **Line endings**: `.gitattributes` keeps text files LF. Generated PDFs will be marked `binary` there, so git never changes their bytes and the "regenerate and compare" check (BR-CHK-7) gives the same result on every operating system.
- **Not in the plugin**: nothing in `server/demo/` is bundled into `dist/index.js`; the plugin's own performance budgets (U1) are unchanged.

Open points for U6, asked below: how the demo code is built and run; how the scorer opens database copies without writing to them; how the fixture pages' script-driven controls are tested; the fixture server's port in tests and when 5940 is busy; coverage for `demo/`; time budgets; résumé PDF readability; security headers on the fixture pages; browser support; and how repeated scenario runs are reported.

## Questions

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
How should the TypeScript in `server/demo/` (scorer, fixture server, résumé generator) be built and run?

A) A second esbuild build (`npm run build:demo`) writes `server/.build/demo/*.js`, which git ignores; `npm run demo:serve`, `demo:score` and `demo:resumes` build first and then run it with plain Node. Tests import the TypeScript directly through Vitest

B) Run the TypeScript directly with Node's type stripping. Node 22.13 needs an experimental flag for that, and U1's `.js` import paths do not resolve to `.ts` files, so imports from `src/` would need changes

C) Add a TypeScript runner such as `tsx` as a dev dependency

D) Other (please describe after [Answer]: tag below)

Recommendation: A - esbuild is already a dev dependency, nothing new is added, nothing generated is committed, and it works the same on Node 22.13 and 26.

[Answer]: A. esbuild is already in our dev dependencies, so a second build adds nothing new, and it behaves the same on Node 22.13 and 26. I don't want an experimental Node flag or a new runner in the demo path.

## Question 2
The scorer must read copies of plugin data folders without changing them (BR-RPT-4). U1's `open` in `src/db.ts` switches the file to WAL mode (a write), the server runs `migrate` after it, and the lint rule allows `node:sqlite` only in `src/db.ts`. How should the scorer open a copy?

A) Add `openReadOnly(path)` to `src/db.ts`: opens with SQLite's read-only flag, runs no migrations, and refuses a file whose schema version differs from the one this build knows. The scorer uses only that, and the lint rule stays as it is

B) Give `server/demo/` a lint exception and let it open SQLite itself

C) The scorer opens the copy with U1's `open` (and `migrate` for older copies), accepting that this may change the copy

D) Other (please describe after [Answer]: tag below)

Recommendation: A - one small, tested function keeps all SQLite access in one file, and a read-only handle makes "never writes to its inputs" something SQLite enforces rather than a promise.

[Answer]: A. The scorer should never be able to change the data it is judging. A read-only handle means SQLite enforces that for us, and keeping all SQLite code in db.ts keeps the lint rule we set in U1.

## Question 3
The script-driven controls (searchable school, three-box date, custom dropdown, repeated sections, React-style inputs, the submit capture) are U6 code. How should their behavior be tested?

A) Add Playwright (`@playwright/test`, already planned in `tech-env.md` for U4's replay) in U6 with Chromium only: a test per control, including that a React-style input puts its own value back when the value is set directly (BR-FORM-4) and that Submit records what the page holds. U4 then reuses the same setup. CI installs Chromium in the test jobs

B) Test the controls in Vitest with a simulated browser such as `happy-dom` or `jsdom` (a new dev dependency not in `tech-env.md`)

C) No automated tests of the pages; a teammate checks each control by hand once, and the CI checks cover only the catalog and the data (BR-CHK)

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the React-style reset only shows up in a real browser engine, Playwright is already the approved test tool for these forms, and adding it now means U4 starts with a working setup instead of a new one.

[Answer]: A. The React-style reset is the exact problem I saw in my spike, and it only shows up in a real browser engine. Playwright is already planned for U4, so setting it up now saves U4 the work.

## Question 4
The fixture server's port is 5940. How should it behave in tests, and when 5940 is already in use?

A) The port is a start option with 5940 as the default. Tests start it on a free port chosen by the system, so parallel test files never collide. When 5940 is busy in a demo run, it stops with a clear message naming the port, and does not pick another one (taught rules and the demo instructions rely on 127.0.0.1:5940)

B) Always 5940, also in tests (test files that use it run one at a time)

C) Fall back to the next free port when 5940 is busy, and print the address

D) Other (please describe after [Answer]: tag below)

Recommendation: A - tests stay fast and independent, and a demo run never ends up on a different address than the one in the scenario and the taught rules.

[Answer]: A. Tests should never fight over a port. In the demo I'd rather the server stop with a clear message than quietly move to another port, because the taught rules and the demo script both point at 127.0.0.1:5940.

## Question 5
How should line coverage apply to U6 code?

A) `server/demo/` is added to the coverage report, with at least 80% of lines for the scorer files and the 70% project minimum (NFR-5.2) for the fixture server and résumé generator. `controls.js` is covered by the Playwright tests (Question 3) and not measured

B) `server/demo/` at the 70% project minimum, like everything else

C) `server/demo/` is not measured; it is test tooling

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the scorer decides whether the project meets its success criteria, so a wrong branch there misreports the whole demo; the higher bar is cheap because the scorer is plain functions over data.

[Answer]: A. The scorer decides whether we meet our success criteria, so a bug there would misreport the whole demo. It's plain functions over data, so 80% is not hard to reach.

## Question 6
What time budgets should U6 meet?

A) Fixture checks and scorer tests (Vitest) together under 15 seconds per CI job; the Playwright control tests under 2 minutes per job including the Chromium install from cache; one scorer run on the full demo data under 10 seconds; the fixture server answers each request in under 100 ms

B) Only the scorer run time (under 1 minute); no budgets for the tests

C) No budgets; the CI runner's time limit is enough

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the fixture checks run in every pull request on six jobs, so a slow check costs everyone; the scorer must be quick enough to rerun live after ticking the checklist in the demo.

[Answer]: A. These checks run on six CI jobs for every push, so slow checks add up fast. The scorer also has to be quick enough to rerun live during the demo.

## Question 7
The résumés are generated PDFs (Q10 B). U2 will read them to set up each applicant's profile, the way a student's own résumé is read. What must the generator guarantee?

A) Plain text PDFs with uncompressed text and a standard font, so every value is stored as readable text; a CI test checks that every profile value of the applicant appears in the PDF's text, and the generator never writes dates or random IDs, so the bytes are the same every time. U2 confirms once by hand that Claude reads every value correctly

B) Same as A without the CI text check

C) Any valid PDF; U2 deals with what it can read

D) Other (please describe after [Answer]: tag below)

Recommendation: A - if a value is missing from the PDF text, applicant setup in the demo is wrong before any form is filled, and the CI check finds that in seconds.

[Answer]: A. If a value is missing from the résumé text, the applicant setup is wrong before any form is filled. A CI check catches that in seconds, and fixed bytes mean the PDFs don't show up as changed every time we regenerate them.

## Question 8
The fixture server serves pages that imitate employer sites. Which HTTP response headers should it send (SECURITY-04, adapted for a local test tool)?

A) A Content-Security-Policy that allows only the server's own scripts, styles and form posts (`default-src 'self'`, no inline scripts, `form-action 'self'`), plus `X-Content-Type-Options: nosniff`, `Referrer-Policy: no-referrer` and `Cache-Control: no-store`. The policy also enforces BR-FORM-12 (nothing loaded from the network)

B) Only `X-Content-Type-Options` and `Cache-Control`

C) No security headers; it is a local test tool

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the headers cost a few lines, and the policy turns "the pages load nothing from the network" into something the browser checks; `no-store` also keeps a teammate's browser from showing an old page after the fixtures change.

[Answer]: A. It's only a few lines, and the policy makes the browser itself enforce that the pages load nothing from the network. no-store also avoids someone testing an old page after we change a fixture.

## Question 9
Which browsers must the fixture pages work in?

A) Chrome (what Claude in Chrome drives) and Playwright's Chromium (tests and U4's replay), current stable versions only; other browsers are not tested

B) Chrome, Edge, Firefox and Safari

C) Chrome only; the Playwright tests use whatever Chromium version they get

D) Other (please describe after [Answer]: tag below)

Recommendation: A - the plugin only ever works in Chrome through Claude in Chrome, and Chromium in tests is the same engine, so other browsers add work without testing anything the plugin does.

[Answer]: A. The plugin only works in Chrome through Claude in Chrome, and Playwright's Chromium is the same engine. Testing other browsers would cost time without testing anything the plugin actually does.

## Question 10
Filling with Claude does not give the same result every time. If the demo scenario is run more than once, how are the results reported?

A) Every complete run is kept and numbered. The demo and the Build and Test summary show the latest complete run and state how many complete runs met each criterion (for example "SC1 met in 2 of 3 runs"). A run is never left out because its result was worse

B) Only the best run is shown

C) Only one run is allowed; a failed criterion stays failed

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it is honest about variation, which is a real property of the plugin, and it still lets the team fix a problem and run again.

[Answer]: A. Claude doesn't fill the same way every time, and I'd rather show that honestly than pick the best run. Keeping every run still lets us fix a problem and run again.

## Approval
Approved by Mikey He on 2026-12-15 ("I reviewed the U6 NFR requirements and tech-stack decisions and approve them. Continue to NFR Design."). Note recorded with the approval: this stage changes U1 material on the U6 branch; U1's pull request is merged before U6's, and Eesha Kamran reviews these U1 changes with U6 (`aidlc-state.md`, "U1 Material Changed on the U6 Branch"). Eesha Kamran's review of this stage is pending.
