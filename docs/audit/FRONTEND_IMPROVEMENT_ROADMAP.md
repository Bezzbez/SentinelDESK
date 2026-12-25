# SentinelDesk frontend: improvement roadmap

Based on FRONTEND_ISSUE_REGISTER.md. Nothing here needs a new framework, a redesign or a rewrite. The look, the map and the wording should stay as they are.

## P0 – Critical

No critical defect was found. Nothing to do.

## P1 – High

### BUG-01: Plan dialog sends a task the person no longer sees

- **What changes:** Reset `taskId` to "" when the project changes, and add a test for choose → change project → submit.
- **Why:** A security finding is attached to the wrong task and project, and people who see that project can then see the finding.
- **Files affected:** apps/web/src/features/findings/plan-dialog.tsx:306
- **Expected result:** The select is empty after a change of project, and submitting shows "Choose a task."
- **Acceptance criteria:** Choose a task, change the project, submit: no request is sent. A test covers this.
- **Dependencies:** None
- **Complexity:** Small

### BUG-02: Tables lose their last column without a scrollbar

- **What changes:** Switch to the row layout by container width (container query), and use `overflow-x-auto` as a safety net. Add a check to the e2e tests that no table is wider than its wrapper at 862 to 1110 px.
- **Why:** Due dates and end dates, which are the point of these lists, are missing on tablets in landscape and in narrower windows.
- **Files affected:** apps/web/src/components/ui/table.tsx:18
- **Expected result:** No column is hidden at any width.
- **Acceptance criteria:** No table is wider than its wrapper at 762 to 1440 px on the six pages, with a finding that is "16 days short".
- **Dependencies:** None
- **Complexity:** Medium

### BUG-03: Typed text is lost without a question

- **What changes:** In Modal: when the form is dirty, ignore clicks outside and ask on Escape. For comments and dialogs keep a draft in memory across the sign-in redirect, without writing evidence text to storage.
- **Why:** A long finding description or retest note can be lost by one stray click.
- **Files affected:** apps/web/src/components/ui/modal.tsx:19; apps/web/src/lib/query-client.ts:24
- **Expected result:** Nobody loses typed text by accident.
- **Acceptance criteria:** A filled dialog stays open after a click outside; Escape asks first; an empty dialog still closes at once; a comment is still there after signing in again.
- **Dependencies:** None
- **Complexity:** Medium

## P2 – Medium

### PER-01: The page animation delays every request by about 0.3 s

- **What changes:** Start the requests before the transition: use `usePrepare` (it exists already) on the navigation, or prefetch on click. Or shorten the transition.
- **Why:** Every page feels a third of a second slower than it is.
- **Files affected:** apps/web/src/components/page.tsx:8-15; apps/web/src/app/globals.css:236-267
- **Expected result:** Requests start together with the page.
- **Acceptance criteria:** The first API request starts within 60 ms after the click on the navigation, animation on.
- **Dependencies:** None
- **Complexity:** Small

### BUG-04: Endless "Loading" when one request fails

- **What changes:** Let `useToday()` return the query state and show LoadProblem in all three places.
- **Why:** The person waits for nothing and does not know that reloading would help.
- **Files affected:** apps/web/src/features/assessments/report.tsx:31; apps/web/src/features/assessments/new-assessment-dialog.tsx:29; apps/web/src/features/findings/plan-dialog.tsx:53
- **Expected result:** A failed request always ends in a message with "Try again".
- **Acceptance criteria:** With the organization request answering 500, all three places show the error and recover after "Try again".
- **Dependencies:** None
- **Complexity:** Small

### BUG-05: Audit filters are wider than a 320 px screen

- **What changes:** Stack the dates below about 380 px or let them wrap.
- **Why:** Sideways scrolling and cut-off filters on small phones.
- **Files affected:** apps/web/src/features/audit/audit-filters.tsx:85-92
- **Expected result:** No sideways scrolling.
- **Acceptance criteria:** scrollWidth equals the window width at 320 px for admin and member.
- **Dependencies:** None
- **Complexity:** Small

### DES-01: Irreversible answers are chosen in advance

- **What changes:** Start without a chosen result and require one.
- **Why:** A tester who only types a note closes the finding, even if the test failed.
- **Files affected:** apps/web/src/features/findings/retest-dialog.tsx:44-49
- **Expected result:** The tester decides on purpose.
- **Acceptance criteria:** Nothing is preselected; submitting without a result shows an error at the field.
- **Dependencies:** None
- **Complexity:** Small

