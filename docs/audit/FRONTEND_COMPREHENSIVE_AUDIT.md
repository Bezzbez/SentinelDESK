# SentinelDesk frontend: comprehensive audit

Judged: commit daff9b6 (frozen copy), production build, 25 December 2026. Browser: Microsoft Edge on Windows. Own database with the sample data, plus records made during the test. Issue numbers refer to FRONTEND_ISSUE_REGISTER.md. Screenshots are in `evidence/`.

The auditor is an AI model of the same kind as the one that wrote the code. Every judgement below therefore rests on a command, a measurement or a screenshot, and the limits of the test are listed in part 6.

## 1. Executive summary

SentinelDesk has a working, carefully built frontend with its own look. All pages loaded for an admin and a member, without console errors other than refused requests. Type check, lint, format check, 235 unit tests and the build pass. The strongest parts are security in the browser, accessibility and clean code.

No critical defect was found. Three defects are serious:

- **BUG-01:** the plan dialog can link a finding to a task the person no longer sees on screen.
- **BUG-02:** tables lose their last column, often the due date, at window widths between 861 and about 1105 px, including the required width of 1024 px.
- **BUG-03:** a click outside a dialog, Escape or an ended session throws away typed text without a question.

The page animation also delays every data request by about 0.3 seconds (PER-01), and the first load on a slow connection takes more than 6 seconds until data is visible (PER-02).

**Overall score: 7.6 of 10. Classification: Professional SaaS Quality**, on the condition that the three serious defects are fixed before customers use it.

## 2. Frontend architecture overview

- **Stack:** Next.js 16.5 App Router, React 19.3, TypeScript strict, Tailwind 4 with own tokens, Radix for dialogs and menus, TanStack Query, react-hook-form with Zod. three.js, GSAP and Lenis are used by the landing page only.
- **Structure:** thin route files, one feature folder per topic (`apps/web/src/features`, 14 folders), shared parts in `components`, helpers in `lib`. About 16,600 lines without tests.
- **Data:** every work page is drawn in the browser. The shell asks who is signed in, then the page asks for its data. Requests and answers are checked against shared Zod contracts (`lib/api.ts`). A malformed answer led to a normal error message, not to a crash (tested on Projects).
- **State:** server state in TanStack Query; filters of Tasks, Findings and Audit in the address; the rest in components. No global store, and none is needed.
- **Unused code:** knip found no unused file, one unused export and one unused type.
- **Largest files:** plan-dialog.tsx 346 lines, assessment-page.tsx 261, finding-page.tsx 251. No component is far too large.
- **Weak points:** a single error page (ARC-01), circular dependencies between features (ARC-04), no lint rules for hooks (ARC-02).

## 3. Complete page inventory

| Page | Address | Tested as |
|---|---|---|
| Landing | `/` signed out | visitor |
| Sign in, code, authenticator setup | `/sign-in`, `/sign-in/code`, `/sign-in/setup` | visitor, new person |
| Forgot and new password | `/forgot-password`, `/reset` | visitor |
| Confirm email | `/confirm` | new person |
| Invitation | `/invitation` | visitor, new person |
| Home | `/o/[org]` | admin, member, new member |
| Projects | `/o/[org]/projects` | admin, member |
| Project: list, board, timeline | `/o/[org]/projects/[project]?view=` | admin, member |
| Tasks, one task | `/o/[org]/tasks`, `/tasks/[id]` | admin, member |
| Findings, one finding | `/o/[org]/findings`, `/findings/[number]` | admin, manager, member |
| Map | `/o/[org]/findings/map` | admin, member |
| Assessments, one assessment, report | `/o/[org]/findings/assessments…` | admin, member |
| Systems | `/o/[org]/findings/systems` | admin; member is refused correctly |
| People, teams | `/o/[org]/people`, `/people/teams` | admin, member |
| Notifications | `/o/[org]/notifications` | admin, member |
| Audit trail | `/o/[org]/audit` | admin, member |
| Settings | `/o/[org]/settings` | admin, member |
| Account | `/account` | admin, member |
| Platform administration | `/platform` | platform admin |
| Not found | any unknown address | admin, visitor |

## 4. Page-by-page evaluation

