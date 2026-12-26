# Frontend issue register

26 December 2026. Evidence paths are relative to this folder. Scripts (`*.mjs`) are in this folder too.

**0 Critical, 0 High, 7 Medium, 17 Low.** Each defect was seen at least twice.

B2 belongs to accessibility as well. It is listed under bugs because it is one.

| ID | Severity | Issue | Difficulty |
|---|---|---|---|
| B1 | Medium | "Invalid UUID" is shown to people | Easy |
| B2 | Medium | Focus is lost after "Go on writing" | Easy |
| B3 | Medium | An unsent comment disappears without a warning | Medium |
| B4 | Low | "Close without saving?" although nothing was changed | Easy |
| B5 | Medium | Without a connection a click replaces the app | Medium |
| B6 | Low | "Cancel" throws typed text away, Escape asks | Easy |
| B7 | Low | Two systems may have the same name | Easy |
| B8 | Low | "All findings" forgets the filters | Easy |
| B9 | Low | A low finding gets a task with high priority | Easy |
| D1 | Low | The first picture of the landing page is a different object from the 3D scene | Medium |
| D2 | Low | A dark box with a hard edge on phones | Easy |
| D3 | Low | Large empty areas in stretched boxes | Medium |
| D4 | Low | No way to create a task on the Tasks page | Easy |
| D5 | Medium | Long dialogs hide their buttons | Medium |
| D6 | Low | Rows of the audit trail are oddly indented on phones | Easy |
| D7 | Low | Small gaps before dates | Easy |
| A1 | Low | A shared component depends on a feature | Easy |
| A2 | Low | Missing records answer with status 200 | Medium |
| P1 | Medium | The decoration of the sign-in page keeps the processor busy | Medium |
| P2 | Low | Pictures in `/brand` are asked for again on every load | Easy |
| P3 | Low | Scripts of about 280 to 310 KB for every app page | Medium |
| S1 | Low | No `Cross-Origin-Resource-Policy` on pages | Easy |
| X2 | Medium | Large text: cards spill over and the bars on phones take half of the screen | Medium |
| M1 | Low | The public landing page is hidden from search engines and has no preview | Easy |

## 1. Confirmed bugs

### B1. "Invalid UUID" is shown to people

- **Severity:** Medium. **Category:** Forms, words.
- **Page or component:** Finding, dialog "Plan the fix"
- **Path:** apps/web/src/features/findings/plan-dialog.tsx:171,215-218; packages/contracts/src/common.ts:10
- **Description:** When the owner of the finding has no access to the chosen project, the owner field falls back to "Choose someone". Sending the form then shows "Invalid UUID". The same happens while the people of the project are still loading: the field looks usable and is empty.
- **Evidence:** Seen 4 times. Without any delay: finding 3713, project "Evidence storage", "Plan the fix". `evidence/invalid-uuid-3713.png`, `evidence/plan2-3713.png`
- **Effect on people:** People in the most important workflow read a message that says nothing about what to do.
- **Technical effect:** `Id = z.uuid()` has no message of its own. The field is also rebuilt after loading, which loses its focus.
- **Recommended fix:** Give this field the message "Choose who fixes it", as the due date does with "Choose a date.". Disable the owner field while people load.
- **Depends on:** None. **Difficulty:** Easy.

### B2. Focus is lost after "Go on writing"

- **Severity:** Medium. **Category:** Accessibility.
- **Page or component:** Every dialog with typed text
- **Path:** apps/web/src/components/ui/modal.tsx:76,83-110
- **Description:** Escape in a dialog with typed text asks "Close without saving?". After "Go on writing" or a second Escape the focus is on the page body and not in the field.
- **Evidence:** `document.activeElement` was BODY in 4 of 4 tries (`ask.mjs`). `evidence/dialog-ask-first.png`
- **Effect on people:** Keyboard users type into nothing. Screen reader users probably lose their place (not tested).
- **Technical effect:** `AlertDialog` has no opener to return to, because it is shown by state.
- **Recommended fix:** Remember the focused element before asking and give it the focus in `onCloseAutoFocus`.
- **Depends on:** None. **Difficulty:** Easy.

