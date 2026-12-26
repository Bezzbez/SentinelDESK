# SentinelDesk frontend audit

26 December 2026. Judged: the frozen copy `wt/audit3`, running as a production build at `http://localhost:3290` with sample data.
Browser: Microsoft Edge (Chromium) through Playwright, on one Windows laptop with an AMD Radeon graphics chip and a 144 Hz screen.
Screenshots are in `evidence/`. Issue numbers (B1, D2 ...) point to `FRONTEND_ISSUE_REGISTER.md`.

`git status` showed the names of removed earlier reports. I opened none of them and saw no earlier score.

## 1. Executive summary

SentinelDesk is a finished, usable product. The main journey (plan a fix, send it to retest, record the retest, confirm a critical one) works with the keyboard alone and holds its rules when two people edit at once, when the session ends in the middle of typing, and when the server fails.

- **Critical issues: 0. High issues: 0. Medium: 7. Low: 17.** Opinions of taste are listed separately in the register.
- **Overall score: 8.4 of 10. Classification: Professional SaaS Quality.**
- The most visible defect is a raw technical message, "Invalid UUID", in the dialog that plans a fix (B1).
- The greatest costs to people are small losses: a comment that disappears without a warning (B3) and keyboard focus that gets lost after "Go on writing" (B2).
- Not proven: real phones, Safari, Firefox, screen readers, large amounts of data.

## 2. Architecture overview

Next.js 16 App Router, React 19, TypeScript strict, Tailwind 4 with own tokens, TanStack Query, react-hook-form with Zod contracts shared with the API. Three.js, GSAP and Lenis load only on the landing page.

- `src/app` holds routes only. The work is in `src/features/<area>`, shared parts in `src/components` and `src/components/ui`, shared data access in `src/queries`, helpers in `src/lib`.
- 21,616 lines without tests, 248 component files, 42 test files. The largest file is `features/findings/plan-dialog.tsx` with 365 lines.
- The first view of a page is fetched on the server and handed to the query cache (`features/shell/first-view.ts`).
- All requests go through one function, `lib/api.ts`, which checks answers against the contracts.
- Phase 1 search: no unused files, no unused dependencies, no TypeScript ignore comments found. One place where shared code depends on a feature (A1).

## 3. Complete page inventory

"Tested" means opened and used in the browser. Every signed-in page was opened as admin (dark and light, 1440 and 390 px), manager (1366 px) and member (1366 and 390 px).

| Route | Purpose | State |
|---|---|---|
| `/` | Landing page with 3D | Tested, also without JavaScript and with reduced motion |
| `/sign-in` | Sign in | Tested: empty, wrong, right |
| `/sign-in/setup`, `/sign-in/code` | Second step | Tested in the real sign-in |
| `/forgot-password`, `/reset` | New password | Tested: empty, unknown address, weak passwords. No new password was saved |
| `/invitation`, `/confirm`, `/new-email` | Links from emails | Without a link: tested. `/confirm` with a link: tested. Accepting an invitation: seen only through the project's own passing test. `/new-email` with a link: not tested |
| `/account` | Own account | Tested: empty and wrong password. Changing the email, the app and the recovery codes: read only |
| `/platform` | Platform admins | Only the refusal tested. No such account exists in the sample data; the project's own journey test passed |
| `/o/[org]` | Command center | Tested |
| `/o/[org]/projects`, `/projects/[project]` | Projects; list, board, timeline | Tested, project created |
| `/o/[org]/tasks`, `/tasks/[id]` | Tasks | Tested, task edited, comment written |
| `/o/[org]/findings`, `/findings/[number]` | Findings | Tested, whole journey |
| `/o/[org]/findings/map` | Map | Tested, also by keyboard |
| `/o/[org]/findings/assessments`, `/[id]`, `/[id]/report` | Assessments, report | Tested. Dialogs opened; completing not carried out |
| `/o/[org]/findings/systems` | Systems | Tested, system created |
| `/o/[org]/people`, `/people/teams` | People, teams | Tested, invited, revoked, team created and deleted. Suspend and role change opened, not carried out |
| `/o/[org]/audit`, `/settings`, `/notifications` | Audit trail, settings, notifications | Tested |
| Not found and error pages | | Tested, except the two crash pages (`error.tsx`), which were read only |