### BUG-06: A link to a page is forgotten when signing in

- **What changes:** Keep the wanted path in the address as an internal path, check it against the known routes, and go there after signing in. Use a neutral sentence for people who were not signed in.
- **Why:** Links shared in chat or tickets do not work for people who are signed out; they have to search.
- **Files affected:** apps/web/src/lib/query-client.ts:24; apps/web/src/features/door/sign-in.tsx:38-41
- **Expected result:** After signing in, the wanted page opens.
- **Acceptance criteria:** A finding link works after password and code. An outside address or `//host` in the parameter is ignored; a test covers it.
- **Dependencies:** Security review of the redirect (internal paths only)
- **Complexity:** Medium

### A11Y-01: The current place is invisible with forced colors

- **What changes:** Add a border or underline for `forced-colors: active`, and an outline for the bars.
- **Why:** People with low vision who use high contrast cannot see where they are.
- **Files affected:** apps/web/src/features/shell/navigation.tsx; apps/web/src/components/segments.tsx; apps/web/src/components/progress.tsx
- **Expected result:** The current place is visible in high contrast.
- **Acceptance criteria:** In forced colors the current page, the chosen tab and the progress can be recognized in a screenshot.
- **Dependencies:** None
- **Complexity:** Small

### A11Y-04: Tables are cut off with a large browser font

- **What changes:** Fixed by BUG-02 if the container query uses rem.
- **Why:** People who set a larger font in the browser lose most columns.
- **Files affected:** apps/web/src/components/ui/table.tsx; apps/web/src/app/globals.css:41
- **Expected result:** A large font leads to the row layout.
- **Acceptance criteria:** At 200 % root font size no table is wider than its wrapper.
- **Dependencies:** BUG-02
- **Complexity:** Small

### ARC-01: One error page for the whole app, and nobody is told

- **What changes:** Add error.tsx inside /o/[org] so that the navigation stays, a global-error.tsx, and a small report to the own API without personal data.
- **Why:** One broken part takes the whole workspace away.
- **Files affected:** apps/web/src/app/error.tsx
- **Expected result:** A fault keeps the navigation usable, and the team hears of it.
- **Acceptance criteria:** A provoked fault in one page leaves the sidebar working; one report without personal data arrives.
- **Dependencies:** Decision on where reports go
- **Complexity:** Medium

### PER-02: Slow first load on slow connections

- **What changes:** Ask for the session and the page's data at the same time, or load both on the server for the first view.
- **Why:** A long wait on phones outside Wi-Fi.
- **Files affected:** apps/web/src/features/shell/shell.tsx; apps/web/src/lib/session.ts
- **Expected result:** The first view needs one step less.
- **Acceptance criteria:** Under the same throttling, data on Home is visible in under 4.5 s.
- **Dependencies:** Decision: data on the server means passing the session cookie on
- **Complexity:** Large

### MIS-01: Email address and authenticator app cannot be changed

- **What changes:** Build both, or correct the document and write down how it is done today.
- **Why:** Someone with a new phone or address needs help from outside the app.
- **Files affected:** docs/permissions.md:91; apps/web/src/features/account/account.tsx; packages/contracts/src/auth.ts
- **Expected result:** Document and product agree.
- **Acceptance criteria:** Either both changes work with the current password, or permissions.md and decisions.md say how it is done.
- **Dependencies:** API
- **Complexity:** Large

## P3 – Polish

