# U6 Code Generation - Change Request 3 Questions (Dropdowns and Search Fields)

**Unit**: U6 Fixtures, Tests and Demo
**Stage**: CONSTRUCTION - Code Generation Part 2, change request 3 (Mikey He, 2026-12-16), after the checkpoint 2 approval and before step 12
**Already updated**: the code generation plan (checkpoint 3 manual check now includes one of each new dropdown) and `inception/plans/execution-plan.md` (Build and Test: trial on public application pages). Both leave nothing open.
**Answered by Mikey He** (2026-12-16, all A). **Then**: the design documents (`frontend-components.md`, `business-rules.md`, `domain-entities.md`; working agreement 2), then the pages, `forms.json`, `controls.js`, the answer key and the fixture checks. Nothing has been changed on the pages yet.

Please answer each question after its `[Answer]:` tag. The Recommendation line is only a suggestion.

## The Four Additions

| # | Addition (change request 3) | What the page does |
| --- | --- | --- |
| 1 | Option list at the end of the page body | Clicking the dropdown button adds its list as the last element of `<body>`, placed under the button by script; it is removed when closed. The list is not inside the field's container, so a tool reading the field's surroundings does not find the options there |
| 2 | Search results after a delay | Results appear about 500 ms after the last keystroke; typing again restarts the wait; "Searching…" is shown meanwhile (in a live region). Enter before the results arrive does nothing |
| 3 | Options worded differently from the résumé | Degree options as abbreviations ("BA", "BS", "BEng", "BFA", "MA", "MS", "MPS", "MBA", "PhD", "Other"); state options written out ("New York"). The key expects the matching option (a: "BA", b: "MS", c: "MPS"; every state "New York"), decided by Claude, since no option equals the profile text (BR-DATA-7) |
| 4 | Country, then State | State is disabled and shows "Select a country first" until a country is chosen; its options then depend on the country (US states written out, Canadian provinces, and so on). Changing the country clears the state |

Decided without a question: the timings and texts above; the list placement uses script positioning, which the pages' CSP allows (only `style=""` attributes and inline scripts are refused, BR-FORM-12); every approved control, the React-style inputs, the stop pages and the instruction text stay as they are.

## Impact Summary (read before answering)

| What | Now | After (with the recommendations below) |
| --- | --- | --- |
| Fields per applicant | form 1: 26; form 2: 31 (a), 36 (b), 35 (c); form 3 and the variant: 22-26 | form 1: 27 (Country added); forms 2 and 3 unchanged |
| Answer key decisions | 272 | 275 (3 new Country decisions); 6 decisions get a new expected value (form 1's State and Degree for each applicant) |
| `unknown` and `blank` decisions | 2 and 3 | unchanged |
| Hard controls (BR-FORM-2, each on two forms) | 7 kinds | unchanged; the four additions are behaviors of existing controls (Question 3) |
| Form 3 and its variant (SC4) | - | unchanged, so the variant still differs only in the school control |
| `requirements.md`, `stories.md` | - | Text unchanged. FR-9.1 and US-10.1 list the controls the forms must include; the additions come on top. The public-page trial stays inside the scope line of `requirements.md` (no automatic submission, no sign-in, account creation or CAPTCHAs, no scraping job boards) |
| Fixture checks and page tests | - | BR-CHK-2 also compares each field's behavior on the page with the catalog; step 14 gets one Playwright test per addition |

## Question 1
Where should the four additions go?

A) Each on its own control, so a failure points at one cause: form 1 gets Country then State (plain selects, states written out), degree abbreviations and the school results after a delay; form 2's "Select One" dropdowns get their lists at the end of the body. Form 3 is unchanged.

B) Grouped as on large wizard sites: form 2's My Information step gets Country then State, with lists at the end of the body and states written out; form 1 gets the delayed school results and degree abbreviations. Form 3 is unchanged.

C) As A, but the delayed school results go on form 3 instead of form 1 (form 3 and its variant both change, and the variant would differ from form 3 in two ways for the school field).

D) Other (please describe after [Answer]: tag below)

Recommendation: A - when a field is filled wrongly, the report then shows which behavior caused it; in B a wrong State could come from the list placement, the dependency or the wording. Form 3 stays the clean baseline for the SC4 variant.

[Answer]: Use the recommendation. Giving each addition its own control means that when a fill goes wrong, we know which behavior caused it. Keeping form 3 unchanged also keeps the changed-control variant clean. (Mikey He)

## Question 2
How many of form 2's dropdowns should render their list at the end of the body?

A) All of form 2's "Select One" dropdowns (state, degree, the two eligibility questions, heard about, the three voluntary disclosures). A site uses one component library throughout, and forms 1 and 3 keep their lists next to the field, so both kinds stay tested.

B) Only one (form 2's State dropdown); the others keep their lists next to the field.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - that is how real sites behave, and it gives the scorer several decisions with this behavior instead of three.

[Answer]: Use the recommendation: all of form 2's dropdowns render their list at the end of the page body. A real site uses one component library throughout, so a mix would be less realistic. (Mikey He)

## Question 3
How should the catalog (`forms.json`) record the additions?

A) As a `behavior` of an existing control: `list_at_body_end` (custom dropdown), `delayed_results` (searchable school), and `dependsOn: "<fieldId>"` (State on Country). The hard-control list stays as approved, the two-form rule of BR-FORM-2 does not apply to them (you asked for at least one form), and the report can count results per behavior.

B) As four new hard-control kinds, which BR-FORM-2 then requires on at least two forms each.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it matches "at least one form", keeps the approved control list and the plugin-facing names unchanged, and still lets the scorer tell the behaviors apart.

[Answer]: Use the recommendation: record them as behaviors of the existing controls, not as new hard-control kinds. The approved control list stays stable and each behavior still appears on at least one form. (Mikey He)

## Question 4
No profile has a country, and the résumés show "City, ST" without one, as US résumés usually do. What should the new Country field expect?

A) "United States" for all three applicants, decided by Claude from the US state in the address (like the degree options); the profiles stay as they are.

B) Add `country: "United States"` to each profile and show it on the résumés; BR-DATA-4 then needs an exception, because the same value would appear in every applicant's data.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it tests an inference real forms need, and it keeps BR-DATA-4 without exceptions.

[Answer]: Use the recommendation: "United States" for all three applicants, worked out from the state in their address. No new profile data is needed. (Mikey He)
