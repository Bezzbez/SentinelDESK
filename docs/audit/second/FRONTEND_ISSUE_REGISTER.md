# Frontend issue register

Audited copy: `wt/audit2`, production build on `localhost:3290`, 25 Dec 2026. Paths are relative to `apps/web/src` unless they say otherwise. Screenshots are in `evidence/`.
"Confirmed" means seen at least twice in the running app, and the audit script was ruled out as the cause. "Dep." is what must be done first.

Totals: 0 Critical, 1 High, 6 Medium, 13 Low, 2 security notes, and 7 opinions of taste that are not counted as defects.

## A. Confirmed bugs

### F-01 One double click moves a finding or a task two steps — High
- **Place:** `features/findings/finding-steps.tsx:106-112` (one button, and its next target depends on the current status); `features/tasks/status-steps.tsx:28-39` (`key={index}` keeps the same button in place).
- **Evidence:** Two clicks at the same spot. Finding SD-4639, 250 ms apart: Open → Retest. Finding SD-1144, 300 ms: Open → Retest. Task "Signing service", 150 ms, and "Download permissions", 250 ms: To do → In review. "Probe task B" at 375 px with two taps, 300 ms apart: To do → In review.
- **When it does not happen:** the second click came before the first answer (SD-9969 at 120 ms, SD-8595 at 200 ms). A real double click on SD-6864 moved one step but showed "Someone else changed this finding first", which was false.
- **Category:** functional, data correctness.
- **Effect on people:** A fix that nobody made is reported as ready for retest. Testers are notified. The person who clicked is then barred from testing it (rule R5). A finding has no button back; only a failed retest returns it. For a task, "Move back" exists.
- **Technical effect:** Two valid state changes and two audit events that cannot be removed.
- **Fix:** Ignore clicks for about 600 ms after the status changed, or give the new action a new button and move focus to it on purpose. Do not show the "someone else" message when the conflict comes from the person's own click. Add a browser test that clicks twice at 150, 250 and 400 ms.
- **Dep.:** none. **Difficulty:** low.

### F-02 The server and Apple browsers draw different text, so React throws the page away — Medium
- **Place:** `features/search/shortcuts.ts:23-24` (`onMac()` reads `navigator`), used while drawing in `features/search/search-button.tsx:31`.
- **Evidence:** With a Mac and an iPhone user agent, the three pages tried (command center, tasks, a finding) gave React error #418, and `#content` was removed and drawn again. With the Windows user agent: no error, nothing replaced. The cause is that Node has a global `navigator`, so the server always writes "Ctrl K".
- **Measured loss:** scripts delayed by 2.5 s, the word "session" typed into the task search before they arrived. Windows: kept, 2 rows found (2 of 2 runs). Mac: text gone, 20 rows shown (2 of 2 runs).
- **Category:** functional, architecture.
- **Effect on people:** Everyone on a Mac or iPhone, on every workspace page: the finished page is replaced after load, and what they typed early is lost on a slow connection.
- **Technical effect:** Server rendering is wasted for them, and each load logs an error that can hide real ones.
- **Limit:** seen with an Apple user agent in Edge, not on a real Mac.
- **Fix:** Draw the hint only after hydration (`useHydrated` exists), or choose it in CSS from an attribute the early script sets. Run one browser test with a Mac user agent that fails on any console error.
- **Dep.:** none. **Difficulty:** low.

### F-03 An unknown address inside an organization loses the navigation — Low
- **Place:** `app/not-found.tsx`; there is no `not-found` or catch-all under `app/(app)/o/[org]`.
- **Evidence:** `/o/halden-systems/nothing-here` shows the bare page (47 elements, no menu). Unknown records, such as `/findings/abc`, keep the menu.
- **Category:** navigation. **Effect:** one extra step to get back. **Technical effect:** none.
- **Fix:** a catch-all page inside the organization layout that shows `PageMissing`. **Dep.:** none. **Difficulty:** low.

## B. Accessibility

### F-04 Keyboard focus is lost when the used control disappears — Medium
- **Place:** `features/findings/finding-steps.tsx:104-114` (Send to retest); `features/teams/teams.tsx:74-103` with `components/ui/modal.tsx:53` (Delete a team); `components/no-match.tsx` (Show everything that is not closed).
- **Evidence:** `document.activeElement` is `BODY` after "Send to retest" (Jun with one finding, Mara with SD-8595), after deleting a team (2 of 2), and after the "Show…" button of an empty search (findings twice, tasks once). In the team case the opener still exists when the dialog closes, and its row disappears a moment later.
- **Effect on people:** Keyboard and screen reader users start again at the top of the page, in the middle of the main journey. The result is announced, which softens it.
- **Technical effect:** WCAG 2.4.3 risk.
- **Fix:** After such an action move focus to the status section or the page heading, as the plan and retest dialogs already do. **Dep.:** do it together with F-01. **Difficulty:** low.

