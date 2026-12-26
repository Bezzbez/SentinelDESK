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

The three reports in this folder still describe the state before these changes.

Found and fixed later, not in the reports: with a browser font twice as large, several pages ran off the side of a phone. Now all of them fit at 390 px (`e2e/actions.spec.ts`), and the pages before signing in at 320 px too (`e2e/door.spec.ts`). At 320 px with that font, the command center, the map, the assessments and the account page still scroll by 13 to 61 px.

## Second audit
A new AI agent judged commit `8f924c2` with the same prompt, in its own copy of the app. It was not told the first score. Score: 8.2 of 10 (8.17; the first was 7.63). Its reports are in `second/`: 20 issues, none critical, 1 high, 6 medium, 13 low.

| Category | First | Second |
|---|---|---|
| Visual Identity | 8.5 | 8.5 |
| UI/UX Quality | 7.5 | 7.5 |
| Design Consistency | 8 | 8.5 |
| Functional Completeness | 7.5 | 7.5 |
| Responsive Design | 7 | 8.5 |
| React Architecture | 7.5 | 8 |
| Code Quality | 8.5 | 8.5 |
| Performance | 6 | 8 |
| Accessibility | 8.5 | 8 |
| Frontend Security | 9 | 9 |
| Animation Quality | 7 | 8.5 |
| Production Readiness | 6.5 | 7.5 |

Measured again with a separate script: F-01 on a task (the finding case was only read in the code), F-02 with a Mac user agent, F-05 (71 px) and F-07 (908 px). The others were not repeated.

The project owner saw it and asked for the improvements. On 26 December 2026:

| Issue | Result |
|---|---|
| F-01 | Fixed: after one step the buttons rest for 0.6 s, so a double click moves one step |
| F-02, F-03, F-04, F-05, F-07, F-09, F-11, F-12, F-16 | Fixed (`e2e/repairs.spec.ts` repeats the main ones) |
| F-06 | Fixed: links that stand alone are at least 44 px tall for a finger. With a mouse they may be lower, and links inside a sentence keep the height of their line |
| F-08 | Fixed on a computer: everything is said once, the page uses the whole width and is a third shorter (D89). On a phone it is still long |
| F-10 | Fixed: the audit trail keeps the organization's time zone, and shows the reader's own time below when it differs (D88) |
| F-13 | Partly: the API answers the command center with about half as many questions to the database. On a busy computer, median of 40: 235 ms instead of 396 for an admin, 147 instead of 375 in a very small organization. The work in the browser at the start is as before |
| F-14 | Partly: `e2e/speed.spec.ts` stops a page whose scripts grow over a limit. The size is as before: most of it is React, Next and the checks of the forms |
| F-15 | Fixed for Mac keys, and Firefox runs three of the journeys. Safari was never tried |
| F-17 | Kept: `e2e/speed.spec.ts` asks with two people at once and compares |
| F-20 | Built: the projects can be searched by name and summary |
| F-21 | Fixed: the date in words below every date field of a form |
| F-22 | Kept: the refusal is real, and the API stays honest about it |

Found on the way: the API hung up on idle connections after about 6 seconds, and one sign-in of the browser tests failed at such a moment. The API now leaves that to the web app. This is the likely cause, but it could not be repeated on purpose.

## Third audit
A new AI agent judged commit `ff63dd8` on 26 December 2026 with the same prompt, in its own copy of the app. It was not told the earlier scores. Score: 8.4 of 10 (8.38; before 7.63 and 8.17), "Professional SaaS Quality". Its reports are in `third/`: 24 issues, none critical, none high, 7 medium, 17 low.

| Category | First | Second | Third |
|---|---|---|---|
| Visual Identity | 8.5 | 8.5 | 8.5 |
| UI/UX Quality | 7.5 | 7.5 | 8 |
| Design Consistency | 8 | 8.5 | 8.5 |
| Functional Completeness | 7.5 | 7.5 | 8 |
| Responsive Design | 7 | 8.5 | 8.5 |
| React Architecture | 7.5 | 8 | 8.5 |
| Code Quality | 8.5 | 8.5 | 8.5 |
| Performance | 6 | 8 | 8.5 |
| Accessibility | 8.5 | 8 | 8.5 |
| Frontend Security | 9 | 9 | 9 |
| Animation Quality | 7 | 8.5 | 8 |
| Production Readiness | 6.5 | 7.5 | 8 |

A difference of half a point or less can come from the judge as much as from the app.

All seven medium issues (B1, B2, B3, B5, D5, P1, X2) were repeated with a separate script and are real. The low ones were not repeated.

The project owner read the audit and asked to fix the medium issues and the animation. The small ones were fixed in the same days. Nobody has judged the interface again since.

| Issue | Result |
|---|---|
| B1, B2, B3, D5 | Fixed: clear messages, the focus stays, comments wait in the memory of the tab, and dialogs keep their buttons in view (D94) |
| B5 | Fixed: without a connection the app stays and opens the page later (D99). An error page of the proxy (502) still takes its place |
| X2 | Fixed: at 200 % the two bars on a phone take 20 % of the screen instead of 52 %, and no card overflows (D100). Some names of steps still break inside a word |
| P1 | Fixed: at 60 pictures a second the main thread is busy for 1.3 % instead of 14 % of the time, and 5.4 % instead of 59 % with the processor slowed 4 times. Edge, median of 5 runs (D36) |
| D1, D2 | Fixed: the picture comes from the 3D scene (D101), and the dark ground has no hard edge |
| B4, B6, B7, B8, B9, D3, D4, D6, D7, A1, P2, S1 | Fixed (D98) |
| A2 | Kept: the answer is still 200, for the reason given at BUG-09 |
| P3 | Kept: most of the size is React, Next and the checks of the forms |
| M1 | Kept until something is published. The page is hidden from search engines on purpose |

Found beside it, not by the judge: the 3D scene sometimes did not start, or not again after coming back. The browser had guessed a slow network. Fixed (D53): before, 20 of 128 visits in 64 new browsers stayed without the scene; now none of 88 in 44.
