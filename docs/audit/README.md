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
| DES-07 | Not done: which of the two wordmarks stays is the owner's choice |
| ARC-01 to ARC-03 | Fixed. The accessibility lint rules wait until their package supports ESLint 10 |
| ARC-04, ARC-05 | Not done: inner order and small duplicates, no effect for users |
| PER-01, PER-03 | Fixed. Pages ask for their data before the animation |
| PER-02 | Partly: data comes earlier, but the first download is not smaller |
| PER-04 | Mostly: the 3D scene is prepared while its picture is still shown. Measured six times in Edge, three of them with the processor slowed to a quarter: no pause above 50 ms at the first scroll once the scene is there (the audit saw 736 ms). Loading still blocks for 0.1 to 1.1 s at a time, and someone who scrolls during that notices it |
| SEC-01 | Kept as it was. The page after signing in is never taken from an address |
| A11Y-01 to A11Y-04 | Fixed |
| MIS-01 | Built: new email address and new authenticator app (D69) |
| MIS-02 | Built: tasks, findings, people and assessments can be sorted. Projects are cards and keep their order |
| MIS-03 | Built: one search on every page of an organization |
| MIS-04 | Built: CSV files of tasks, findings and, for admins, the audit trail |

The three reports still describe the state before these changes. Nobody has judged the new state again.
