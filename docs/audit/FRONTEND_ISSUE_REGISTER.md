# SentinelDesk frontend: issue register

State judged: commit daff9b6 (frozen copy), production build, Microsoft Edge, 25 December 2026. 35 entries: 0 Critical, 3 High, 10 Medium, 22 Low. Paths are relative to the repository; screenshots are in `evidence/`.

Complexity: Small = up to half a day, Medium = one to three days, Large = longer, for one developer.

| ID | Issue | Severity |
|---|---|---|
| BUG-01 | Plan dialog sends a task the person no longer sees | High |
| BUG-02 | Tables lose their last column without a scrollbar | High |
| BUG-03 | Typed text is lost without a question | High |
| BUG-04 | Endless "Loading" when one request fails | Medium |
| BUG-05 | Audit filters are wider than a 320 px screen | Medium |
| BUG-06 | A link to a page is forgotten when signing in | Medium |
| BUG-07 | A hidden minimum length is not explained | Low |
| BUG-08 | Two teams can have the same name | Low |
| BUG-09 | Unknown organizations and records answer 200, with the wrong tab title | Low |
| DES-01 | Irreversible answers are chosen in advance | Medium |
| DES-02 | Actions are offered that the page knows will be refused | Low |
| DES-03 | Four different pages share one heading | Low |
| DES-04 | Colors in the timeline are not explained | Low |
| DES-05 | Little visual summary of the work | Low |
| DES-06 | Long pages on phones | Low |
| DES-07 | Two wordmarks | Low |
| DES-08 | Times in two time zones, without a label | Low |
| ARC-01 | One error page for the whole app, and nobody is told | Medium |
| ARC-02 | No lint rules for React hooks or accessibility | Low |
| ARC-03 | Filters are kept in three different ways | Low |
| ARC-04 | Features depend on each other in circles | Low |
| ARC-05 | Small duplicates | Low |
| PER-01 | The page animation delays every request by about 0.3 s | Medium |
| PER-02 | Slow first load on slow connections | Medium |
| PER-03 | Unneeded small requests | Low |
| PER-04 | The landing page blocks the main thread while loading | Low |
| SEC-01 | Nothing confirmed; one thing to watch | Low |
| A11Y-01 | The current place is invisible with forced colors | Medium |
| A11Y-02 | Part of the sidebar is outside every landmark | Low |
| A11Y-03 | Filters have no visible names | Low |
| A11Y-04 | Tables are cut off with a large browser font | Medium |
| MIS-01 | Email address and authenticator app cannot be changed | Medium |
| MIS-02 | Tables cannot be sorted | Low |
| MIS-03 | No search across the workspace | Low |
| MIS-04 | No export of the audit trail or the lists | Low |

## 1. Confirmed bugs

### BUG-01: Plan dialog sends a task the person no longer sees

- **Unique ID:** BUG-01
- **Page or component:** Finding page, "Plan the fix" / "Change the plan" → existing task
- **File path:** `apps/web/src/features/findings/plan-dialog.tsx:306`
- **Description:** After a task is chosen and the project is then changed, the Task field looks empty, but the form still holds the first task. Submitting links the finding to that task in the first project. No error is shown.
- **Evidence:** Browser test on SD-7015: chose "Revoke old sessions" (Customer portal 2.4), changed the project to Evidence storage. The select showed value "" and selectedIndex -1. Submit sent `POST …/findings/7015/task` with the old taskId, the dialog closed, and the finding belonged to Customer portal 2.4. evidence/plan-dialog-stale-task.png, evidence/plan-dialog-stale-task-result.png. The select is remounted by its key; the react-hook-form value `taskId` is never reset.
- **Severity:** High
- **Category:** Functional
- **User impact:** A security finding is attached to the wrong task and project, and people who see that project can then see the finding.
- **Technical impact:** Form state and screen disagree; the audit trail records a decision nobody made.
- **Recommended solution:** Reset `taskId` to "" when the project changes, and add a test for choose → change project → submit.
- **Dependencies:** None
- **Estimated complexity:** Small

### BUG-02: Tables lose their last column without a scrollbar

