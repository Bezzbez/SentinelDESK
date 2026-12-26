# Interactions

Asked for by the owner on 26 December 2026. This is the report of phase 1 and the record of what each phase did.

## What was there, and what each interaction becomes

| Interaction | Before | Now |
|---|---|---|
| Hold to confirm | A dialog with a button | New. In the dialog of steps that take something away for good |
| Magnetic button | Nothing | New. Only "Sign in" on the landing page, only with a mouse |
| Tap pill glide | `components/segments.tsx`: links, the pill glides between pages | Kept |
| Skeleton handoff | `components/loading-rows.tsx`, then `animate-rise` | One component for loading, content, nothing and problem |
| Button to progress to button | A light along the edge of a busy button | Extended: a check when the server has answered |
| Search expand | `features/search`: opens from its button, Ctrl+K, arrows, Escape | Kept |
| Toggle switch | Browser checkboxes | New. For settings that apply at once. Choices in a form stay checkboxes |
| Light theme with a circular wipe | Dark only | New |
| Text decode | Nothing | New. One headline of the landing page |
| Avatar fan | `features/projects/project-people.tsx` | Moved to a shared component, with names and a number for the rest |
| Swipe on notifications | Mark all as read, opening one marks it | New: read, unread and archive, also as buttons |
| Drawn check | `tick` in `components/steps.tsx` | A shared component |
| Carousel with depth | Nothing | New. On the landing page, with five pages of the app |

## Rules
- No new library. No interaction pretends that the server has answered.
- Work pages keep a list of projects and not a carousel: people compare projects, and a carousel hides all but one.
- Every gesture has a button that does the same.
- With reduced motion everything works and nothing moves.
- The landing and sign-in pages are dark in both themes, because their pictures are.

## What each phase did
1. **Inspection.** The table above.
2. **Shared values.** `lib/motion.ts` and the same values in `app/globals.css`; a test compares the two. 36 files used numbers of their own before.
3. **Controls.** `hold-button`, `magnetic`, `ui/toggle`, `ui/action-button`, `drawn-check`, `decode-text` and `avatar-stack` in `components/`. Voice control and screen readers can't hold a button, so for them it asks to be pressed twice. Downloads show how much has arrived when the server says how large the file is; everything else shows only that work goes on.
4. **Gestures and states.** `lib/use-swipe.ts` and `components/handoff.tsx`, which twelve lists use. Archiving: contract, migration `0017`, API, permission tests, page (D90).
5. **Theme and depth.** `lib/theme.ts` (D91) and `components/depth-carousel.tsx`.
6. **On the pages.** Hold: five steps. Magnetic, decode and carousel: landing page. Switch: colors, and the "/" key of the search. Check: saving the settings and the name, and downloads. Fan: project and assessment.
7. **Tests.** `components/interactions.test.tsx`, `notifications.test.tsx` and `e2e/interactions.spec.ts`, with a real finger and with quick, repeated and interrupted presses.

The pictures of the carousel are in `apps/web/public/brand/tour`: the app with sample data, 1440 by 900, saved as 1200 by 750. Take them again when these pages change.
