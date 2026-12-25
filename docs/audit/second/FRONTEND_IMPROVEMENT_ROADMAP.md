# Frontend improvement roadmap

Ids refer to `FRONTEND_ISSUE_REGISTER.md`. Paths are relative to `apps/web/src` unless they say otherwise.

## P0: before anyone outside sees it

### 1. One click, one step (F-01, F-04)
- **What:** ignore a second click just after a status changed, and move focus to a stable place when the button disappears.
- **Why:** a double click reports a fix that nobody made, and keyboard users lose their place.
- **Files:** `features/findings/finding-steps.tsx`, `features/tasks/status-steps.tsx`, `features/tasks/moves.ts`, `features/teams/teams.tsx`, `components/no-match.tsx`, `components/ui/modal.tsx`.
- **Expected result:** two quick clicks move one step and show no false message.
- **Acceptance criteria:** browser tests click twice at 150, 250 and 400 ms on a finding and a task, by mouse and touch, and find one step and one audit event. After Send to retest, Delete the team and Show everything, the focused element is not `body`.
- **Dependencies:** none.

### 2. The same page on Apple devices (F-02)
- **What:** draw the shortcut hint after hydration, or choose it in CSS.
- **Why:** React discards the server's page on every workspace page for Mac and iPhone users.
- **Files:** `features/search/shortcuts.ts`, `features/search/search-button.tsx`.
- **Expected result:** no error #418, and early typing is kept.
- **Acceptance criteria:** a browser test with a Mac user agent opens home, tasks and a finding with an empty console.
- **Dependencies:** none.

## P1: next

### 3. More than one browser in the tests (F-15)
- **What:** run the main journey in WebKit and Firefox; fail on any unexpected console error.
- **Why:** F-02 passed every existing test.
- **Files:** `playwright.config.ts`, `e2e/helpers.ts`, `.github/workflows/ci.yml` (all at the root).
- **Expected result:** faults outside Chromium are found before release.
- **Acceptance criteria:** `journey.spec.ts` passes in three browsers in CI.
- **Dependencies:** 2.

### 4. Findings visible at once on a phone (F-07)
- **What:** put the filters behind one button that shows how many are active.
- **Why:** the first finding starts at 861 px.
- **Files:** `features/findings/finding-filters.tsx`, `features/findings/severity-numbers.tsx`, then tasks, people and audit.
- **Expected result:** work comes before controls.
- **Acceptance criteria:** at 375 × 812 the first finding is fully visible without scrolling.
- **Dependencies:** none.

### 5. A shorter command center (F-08, F-13)
- **What:** merge the two project boxes, show each finding once, load the trend and recent changes later.
- **Why:** it is the longest and slowest page.
- **Files:** `features/home/home-page.tsx`, `side.tsx`, `attention.tsx`, `queries.ts`, `features/shell/first-view.ts`.
- **Expected result:** the answer to "what now?" fits one or two screens.
- **Acceptance criteria:** at most 1600 px high at 1440 with the sample data; first byte within 150 ms on the same computer; longest task under 400 ms with a 4 times slower processor.
- **Dependencies:** none.

### 6. The map with enlarged text (F-05)
- **What:** less indent and a wrapping due line on narrow screens.
- **Why:** sideways scrolling for people with low vision.
- **Files:** `features/map/outline.tsx`.
- **Expected result:** no sideways scrolling.
- **Acceptance criteria:** 0 px overflow at 320 and 375 px with a browser font size of 32 px.
- **Dependencies:** none.

## P2: polish

| What | Why | Files | Expected result and acceptance criteria | Dependencies |
|---|---|---|---|---|
| Larger targets (F-06) | Promise of 44 px | `features/findings/chain.tsx`, `features/settings/leave-section.tsx`, finding page | Every stand-alone link measures 44 px | none |
| Navigation on unknown addresses (F-03) | Easy way back | a catch-all page in `app/(app)/o/[org]` | `/o/x/nothing-here` keeps the menu | none |
| Full organization name (F-09) | Avoid the wrong workspace | `features/shell/organization-switcher.tsx` | A 40-character name is readable at 1440 | none |
| One wording, one time (F-10, F-11) | Less doubt | `lib/words.ts`, `lib/format.ts`, `features/home/attention.tsx` | One phrase; the zone is named wherever it is not local | decision on times |
| Sign out in "More" on phones (F-12) | Prevent slips | `features/shell/navigation.tsx` | Not beside Account at 375 px | none |
| Date in words below date fields (F-21) | 01/05 is unclear | `components/ui/field.tsx` | The chosen date is shown as "5 Jan 2027" | none |
| Search on Projects (F-20) | Many projects | `features/projects/projects.tsx` and the API | Typing filters the cards; the text stays in the address | API filter |

## P3: later

| What | Why | Files | Expected result and acceptance criteria | Dependencies |
|---|---|---|---|---|
| Size limit for scripts (F-14) | Keep growth in view | CI, `features/door` | Sign-in under 200 KB; CI fails above the limit | none |
| Remove duplicates (F-16) | One place to change | `components/download.tsx`, `components/recovery-codes.tsx`, `features/tasks/moves.ts` | One helper for each | 1 |
| Pass the server fetcher as an argument (F-17) | Avoid shared state | `lib/api.ts`, `features/shell/first-view.ts` | No module variable; a test with two people at once | none |
| Quiet first setup (F-22) | Clean console | `features/door/setup-step.tsx` and the API | No error in the console | API |
| Test with a screen reader and real phones | Not covered by this audit | none | Main journey done with NVDA, VoiceOver and one Android phone | 1, 2 |