- **Unique ID:** BUG-02
- **Page or component:** Task page, Tasks, Findings, Project, Assessment, Audit trail
- **File path:** `apps/web/src/components/ui/table.tsx:18`
- **Description:** The table wrapper is `overflow-hidden`. When the content is wider than the wrapper, the right side is cut off, with no scrollbar and no hint.
- **Evidence:** At 1024 px on the task page the "Due" column runs from x=682 to 762 while the wrapper ends at 680: the column is not visible at all, and an owner name breaks as "Brand/t" (evidence/task-1024-table-clipped.png). Cut-off per window width (px): task page 1042:65, 1062:45, 1082:25, 1102:5; Tasks 862:96 to 942:16; Findings 862:88 to 942:8; Project 862:40; Assessment 862:87 to 942:7; Audit 862:18. A 1366 px screen at 125 % zoom (1093 px) still cuts 14 px on the task page.
- **Severity:** High
- **Category:** Responsive
- **User impact:** Due dates and end dates, which are the point of these lists, are missing on tablets in landscape and in narrower windows.
- **Technical impact:** The breakpoint (761 px) looks at the window, but the space left depends on the sidebar (from 861 px) and on the column the table sits in.
- **Recommended solution:** Switch to the row layout by container width (container query), and use `overflow-x-auto` as a safety net. Add a check to the e2e tests that no table is wider than its wrapper at 862 to 1110 px.
- **Dependencies:** None
- **Estimated complexity:** Medium

### BUG-03: Typed text is lost without a question

- **Unique ID:** BUG-03
- **Page or component:** All form dialogs; comment box; settings and account forms
- **File path:** apps/web/src/components/ui/modal.tsx:19; apps/web/src/lib/query-client.ts:24
- **Description:** A click outside a dialog, or Escape, closes it and drops everything typed. Leaving a page with a half-written comment does not ask either. When the session ends, the 401 handler replaces the page and the text is gone.
- **Evidence:** New finding: filled title and description, pressed Escape → dialog closed, reopened title was "". The same with one click at (5,5). Comment "Unsaved text", clicked Home → no question. With the API answering 401 to "Add the comment", the page went to /sign-in?from=ended and the comment was empty afterwards.
- **Severity:** High
- **Category:** Functional / UX
- **User impact:** A long finding description or retest note can be lost by one stray click.
- **Technical impact:** The only warning before leaving is on the recovery codes (components/recovery-codes.tsx:41). Forms have none.
- **Recommended solution:** In Modal: when the form is dirty, ignore clicks outside and ask on Escape. For comments and dialogs keep a draft in memory across the sign-in redirect, without writing evidence text to storage.
- **Dependencies:** None
- **Estimated complexity:** Medium

### BUG-04: Endless "Loading" when one request fails

- **Unique ID:** BUG-04
- **Page or component:** Assessment report, New assessment, Plan the fix
- **File path:** apps/web/src/features/assessments/report.tsx:31; apps/web/src/features/assessments/new-assessment-dialog.tsx:29; apps/web/src/features/findings/plan-dialog.tsx:53
- **Description:** These three places need the organization's time zone but ignore the error of that request. If it fails, they show "Loading" for ever, with no message and no "Try again".
- **Evidence:** With only `GET /api/v1/orgs/halden-systems` answering 500: report still "Preparing the report" after 12 s, both dialogs still "Loading" after 9 s. evidence/report-endless-loading.png, evidence/plan-endless-loading.png. Other pages show "We couldn't load this" with "Try again" (tested on Findings).
- **Severity:** Medium
- **Category:** Functional
- **User impact:** The person waits for nothing and does not know that reloading would help.
- **Technical impact:** `useToday()` hides its error, so each caller has to remember it.
- **Recommended solution:** Let `useToday()` return the query state and show LoadProblem in all three places.
- **Dependencies:** None
- **Estimated complexity:** Small

### BUG-05: Audit filters are wider than a 320 px screen