| Page | Works | Problems |
|---|---|---|
| Landing | Clear message, strong 3D scene, pause button, still picture with reduced motion, sample data is labelled | Long tasks at the start (PER-04), different wordmark (DES-07) |
| Sign in and setup | Clear errors, focus on the first wrong field, common passwords refused, tokens removed from the address | The wanted page is forgotten (BUG-06) |
| Invitation | Names the organization and its admin before joining | A new person signs in again right after choosing a password |
| Home | Shows the most urgent thing first, with its whole chain; good empty state | No development over time (DES-05) |
| Projects | Good cards with risk and progress in words | None of weight |
| Project | List, board and timeline agree; the board works by mouse and by menu; the view survives a reload | Timeline colors without a key (DES-04), "Complete" is offered in vain (DES-02) |
| Tasks | Filters in the address, Back keeps them | Cut-off columns (BUG-02), no sorting (MIS-02), long on phones (DES-06) |
| Task | Clear steps, comments shown as plain text | "Due" missing at 1024 px (BUG-02), lost comments (BUG-03) |
| Findings | Severity counts are real filters; 100 rows and the scroll position are kept on Back | Cut-off columns (BUG-02) |
| Finding | Full life cycle tested; the owner cannot retest; edit conflicts are shown at the field and keep the typed text | Wrong task (BUG-01), preselected "Passed" (DES-01), hidden minimum (BUG-07) |
| Map | Original and useful, works by keyboard, has a list version, 144 frames/s with 100 findings | Very long with 100 findings (8,700 px), no filter |
| Assessments, report | Careful texts, very good print version | Endless loading (BUG-04), filter lost on reload (ARC-03) |
| Systems | Simple and clear | Heading "Findings" (DES-03) |
| People, teams | Consequences are explained before each action | Search lost on reload (ARC-03), same team name twice (BUG-08) |
| Notifications | Short and clear, unread also in words | None found |
| Audit trail | Filters by person, kind, project and date; wrong dates explained | Too wide at 320 px (BUG-05), no export (MIS-04) |
| Settings, account | Good errors, list of sessions | Email and authenticator cannot be changed (MIS-01) |
| Platform | Suggests the address from the name, also "Årsta Bygg & Co" | None found |

## 5. Visual, UI and UX assessment

**Identity.** Dark blue surfaces, two fonts, and glass symbols for project, task, finding and system. The chain project → task → finding → system appears on the landing page, Home, the finding page and the map. This is a real idea that belongs to this product, not a template (evidence/home-1440.png, map-1440.png).

**Consistency.** Buttons, fields, tables, tabs and dialogs come from one set. Severity has the same color, shape and word everywhere. Small breaks: DES-07, and role choices that look different from other choices (ARC-05).

**Words.** The texts are short and exact and explain consequences ("They are signed out on every device, at once"). This is better than in many commercial products.

**Interaction.** Hover, focus and busy states exist. No decorative element pretends to be a control: every button found on the work pages opened a dialog, a menu or caused a change, apart from the buttons listed as not pressed in part 6. There are no tooltips; the only icon buttons have names for screen readers.

**Compared with other products.** The landing page, the map and the finding page stand out. Lists and project cards are solid but ordinary. The weakest point against competitors is analysis: no trends (DES-05), no sorting, no search across the workspace. More 3D is not needed.

## 6. Functional testing results

Checks: `pnpm typecheck` passed; ESLint passed; Prettier passed; web unit tests 235 of 235; production build passed.

| Test | Result |
|---|---|
| Create a project; empty and wrong fields; double click | Passed, one project created |
| Create a task; end before start | Passed, clear error |
| Move a task by menu and by mouse | Passed |
| Lift a task by touch on a phone width | Lifting, scrolling and marking of forbidden columns seen; dropping not completed in the test |
| Comment with HTML in it; empty comment | Passed, shown as text |
| Finding: record, notify, add evidence, start, retest, close, reopen, close without a fix | Passed |
| Member who owned the finding tries to retest | Correctly not offered, with the reason |
| Two people edit the same finding | Passed, both versions shown, nothing lost |
| Plan with an existing task after changing the project | **Failed, BUG-01** |
| Create an assessment, start it without scope | Refused with the reason |
| Report on screen, printed and as PDF | Passed |
| Teams: create, delete dialog; invitation: send, join, set up, first sign-in | Passed; the same team name is accepted (BUG-08) |
| Password reset, weak password, wrong password | Passed |
| Sign out ends other tabs; Back shows no data | Passed |
| Filters, no results, reload, Back | Passed on Tasks and Findings; lost on People and Assessments (ARC-03) |
| Unknown addresses, other organization | "We couldn't find this page" (BUG-09 for the status) |
| API answers 500 | Message and "Try again" on Findings; **endless loading in three places, BUG-04** |
| Offline | A click on the navigation leads to the browser's own error page; the app comes back when online |
| Session ends while typing | **Text lost, BUG-03** |

