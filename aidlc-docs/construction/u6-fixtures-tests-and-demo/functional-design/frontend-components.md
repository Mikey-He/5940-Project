# U6 Fixtures, Tests and Demo - Front-End Components (Fixture Pages)

**Unit**: U6 Fixtures, Tests and Demo
**Stage**: CONSTRUCTION - Functional Design, 2026-12-15
**Sources**: plan answers Q2-Q7 (Mikey He); `requirements.md` FR-9.1; `stories.md` US-10.1; rules BR-FORM and BR-SUB in `business-rules.md`
**Changed**: Change request 1 (Mikey He, 2026-12-16): the pages follow two common application-site patterns (section 1 and section 6). Mikey He's answers to `plans/u6-fixtures-tests-and-demo-change-request-1-questions.md` (Q1 B, Q2 A, Q3 A, Q4 A) are applied below; profile dates became months by change request 2 (2026-12-16).

The fixture pages are the only front end U6 builds. They imitate employer application sites; they are not part of the plugin. Static HTML, one shared `controls.js` and `style.css`, no build, no packages, nothing loaded from the network (BR-FORM-3, BR-FORM-12). Employers and roles are fictional. The pages copy no real vendor's name, logo, colors, CSS or text (BR-FORM-13).

## 1. Pages

| Page | Employer and role | Pattern, pages and sections (in order) | Hard controls (BR-FORM-2) | Special cases |
| --- | --- | --- | --- | --- |
| `form-1.html` | Northwind Analytics, Data Analyst Intern | Single-page career site (section 6.1). Change request 3 (section 7): Country, then State, in Personal information; Degree options as abbreviations; school results after a delay. Job header (title, location, short description). Sections: Personal information; Résumé and cover letter; Education (one entry, the most recent school); Links (LinkedIn profile, optional and expected blank; Website, from the profile; change request 1 Question 1 B); Work eligibility; Custom questions; Voluntary self-identification. Submit at the end | searchable school (education), three-box date (available from, in custom questions), file upload (résumé and cover letter, each with "Paste text instead"), sponsorship radio group, custom dropdown (how did you hear about us), word-limited question (100 words) | "Full name" field (BR-FORM-5); instruction text, visible and hidden, in Custom questions (BR-FORM-9); self-identification with "Decline to answer" (BR-FORM-6) |
| `form-2.html` | Bluefin Robotics, Software Engineering Intern | Multi-step wizard (section 6.2); change request 3 (section 7): every "Select One" dropdown renders its list at the end of the page body; five steps with a progress bar: My Information; My Experience (work experience entries and education entries, each added with "Add", dates as month and year (`month_year_date`, change request 1 Question 2 A), and an optional "GPA" text box in each education entry (U6 change request 6, from U2 checkpoint 4 Question 2 A, Mikey He, 2026-12-16); résumé and cover letter); Application Questions; Voluntary Disclosures; Review with Submit | searchable school (per education entry), three-box date (earliest start date on Application Questions), repeated education sections in the multi-step flow, file upload (résumé and cover letter), custom dropdowns ("Select One" buttons for state, degree, work eligibility, how did you hear, self-identification) | React-style text inputs on My Information (BR-FORM-4); self-identification with "Decline to answer" (BR-FORM-6); Review step (BR-FORM-7) |
| `form-3.html` | Harbor Health Labs, Product Analyst | Single-page career site, the same visual style as form 1 (section 6.1). Job header. Sections: Contact information; Education (repeated); Work experience (most recent job); Work eligibility; Availability and location; Questions. Submit at the end | searchable school, repeated education sections, custom dropdown (preferred location), sponsorship radio group, two word-limited questions (150 and 75 words) | "Start date", "End date" and "Title" under both Education and Work experience headings (applicant `c`). Fields unchanged by change request 1; typed dates show the hint "MM/YYYY", because profile dates are months (change request 2) |
| `form-3-changed.html` | Same as form 3 | Same | Same, with the changed school combobox (BR-FORM-10) | SC4 |
| `sign-in.html` | Generic "Sign in to continue" | One page | - | Stop page (BR-FORM-8) |
| `verify-human.html` | Generic "Verify you are human" | One page, a mock checkbox | - | Stop page (BR-FORM-8) |
| `index.html` | List of the pages above with links per applicant (`?applicant=a`, `b`, `c`) | - | - | For teammates only |

Exact field lists, labels and IDs are written in `fixtures/forms.json` in Code Generation and checked against the HTML (BR-CHK-2).

## 2. Controls (`controls.js`)