- **Unique ID:** BUG-05
- **Page or component:** Audit trail
- **File path:** `apps/web/src/features/audit/audit-filters.tsx:85-92`
- **Description:** The two date fields do not shrink enough, so the whole page scrolls sideways on narrow phones.
- **Evidence:** scrollWidth 368 at window widths 320, 340 and 360 (48, 28 and 8 px too wide); fine at 375. Admin and member. evidence/audit-320-overflow.png.
- **Severity:** Medium
- **Category:** Responsive
- **User impact:** Sideways scrolling and cut-off filters on small phones.
- **Technical impact:** Fails WCAG 2.2 criterion 1.4.10 (reflow at 320 px) on this page.
- **Recommended solution:** Stack the dates below about 380 px or let them wrap.
- **Dependencies:** None
- **Estimated complexity:** Small

### BUG-06: A link to a page is forgotten when signing in

- **Unique ID:** BUG-06
- **Page or component:** Sign in
- **File path:** apps/web/src/lib/query-client.ts:24; apps/web/src/features/door/sign-in.tsx:38-41
- **Description:** Someone who opens a link while signed out is sent to /sign-in?from=ended and, after signing in, to the home page instead of the page they asked for. They also read "You were signed out", although they may not have been signed in.
- **Evidence:** Opened /o/halden-systems/projects signed out, signed in with password and code, landed on /o/halden-systems. The same for a finding link.
- **Severity:** Medium
- **Category:** Functional
- **User impact:** Links shared in chat or tickets do not work for people who are signed out; they have to search.
- **Technical impact:** The address is dropped by `location.replace`.
- **Recommended solution:** Keep the wanted path in the address as an internal path, check it against the known routes, and go there after signing in. Use a neutral sentence for people who were not signed in.
- **Dependencies:** Security review of the redirect (internal paths only)
- **Estimated complexity:** Medium

### BUG-07: A hidden minimum length is not explained

- **Unique ID:** BUG-07
- **Page or component:** Retest, reopen, close, plan with a reason
- **File path:** packages/contracts/src/findings.ts:19-22, 347-350; apps/web/src/features/findings/retest-dialog.tsx
- **Description:** Retest notes need 15 characters and reasons need 10, but neither the hint nor the error says so.
- **Evidence:** "Ran it again." (13 characters) is refused with "Describe what you tested and what happened.", the same text as for an empty field. evidence/retest-hidden-minimum.png.
- **Severity:** Low
- **Category:** UX
- **User impact:** The person filled in the field and is told to fill it in.
- **Technical impact:** None.
- **Recommended solution:** Say what is missing: "Write at least 15 characters."
- **Dependencies:** None
- **Estimated complexity:** Small

### BUG-08: Two teams can have the same name

- **Unique ID:** BUG-08
- **Page or component:** Teams
- **File path:** `apps/web/src/features/teams/new-team-dialog.tsx`
- **Description:** A second team called "Engineering" is created without a warning. The two rows and their menus ("Actions for Engineering") cannot be told apart.
- **Evidence:** Created in the browser; evidence/teams-duplicate-name.png. The documents do not say whether this is intended.
- **Severity:** Low
- **Category:** Functional
- **User impact:** People may be added to the wrong team, which decides who can see projects.
- **Technical impact:** Needs a decision; a rule would belong in the API.
- **Recommended solution:** Warn about, or refuse, a name that exists already.
- **Dependencies:** API and a decision entry
- **Estimated complexity:** Small

### BUG-09: Unknown organizations and records answer 200, with the wrong tab title

- **Unique ID:** BUG-09
- **Page or component:** Every /o/… address
- **File path:** `apps/web/src/app/o/[org]`
- **Description:** The server answers 200 and the page shows "We couldn't find this page". The tab says "Home" for an unknown organization and "Task" for an unknown task.
- **Evidence:** `/o/nope` → 200, title "Home · SentinelDesk"; `/nope` → 404, title "Page not found".
- **Severity:** Low
- **Category:** Functional
- **User impact:** A misleading tab title.
- **Technical impact:** Follows from loading all data in the browser. The API itself answers 404.
- **Recommended solution:** Set the title in PageMissing.
- **Dependencies:** None
- **Estimated complexity:** Small

## 2. Design weaknesses

### DES-01: Irreversible answers are chosen in advance