Evidence: board-drag.png, phone-touch-drag.png, phone-more-menu.png, edit-conflict.png, notifications.png, home-new-member.png, sign-in-wrong.png, offline.png, report-print.png, report.pdf, map-selected.png, map-100-findings.png, sheet-1440-member.png, sheet-1440-other.png, platform-1440.png, sheet-landing-1440.png, sheet-door-320.png.

**Not tested:** Firefox, Safari and real phones; a real screen reader; completing and archiving a project; completing an assessment; changing a role, suspending or restoring a person, ending sessions; leaving an organization; a successful password change and new recovery codes in the account; suspending an organization; removing evidence, editing and deleting a comment; accepting an invitation with an existing account; switching organizations; "Mark all as read"; the time limit of a session; behaviour behind a real domain with HTTPS. The dialogs of most of these actions were opened and checked, but not confirmed.

## 7. Responsive testing results

20 work pages as admin and as member, the platform page, the signed-out pages and the landing page at 320, 375, 430, 768, 1024, 1366, 1440 and 1920 px; 41 dialogs at the same widths.

| Width | Result |
|---|---|
| 320 | One failure: the audit trail is 48 px too wide (BUG-05) |
| 375, 430 | No sideways scrolling; tables become blocks; bottom navigation; long pages (DES-06) |
| 768 | Good; project names in the Tasks table are shortened to two lines |
| 1024 | **"Due" is cut off on the task page (BUG-02)**; the findings table is cramped |
| 1366, 1440 | Good |
| 1920 | Good; project cards in five columns, free space on detail pages |

- **Dialogs:** none is too wide; long ones scroll inside.
- **Touch targets:** buttons, fields and navigation are at least 44 px high. Links in table rows are 24 px high, which meets the AA minimum of WCAG 2.2.

Evidence: sheet-320-work.png, sheet-375-work-1.png, sheet-375-work-2.png, sheet-768.png, sheet-1024.png, sheet-1920.png, sheet-dialogs-320.png, sheet-dialogs-1440.png.

## 8. Engineering quality assessment

**Strengths**

- No `any`, no `@ts-ignore`, no disabled lint rules, no forgotten console output or TODO in the web source or contracts (searched).
- Every answer of the API is checked at run time.
- One form helper handles field errors, conflicts and rate limits in the same way everywhere.
- Memory stays level: 9.7 MB after 15 page changes, 10.2 MB after 95, with a stable number of nodes.
- The continuous integration file runs secret search, dependency audit, format, lint, types, unit tests, build and browser tests.

**Weaknesses**

- ARC-01 to ARC-05.
- 235 tests and the browser tests did not catch BUG-01, BUG-02 or BUG-04. The tests cover the planned paths, not changes of mind, failures of secondary requests or widths in between.

## 9. Security findings

**Confirmed problems:** none in the frontend.

**Worth watching:** BUG-01 can make a finding visible to members of a project who were not meant to see it. BUG-06 needs a check for internal paths when it is fixed.

**Needs checking on the server:** all access rules. Only samples were seen here: 403 for a member on systems and reports, 404 across organizations, 403 for a request without the app's own header.

**Confirmed strengths:** a strict content security policy with a new nonce per answer; session cookie not readable by script; nothing in browser storage when signed in; HTML in names and comments shown as text; only https links as evidence; `pnpm audit` without known vulnerabilities; the authenticator code picture is drawn in the browser. No destructive tests were made.

## 10. Performance findings

Measured in Edge with an empty cache, without tracing, on a computer that was busy with other work (up to 99 % processor load). One run each, so read the numbers as an order of size.

| Page | Largest paint | Blocking time | Script (compressed) |
|---|---|---|---|
| Home | 2.1 s | 0.26 s | 264 KB |
| Projects | 1.9 s | 0.18 s | 280 KB |
| Board | 1.6 s | 0.18 s | 344 KB |
| Tasks | 1.1 s | 0.12 s | 261 KB |
| Findings | 0.9 s | 0.09 s | 281 KB |
| Map | 1.5 s | 0.23 s | 265 KB |
| Landing | 1.3 s | 1.01 s | 517 KB |
| Sign in | 1.2 s | 0.11 s | 228 KB |
| Home, slow 4G and 4× slower processor | 6.4 s | 1.7 s | 264 KB |
| Landing on a phone, same throttling | 3.1 s | 4.2 s | 517 KB |

