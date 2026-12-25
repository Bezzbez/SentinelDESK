# Frontend comprehensive audit: SentinelDesk

25 December 2026. Frozen copy `wt/audit2`, production build at `localhost:3290`, sample data. Issue ids (F-01 …) refer to `FRONTEND_ISSUE_REGISTER.md`. "Tested" means used in a real browser; "read" means code only.

## 1. Executive summary

**Overall 8.2 of 10 (average of 12 scores, 98 / 12 = 8.17). Classification: Professional SaaS Quality.**

The interface works end to end, looks like one product, holds at every width and is careful with security. The automatic checks I ran passed. One defect is serious: a double click can move a finding from Open to Retest without a fix (F-01). A second one affects everyone on Apple devices: React discards the page that the server sent (F-02). Both need small changes.

It is not "Enterprise-Ready" because of F-01, because nothing was tested outside Chromium, and because it has never run on a real server.

## 2. Architecture overview

- Next.js 16 App Router, React 19, Tailwind 4, TanStack Query 5, react-hook-form with Zod schemas shared with the API (`packages/contracts`). Radix for dialogs and menus. Three.js, GSAP and Lenis are used on the landing page only.
- About 19,600 lines without tests in `apps/web/src`, in `app` (routes), `features`, `components`, `lib`, `queries`. The largest component is `features/findings/plan-dialog.tsx` with 364 lines.
- The server draws the first view with data (`features/shell/first-view.ts`). Browser requests go to `/api` on the same origin.
- Filters live in the address. Server data lives in the query cache. There is no global store, and none is missed.
- ESLint forbids importing the database, the API or the prototype into the web app.

## 3. Page inventory

| Route | Admin | Manager | Member | How |
|---|---|---|---|---|
| `/` landing | – | – | – | tested, 8 widths, 3D |
| `/sign-in`, `/sign-in/setup`, confirm, recovery codes | – | – | – | tested, 7 people |
| `/sign-in/code` | – | – | – | tested by signing in again |
| `/forgot-password` | – | – | – | tested up to "check your email" |
| `/reset`, `/new-email` | – | – | – | only without a valid link |
| `/invitation` | – | – | – | tested with a good and a bad link |
| `/o/:org` command center | tested | tested | tested | |
| projects, project (list, board, timeline) | tested | crawled | crawled | board and timeline as admin |
| tasks, task | tested | crawled | tested | |
| findings, finding, map | tested | crawled | tested | |
| assessments, assessment, report | tested | crawled | crawled | member gets a clear refusal on the report |
| systems | tested | crawled | refused, tested | |
| people, teams | tested | crawled | crawled | |
| audit trail, settings, notifications, account | tested | crawled | crawled | account forms as member |
| `/platform` | not found page | – | – | **inside not tested**: no platform admin account |

"Crawled" means opened at 8 widths with checks for overflow, names, headings, contrast, console and requests, but its forms were not used in that role.

## 4. Page-by-page evaluation

- **Landing:** strong, clear in four steps, sample data labelled. The live 3D and the still picture show different crystals. Only "Sign in" as an action.
- **Sign-in and setup:** one task per screen, plain words, correct recovery. A bad code, a bad link and a wrong password give useful messages that do not reveal whether an account exists.
- **Command center:** the best idea of the product (project → task → finding → system) is the first thing seen. Too long, with repetition and an empty lower left (F-08).
- **Projects, project, board, timeline:** clear. Dragging marks allowed columns, and a refused drop stays put. "Move" does the same from the keyboard. No search (F-20).
- **Tasks, task:** filters survive refresh and back. An edit made by two people at once keeps both texts. F-01 applies.
- **Findings, finding:** severity always has a word. Rules are explained in the place where they apply. F-01, F-04 and, on a phone, F-07 apply.
- **Map:** original and useful. Can be paused, used by keyboard, and read as a list. Overflows with enlarged text on a phone (F-05).
- **Assessments, report:** complete. The report prints cleanly in black on white (`report-print.png`, `report.pdf`).
- **People, teams:** consequences are stated before each action. Suspending a person ended their session at once (tested). F-04 after deleting a team.
- **Audit trail:** 85 loaded rows and the scroll place survive a visit to a record and back. Times differ from home (F-10).
- **Settings, account, notifications:** correct and plain. Narrow on wide screens.
- **Not found, no access, error, empty:** all exist and say what to do. F-03 for unknown addresses.