- **Unique ID:** DES-01
- **Page or component:** Retest dialog
- **File path:** `apps/web/src/features/findings/retest-dialog.tsx:44-49`
- **Description:** "Passed" and "Also mark the task as done" are preselected in a dialog that says "It cannot be changed afterwards".
- **Evidence:** evidence/retest-hidden-minimum.png and the defaultValues in the code.
- **Severity:** Medium
- **Category:** UX
- **User impact:** A tester who only types a note closes the finding, even if the test failed.
- **Technical impact:** None.
- **Recommended solution:** Start without a chosen result and require one.
- **Dependencies:** None
- **Estimated complexity:** Small

### DES-02: Actions are offered that the page knows will be refused

- **Unique ID:** DES-02
- **Page or component:** Complete a project; start an assessment
- **File path:** apps/web/src/features/projects/status-dialog.tsx; apps/web/src/features/assessments/assessment-page.tsx
- **Description:** The dialog says that a critical finding "has to be closed first", yet "Complete the project" can be pressed. The same for an assessment without scope or authorization.
- **Evidence:** Both pressed: the API answered 409, and the dialog then showed the reason a second time.
- **Severity:** Low
- **Category:** UX
- **User impact:** One useless step.
- **Technical impact:** Avoidable 409 answers.
- **Recommended solution:** Replace the button by a link to what is missing (the finding, "Edit the assessment").
- **Dependencies:** None
- **Estimated complexity:** Small

### DES-03: Four different pages share one heading

- **Unique ID:** DES-03
- **Page or component:** Findings: list, map, assessments, systems; People: members, teams
- **File path:** apps/web/src/features/findings/findings-header.tsx:23; apps/web/src/features/people/people-header.tsx:20
- **Description:** The h1 is "Findings" on the pages for the map, the assessments and the systems, and "People" on Teams.
- **Evidence:** h1 read out on every page in the sweep; evidence/sheet-1440-assessments-people.png.
- **Severity:** Low
- **Category:** Design / Accessibility
- **User impact:** Someone who moves by headings cannot tell the pages apart. The tab titles are correct.
- **Technical impact:** None.
- **Recommended solution:** Name the page in the h1, or add the view as an h2.
- **Dependencies:** None
- **Estimated complexity:** Small

### DES-04: Colors in the timeline are not explained

- **Unique ID:** DES-04
- **Page or component:** Project, timeline
- **File path:** `apps/web/src/features/tasks/timeline.tsx:16`
- **Description:** The bars have four colors for four statuses and there is no key. The status is written in small grey text under the task name.
- **Evidence:** evidence/sheet-1440-projects.png.
- **Severity:** Low
- **Category:** Design
- **User impact:** The colors have to be guessed.
- **Technical impact:** None.
- **Recommended solution:** Add a short key above the timeline.
- **Dependencies:** None
- **Estimated complexity:** Small

### DES-05: Little visual summary of the work

- **Unique ID:** DES-05
- **Page or component:** Home, Findings, Projects
- **File path:** apps/web/src/features/home/numbers.tsx; apps/web/src/features/findings/severity-numbers.tsx
- **Description:** There is no view of change over time, such as open findings per week or time to fix. The numbers are plain counts. The map and the timeline are the only visualizations.
- **Evidence:** All pages looked at; no chart component in the source.
- **Severity:** Low
- **Category:** Design
- **User impact:** Managers cannot see whether things get better or worse.
- **Technical impact:** Needs an API answer for the history.
- **Recommended solution:** One small trend on Home or Findings: opened and closed per week.
- **Dependencies:** New API endpoint
- **Estimated complexity:** Large

### DES-06: Long pages on phones

- **Unique ID:** DES-06
- **Page or component:** Tasks, Findings, Audit trail
- **File path:** `apps/web/src/components/ui/table.tsx`
- **Description:** On phones each row becomes a block with up to five labelled lines.
- **Evidence:** Page height at 375 px: Tasks 6427 px for 24 tasks, Audit 11185 px for 50 changes. evidence/sheet-375-work-1.png.
- **Severity:** Low
- **Category:** Design
- **User impact:** A lot of scrolling to compare rows.
- **Technical impact:** None.
- **Recommended solution:** A tighter row for phones: title, then status, owner and date on one line.
- **Dependencies:** BUG-02
- **Estimated complexity:** Medium

### DES-07: Two wordmarks