### B3. An unsent comment disappears without a warning

- **Severity:** Medium. **Category:** Data loss.
- **Page or component:** Task, comments
- **Path:** apps/web/src/features/tasks/comments.tsx; apps/web/src/lib/unsaved.ts
- **Description:** Typed text is gone after a click in the navigation and back, and after a reload. The app warns in dialogs, so people expect it here too.
- **Evidence:** Navigation then back: empty field, 0 warnings, 2 of 2 tries. Reload: empty field, 0 warnings (`states.mjs`)
- **Effect on people:** A long comment has to be written again.
- **Technical effect:** `hasUnsaved` is used only by dialogs and by the end of a session.
- **Recommended fix:** Keep a draft per task in memory or `sessionStorage` until it is sent, and delete it when signing out. Or ask before leaving.
- **Depends on:** Decide whether drafts may stay in the browser. **Difficulty:** Medium.

### B4. "Close without saving?" although nothing was changed

- **Severity:** Low. **Category:** Forms.
- **Page or component:** People, dialog "Change role"
- **Path:** apps/web/src/features/people/role-choice.tsx:22; apps/web/src/lib/unsaved.ts
- **Description:** Opening "Change role" and pressing Escape asks about unsaved changes at once. A click outside does nothing either.
- **Evidence:** 3 of 3 tries. 13 other dialogs do not do it (`esc.mjs`). `evidence/role-dialog-esc.png`
- **Effect on people:** Confusing, and it teaches people to ignore the question.
- **Technical effect:** The first field gets focus before the form sets its value, so the remembered value is wrong.
- **Recommended fix:** Pass `defaultChecked`, or compare with the form's own state.
- **Depends on:** B2, B6 touch the same place. **Difficulty:** Easy.

### B5. Without a connection a click replaces the app

- **Severity:** Medium. **Category:** Error handling.
- **Page or component:** All signed-in pages
- **Path:** Next.js navigation, no own handling in apps/web/src/features/shell
- **Description:** Without a connection, a click in the navigation leads to the browser's own error page. The app is gone.
- **Evidence:** Address became `chrome-error://chromewebdata/` (`states.mjs`). `evidence/state-offline.png`. 3 of 3 tries from two pages. The console message of Next.js gives the reason
- **Effect on people:** On a train or with weak Wi-Fi people lose the page and what they typed.
- **Technical effect:** Next.js falls back to a full page load when it cannot fetch the next view.
- **Recommended fix:** Notice `navigator.onLine` and failed requests, say "You are offline" and hold the navigation back.
- **Depends on:** None. **Difficulty:** Medium.

### B6. "Cancel" throws typed text away, Escape asks

- **Severity:** Low. **Category:** Consistency.
- **Page or component:** All form dialogs
- **Path:** apps/web/src/components/form-dialog.tsx:36
- **Description:** With typed text, Escape asks first and "Cancel" closes at once. The text is gone.
- **Evidence:** New finding, typed description, "Cancel": 0 questions, field empty after opening again (`esc.mjs`)
- **Effect on people:** One wrong click loses a long description.
- **Technical effect:** Two ways to close with different rules.
- **Recommended fix:** Use the same question for both.
- **Depends on:** B2. **Difficulty:** Easy.

### B7. Two systems may have the same name

- **Severity:** Low. **Category:** Data.
- **Page or component:** Systems
- **Path:** apps/web/src/features/findings/systems.tsx; apps/api/src/modules/systems/service.ts
- **Description:** A second "Reports API" was created without a hint. Teams refuse this.
- **Evidence:** Done twice: "Reports API" and "File service" exist twice now, also in the lists that choose a system
- **Effect on people:** People cannot tell which one to choose.
- **Technical effect:** No rule in the API.
- **Recommended fix:** Refuse the same name in the same environment, or say that it exists.
- **Depends on:** API, perhaps a migration. **Difficulty:** Easy.