## 5. Visual and UX evaluation

**For:** one recognisable language (hexagon, glass icons, thin lit edges) from landing to empty states. Two typefaces, a small set of colours. Copy is short and concrete, and dialogs name their action ("Confirm and close", not "OK").
**Against:** the length of home, filters before content on phones, a cut-off organization name (F-09), and two phrases for one idea (F-11).

## 6. Functional results

| Test | Result |
|---|---|
| Plan a fix, send to retest, record it, confirm a critical one, with three people | passed |
| Same journey up to the retests with the keyboard only | passed; focus lost once (F-04) |
| Forms with wrong and right input: project, task, finding, assessment, system, team, invitation, settings, account, retest, confirmation | passed; clear messages |
| `<b>` and `<img onerror>` in names and comments | shown as text, no script ran |
| `javascript:` link as evidence | refused |
| Double click on a status button | **failed** (F-01) |
| Two people edit the same task | passed |
| API answers 500, then "Try again" | passed, with a reference for support |
| Offline while saving | clear message |
| Session ends while typing | text kept, a way to sign in again |
| Sign out, then back | asks to sign in |
| Early typing before scripts, Apple user agent | **failed** (F-02) |
| Search with Ctrl+K and `/`, CSV, drag and drop, menus | passed |

Not tested: completing an email change, a password reset with a valid link, moving the authenticator app, ending another session, closing a finding without a fix, reopening one, the second organization's daily work.

## 7. Responsive results

24 routes for 3 roles at 1920, 1440, 1366, 1024, 768, 430, 375 and 320 px: **0 px sideways overflow, no cut text.** Public pages: the same. Dialogs fit 320 × 640. Tables become labelled rows on narrow screens. Browser text at 150 % and 200 %: home and finding adapt; the map overflows on phones (F-05).
Weak point: the first finding starts at 861 px on a 375 px screen (F-07).

## 8. Engineering quality

- ESLint: no problems. `next typegen && tsc`: passed. Web unit tests: 311 of 311 in 37 files. Browser tests I ran (door, journey, lab, lists, search, work): 8 of 8. I did not run the other browser tests or the API tests.
- Two `any` helpers with a reason, no TODO, no stray `console`. No unused module was found by an import search.
- Components are small and named by what they do. Repetition is little (F-16).
- Against: `navigator` read while drawing (F-02), a button identified by its place (F-01), a module variable for the server fetcher (F-17), one browser in CI (F-15).

## 9. Security assessment

- **Confirmed vulnerabilities: none found in the frontend.** `pnpm audit`: none known.
- Session cookie `__Host-session`: HttpOnly, Secure, SameSite=Lax. No token in web storage.
- Pages send a nonce-based Content-Security-Policy without `unsafe-inline` or `unsafe-eval`, `frame-ancestors 'none'`, HSTS, nosniff, no-referrer, COOP and `no-store`.
- A request without the app's header, or from another origin: 403. Another organization, or a hidden record: 404.
- No source maps or connection strings in the client files. External links use `noopener noreferrer`, https only. Tokens from emails are removed from the address.
- **Needs backend verification:** authorization on every API route.

## 10. Performance

Median of 5 (range). Edge, this computer, local server. Fast connection, then slow 4G (1.6 Mbit/s, 150 ms) with a 4 times slower processor.

| Page | Scripts, compressed | Largest paint, fast | Largest paint, slow | Blocking work, slow | Layout shift |
|---|---|---|---|---|---|
| Landing | 499 KB | 288 ms | 1180 (1120-1232) | 370 | 0.000 |
| Sign-in | 258 KB | 256 ms | 2656 (2552-5104) | 629 | 0.000 |
| Command center | 287 KB | 644 ms | 1784 (1440-2568) | 1307 (873-1509) | 0.001 |
| Findings | 297 KB | 316 ms | 1140 (1104-1212) | 617 | 0.002 |
| Map | 282 KB | 284 ms | 1100 (1052-1132) | 638 | 0.028 |

