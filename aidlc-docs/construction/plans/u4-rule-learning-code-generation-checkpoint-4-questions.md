# U4 Rule Learning - Code Generation Checkpoint 4 Questions

**Asked of**: Mikey He, with the Windows walkthrough (U4-TEST-5)
**Date**: 2026-12-16

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Question 1
U6 change request 9 was made during checkpoint 3 and needs your confirmation. On `form-3-changed`, school text that was typed but not chosen with Enter is now cleared when the field loses focus, even when it equals a listed school.

Why: before the change, a fix that types the whole school name (the only way a fix can type it, because values are profile references) kept its value on the changed form. Leaving the field accepted any listed school as typed, so the changed control did not break the taught fix, and SC4 could not fail as BR-FORM-10 intends. The replay found this once the read-back started leaving the field before reading, as Claude does. The change is recorded in `aidlc-state.md` (U6 changes table), U6 BR-FORM-10 and `frontend-components.md`, and has a page test. No expected value in the answer key changes. Walkthrough line W8 shows it in the browser.

A) Confirm change request 9 as made

B) Undo it, and change SC4 another way (for example, the changed form shows the school names differently, so the fix's option step finds nothing)

C) Other (please describe after [Answer]: tag below)

Recommendation: A - it is the smallest change that makes the form behave as BR-FORM-10 already describes (options are chosen with Enter only). It keeps the label and type, so the fingerprint still matches, and it matches how many real comboboxes clear unchosen text.

[Answer]: A. Confirm change request 9 as made. (Mikey He, 2026-12-16)
