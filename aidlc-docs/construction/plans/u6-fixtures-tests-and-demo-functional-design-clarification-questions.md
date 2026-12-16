# U6 Fixtures, Tests and Demo - Functional Design Clarification Questions

**Answered by**: Mikey He, 2026-12-15 (his words follow "B." after each tag).
**Source**: Mikey He's answers to `u6-fixtures-tests-and-demo-functional-design-plan.md` (2026-12-15). All 17 answers are clear and consistent with each other; two details are left open and decide what the design writes down.

Please write the letter and your reason after each `[Answer]:` tag. If no option fits, choose the last option (Other) and describe your choice. The "Recommendation:" line is only a suggestion.

## Clarification Question 1
Q7 B gives the fixture server its own fixed port, not the spike's 8765. Which port should it use? (It binds to 127.0.0.1 only; the U4 Playwright replay and the demo use the same address.)

A) 8766, next to the spike's port

B) 5940, the course number, easy to remember and far from common development ports (3000, 5173, 8000, 8080)

C) Other (please describe after [Answer]: tag below)

Recommendation: B - it is easy to remember in the demo and unlikely to collide with the dev servers teammates run.

[Answer]: B. CQ1 (port): Use 5940, as recommended. It's easy to remember during the demo, it matches our course number, and it doesn't clash with the spike page on 8765.

## Clarification Question 2
Q12 B (as changed) has the team confirm each top-3 in the group chat, with the file recording who agreed and when. Who must agree before a top-3 counts as "team-agreed" for SC7?

A) All five teammates must say yes in the chat

B) At least three of the five teammates (a majority) say yes and nobody objects; the file lists each person who said yes, and any objection reopens that top-3

C) Mikey He and Eesha Kamran (owner and reviewer)

D) Other (please describe after [Answer]: tag below)

Recommendation: B - a majority with no objection is a real team agreement and does not stall when someone is offline across time zones.

[Answer]: B. CQ2 (who agrees on a top-3): Use the recommendation. A top-3 counts as team-agreed when at least three of the five of us say yes in the group chat and nobody objects. The file lists each person who said yes, and any objection reopens that top-3. Three out of five works across our time zones, and the objection rule keeps one person from being outvoted without a discussion.