### B8. "All findings" forgets the filters

- **Severity:** Low. **Category:** Navigation.
- **Page or component:** Finding
- **Path:** apps/web/src/features/findings/finding-page.tsx
- **Description:** The link leads to the list without filters. The back button of the browser keeps them.
- **Evidence:** 2 of 2 tries: the filters were gone after the link
- **Effect on people:** The list has to be filtered again after each finding.
- **Technical effect:** The link has a fixed address.
- **Recommended fix:** Remember the last address of the list, as the app already does for other places.
- **Depends on:** None. **Difficulty:** Easy.

### B9. A low finding gets a task with high priority

- **Severity:** Low. **Category:** Forms.
- **Page or component:** Finding, dialog "Plan the fix"
- **Path:** apps/web/src/features/findings/plan-dialog.tsx:187
- **Description:** The priority starts at "High" for every finding, also for Low ones.
- **Evidence:** Planning SD-4230 (Low) made a High task. SD-3713 (Low) starts with High too
- **Effect on people:** Priorities lose their meaning.
- **Technical effect:** Fixed default.
- **Recommended fix:** Start with a priority that fits the severity.
- **Depends on:** None. **Difficulty:** Easy.

## 2. Design weaknesses

### D1. The first picture of the landing page is a different object from the 3D scene

- **Severity:** Low. **Category:** Visual identity.
- **Page or component:** Landing
- **Path:** apps/web/src/features/landing/sky.tsx; `public/brand/crystal-hall*.webp`
- **Description:** A detailed crystal is shown first and is replaced after about one second by a simple hexagon in a corridor.
- **Evidence:** `evidence/sheets-swap.png`: at 1.8 s the picture, at 2.7 s the scene
- **Effect on people:** Looks like a mistake in the first second of the first visit. The sign-in page then shows the first object again.
- **Technical effect:** The comment says that the picture shows the same hall. It does not.
- **Recommended fix:** Make the picture from the scene itself, or keep only one of the two.
- **Depends on:** None. **Difficulty:** Medium.

### D2. A dark box with a hard edge on phones

- **Severity:** Low. **Category:** Responsive design.
- **Page or component:** Landing below the wide layout
- **Path:** apps/web/src/features/landing/landing.tsx:15-16
- **Description:** The dark ground behind the text ends in a straight line across the picture, with a gap of 4 px at the side.
- **Evidence:** `evidence/landing-01-dark-390.png`, `evidence/landing-500-390.png`, in 4 screenshots
- **Effect on people:** Looks unfinished on phones.
- **Technical effect:** The gradient fades at its top only.
- **Recommended fix:** Fade the lower edge as well and let it reach both sides.
- **Depends on:** None. **Difficulty:** Easy.

### D3. Large empty areas in stretched boxes

- **Severity:** Low. **Category:** Layout.
- **Page or component:** Command center, assessment
- **Path:** apps/web/src/features/home/home-page.tsx; apps/web/src/features/home/attention.tsx
- **Description:** Boxes in one row get the height of the tallest one. Members see mostly empty boxes.
- **Evidence:** `evidence/home-jun-dark-1366.png`, `evidence/w1920-home.png`, `evidence/w1024-assessment.png`
- **Effect on people:** The page of a member looks unfinished.
- **Technical effect:** Grid rows stretch.
- **Recommended fix:** Fewer columns when there is little to show.
- **Depends on:** None. **Difficulty:** Medium.

### D4. No way to create a task on the Tasks page

- **Severity:** Low. **Category:** Workflow.
- **Page or component:** Tasks
- **Path:** apps/web/src/features/tasks/tasks.tsx
- **Description:** The page has filters and a download, but no "New task". It exists only inside a project.
- **Evidence:** `evidence/tasks-mara-dark-1440.png`
- **Effect on people:** One detour each time.
- **Technical effect:** The task needs a project.
- **Recommended fix:** Add "New task" that asks for the project first.
- **Depends on:** None. **Difficulty:** Easy.

### D5. Long dialogs hide their buttons