Blocking work and the sign-in paint scatter widely. The map shows "Loading the map" first, so its paint is not the finished map. Scripts of the 3D scene are loaded only when it will be shown.
3D: 145 frames a second when visible, also with a 4 times slower processor. A first run showed 1 frame a second; the window was then covered by others and the browser slowed it, so I repeated it with that turned off. The scene stops off-screen and is removed on leaving.

## 11. Accessibility

My own checks were used, because no accessibility library is installed. They do not replace a full audit.

- Every control has a name; no duplicate ids; no broken `aria` references; headings and landmarks in order. Lowest text contrast measured in the workspace: 5.9 to 1. (My script reported 1.00 for text over the moving 3D picture; it cannot measure that. By eye it is readable.)
- Dialogs hold the focus and return it. Results are announced. Unsaved text is protected.
- Reduced motion: no moving element on home, map, finding, board and sign-in; the landing page shows a still picture. The map, sign-in and landing page have a pause button.
- Against: F-04, F-05, F-06.
- **Not tested:** a real screen reader, forced colours, voice control.

## 12. Scoring table

| Category | Score | Strongest evidence for | Strongest evidence against |
|---|---|---|---|
| Visual Identity | 8.5 | Own language in every screen, up to empty states | Two different crystals on the landing page |
| UI/UX Quality | 7.5 | Rules and consequences explained where they matter | Long home, filters before findings on phones |
| Design Consistency | 8.5 | Same controls, words and states on 24 routes | Two wordings and two time zones |
| Functional Completeness | 7.5 | Main journey with three people works | A double click skips a step (F-01) |
| Responsive Design | 8.5 | 0 px overflow on 24 routes at 8 widths | Map overflows with 200 % text |
| React Architecture | 8.0 | Server-drawn first view, state in address and cache | Page discarded on Apple devices (F-02) |
| Code Quality | 8.5 | Strict types, clean lint, 311 tests pass | Double click and Apple case untested |
| Performance | 8.0 | Work pages painted in 1.1-1.8 s on slow 4G | 1.3 s of blocking work on home, 258 KB on sign-in |
| Accessibility | 8.0 | Main journey by keyboard, contrast at least 5.9 | Focus lost in three places |
| Frontend Security | 9.0 | Strict policy, HttpOnly cookie, no token in storage | Only checked from the browser side |
| Animation Quality | 8.5 | 145 frames a second, pause, off-screen stop | The moving scene looks simpler than its still picture |
| Production Readiness | 7.5 | Error, offline and session states all handled, CI present | One browser in CI, never run on a real server |
| **Average** | **8.17** | | |

## 13. Critical defects

None is Critical. One is High: **F-01**. The Medium ones are **F-02, F-04, F-05, F-07, F-08, F-15**.

## 14. Roadmap

See `FRONTEND_IMPROVEMENT_ROADMAP.md`. First F-01 and F-04 together, then F-02 with a WebKit test.

## 15. Verdict

**Professional SaaS Quality.** It is well above a usual student project in security, error handling and testing. The remaining faults are few and mostly small, but F-01 touches the promise the product makes, that a retest means something. Fix it before showing the app to a company.

### What could not be judged
Real phones, Safari and Firefox, real macOS (only its user agent), a screen reader, the inside of the platform page, large amounts of data, many people at once, and a real network.

### Notes on this audit
- I saw no earlier score or report.
- One of my commands printed the sample accounts' passwords into my own tool log. They are local and random, and they are in no report.
- `judge-work/state` holds signed-in browser states and authenticator keys of the sample accounts. Delete it when it is no longer needed.
- I left test records named "Probe …" and changed the status of several sample findings and tasks in Halden. "Probe Person" is suspended.
- No code, configuration or Git state was changed.
