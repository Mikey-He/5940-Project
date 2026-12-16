# U6 Code Generation - Change Request 1 Questions (Fixture Page Patterns)

**Unit**: U6 Fixtures, Tests and Demo
**Stage**: CONSTRUCTION - Code Generation Part 2, change request 1 (Mikey He, 2026-12-16)
**Already updated** (working agreement 2): `frontend-components.md` (sections 1 to 6), `business-rules.md` BR-FORM-1, 2, 6, 7, 13 (new), 14 (new) and BR-KEY-4, `domain-entities.md` section 2 (`repeat` may be `experience`).
**Waiting for these answers**: the pages, `forms.json`, `controls.js`, the answer key and its derivation. Nothing has been changed on the pages yet.

Please answer each question after its `[Answer]:` tag. The Recommendation line is only a suggestion.

## Impact Summary (read before answering)

| What | Before | After (with the recommendations below) |
| --- | --- | --- |
| Fields per applicant | form 1: 16; form 2: 21-25; form 3: 22-26 | form 1: 26; form 2: 31 (a), 36 (b), 35 (c); form 3: 22-26 (unchanged) |
| Answer key decisions | 207 | about 272 |
| `unknown` decisions | 2 (applicant `b`, forms 2 and 3) | 2 (the same fact: form 2's "To" date and form 3's "End date" of `b`'s exchange semester) |
| BR-FORM-1 | "about 15 to 25 fields per applicant" | "about 20 to 40" (already changed; it falls with this change request if you answer Question 4 B) |
| `requirements.md`, `stories.md` | - | Text unchanged, unless Question 3 B: FR-9.1 and US-10.1 say "repeated education sections in a two-page flow" |
| Hard controls | each on at least two forms | unchanged; searchable school now also on form 1, custom dropdown also on form 2 |
| Stop pages, instruction text (BR-FORM-9), React-style inputs (BR-FORM-4) | - | unchanged in content and behavior; the React-style inputs stay on form 2's first step |

## Question 1
Form 1's Links section asks for LinkedIn and a website, but no applicant has either in its profile. What should the fields expect?

A) Both optional and expected blank: a new key kind `blank` ("leave empty, nothing to flag"), separate from `unknown` (a required fact the applicant lacks, which must be flagged). This tests that the plugin does not invent a link. 6 new decisions.

B) Give each applicant a personal website on a reserved domain (for example `https://<name>.example.net`) as a new profile value; LinkedIn stays optional and expected blank (kind `blank` as in A).

C) Give each applicant both, with a "LinkedIn" value on a reserved domain (the value cannot be a real linkedin.com address, BR-DATA-5).

D) Other (please describe after [Answer]: tag below)

Recommendation: A - nothing invented, no new profile data, and "leave an optional field empty when you have nothing for it" is a decision real forms need; C would put a fake address in a field whose real value is always on linkedin.com.

[Answer]: B. Real résumés usually list a personal site, so the plugin should have to find a URL in the résumé and fill it. LinkedIn stays blank because a real linkedin.com address would break our synthetic-data rule, and that still tests that the plugin never invents a link. (Mikey He)

## Question 2
The change request asks for month/year dates on form 2's experience and education entries. The three-box date (Month, Day, Year) must stay on at least two forms (BR-FORM-2), and it is on forms 1 and 2 today. How should the dates work?

A) A new month-and-year control (`month_year_date`, not a hard control) for form 2's entry dates and form 1's education end date; the key expects `YYYY-MM` with a new comparison `month`. Form 2 keeps its three-box date as "Earliest start date" on Application Questions (from the questionnaire start date).

B) The same as A, but form 2's entry dates use the three-box date (with a day), and no new control. This departs from the change request.

C) Month and year as two "Select One" dropdowns (month names, years) instead of typed boxes; otherwise as A.

D) Other (please describe after [Answer]: tag below)

Recommendation: A - it is what the change request describes and what large application systems show, and it keeps BR-FORM-2 without moving the three-box date elsewhere.

[Answer]: A. Month and year is what these systems actually show for entries, and it keeps the three-box date on two forms. (Mikey He)

## Question 3
FR-9.1 (`requirements.md`) and US-10.1 (`stories.md`) say "repeated education sections in a two-page flow". Form 2 becomes a five-step wizard with repeated education on step 2. Should the requirement text change?

A) No: a five-step flow contains the two-page case (education entries on a step with steps before and after it, values kept when moving back and forth). BR-FORM-2 already says "multi-step flow"; the impact check records that FR-9.1 and US-10.1 hold as written.

B) Yes: change FR-9.1 and US-10.1 to "repeated education sections in a multi-page flow", with an entry in `audit.md`.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the requirement asks for state kept across pages, which the wizard tests more strongly; changing an approved requirement for wording alone adds a review for nothing.

[Answer]: A. A five-step wizard still tests values kept across pages, more strongly than two pages, so changing approved requirement text only for wording isn't worth it. (Mikey He)

## Question 4
With the recommendations above, the answer key grows from 207 to about 272 decisions and form 2 has up to 36 fields for applicant `b`. Is that size right?

A) Yes: keep the full pages (realistic, and SC1's "60+ decisions, at least 57 correct" only gets easier to show on a larger base).

B) Trim form 2 to stay near 25 fields per applicant: drop its cover letter and ask for one work-experience entry only (about 30, 33 and 30 fields), and keep BR-FORM-1 at "about 15 to 25" with form 2 as an exception.

C) Other (please describe after [Answer]: tag below)

Recommendation: A - the change request asks for pages like the ones students use, and those are long; the extra work for the demo teammates is one more minute per form.

[Answer]: A. Real application pages are long. A bigger key also makes SC1 more convincing, not less. (Mikey He)
