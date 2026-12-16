# U6 Fixtures, Tests and Demo - Front-End Components (Fixture Pages)

**Unit**: U6 Fixtures, Tests and Demo
**Stage**: CONSTRUCTION - Functional Design, 2026-12-15
**Sources**: plan answers Q2-Q7 (Mikey He); `requirements.md` FR-9.1; `stories.md` US-10.1; rules BR-FORM and BR-SUB in `business-rules.md`

The fixture pages are the only front end U6 builds. They imitate employer application sites; they are not part of the plugin. Static HTML, one shared `controls.js` and `style.css`, no build, no packages, nothing loaded from the network (BR-FORM-3, BR-FORM-12). Employers and roles are fictional.

## 1. Pages

| Page | Employer and role | Pages and sections | Hard controls (BR-FORM-2) | Special cases |
| --- | --- | --- | --- | --- |
| `form-1.html` | Northwind Analytics, Data Analyst Intern | One page: Contact, Availability, Work eligibility, Documents, Questions | three-box date (available from), sponsorship radio group, custom dropdown (how did you hear about us), file upload (résumé), word-limited question (100 words) | "Full name" field (BR-FORM-5); instruction text, visible and hidden (BR-FORM-9) |
| `form-2.html` | Bluefin Robotics, Software Engineering Intern | Page 1: Contact, Documents. Page 2: Education (repeated, "Add another school"), Voluntary self-identification. Page 3: Review and Submit | searchable school, three-box date (graduation date per entry), repeated education sections in the two-page flow, file upload (résumé and cover letter) | React-style text inputs on page 1 (BR-FORM-4); self-identification with "Decline to answer" (BR-FORM-6); review page (BR-FORM-7) |
| `form-3.html` | Harbor Health Labs, Product Analyst | One page: Contact, Education (repeated), Experience (repeated), Work eligibility, Questions | searchable school, repeated education sections, custom dropdown (preferred location), sponsorship radio group, two word-limited questions (150 and 75 words) | "Start date", "End date" and "Title" under both Education and Experience headings (applicant `c`) |
| `form-3-changed.html` | Same as form 3 | Same | Same, with the changed school combobox (BR-FORM-10) | SC4 |
| `sign-in.html` | Generic "Sign in to continue" | One page | - | Stop page (BR-FORM-8) |
| `verify-human.html` | Generic "Verify you are human" | One page, a mock checkbox | - | Stop page (BR-FORM-8) |
| `index.html` | List of the pages above with links per applicant (`?applicant=a`, `b`, `c`) | - | - | For teammates only |

Exact field lists, labels and IDs are written in `fixtures/forms.json` in Code Generation and checked against the HTML (BR-CHK-2).

## 2. Controls (`controls.js`)

| Control | Markup and behavior | What the page records |
| --- | --- | --- |
| Searchable school (`searchable_school`) | `input` with `role="combobox"`, `aria-expanded`, `aria-controls` and a `role="listbox"` list of real university names plus the applicants' fictional schools; typing filters the list; a click on an option (or Enter on `form-3-changed`) selects it; text that is not a listed option is cleared when the field loses focus | The selected option's label, or `""` |
| Three-box date (`three_box_date`) | Three `input` boxes labelled Month, Day, Year under one group label; each accepts digits only, with a maximum length, and moves focus to the next box when full | `YYYY-MM-DD` when all three are valid, otherwise `""` |
| Repeated education (`repeated_education`) | A section with one entry and an "Add another school" button that adds an identical entry with numbered field IDs (`education[1].school`) and a Remove button | Each entry's values and the entry count |
| File upload (`file_upload`) | `input type="file"` accepting PDF, with a visible file name after choosing | File name and size only (BR-SUB-6) |
| Sponsorship radio group (`sponsorship_radio`) | `fieldset` with a legend ("Will you now or in the future require visa sponsorship?") and Yes and No radio buttons | The chosen label |
| Custom dropdown (`custom_dropdown`) | A `div` button with `aria-haspopup="listbox"` that opens a `div` list with `role="option"` items; no native `select` | The chosen option's label |
| Word-limited question (`word_limited_question`) | `textarea` with the limit in its label and a live "n / limit words" counter | The text |
| React-style input (BR-FORM-4) | A text `input` whose value lives in the page's own state, updated only on `input` events from typing; if the field's value is changed without such an event, the page puts its own value back on the next render (focus change or any typing) | The page's own state |

## 3. Submit Flow

1. The Submit button (form 1 and form 3 at the end of the page, form 2 on the review page) is a normal button; nothing submits by itself (BR-FORM-7).
2. On click, the page collects its state (section 2), adds `formId` and the `applicant` from its address, and sends it to `POST /submit` (BR-SUB-3).
3. The page shows "Application received" on 201, or the server's error otherwise. It never stores values in the browser (no cookies, no local storage).
4. Required fields are marked with an asterisk in the label; the page shows a message next to an empty required field when Submit is clicked and does not send until it is filled. This imitates real sites and gives U3 a visible validation message to read; it does not change what is scored, because the key expects every field filled except applicant `b`'s unknown one, which is not required.

## 4. Form 2 Page Flow

| From | Action | To |
| --- | --- | --- |
| Page 1 (Contact, Documents) | "Next" (checks required fields) | Page 2 |
| Page 2 (Education, Self-identification) | "Back" | Page 1, values kept |
| Page 2 | "Next" | Page 3 (Review: a read-only summary of every value) |
| Page 3 | "Edit" | Page 1 |
| Page 3 | "Submit" | Submit flow (section 3) |

Pages of form 2 are sections of one HTML file shown one at a time, so the whole flow keeps its state without a server; each page shows its own heading, which U3 uses as the page boundary (`pageIndex` 0, 1, 2).

## 5. Accessibility and Readability

Every control has a visible label tied to it (`label for`, `aria-labelledby` or a `fieldset` legend), because Claude in Chrome reads the accessibility tree and U1's label matching uses the label text. Headings name each section (Contact, Education, Experience), because U1's section-aware matching (BR-LBL) uses them.
