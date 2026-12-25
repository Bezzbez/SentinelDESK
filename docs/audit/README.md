# Frontend audit, 25 December 2026

A separate AI agent judged commit `daff9b6` with the prompt in `FRONTEND_AUDIT_PROMPT.md`. It changed no code. Score: 7.6 of 10.

- `FRONTEND_COMPREHENSIVE_AUDIT.md`: the report.
- `FRONTEND_ISSUE_REGISTER.md`: 35 issues, none critical, 3 high.
- `FRONTEND_IMPROVEMENT_ROADMAP.md`: what to change, in which order.

The screenshots it calls `evidence/` are too large for Git. The project owner has them.

**Checked again on commit `5eaa9d1`** in a browser: BUG-01, BUG-02, BUG-03 (dialogs only), BUG-05, BUG-06 (the wanted address is dropped) and PER-01 are all still there. The other issues were not repeated. The dialog for the second person was built after the audited commit and has the same weakness as DES-01: "Confirm" is chosen in advance.

## What happened to each issue
The project owner read the summary and asked to finish everything. Fixed after that, all on 25 December 2026:

| Issue | Result |
|---|---|
| BUG-01 to BUG-09 | Fixed. BUG-08: a second team with the same name is refused (D72). BUG-09: the tab shows the right title; the answer is still 200, because the API and not the web server knows whether a record exists |
| DES-01 to DES-04, DES-06, DES-08 | Fixed |
| DES-05 | Built: findings opened and closed by week in the command center |
| DES-07 | Fixed: one logo everywhere, the hexagon with "SentinelDesk" |
| ARC-01 to ARC-03 | Fixed. The accessibility lint rules wait until their package supports ESLint 10 |
| ARC-04, ARC-05 | Fixed. What several features share is in `queries`, `components` and `lib`, and no two features need each other any more. The repeated choices, labels with values and search boxes are one component each |
| PER-01, PER-03 | Fixed. Pages ask for their data before the animation |
| PER-02 | Fixed: the web server sends the first page with its data. Edge, empty cache, slow 4G, processor slowed 4 times, median of 5 runs: data on the command center after 1.2 s instead of 3.9 s, on seven other work pages after about 1.0 s instead of 3.4 to 3.8 s. The download did not get smaller, and buttons still answer only after about 3 s; what is typed or pressed before that is done then |
| PER-04 | Fixed: the 3D scene starts in steps, after its picture is shown. Edge, median of 5 runs, the longest pause made by the scene: under 50 ms instead of 61 ms (worst run 127 instead of 170 ms); with the processor slowed 4 times 107 ms instead of 384 ms. The start of the page's own code still blocks for about 0.3 s with that slow processor |
| SEC-01 | Kept as it was. The page after signing in is never taken from an address |
| A11Y-01 to A11Y-04 | Fixed |
| MIS-01 | Built: new email address and new authenticator app (D69) |
| MIS-02 | Built: tasks, findings, people and assessments can be sorted. Projects are cards and keep their order |
| MIS-03 | Built: one search on every page of an organization |
| MIS-04 | Built: CSV files of tasks, findings and, for admins, the audit trail |

The three reports still describe the state before these changes. Nobody has judged the new state again.

Found and fixed later, not in the reports: with a browser font twice as large, several pages ran off the side of a phone. Now all of them fit at 390 px (`e2e/actions.spec.ts`), and the pages before signing in at 320 px too (`e2e/door.spec.ts`). At 320 px with that font, the command center, the map, the assessments and the account page still scroll by 13 to 61 px.
