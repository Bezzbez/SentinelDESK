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
| Text decode | Nothing | New. Landing page only |
| Avatar fan | `features/projects/project-people.tsx` | Moved to a shared component, with names and a number for the rest |
| Swipe on notifications | Mark all as read, opening one marks it | New: read, unread and archive, also as buttons |
| Drawn check | `tick` in `components/steps.tsx` | A shared component |
| Carousel with depth | Nothing | New. On the landing page, for the sample panels |

## Rules
- No new library. No interaction pretends that the server has answered.
- Work pages keep a list of projects and not a carousel: people compare projects, and a carousel hides all but one.
- Every gesture has a button that does the same.
- With reduced motion everything works and nothing moves.
- The landing and sign-in pages are dark in both themes, because their pictures are.