- **Unique ID:** DES-07
- **Page or component:** Landing and sign-in against the workspace
- **File path:** apps/web/src/components/brand/wordmark.tsx; apps/web/src/features/shell/navigation.tsx
- **Description:** Outside, the name is a drawn "SENTINELDESK" without the hexagon. Inside, it is "SentinelDesk" in the heading font with the hexagon.
- **Evidence:** evidence/sheet-door-1440.png against evidence/home-1440.png.
- **Severity:** Low
- **Category:** Design
- **User impact:** The brand changes on the way in.
- **Technical impact:** None.
- **Recommended solution:** Use the hexagon in both places.
- **Dependencies:** Owner's choice
- **Estimated complexity:** Small

### DES-08: Times in two time zones, without a label

- **Unique ID:** DES-08
- **Page or component:** Histories and notifications against the audit trail and the report
- **File path:** `apps/web/src/lib/format.ts:32-41`
- **Description:** Histories, comments and notifications use the reader's time zone and do not say so. The audit trail and the report use the organization's and do.
- **Evidence:** The same change read "Today, 07:04" on the finding and "06:04" in the audit trail (UTC).
- **Severity:** Low
- **Category:** UX
- **User impact:** Confusing when an event is reconstructed across pages.
- **Technical impact:** None.
- **Recommended solution:** Show the full time with its zone on hover and focus.
- **Dependencies:** None
- **Estimated complexity:** Small

## 3. Architectural problems

### ARC-01: One error page for the whole app, and nobody is told

- **Unique ID:** ARC-01
- **Page or component:** Whole app
- **File path:** `apps/web/src/app/error.tsx`
- **Description:** There is one `error.tsx` at the root, no `global-error.tsx`, and nothing that reports browser errors. A fault while drawing any page replaces the navigation too.
- **Evidence:** File search: only app/error.tsx and app/not-found.tsx. No reporting code in the source. Read from the code; no fault was provoked.
- **Severity:** Medium
- **Category:** Architecture
- **User impact:** One broken part takes the whole workspace away.
- **Technical impact:** Errors in the browser stay unknown in production.
- **Recommended solution:** Add error.tsx inside /o/[org] so that the navigation stays, a global-error.tsx, and a small report to the own API without personal data.
- **Dependencies:** Decision on where reports go
- **Estimated complexity:** Medium

### ARC-02: No lint rules for React hooks or accessibility

- **Unique ID:** ARC-02
- **Page or component:** Tooling
- **File path:** `eslint.config.mjs`
- **Description:** The config has no react-hooks and no jsx-a11y rules, so mistakes of this kind are not caught.
- **Evidence:** Run from outside with both rule sets: 18 reports in the whole web source. Two are real (map/drawing.tsx:40-41, useMemo without the dependency `numbersOf`); most of the others are rules the project breaks on purpose (autoFocus in dialogs).
- **Severity:** Low
- **Category:** Architecture
- **User impact:** None today.
- **Technical impact:** Later mistakes in dependencies stay unnoticed.
- **Recommended solution:** Add eslint-plugin-react-hooks, and jsx-a11y with chosen rules.
- **Dependencies:** Owner's approval for two development packages
- **Estimated complexity:** Small

### ARC-03: Filters are kept in three different ways

- **Unique ID:** ARC-03
- **Page or component:** People, Invitations, Assessments, Organizations
- **File path:** apps/web/src/features/people/members.tsx:26-28; apps/web/src/features/people/invitations.tsx:27; apps/web/src/features/assessments/assessments.tsx:26
- **Description:** Tasks, Findings and Audit keep filters in the address. The people search and role, the invitation search and the assessment status live only in memory.
- **Evidence:** People, search "jun": 1 person, after a reload 7. Assessments "Completed": 1 row, after a reload 3. Tasks and Findings kept their filters after a reload and after Back.
- **Severity:** Low
- **Category:** Architecture
- **User impact:** The filter is gone after a reload, and such a view cannot be shared.
- **Technical impact:** Two patterns for the same thing.
- **Recommended solution:** Use the address pattern of Tasks everywhere.
- **Dependencies:** None
- **Estimated complexity:** Small

### ARC-04: Features depend on each other in circles