## 4. Page-by-page evaluation

**Landing.** Strong first impression, honest text ("Sample data", "The server checks these rules"). Complete without JavaScript and without motion. Weak: the first picture shows a different object from the 3D scene that replaces it about one second later (D1), and on phones the text brings a dark box with a hard edge (D2).

**Sign-in pages.** Calm, clear words, no hint whether an address exists. The link token is removed from the address at once. Weak: the decoration keeps the processor busy for as long as the page is open (P1).

**Command center.** The best page. One "lead" card says what needs a person first and shows the chain project, task, finding, system. Weak: large empty areas, most of all for a member (D3).

**Projects and project.** List, board and timeline show the same tasks well. The board shows where a card may go and refuses the rest. A long name without spaces (118 letters) does not break the layout.

**Tasks.** Good filters kept in the address. There is no way to create a task here (D4).

**Findings and finding.** The status bar always names the next step and who may do it. The severity cards are also filters. The dialogs are long (D5).

**Map.** Useful, not decoration: a dashed line is a date conflict, a moving light is work in progress. At 1024 px and below it becomes an indented outline, which reads well.

**Assessments, report, systems.** Clear. The report prints cleanly on white paper. Two systems may have the same name (B7).

**People, teams.** Every dangerous action explains its effect in advance. "Change role" asks about unsaved changes when nothing was changed (B4).

**Audit trail, settings, notifications, account.** Complete and plain. Rows of the audit trail are oddly indented on phones (D6).

## 5. Visual, UI and UX

- **Identity.** The glass chain of project, task, finding and system appears on the home page, the finding, the map and the landing page. This makes the product recognizable. The hexagon marks severity everywhere, always with its word.
- **Tokens.** Tailwind's own palette is switched off, so only the project's colors exist. The light theme is a full design and not an inversion.
- **Words.** Plain and exact: "They are signed out on every device, at once."
- **Hierarchy.** One firm button per view. Severity is never told by color alone.
- **Decoration that pretends to work.** None found. The glowing lights on the map carry meaning and are explained above the map.
- **Weaknesses.** Error text in forms has an icon but no color of its own, long dialogs without a fixed footer, empty space in stretched boxes, a small double gap before dates ("due  30 Dec").

## 6. Functional results

| Test | Result |
|---|---|
| Main journey by keyboard: plan, start, send to retest, record retest | Passed |
| Confirm a critical finding as a second person | Passed, closed, still closed after a reload |
| The sender or owner tests their own fix | Refused with a clear reason |
| High finding without evidence; `javascript:` address as evidence | Refused with a clear message |
| Empty and wrong input in 14 forms | Good messages, except B1 |
| Two people edit the same task | The second is told, sees the other version, keeps the typed text |
| Session ends while typing | "What you typed is still here", went on after signing in |
| Server answers 500 | "We couldn't load this", "Try again" worked |
| Slow answers | Loading shapes that fit the later content |
| No connection, then a click in the navigation | The app is replaced by the browser's error page (B5) |
| Bad addresses and parameters (10 kinds) | Not-found page or safe defaults, no crash |
| Reload and back with filters | Kept. The link "All findings" loses them (B8) |
| Double click on "Create the project" | One project |
| Hold to delete: short click, long press | Short click does nothing, long press deletes |
| CSV download, search, shortcuts `/` and Ctrl K | Passed |
| Member sees a hidden finding or another organization | Not-found page |
| Unsent comment, then leaving the page | Lost without a warning (B3), 2 ways |

Project's own checks, run by me: web unit tests 333 of 333 passed; ESLint and type check without a complaint; `pnpm audit`: no known vulnerabilities. Browser tests `journey`, `interactions`, `landing`, `work`: 12 passed and 1 failed in the first run. The failing one (`work.spec.ts:42`) waited 5 s while the server took 4.4 s for a single request. It passed in two further runs. I count it as a slow moment of this computer and not as a defect of the interface.

Console: apart from the expected 401, 403 and 404 answers there was no error or warning on any page.

## 7. Responsive results