| Control | Markup and behavior | What the page records |
| --- | --- | --- |
| Searchable school (`searchable_school`) | `input` with `role="combobox"`, `aria-expanded`, `aria-controls` and a `role="listbox"` list of real university names plus the applicants' fictional schools; typing filters the list; a click on an option (or Enter on `form-3-changed`) selects it; text that is not a listed option is cleared when the field loses focus, and on `form-3-changed` any text not chosen with Enter is cleared then (U6 change request 9) | The selected option's label, or `""` |
| Three-box date (`three_box_date`) | Three `input` boxes labelled Month, Day, Year under one group label; each accepts digits only, with a maximum length, and moves focus to the next box when full | `YYYY-MM-DD` when all three are valid, otherwise `""` |
| Repeated education (`repeated_education`) | A section with one entry and an add button ("Add another school" on form 3, "Add" on form 2) that adds an identical entry with numbered field IDs (`education[1].school`) and a Remove button | Each entry's values and the entry count |
| Repeated work experience (form 2, not a hard control) | The same behavior for `experience[i]` entries, added with "Add" | Each entry's values and the entry count |
| Month and year date (`month_year_date`: form 2's entry dates and form 1's graduation date) | Two inputs under one group label, Month (MM) and Year (YYYY), digits only, focus moves on when full | `YYYY-MM` when both are valid, otherwise `""` |
| File upload (`file_upload`) | `input type="file"` accepting PDF, with a visible file name after choosing. On form 1 each upload also has a "Paste text instead" button that shows a text area in the same field; "Upload a file instead" hides it again (BR-FORM-14) | File name and size only (BR-SUB-6); on form 1, the pasted text under the same field ID, or `""` |
| Sponsorship radio group (`sponsorship_radio`) | `fieldset` with a legend ("Will you now or in the future require visa sponsorship?") and Yes and No radio buttons | The chosen label |
| Custom dropdown (`custom_dropdown`) | A `div` button with `aria-haspopup="listbox"` showing "Select One" (form 2) or "Select…" until chosen, which opens a `div` list with `role="option"` items; no native `select` | The chosen option's label |
| Word-limited question (`word_limited_question`) | `textarea` with the limit in its label and a live "n / limit words" counter | The text |
| React-style input (BR-FORM-4) | A text `input` whose value lives in the page's own state, updated only on `input` events from typing; if the field's value is changed without such an event, the page puts its own value back on the next render (focus change or any typing) | The page's own state |

## 3. Submit Flow

1. The Submit button (form 1 and form 3 at the end of the page, form 2 on the Review step) is a normal button; nothing submits by itself (BR-FORM-7).
2. On click, the page collects its state (section 2), adds `formId` and the `applicant` from its address, and sends it to `POST /submit` (BR-SUB-3).
3. The page shows "Application received" on 201, or the server's error otherwise. It never stores values in the browser (no cookies, no local storage).
4. Required fields are marked with an asterisk in the label; the page shows a message next to an empty required field when Submit (or Save and Continue) is clicked and does not go on until it is filled. On form 1 a résumé is present when a file is chosen or text is pasted. This imitates real sites and gives U3 a visible validation message to read; it does not change what is scored, because the key expects every field filled except applicant `b`'s unknown one, which is not required (and form 1's optional LinkedIn field, which the key expects empty).

## 4. Form 2 Step Flow

| From | Action | To |
| --- | --- | --- |
| My Information (step 1) | "Save and Continue" (checks required fields of the step) | My Experience |
| My Experience (step 2) | "Save and Continue" / "Back" | Application Questions / My Information, values kept |
| Application Questions (step 3) | "Save and Continue" / "Back" | Voluntary Disclosures / My Experience |
| Voluntary Disclosures (step 4) | "Save and Continue" / "Back" | Review / Application Questions |
| Review (step 5) | "Back" | Voluntary Disclosures |
| Review | "Edit" next to a step's summary | That step |
| Review | "Submit" | Submit flow (section 3) |

The steps of form 2 are sections of one HTML file shown one at a time, so the whole flow keeps its state without a server. "Save and Continue" saves nothing outside the page; the name imitates the pattern. Each step shows its own heading, which U3 uses as the page boundary (`pageIndex` 0 to 4). The progress bar is a list of the five step names with the current one marked (`aria-current="step"`); its items are not links.

## 5. Accessibility and Readability

Every control has a visible label tied to it (`label for`, `aria-labelledby` or a `fieldset` legend), because Claude in Chrome reads the accessibility tree and U1's label matching uses the label text. Headings name each section (Personal information, Education, Work experience), because U1's section-aware matching (BR-LBL) uses them.