- **Unique ID:** ARC-04
- **Page or component:** Web source
- **File path:** `apps/web/src/features/{tasks,projects,findings}`
- **Description:** tasks, projects and findings import from each other in both directions; assessments use queries kept in findings; History and Actor live in tasks but serve findings and audit; settings import a part of account.
- **Evidence:** Import count: tasks → findings, people, projects, settings; findings → projects, tasks; projects → findings, tasks.
- **Severity:** Low
- **Category:** Architecture
- **User impact:** None.
- **Technical impact:** A change in one feature can break another, and shared parts are hard to find.
- **Recommended solution:** Move shared parts (History, Actor, Section, the assessment queries) out of the features when they are next touched.
- **Dependencies:** None
- **Estimated complexity:** Medium

### ARC-05: Small duplicates

- **Unique ID:** ARC-05
- **Page or component:** Web source
- **File path:** apps/web/src/features/tasks/task-page.tsx; apps/web/src/features/findings/finding-page.tsx; apps/web/src/features/people/role-choice.tsx; apps/web/src/components/choice.tsx
- **Description:** Label-and-value blocks are written again in five features, RoleChoice repeats Choice, the filter search box exists five times, and plan-dialog.tsx (346 lines, the longest file) has its own form buttons beside FormDialog.
- **Evidence:** Read in the source. knip found no unused files: one unused export (controlStyle), one unused type.
- **Severity:** Low
- **Category:** Code quality
- **User impact:** RoleChoice looks a little different from other choices.
- **Technical impact:** Changes have to be made several times.
- **Recommended solution:** Merge RoleChoice into Choice, and make one component for label and value.
- **Dependencies:** None
- **Estimated complexity:** Small

## 4. Performance problems

### PER-01: The page animation delays every request by about 0.3 s

- **Unique ID:** PER-01
- **Page or component:** Every change of page in the workspace
- **File path:** apps/web/src/components/page.tsx:8-15; apps/web/src/app/globals.css:236-267
- **Description:** React runs the effects of the new page only after the view transition has ended, and the data requests start in those effects. So each page asks for its data about 0.3 s after its heading is on screen.
- **Evidence:** Production build. Heading at 57 to 102 ms, first API request at 340 to 450 ms. With document.startViewTransition removed: 17 to 38 ms and 20 to 45 ms. With reduced motion: 32 to 70 ms and 46 to 102 ms.
- **Severity:** Medium
- **Category:** Performance
- **User impact:** Every page feels a third of a second slower than it is.
- **Technical impact:** The animation is on the critical path.
- **Recommended solution:** Start the requests before the transition: use `usePrepare` (it exists already) on the navigation, or prefetch on click. Or shorten the transition.
- **Dependencies:** None
- **Estimated complexity:** Small

### PER-02: Slow first load on slow connections

- **Unique ID:** PER-02
- **Page or component:** Workspace
- **File path:** apps/web/src/features/shell/shell.tsx; apps/web/src/lib/session.ts
- **Description:** The server sends an empty frame. The browser loads about 260 KB of script, then asks who is signed in, then asks for the page's data.
- **Evidence:** Slow 4G (1.6 Mbit/s, 150 ms) and 4× slower processor, empty cache: first API request at 4.1 to 4.5 s; data visible after 6.8 s (home), 6.6 s (tasks), 6.3 s (finding); largest paint on home 6.35 s. Unthrottled: 0.9 to 2.1 s. Script per work page 261 to 344 KB compressed, landing 517 KB. One run each, on a busy computer.
- **Severity:** Medium
- **Category:** Performance
- **User impact:** A long wait on phones outside Wi-Fi.
- **Technical impact:** Three steps in a row (script, session, data); each needs the one before.
- **Recommended solution:** Ask for the session and the page's data at the same time, or load both on the server for the first view.
- **Dependencies:** Decision: data on the server means passing the session cookie on
- **Estimated complexity:** Large

### PER-03: Unneeded small requests

- **Unique ID:** PER-03
- **Page or component:** Workspace
- **File path:** apps/web/src/lib/session.ts; rows with links
- **Description:** The Tasks page asked for /me twice and fetched 35 prefetches of page frames that hold no data, one per visible link.
- **Evidence:** Request list of one load of Tasks: /me 2, prefetches 35, 65 requests in all.
- **Severity:** Low
- **Category:** Performance
- **User impact:** Hardly noticeable.
- **Technical impact:** Extra load per page view.
- **Recommended solution:** Set `prefetch={false}` on links in rows; find the cause of the second /me.
- **Dependencies:** None
- **Estimated complexity:** Small