| ID | What changes | Why | Files affected | Expected result and acceptance | Dependencies |
|---|---|---|---|---|---|
| BUG-07 | Say what is missing: "Write at least 15 characters." | The person filled in the field and is told to fill it in. | packages/contracts/src/findings.ts:19-22, 347-350; apps/web/src/features/findings/retest-dialog.tsx | The error for 13 characters differs from the error for an empty field | None |
| BUG-08 | Warn about, or refuse, a name that exists already. | People may be added to the wrong team, which decides who can see projects. | apps/web/src/features/teams/new-team-dialog.tsx | A second "Engineering" is refused or warned about | API and a decision entry |
| BUG-09 | Set the title in PageMissing. | A misleading tab title. | apps/web/src/app/o/[org] | The tab of /o/nope says "Page not found" | None |
| DES-02 | Replace the button by a link to what is missing (the finding, "Edit the assessment"). | One useless step. | apps/web/src/features/projects/status-dialog.tsx; apps/web/src/features/assessments/assessment-page.tsx | No 409 can be reached by pressing the offered button | None |
| DES-03 | Name the page in the h1, or add the view as an h2. | Someone who moves by headings cannot tell the pages apart. The tab titles are correct. | apps/web/src/features/findings/findings-header.tsx:23; apps/web/src/features/people/people-header.tsx:20 | Each view can be told apart by its headings | None |
| DES-04 | Add a short key above the timeline. | The colors have to be guessed. | apps/web/src/features/tasks/timeline.tsx:16 | All four colors are named on the page | None |
| DES-05 | One small trend on Home or Findings: opened and closed per week. | Managers cannot see whether things get better or worse. | apps/web/src/features/home/numbers.tsx; apps/web/src/features/findings/severity-numbers.tsx | One trend, readable without color alone, with a text version | New API endpoint |
| DES-06 | A tighter row for phones: title, then status, owner and date on one line. | A lot of scrolling to compare rows. | apps/web/src/components/ui/table.tsx | Tasks at 375 px is at least a third shorter | BUG-02 |
| DES-07 | Use the hexagon in both places. | The brand changes on the way in. | apps/web/src/components/brand/wordmark.tsx; apps/web/src/features/shell/navigation.tsx | The same mark on the sign-in page and in the sidebar | Owner's choice |
| DES-08 | Show the full time with its zone on hover and focus. | Confusing when an event is reconstructed across pages. | apps/web/src/lib/format.ts:32-41 | The zone can be read at every time | None |
| ARC-02 | Add eslint-plugin-react-hooks, and jsx-a11y with chosen rules. | None today. | eslint.config.mjs | Lint runs with the hook rules and passes | Owner's approval for two development packages |
| ARC-03 | Use the address pattern of Tasks everywhere. | The filter is gone after a reload, and such a view cannot be shared. | apps/web/src/features/people/members.tsx:26-28; apps/web/src/features/people/invitations.tsx:27; apps/web/src/features/assessments/assessments.tsx:26 | All filters survive a reload | None |
| ARC-04 | Move shared parts (History, Actor, Section, the assessment queries) out of the features when they are next touched. | None. | apps/web/src/features/{tasks,projects,findings} | No import circle between tasks, projects and findings | None |
| ARC-05 | Merge RoleChoice into Choice, and make one component for label and value. | RoleChoice looks a little different from other choices. | apps/web/src/features/tasks/task-page.tsx; apps/web/src/features/findings/finding-page.tsx; apps/web/src/features/people/role-choice.tsx; apps/web/src/components/choice.tsx | One component each for choice and for label and value | None |
| PER-03 | Set `prefetch={false}` on links in rows; find the cause of the second /me. | Hardly noticeable. | apps/web/src/lib/session.ts; rows with links | /me once; no prefetch per row | None |
| PER-04 | Build the scene in steps and compile the shaders before the first scroll. | A short stutter at the first scroll on slower devices. | apps/web/src/features/landing/scene | No pause over 200 ms at the first scroll on the same computer | None |
| SEC-01 | Keep the checks. When BUG-06 is fixed, allow internal paths only. | None. | apps/web/src/lib/csp.ts; apps/web/next.config.ts | The security tests still pass | BUG-06 |
| A11Y-02 | Make the div a header or a second labelled nav. | These controls are missed when jumping by landmarks. | apps/web/src/features/shell/navigation.tsx:114-140 | axe reports no "region" | None |
| A11Y-03 | Small visible labels above the fields. | Harder to understand, and voice control users do not know what to say. | apps/web/src/features/tasks/task-filters.tsx; apps/web/src/features/findings/finding-filters.tsx; apps/web/src/features/audit/audit-filters.tsx | Each filter has a visible name | None |
| MIS-02 | Sorting by date, severity and owner on Tasks and Findings. | Questions such as "which task ends last" need reading through the list. | apps/web/src/components/ui/table.tsx | Date, severity and owner can be sorted; the order is in the address | API |
| MIS-03 | A field that finds findings by number, tasks and projects. | More steps to reach a known finding. | apps/web/src/features/shell/navigation.tsx | SD-9652 opens from any page by typing its number | API |
| MIS-04 | CSV of the filtered audit trail, for admins. | Evidence for an auditor has to be copied by hand. | apps/web/src/features/audit/audit-trail.tsx | The file holds the rows of the current filter | API, decision |

## Suggested order

1. BUG-01, BUG-05, BUG-04, DES-01 and PER-01: all small, and three of them affect data or every click.
2. BUG-02 with A11Y-04, then BUG-03.
3. BUG-06, A11Y-01, ARC-01.
4. PER-02 and MIS-01 need a decision from the owner first.