- Layout shift is 0 on most pages and at most 0.039 (board).
- Every change of page waits about 0.3 s for the animation before it asks for data (PER-01). This is the cheapest large gain.
- Loading is a chain: script, session, data (PER-02).
- 3D code is loaded only by the landing page.

## 11. Accessibility findings

- **axe-core** (WCAG 2.2 A and AA plus best practices): no WCAG violation on 21 work and platform pages, 9 signed-out views and 41 dialogs. One best-practice report (A11Y-02).
- **Keyboard:** logical order, visible focus on each control reached, a working skip link, focus stays inside dialogs and returns to the button that opened them. Board cards can be moved without dragging.
- **Reduced motion:** the landing page shows no canvas and no animation; page transitions are off.
- **Errors** are tied to their fields, and the first wrong field gets the focus.
- **Problems:** high contrast mode hides the current place (A11Y-01), a large browser font cuts off tables (A11Y-04), reflow fails on the audit trail at 320 px (BUG-05), filters have no visible names (A11Y-03).
- Automatic tests find only part of all barriers. No screen reader was used.

## 12. Objective scoring table

| Category | Score | Why |
|---|---|---|
| Visual Identity | 8.5 | Own motif used from the landing page to the map; two different wordmarks |
| UI/UX Quality | 7.5 | Excellent texts and conflict handling; text loss, preselected "Passed", hidden minimum |
| Design Consistency | 8 | One set of components on all pages; repeated headings, small differences in choices |
| Functional Completeness | 7.5 | All tested life cycles work; BUG-01, BUG-04, BUG-06; no sorting, export or change of email |
| Responsive Design | 7 | 28 of 30 views clean at all eight widths; due dates cut off at 1024 px, overflow at 320 px |
| React Architecture | 7.5 | Clear split of server and page state; one error page, circular features, all data in the browser |
| Code Quality | 8.5 | All checks pass, no dead files, strict types and contracts; some duplicates |
| Performance | 6 | Good on fast connections, no leak; over 6 s to data on slow 4G, 0.3 s lost per page change |
| Accessibility | 8.5 | No WCAG violation from axe, full keyboard use; high contrast and large font fail |
| Frontend Security | 9 | Strict policy, nothing stored, nothing confirmed; the rules themselves lie in the API |
| Animation Quality | 7 | Calm, meaningful, can be paused; it holds up requests, stutter on the landing page |
| Production Readiness | 6.5 | Strong checks before release; three serious defects and no reporting of browser errors |
| **Overall** | **7.6** | Average of the twelve scores (91.5 / 12) |

## 13. Critical defects

No defect is rated Critical. The three rated High:

| ID | Defect | Evidence |
|---|---|---|
| BUG-01 | A finding is linked to a task that is no longer shown | plan-dialog.tsx:306; the request carried the old task; plan-dialog-stale-task.png |
| BUG-02 | The last table column is cut off without a scrollbar | table.tsx:18; "Due" at 682–762 px, wrapper ends at 680; task-1024-table-clipped.png |
| BUG-03 | Typed text is lost without a question | modal.tsx:19; Escape, a click outside and an ended session all tested |

## 14. Prioritized improvement roadmap

Details and acceptance criteria are in FRONTEND_IMPROVEMENT_ROADMAP.md.

- **P0:** nothing.
- **P1:** BUG-01, BUG-02, BUG-03.
- **P2:** PER-01, BUG-04, BUG-05, DES-01, BUG-06, A11Y-01, A11Y-04, ARC-01, PER-02, MIS-01.
- **P3:** the other 22 entries.

The five most valuable: BUG-01 (wrong data), BUG-02 (missing dates), BUG-03 (lost work), PER-01 (faster pages everywhere for little effort), BUG-06 (shared links work).

## 15. Final production-readiness verdict

**Classification: Professional SaaS Quality.**

The complete flows, the handling of conflicts and refusals, the security in the browser and the accessibility are above what a student or portfolio project usually shows. It is not Enterprise-Ready: browser errors are not reported, one fault can take down the whole page, there is no export or search across the workspace, and the first load is slow on weak connections.

**Not ready for customers today.** It becomes ready for a first release when BUG-01, BUG-02 and BUG-03 are fixed and the actions listed as not tested in part 6 have been checked. BUG-04, BUG-05 and ARC-01 should follow soon after.