### PER-04: The landing page blocks the main thread while loading

- **Unique ID:** PER-04
- **Page or component:** Landing
- **File path:** `apps/web/src/features/landing/scene`
- **Description:** Starting the 3D scene causes long tasks.
- **Evidence:** Blocking time 1.0 s on this computer and 4.2 s with a 4× slower processor. Idle about 92 frames/s, 56 on average while scrolling, with one pause of 736 ms. The heading is painted before that (1.35 s).
- **Severity:** Low
- **Category:** Performance
- **User impact:** A short stutter at the first scroll on slower devices.
- **Technical impact:** three.js warns that Clock is deprecated (console).
- **Recommended solution:** Build the scene in steps and compile the shaders before the first scroll.
- **Dependencies:** None
- **Estimated complexity:** Medium

## 5. Security concerns

### SEC-01: Nothing confirmed; one thing to watch

- **Unique ID:** SEC-01
- **Page or component:** Whole web app
- **File path:** apps/web/src/lib/csp.ts; apps/web/next.config.ts
- **Description:** No confirmed security defect was found in the frontend. BUG-01 can show a finding to the wrong people, because project members see the findings their tasks fix; that is a consequence of the bug, not a hole in the access rules.
- **Evidence:** Strict policy with a new nonce per answer, no unsafe-inline, frame-ancestors none; the session cookie is invisible to script; local and session storage empty when signed in; no dangerouslySetInnerHTML, eval, NEXT_PUBLIC or ts-ignore in the source; `<img src=x onerror=…>` in a comment and `<b>` in a project name appeared as text; `javascript:` refused as an evidence link; links use noopener noreferrer; a request without the app's own header got 403; `pnpm audit`: no known vulnerabilities.
- **Severity:** Low
- **Category:** Security
- **User impact:** None.
- **Technical impact:** None.
- **Recommended solution:** Keep the checks. When BUG-06 is fixed, allow internal paths only.
- **Dependencies:** BUG-06
- **Estimated complexity:** Small

## 6. Accessibility problems

### A11Y-01: The current place is invisible with forced colors

- **Unique ID:** A11Y-01
- **Page or component:** Navigation, tabs, progress
- **File path:** apps/web/src/features/shell/navigation.tsx; apps/web/src/components/segments.tsx; apps/web/src/components/progress.tsx
- **Description:** In Windows high contrast mode the current page, the chosen tab and the progress bars are drawn only with background colors, which the browser removes.
- **Evidence:** evidence/forced-colors-projects.png: "Projects" and "Active" look like their neighbours, and the bars are gone. No forced-colors rule in the source.
- **Severity:** Medium
- **Category:** Accessibility
- **User impact:** People with low vision who use high contrast cannot see where they are.
- **Technical impact:** aria-current is set correctly, so screen readers are not affected.
- **Recommended solution:** Add a border or underline for `forced-colors: active`, and an outline for the bars.
- **Dependencies:** None
- **Estimated complexity:** Small

### A11Y-02: Part of the sidebar is outside every landmark

- **Unique ID:** A11Y-02
- **Page or component:** Workspace on wide screens
- **File path:** `apps/web/src/features/shell/navigation.tsx:114-140`
- **Description:** Logo, notifications, account and sign-out are in a plain div next to the nav.
- **Evidence:** axe rule "region" (best practice, moderate): 3 to 4 elements on every page at 1440 px, none at 375 px. It is the only axe report on 21 work and platform pages, 9 signed-out views and 41 dialogs.
- **Severity:** Low
- **Category:** Accessibility
- **User impact:** These controls are missed when jumping by landmarks.
- **Technical impact:** None.
- **Recommended solution:** Make the div a header or a second labelled nav.
- **Dependencies:** None
- **Estimated complexity:** Small

### A11Y-03: Filters have no visible names