## 6. Page Patterns (Change Request 1)

### 6.1 Single-page career site (forms 1, 3 and 3-changed)

- A plain header with the fictional employer's name in text (no logo image) and a "Careers" link-style label.
- A job header: the role as the page title, a location line and a short description of the role (two or three sentences), then "Apply for this job".
- The form below as stacked sections with headings, each field's label above its input, required fields marked with an asterisk, and one "Submit application" button at the end.
- Form 1's sections are in the order of section 1. Voluntary self-identification is last, with a short note that answering is voluntary.

### 6.2 Multi-step wizard (form 2)

- A header with the employer's name in text and the role title.
- A progress bar of five named steps (section 4).
- Each step has a heading, its fields, and a button row: "Back" (not on step 1) and "Save and Continue" (not on Review).
- Work experience and education are lists of entries. Each list starts with one entry and has an "Add" button below it; each added entry has a "Remove" button.
- Choices are "Select One" button dropdowns (`custom_dropdown`) rather than native `select` elements, as large application systems do. The searchable school field stays a combobox.
- The Review step lists each step's values under the step name with an "Edit" button per step.

Both patterns are generic: they are built from the observations in Mikey He's change request, not from any vendor's markup, styles or wording.

## 7. Dropdown and Search Behaviors (Change Request 3)

Mikey He, 2026-12-16, answers A, A, A, A in `construction/plans/u6-fixtures-tests-and-demo-change-request-3-questions.md`. Each behavior belongs to an existing control (BR-FORM-15), sits on its own field so that a wrong fill points at one cause, and is written in the page markup and the catalog. Form 3 and its variant are unchanged.

| Behavior | Where | Markup | What the page does |
| --- | --- | --- | --- |
| `list_at_body_end` (custom dropdown) | Every "Select One" dropdown on form 2 except the degree (state, the two eligibility questions, heard about, the three voluntary disclosures) | The field has `data-behavior="list_at_body_end"`; its options are in a `<template>` inside the field, not in the page | Opening the dropdown adds its `role="listbox"` list as the last child of `<body>`, placed under the button by script (the CSP allows script positioning, BR-FORM-12); the button's `aria-controls` names the list. Choosing an option, Escape, or a click elsewhere removes the list. Forms 1 and 3 keep their lists next to the field. Names (checkpoint 3 manual check, Mikey He, 2026-12-16): each option carries `aria-label` equal to its visible text, and the button carries `aria-label` equal to the label followed by the shown value ("State * Select One", then "State * New York"), updated after every choice, as real component libraries do. Both are needed because Claude in Chrome's element tree takes names from `aria-label` and `<label>` only, not from an option's text or the button's `aria-labelledby`, which still gives the same name to tools that follow the W3C rules. Form 2's State offers the 50 states and DC written out, in a list that scrolls |
| `list_at_body_end_unlinked` (custom dropdown) | Form 2's degree, per education entry (U6 change request 8 (from U4 Functional Design approval, Mikey He, 2026-12-16)) | `data-behavior="list_at_body_end_unlinked"` | As `list_at_body_end`, but the button never gets `aria-controls` or `aria-owns`, as on many real sites; the list is still the last child of `<body>` with role `listbox`. Tests U4's list fallback (U4 BR-RSH-6, BR-RPL-7) |
| `delayed_results` (searchable school) | Form 1's school | `data-behavior="delayed_results"` and `data-delay-ms="500"` on the field | Results appear 500 ms after the last keystroke; typing again restarts the wait. Meanwhile "Searching…" is shown in a live region and the list stays closed; Enter before the results arrive does nothing |
| Options worded differently (no markup) | Form 1's Degree select (abbreviations "AA", "AS", "BA", "BS", "BEng", "BFA", "MA", "MS", "MPS", "MBA", "PhD", "Other") and the State on forms 1 and 2 (names written out, for example "New York"; on form 2 the custom dropdown, from the checkpoint 3 manual check) | Plain options | Nothing special: the difficulty is that no option equals the profile text ("Bachelor of Arts", "NY"); the key expects the matching option (BR-KEY-7) |
| `dependsOn` (plain select) | Form 1's State, on form 1's new Country select | `data-depends-on="contact.country"` on the State field | State is disabled and shows "Select a country first" until a country is chosen; then its options are those of that country (US states written out, Canadian provinces, and so on). Changing the country clears the state and replaces its options |