### F-05 The map page scrolls sideways when text is enlarged on a phone — Medium
- **Place:** `features/map/outline.tsx:71-80` (dates and "6 days short" do not wrap in the nested list).
- **Evidence:** Browser font size at 200 %: 126 px too wide at 320 px, 71 px at 375 px. At 150 %: 15 px at 320 px. Setting the root font size gave the same numbers, and also 86, 56 and 16 px at 360, 390 and 430 px. `evidence/browserfont200-map-375.png`.
- **Effect on people:** People with low vision must scroll sideways to read due dates. **Technical effect:** breaks the project's own "no sideways page scrolling" rule and risks WCAG 1.4.4.
- **Fix:** less nesting indent, and let the due line wrap, below about 25rem. **Dep.:** none. **Difficulty:** low.

### F-06 Some links are smaller than the 44 px that the design system promises — Low
- **Place:** `features/findings/chain.tsx:137` (22 px tall), the assessment link on the finding page (19 px), `features/settings/leave-section.tsx` (19 px), task links in tables (24 px). Promise: `docs/design-system.md:51`.
- **Evidence:** measured boxes in the crawl. In the chain a larger invisible area (`before:inset-0`) covers the item, so its real target is bigger than the text.
- **Effect:** harder to hit with a finger. **Technical effect:** the 19 px links rely on the spacing exception of WCAG 2.5.8.
- **Fix:** `min-h-11` or padding on the stand-alone links. **Dep.:** none. **Difficulty:** low.

## C. Design weaknesses (observable, not taste)

### F-07 On a phone the filters push the findings below the first screen — Medium
- **Place:** `features/findings/finding-filters.tsx`, `severity-numbers.tsx`, `findings-header.tsx`.
- **Evidence:** at 375 px the first finding starts 861 px from the top; a common phone screen is about 812 px high. Tasks start at 507, people at 525, the audit trail at 503. `mara-findings-375.png`.
- **Effect on people:** opening Findings on a phone shows no finding. **Technical effect:** none.
- **Fix:** put the filters behind one "Filters" button that shows how many are active. **Dep.:** none. **Difficulty:** medium.

### F-08 The command center is long, repeats itself and leaves a large empty area — Medium
- **Place:** `features/home/home-page.tsx`, `side.tsx`, `attention.tsx`.
- **Evidence:** about 2400 px high at 1440 and 4704 px on a phone for the admin. The side column is much longer than the main one, so the lower left stays empty (`tomas-home-1440.png`). Project counts appear in two boxes, and one finding can appear in both "attention" and "dates that don't fit".
- **Effect on people:** the page that should answer "what now?" takes several screens. **Technical effect:** also the slowest page (F-13).
- **Fix:** merge the two project boxes, show a late finding once, and move recent changes under the main column. **Dep.:** none. **Difficulty:** medium.

### F-09 The organization's name is cut off — Low
- **Place:** `features/shell/organization-switcher.tsx:21,30`.
- **Evidence:** "Halden Systems (samp…" at 1440 and "Halden Syste…" at 375. The full name is only in a `title`, which touch and keyboard cannot reach.
- **Effect:** two organizations with similar names look the same, in a product built on separation. **Technical effect:** none.
- **Fix:** allow two lines in the sidebar. **Dep.:** none. **Difficulty:** low.

### F-10 The same event has two different times — Low
- **Place:** `features/audit/audit-trail.tsx` (organization time zone) against `lib/format.ts` as used on home and histories (local time).
- **Evidence:** the same event reads "Today, 22:34" on home and "25 Dec 2026, 21:34" in the audit trail. The audit page says which zone it uses; home does not.
- **Effect:** confusing when comparing records. **Technical effect:** none.
- **Fix:** show the zone beside the time, or offer both on the audit trail. **Dep.:** a product decision. **Difficulty:** low.

### F-11 One idea, two wordings — Low
- **Place:** `features/findings/finding-parts.tsx:30` ("16 days short"), `features/home/attention.tsx:105,182` and `features/findings/finding-page.tsx:157` ("16 days too late").
- **Evidence:** both seen for SD-6564. **Effect:** small doubt whether they mean the same. **Technical effect:** two texts to maintain.
- **Fix:** one phrase in `lib/words.ts`. **Dep.:** none. **Difficulty:** low.

### F-12 Sign out is one tap beside Account on a phone, without a question — Low
- **Place:** `features/shell/sign-out-button.tsx`, placed by `features/shell/navigation.tsx`. **Evidence:** `mara-notifications-375.png`.
- **Effect:** a slip ends the session, and coming back needs the password and a code. **Technical effect:** none.
- **Fix:** move it into "More". **Dep.:** none. **Difficulty:** low.

## D. Performance