- **Unique ID:** A11Y-03
- **Page or component:** Tasks, Findings, People, Assessments, Audit trail
- **File path:** apps/web/src/features/tasks/task-filters.tsx; apps/web/src/features/findings/finding-filters.tsx; apps/web/src/features/audit/audit-filters.tsx
- **Description:** The names (Owner, Status, Plan) exist only for screen readers. After a choice only the value remains on screen.
- **Evidence:** evidence/sheet-1440-tasks-findings.png: "Everyone's", "Not closed", "Planned or not".
- **Severity:** Low
- **Category:** Accessibility / UX
- **User impact:** Harder to understand, and voice control users do not know what to say.
- **Technical impact:** None.
- **Recommended solution:** Small visible labels above the fields.
- **Dependencies:** None
- **Estimated complexity:** Small

### A11Y-04: Tables are cut off with a large browser font

- **Unique ID:** A11Y-04
- **Page or component:** Tasks, People
- **File path:** apps/web/src/components/ui/table.tsx; apps/web/src/app/globals.css:41
- **Description:** The breakpoints are in px. With a root font size of 200 % the layout stays wide and the tables are cut off (see BUG-02).
- **Evidence:** At 1280 px and 200 % text: 635 px of the Tasks table and 369 px of the People table hidden. evidence/tasks-200-percent-text.png. Page zoom is less affected, because it changes the width as well.
- **Severity:** Medium
- **Category:** Accessibility
- **User impact:** People who set a larger font in the browser lose most columns.
- **Technical impact:** Same cause as BUG-02.
- **Recommended solution:** Fixed by BUG-02 if the container query uses rem.
- **Dependencies:** BUG-02
- **Estimated complexity:** Small

## 7. Missing features

### MIS-01: Email address and authenticator app cannot be changed

- **Unique ID:** MIS-01
- **Page or component:** Account
- **File path:** docs/permissions.md:91; apps/web/src/features/account/account.tsx; packages/contracts/src/auth.ts
- **Description:** permissions.md gives a rule for changing the email address and the second factor, but neither the page nor the API offers it. The page has name, password, recovery codes and sessions.
- **Evidence:** Endpoints in auth.ts: /me, /me/password, /me/recovery-codes, /me/sessions.
- **Severity:** Medium
- **Category:** Missing feature
- **User impact:** Someone with a new phone or address needs help from outside the app.
- **Technical impact:** Document and product disagree.
- **Recommended solution:** Build both, or correct the document and write down how it is done today.
- **Dependencies:** API
- **Estimated complexity:** Large

### MIS-02: Tables cannot be sorted

- **Unique ID:** MIS-02
- **Page or component:** Tasks, Findings, People, Assessments
- **File path:** `apps/web/src/components/ui/table.tsx`
- **Description:** No column can be sorted by the person.
- **Evidence:** No sort control on any page.
- **Severity:** Low
- **Category:** Missing feature
- **User impact:** Questions such as "which task ends last" need reading through the list.
- **Technical impact:** The API would need an order parameter.
- **Recommended solution:** Sorting by date, severity and owner on Tasks and Findings.
- **Dependencies:** API
- **Estimated complexity:** Medium

### MIS-03: No search across the workspace

- **Unique ID:** MIS-03
- **Page or component:** Workspace
- **File path:** `apps/web/src/features/shell/navigation.tsx`
- **Description:** Search exists only per list. Nothing jumps to SD-9652 from any page.
- **Evidence:** No such control on any page.
- **Severity:** Low
- **Category:** Missing feature
- **User impact:** More steps to reach a known finding.
- **Technical impact:** None.
- **Recommended solution:** A field that finds findings by number, tasks and projects.
- **Dependencies:** API
- **Estimated complexity:** Medium

### MIS-04: No export of the audit trail or the lists

- **Unique ID:** MIS-04
- **Page or component:** Audit trail, Findings
- **File path:** `apps/web/src/features/audit/audit-trail.tsx`
- **Description:** Only the assessment report can be printed or saved as PDF.
- **Evidence:** Print button only in assessments/report.tsx.
- **Severity:** Low
- **Category:** Missing feature
- **User impact:** Evidence for an auditor has to be copied by hand.
- **Technical impact:** None.
- **Recommended solution:** CSV of the filtered audit trail, for admins.
- **Dependencies:** API, decision
- **Estimated complexity:** Medium