- **Severity:** Medium. **Category:** Forms.
- **Page or component:** New finding, edit task and others
- **Path:** apps/web/src/components/ui/modal.tsx (place "middle")
- **Description:** On a laptop with a height of 768 px the send button lies below the visible part, and the title scrolls away. Nothing shows that there is more.
- **Evidence:** `evidence/form-new-finding.png`, `evidence/form-new-finding-errors.png`, `evidence/state-conflict.png`
- **Effect on people:** People look for the button and may miss required fields below.
- **Technical effect:** The whole dialog scrolls.
- **Recommended fix:** Keep title and buttons fixed and scroll only the fields.
- **Depends on:** None. **Difficulty:** Medium.

### D6. Rows of the audit trail are oddly indented on phones

- **Severity:** Low. **Category:** Responsive design.
- **Page or component:** Audit trail
- **Path:** apps/web/src/features/audit
- **Description:** The second line starts at a different place from the first.
- **Evidence:** `evidence/audit-mara-dark-390.png`
- **Effect on people:** Harder to scan.
- **Technical effect:** Table columns turned into lines.
- **Recommended fix:** Give the rows an own layout for phones.
- **Depends on:** None. **Difficulty:** Easy.

### D7. Small gaps before dates

- **Severity:** Low. **Category:** Details.
- **Page or component:** Command center
- **Path:** apps/web/src/features/home/attention.tsx:112,192
- **Description:** "due" and the date are too far apart: "due  30 Dec".
- **Evidence:** `evidence/w768-home.png`, `evidence/w1920-home.png`
- **Effect on people:** Hardly noticed.
- **Technical effect:** A space and a margin add up.
- **Recommended fix:** Remove one of them.
- **Depends on:** None. **Difficulty:** Easy.

## 3. Architectural problems

### A1. A shared component depends on a feature

- **Severity:** Low. **Category:** Architecture.
- **Page or component:** Choice of a person
- **Path:** apps/web/src/components/person-select.tsx:6
- **Description:** Shared code imports `@/features/people/use-people`.
- **Evidence:** Search for `@/features` in `components`, `lib` and `queries`: one hit
- **Effect on people:** None.
- **Technical effect:** Breaks the direction of the layers.
- **Recommended fix:** Move the query to `src/queries`.
- **Depends on:** None. **Difficulty:** Easy.

### A2. Missing records answer with status 200

- **Severity:** Low. **Category:** Web standards.
- **Page or component:** Task, project, other organization
- **Path:** apps/web/src/app/(app)/o/[org]
- **Description:** The page says "We couldn't find this page", but the status is 200. Unknown addresses do give 404.
- **Evidence:** `/o/halden-systems/tasks/nope`, `/o/norrvik-labs` as mara, `/platform`: 200
- **Effect on people:** None for people.
- **Technical effect:** Monitoring does not see these as missing.
- **Recommended fix:** Accept it knowingly, or decide on the server where the first view is fetched.
- **Depends on:** None. **Difficulty:** Medium.

## 4. Performance problems

### P1. The decoration of the sign-in page keeps the processor busy

- **Severity:** Medium. **Category:** Performance.
- **Page or component:** All sign-in pages
- **Path:** apps/web/src/features/door/hall.module.css:102-109,184-196
- **Description:** Light pulses move by `stroke-dashoffset`, which the browser has to recalculate for every picture.
- **Evidence:** Main thread 28 % busy, 144 style calculations per second, median of 5 runs (26 to 29). Slowed 4 times on a phone width: 73 to 96 %. Paused: 0 %. The screen had 144 Hz; at 60 Hz it is less
- **Effect on people:** Battery and heat on weak phones, and slower typing.
- **Technical effect:** Not an animation that the graphics chip can do alone.
- **Recommended fix:** Move the lights with `transform` and `opacity`, or stop after some seconds. Leave it out on narrow screens.
- **Depends on:** None. **Difficulty:** Medium.

### P2. Pictures in `/brand` are asked for again on every load