### F-13 The command center is the slowest page to answer and to start — Low
- **Place:** `features/shell/first-view.ts`, `features/home/*`.
- **Evidence (median of 5):** first byte 321 ms against 68-71 ms on findings and map. With slow 4G and a 4 times slower processor: 1307 ms of blocking work (873-1509) and a longest task of 777 ms (709-1159); findings 617 and 310 ms. These numbers scatter by up to half.
- **Effect:** noticeable delay before the first page reacts on a weak phone. **Technical effect:** a possible poor INP.
- **Fix:** measure which question to the API is slow, stream the side column, delay the trend and recent changes. **Dep.:** F-08. **Difficulty:** medium.

### F-14 Every page loads 58 KB of fonts and at least 258 KB of scripts — Low
- **Place:** shared bundles; `apps/web/package.json`.
- **Evidence:** compressed scripts: sign-in 258, home 287, tasks 279, findings 297, finding 308, board 356, landing 499 KB (with 3D).
- **Effect:** slower first visit on a phone; under slow 4G, sign-in's largest paint has a median of 2656 ms and one run of 5104 ms. **Technical effect:** no bundle limit guards it.
- **Fix:** keep Zod schemas and dialogs out of the sign-in bundle, load a smaller hall picture first, add a size check to CI. **Dep.:** none. **Difficulty:** medium.

## E. Architecture and code

### F-15 Browser tests run in one Chromium browser only — Medium
- **Place:** `playwright.config.ts:46`, `.github/workflows/ci.yml`.
- **Evidence:** one channel (Edge or Chrome) and no other user agent. F-02 got through 311 unit tests and 26 browser tests for this reason.
- **Effect on people:** faults for Safari, Firefox and Apple users are found by users. **Technical effect:** an untested platform.
- **Fix:** run the main journey in WebKit and Firefox, and fail on console errors. **Dep.:** F-02. **Difficulty:** medium.

### F-16 Small duplicates — Low
- **Place:** saving a file in `components/download.tsx:58` and `components/recovery-codes.tsx:25`; the conflict sentence in `features/findings/finding-steps.tsx:54` and `features/tasks/moves.ts:57`.
- **Evidence:** search of the source. **Effect:** none on people. **Technical effect:** two places to change.
- **Fix:** one helper each. **Dep.:** none. **Difficulty:** low.

### F-17 The server-side fetcher is kept in a variable of the module — Low
- **Place:** `reachApiThrough` in `lib/api.ts`, set by `features/shell/first-view.ts`.
- **Evidence:** read in the code. No mix-up between people was seen, because headers are read per request.
- **Effect:** none now. **Technical effect:** a later edit that stores request data there would share it between people.
- **Fix:** pass the fetcher as an argument, or add a test with two people at once. **Dep.:** none. **Difficulty:** medium.

## F. Security

**Confirmed vulnerabilities in the frontend: none found.** `pnpm audit` reports no known vulnerabilities.

### F-18 Suspicious pattern: none that needs a change — information
The only `any` types are in `features/shell/asks.ts:27-35`, with a reason. There is no `dangerouslySetInnerHTML`, `eval`, token in web storage or source map in the build.

### F-19 Needs backend verification — information
This audit saw from the browser only: 404 for another organization and for records a member may not see, and 403 for a request without the app's own header or from a foreign origin. Whether every API route checks this was not audited.

## G. Missing features

### F-20 No search on the Projects page — Low
- **Place:** `features/projects/projects.tsx`. **Evidence:** only status tabs; tasks, findings and people have a search field. The global search does find work by title.
- **Effect:** slow with many projects. **Technical effect:** none. **Fix:** reuse `SearchInput`. **Dep.:** an API filter. **Difficulty:** low.

### F-21 Date fields follow the browser, the text does not — Low
- **Place:** every `<Input type="date">`, for example `features/findings/plan-dialog.tsx`. **Evidence:** "12/25/2026" in the field, "25 Dec" beside it (`dialog-plan-1440.png`).
- **Effect:** 01/05/2027 can be read as 1 May. **Technical effect:** none. **Fix:** show the chosen date in words below the field; the end date of a plan already does this for the due date. **Dep.:** none. **Difficulty:** low.

### F-22 The first authenticator setup logs an error that is expected — Low
- **Place:** `features/door/setup-step.tsx`. **Evidence:** a 403 on `/api/v1/auth/setup` in the console at each of 6 first sign-ins.
- **Effect:** none visible. **Technical effect:** noise that hides real errors. **Fix:** answer 200 with "email not confirmed yet". **Dep.:** API. **Difficulty:** low.

## H. Opinions of taste (not counted)
- "Move" is a large button on every board card and competes with the title.
- Settings, account and report are narrow and leave the right half of a wide screen blank.
- In long dialogs the buttons scroll out of view at 900 px height.
- The people count stands beside the filters; other lists have it above the table.
- The still picture and the live 3D scene on the landing page show two different crystals.
- The app has only a dark theme. Reports print on white.
- On the landing page there is no way to ask for a demo or an account, only "Sign in". That matters if the page is shown to a company.