21 page views at 320, 375, 430, 768, 1024, 1366, 1440 and 1920 px: **168 of 168 without sideways scrolling and without cut text**. Tables turn into cards, the sidebar into a bottom bar, the map into an outline. The landing page and the sign-in pages were measured at 390 and 1440 px: no overflow.

Text at 200 % (browser font size 32 px): no sideways scrolling on 5 pages at 1280 and 390 px, but the severity cards spill over their edge and the two bars on a phone take about half of the screen (X2).

Touch: swiping a notification shows its two actions, and a menu offers the same. A long press lifts a card on the board, and a "Move" button does the same. The carousel turns by swipe and by buttons.

## 8. Engineering quality

**For.** Strict types with one justified use of `any`; contracts shared with the API; small files; one form hook with field errors, conflicts and focus; helpers with a comment that says why; import borders enforced by ESLint; 333 unit tests.
**Against.** Unsaved text is found by reading fields from the page (`lib/unsaved.ts`), which gave a false alarm (B4) and does not cover pages (B3). An id field has no message of its own (`packages/contracts/src/common.ts:10`), so the library's words reach the user (B1). `components/person-select.tsx:6` depends on a feature (A1).

## 9. Security

**Confirmed vulnerabilities in the frontend: none.**

Tested and good:
- Content Security Policy with a new nonce per answer and `strict-dynamic`, no `unsafe-inline` for scripts. HSTS, `nosniff`, `no-referrer`, opener policy, permissions policy. Pages are not stored by caches.
- The session is an HttpOnly cookie. `localStorage` holds only one keyboard setting.
- A comment with `<img onerror>` is shown as text. There is no `dangerouslySetInnerHTML`.
- Changes without the right `Origin` get 403. A made-up `from` in the sign-in address is ignored.
- The sign-in and the forgotten password do not tell whether an account exists. Weak passwords are refused.
- Hidden records and other organizations look like records that do not exist.

**Suspicious patterns:** none that lead to an attack. Pages have no `Cross-Origin-Resource-Policy` (S1).

**To check on the server, which this audit did not do in depth:** permission of each endpoint, limits on requests, behavior behind a real HTTPS proxy.

## 10. Performance

Each number is the median of 5 runs, taken after the other work on the computer had ended.

First visit, empty cache. "Slow" is 390 px, 1.6 Mbit/s, 150 ms delay, processor slowed 4 times.

| Page | FCP / LCP, warm browser | FCP / LCP, slow | Blocking time, slow | CLS, slow | Scripts, compressed |
|---|---|---|---|---|---|
| Landing | 160 / 284 ms | 1.21 / 2.66 s | 453 ms | 0 | 503 KB with the 3D |
| Sign-in | 128 / 236 ms | 1.39 / 2.63 s | 443 ms | 0 | 259 KB |
| Command center | 332 / 628 ms | 1.28 / 2.08 s | 491 ms | 0.035 | 287 KB |
| Findings | 208 / 516 ms | 1.00 / 1.29 s | 425 ms | 0.05 | 296 KB |
| Finding | not measured | 1.72 / 1.86 s | 575 ms | 0 | 308 KB |
| Map | not measured | 1.07 / 1.23 s | 487 ms | 0 | 280 KB |
| Project | not measured | 1.23 / 1.31 s | 400 ms | 0 | 302 KB |
| Tasks, report | not measured | not measured | | | 279, 293 KB |

With a freshly started browser on the fast connection, FCP was 0.8 to 1.7 s. Most of that is the start of the browser. The slow sign-in numbers scatter (FCP 1.3 to 2.7 s, blocking 14 to 617 ms).

- **Moving between pages:** 38 to 82 ms from click to content once visited, 88 to 474 ms the first time.
- **Memory:** 8.0 MB after one round through six pages and 9.1 MB after eight. The number of elements and listeners stayed the same.
- **3D scene:** 144 frames per second at rest and while scrolling, main thread 18 % and 36 % busy. Slowed 4 times on a phone width: 131 while scrolling (108 to 137), main thread 92 % busy.
- **Paused:** no drawing at all. **Out of sight:** no drawing at all. My first measurement said otherwise. The page was still gliding into place, which was a fault of my script. A second script with two ways of scrolling showed 0 drawing calls.
- **Sign-in page:** the decoration keeps the main thread 28 % busy for ever, and 73 to 96 % with the processor slowed 4 times. Paused: 0 % (P1).