- **Severity:** Low. **Category:** Performance.
- **Page or component:** All pages
- **Path:** apps/web/next.config.ts:35
- **Description:** `Cache-Control: public, max-age=0`.
- **Evidence:** `curl -I /brand/paper.webp`
- **Effect on people:** One extra round trip per picture.
- **Technical effect:** No version in the file name.
- **Recommended fix:** Add a version to the name and keep it for a year.
- **Depends on:** None. **Difficulty:** Easy.

### P3. Scripts of about 280 to 310 KB for every app page

- **Severity:** Low. **Category:** Performance.
- **Page or component:** All signed-in pages
- **Path:** .next-judge/static/chunks
- **Description:** Compressed size of all scripts on the first visit.
- **Evidence:** Table in section 10 of the audit. Blocking time 400 to 575 ms with a processor slowed 4 times
- **Effect on people:** Noticeable only on weak phones on the first visit.
- **Technical effect:** Validation, forms, dialogs and movement load at the start.
- **Recommended fix:** Load dialogs when they are opened. Measure first what it saves.
- **Depends on:** None. **Difficulty:** Medium.

## 5. Security concerns

### S1. No `Cross-Origin-Resource-Policy` on pages

- **Severity:** Low. **Category:** Hardening.
- **Page or component:** All pages
- **Path:** apps/web/next.config.ts
- **Description:** The other protective headers are there. This one is missing.
- **Evidence:** `curl -I` on `/sign-in` and `/`
- **Effect on people:** None.
- **Technical effect:** Other sites could load these files as resources. The pages hold no data without the cookie, so no attack was found.
- **Recommended fix:** Send `same-origin`.
- **Depends on:** None. **Difficulty:** Easy.

## 6. Accessibility problems

### X2. Large text: cards spill over and the bars on phones take half of the screen

- **Severity:** Medium. **Category:** Accessibility.
- **Page or component:** Findings; all pages on phones
- **Path:** apps/web/src/features/findings/severity-numbers.tsx:23; apps/web/src/app/globals.css:45-46; apps/web/src/features/shell/navigation.tsx
- **Description:** With a browser font size of 200 %, "Critical" and "Medium" cross the edge of their cards at 1280 px. At 390 px the fixed lower bar is 241 px high and the upper one 201 px, of 844.
- **Evidence:** `evidence/f32-findings-1280.png`, `evidence/f32-home-390.png`
- **Effect on people:** People with low vision see little content at a time.
- **Technical effect:** Breakpoints are in pixels and do not follow the font size.
- **Recommended fix:** Write breakpoints in `rem`. Let the lower bar show icons only when it would need two lines.
- **Depends on:** None. **Difficulty:** Medium.

## 7. Missing features

### M1. The public landing page is hidden from search engines and has no preview

- **Severity:** Low. **Category:** Production readiness.
- **Page or component:** Landing
- **Path:** apps/web/src/app/layout.tsx:14
- **Description:** `robots: index false` applies to every page. There are no Open Graph data.
- **Evidence:** Source of `/`
- **Effect on people:** A shared link shows no picture or text.
- **Technical effect:** One setting for the whole app.
- **Recommended fix:** Allow the landing page only, when the product is public. Add title, text and picture for previews.
- **Depends on:** A public address. **Difficulty:** Easy.

## Opinions of taste (not defects)

- The menu says "Command center" (on phones "Home"), the page title says "Needs attention today".
- Error text in forms is white with an icon. A color of its own would be found faster.
- Severity colors in the light theme lean toward brown.
- The corridor of the landing page follows a common science fiction look. The chain of the app is more original.
- Search results are sorted by name. For findings, the most serious first would help more.
- On phones the tabs of Projects and Findings break into two lines.
- The sign-in pages stay dark for people who chose light colors.

## Seen, but not counted as defects

- `work.spec.ts` failed once in three runs, because one request took 4.4 s on the server. The two other runs passed.
- My first measurement said that the 3D scene goes on drawing out of sight. That was a fault of my script. A second script with two ways of scrolling showed that it stops.
