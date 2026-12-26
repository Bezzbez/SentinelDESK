# Frontend improvement roadmap

26 December 2026. The details of each issue are in `FRONTEND_ISSUE_REGISTER.md`. Keep the visual identity: the chain, the glass, the hexagon and the plain words are strengths.

## P0: must be fixed before a release

No Critical or High defect was found. These two are small and sit in the main workflow.

| Item | What changes, and why | Files | Expected result | Accepted when | Depends on |
|---|---|---|---|---|---|
| B1 | The owner field gets its own message and is disabled while people load. "Invalid UUID" helps nobody. | `features/findings/plan-dialog.tsx`, `packages/contracts/src/common.ts` | People know what to choose | Planning a finding whose owner has no access to the project shows a plain sentence. A test covers it. No form shows a library message for an empty id | None |
| B2 | Focus returns to the field after "Go on writing". | `components/ui/modal.tsx` | Typing goes on where it stopped | A test checks the focused element after the button and after Escape | None |

## P1: high value

| Item | What changes, and why | Files | Expected result | Accepted when | Depends on |
|---|---|---|---|---|---|
| B3 | Unsent comments survive navigation and reload, or the app asks first. | `features/tasks/comments.tsx`, `lib/unsaved.ts` | No lost text | Type, leave, come back: the text is there. After signing out it is gone | Decision about drafts in the browser |
| B4, B6 | One rule for closing a dialog, and no false alarm. | `components/form-dialog.tsx`, `features/people/role-choice.tsx`, `lib/unsaved.ts` | Escape and "Cancel" behave the same | Untouched dialogs close at once, changed ones ask in both cases | B2 |
| D5 | Title and buttons of dialogs stay in view. | `components/ui/modal.tsx`, `components/form-dialog.tsx` | The button is always visible | At 1366 x 768 and 390 x 844 the send button of "New finding" is visible without scrolling | None |
| P1 | The lights of the sign-in page move without work for the main thread. | `features/door/hall.module.css` | Cool phones | Main thread below 5 % busy at rest | None |
| X2 | Breakpoints follow the font size, cards wrap in time, the lower bar stays on one line. | `app/globals.css`, `features/findings/severity-numbers.tsx`, `features/shell/navigation.tsx` | Usable with large text | At a font size of 200 %, no text crosses a border, and both bars together take less than a third of a phone screen | None |
| B5 | The app says that there is no connection and stays open. | `features/shell`, `lib/api.ts` | Nothing is lost offline | Offline, a click in the navigation keeps the page and shows a message | None |

## P2: useful

| Item | What changes, and why | Files | Expected result | Accepted when | Depends on |
|---|---|---|---|---|---|
| Real devices | Test Safari, Firefox, one real iPhone, one real Android phone, NVDA and VoiceOver. This audit could not. | `e2e`, `docs` | Proof instead of hope | The main journey passes on each, with notes | Devices |
| D1, D2 | One object on the landing page, and a soft edge on phones. | `features/landing/sky.tsx`, `features/landing/landing.tsx`, pictures | A calm first second | Pictures at 0.5, 1.5 and 3 s show the same object | None |
| B8, B9, D4 | Back link keeps filters, priority fits the severity, "New task" on the Tasks page. | `features/findings/finding-page.tsx`, `plan-dialog.tsx`, `features/tasks/tasks.tsx` | Fewer steps in daily work | One test for each | None |
| B7 | No two systems with the same name in one environment. | `apps/api/src/modules/systems`, `features/findings/systems.tsx` | Clear choice | The second one is refused with a sentence | API |
| Large data | Try lists, map and board with thousands of records. | `packages/database` seed, `e2e` | Known limits | Findings with 5,000 rows and a map with 300 findings stay usable | Sample data |

## P3: later

| Item | What changes, and why | Files | Expected result | Accepted when | Depends on |
|---|---|---|---|---|---|
| D3, D6, D7 | Less empty space, better audit rows on phones, small gaps. | `features/home`, `features/audit` | A finished look for members | Compared by eye at 390, 1366 and 1920 px | None |
| P2, P3 | Long caching for pictures, dialogs load when opened. | `next.config.ts`, dialogs | A little faster | Fewer bytes on the first visit, measured before and after | None |
| A1, A2, S1 | Move one query, decide about status 200, add one header. | `components/person-select.tsx`, `next.config.ts`, `app/(app)/o/[org]` | Tidy base | Search finds no import from a feature in shared code. The header is sent | None |
| M1 | Preview data and search permission for the landing page. | `app/layout.tsx`, `app/page.tsx` | Shared links look good | A preview shows title, text and picture | A public address |

## Not recommended

- A new design. Nothing in the evidence asks for it.
- More 3D. The scene belongs on the landing page, and the app is better without it.