## 11. Accessibility

No accessibility library is installed. I used my own script on 23 page views and 8 public pages in both themes. It checks names, roles, ids, headings, landmarks, lists and text contrast.

- **0 problems.** Lowest text contrast 5.9 to 1 in dark and 5.6 to 1 in light (4.5 is needed). Borders of fields 3.95 and 3.73 to 1 (3 is needed). The script does not measure text on pictures and gradients; I looked at those.
- The keyboard reaches everything on the main journey. The focus is always visible and moves to the next useful place after a step.
- Reduced motion: no visible movement on the pages tested, and no 3D is loaded.
- Alternatives exist for dragging, swiping and holding.
- Confirmed gaps: focus is lost after "Go on writing" (B2), 200 % text (X2).
- **Not tested with a screen reader.** This is a real gap in this audit and not a pass.

## 12. Scoring table

| Category | Score | Strongest evidence for | Strongest evidence against |
|---|---|---|---|
| Visual Identity | 8.5 | The chain motif is recognizable and carries meaning on four pages; full light theme | Landing picture and 3D scene show different objects (D1) |
| UI/UX Quality | 8.0 | Each finding names the next step and who may do it; exact, plain words | "Invalid UUID" (B1), no new task on the Tasks page (D4), long dialogs (D5) |
| Design Consistency | 8.5 | One set of tokens, one form, dialog and table pattern in 21 views | Cancel and Escape treat typed text differently (B6); different empty space in boxes (D3) |
| Functional Completeness | 8.0 | Whole journey, conflicts, ended sessions and server errors work | Lost comments (B3), offline (B5), lost filters (B8) |
| Responsive Design | 8.5 | 168 of 168 cases without overflow; map becomes an outline | Hard box on phones (D2), 200 % text (X2) |
| React Architecture | 8.5 | Clear layers, shared contracts, first view from the server, no leaks | Unsaved text is guessed from the page (B4), one import against the layers (A1) |
| Code Quality | 8.5 | Strict types, lint clean, 333 tests, largest file 365 lines | A missing message reached the user and no test saw it (B1) |
| Performance | 8.5 | 38 to 82 ms between pages; LCP 1.2 to 2.7 s on a slow connection | About 260 to 310 KB of scripts per page, 400 to 575 ms blocking when slowed, sign-in decoration (P1) |
| Accessibility | 8.5 | 0 automatic problems in both themes; full keyboard journey | Focus lost (B2), 200 % text (X2); no screen reader test |
| Frontend Security | 9.0 | Strict policy with nonce, HttpOnly session, nothing confirmed in a serious search | Small header gap (S1) |
| Animation Quality | 8.0 | Movement has meaning, can be paused, stops out of sight, respects reduced motion | Object changes in the hero (D1), costly sign-in decoration (P1) |
| Production Readiness | 8.0 | Tests, types and dependencies clean; good error states | No offline answer (B5), only one browser engine tested here, one slow server moment |
| **Overall** | **8.4** | 100.5 divided by 12 = 8.375 | |

## 13. Critical defects

None. No High defect was confirmed either. The Medium ones are B1, B2, B3, B5, D5, P1 and X2.

## 14. Prioritized roadmap

See `FRONTEND_IMPROVEMENT_ROADMAP.md`. First: B1, B2, B3 and B4, which are small changes.

## 15. Final verdict

**Professional SaaS Quality.**

The app keeps nearly everything its documents promise, and I tested this instead of reading it. It handles the hard cases that student and portfolio projects leave out: conflicts, ended sessions, refused actions, keyboard use, slow connections.

It is not "Enterprise-Ready". Only one browser engine was tested, there is no evidence from a screen reader or real devices, behavior with thousands of records is unknown, and there are still confirmed defects in the main workflow.

### Not tested

Real phones and tablets, Safari, Firefox, screen readers, voice control, Windows high contrast, large amounts of data, the platform administration as such an admin, changing email, authenticator app and recovery codes, the two crash pages, completing an assessment, suspending a person, a real HTTPS server, slow first load of the Tasks page and the report.
