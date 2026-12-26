# Design system

The visual target is `design/prototype`. This file wins where they differ.

## Direction
- **Landing and sign-in:** cinematic. The glass corridor and the crystal.
- **Every page lies on paper** (D85): a fine grain with a few fibers, soft light from above and darker edges. It never moves. The light has the color of the area: blue for the command center, projects and tasks, violet for everything about findings, and grey for people, settings and the rest. Cards and the menu stay plain, so text is read on an even ground. On the landing and sign-in pages only the grain is there, beside the hall. `design/brand/paper.py` draws the tile.
- **Work pages:** calm and dark, with no picture behind them and normal scrolling. The glass icons of the prototype show projects, tasks, findings and systems wherever they are linked: in the command center, on a finding and on the map (D56). They are drawings, so no 3D code is loaded. Each has sides with their own light over a lit base, lifts when someone points at it, and drops onto its base when it arrives. Beams lead from one to the next, and a light runs along them three times on arrival, for less than five seconds.
- The hexagon crystal is the one symbol: app icon, loading mark, 3D centerpiece.
- The logo is the hexagon with "SentinelDesk" in Montserrat 700, the same outside and inside (`components/brand/logo.tsx`). It grows with its text size: 26 px on the landing and sign-in pages, 20 px on phones, 16 px in the sidebar. On a phone the hexagon stands alone at work, beside the name of the organization.

## Color
| Token | Value | Use |
|---|---|---|
| `bg` | `#080d18` | Page |
| `panel` | `#0d1626` | Panels and rows |
| `navy` | `#111d32` | Raised areas |
| `line` | `#22314d` | Dividers, decoration only |
| `field` | `#5b7199` | Borders of inputs and checkboxes, and the quiet bars of a chart |
| `ink` | `#e8effa` | Main text |
| `soft` | `#9db0cd` | Secondary text |
| `blue` | `#38bdf8` | Actions, links, focus |
| `violet` | `#a78bfa` | Systems, second accent |

| Severity | Value |
|---|---|
| Critical | `#ff6b6b` |
| High | `#ff9f5a` |
| Medium | `#f5d063` |
| Low | `#9fb3d1` |

All of these are in the theme of `apps/web/src/app/globals.css`. The severity ones are used only by `components/severity.tsx` and the findings of the chain and the map.

- Severity colors mean severity and nothing else. Late, Blocked, At risk and Suspended use an icon and a word.
- Color never carries meaning alone. Severity always shows its name.
- Text contrast was calculated on every background above and on the paper: on average the lowest is 5.9 to 1, on its lightest fibre 5.0. WCAG AA needs 4.5.
- The prototype's input borders are too faint, at 1.8 to 2.0 to 1 where 3 is needed. `field` fixes this: at least 3.4 against the inside of the field, which is always plain `bg`.
- A date field says its date in words below, because every browser writes 01/05/2027 its own way.

## Type
Montserrat 600 and 700 for page titles and headings. Figtree 400, 500 and 600 for everything else. Both are self-hosted.

| Use | Size |
|---|---|
| Landing title | 34 to 54 px |
| Page title | 32 px |
| Section heading | 20 px |
| Body | 16 px |
| Dense tables and labels | 14 px |
| Smallest text | 13 px |

## Shape and space
Spacing in steps of 4 px. Corners: 8 px for controls, 14 px for panels. Controls and links that stand alone are at least 44 px tall for a finger; with a mouse, links in lists may be lower. The lit blue-to-violet edge is for the one or two most important panels on a page.

## Widths to support
1440, 1366, 1200, 860 and 390 px. No sideways page scrolling at any of them. Lists come before decoration. On phones, the filters of a list wait behind one button that says how many are in use, tables become labelled rows and the map becomes an outline.

Breakpoints are in `rem`, so they follow the font size of the browser. With letters twice as large, a wide screen gets the layout of a small one, and nothing crosses the edge of its card. Where the names in the bar at the bottom of a phone would need a second line (`tight:` in `globals.css`), the bar shows its icons only. The names stay for screen readers, and every target stays at least 44 px. At twice the size, both bars together take at most a quarter of a phone of 390 by 844 px.

## The map
Four columns: projects, tasks, findings, systems. Every open finding has its own row, at most 100 of them. Every entry has its glass icon, its name and one fact. Lines have the color of what they lead to. Choosing an entry lights everything it belongs to and names it above the map, with the way to its page. A dashed line and a calendar icon mean that the finding is due before its task ends. A grey task icon means that there is no task, or none the reader can see. A light moves along the lines of a finding that someone is fixing or testing. It has a pause button, and there is none with reduced motion.

Where there is less than 768 px of room, the outline takes its place: projects, their tasks and their findings, in the same order. Wide screens have the same outline below the map, closed at first.

## Search
"Search" in the menu, Ctrl+K or Cmd+K, and "/" outside of fields open one dialog on every page of an organization. A finding's number comes first, then a few of each kind in groups, with severity and status in words. The field keeps the focus, the arrow keys choose, and Enter opens the first one if nothing else was chosen. Whoever writes by voice can switch the "/" key off in the dialog (WCAG 2.1.4). It hangs from the top, so it does not jump while its list grows and shrinks.

## The weeks
The command center has one small chart in a box of its own: opened above the line in `field`, closed below it in `blue`, both on one scale. The two were checked for color blindness and for 3 to 1 against `panel`; blue and violet failed. Position and words say the same as the color. Pointing at a week names its numbers, and a table holds all of them. Below 4 weeks there is a sentence instead of a chart, and below 3 closed findings no number of days.

## On paper
Reports are printed on white. `globals.css` gives the same color names darker values for print, and the menus and buttons disappear. Severity still shows its name.

## Every screen needs
Loading, empty, error, no-permission and success states. An empty state says what belongs there and offers the next step. `folder` art is for the archive and `panels` for other empty states.

Without a connection the app stays. A message at the bottom says so, and the page someone chose opens when the connection is back (`components/no-connection.tsx`). A change is never sent again by itself.

## Light colors

Everyone starts with dark ones (D91). The light values are in `globals.css` under `data-theme`, with a paper of their own. The lowest text contrast is 4.7 to 1 on every background and 4.9 on the darkest fibre of the paper. Never write a color into a component: use the names, so that both themes and print work.

## Motion

Three durations and two curves, in `globals.css` and `lib/motion.ts`: `fast` 150 ms for a color or a press, `normal` 220 ms for something that moves, `slow` 380 ms for something large. What each interaction does and where it belongs is in `interactions.md`.
| Tool | Owns |
|---|---|
| React Three Fiber | Landing corridor and crystal, loaded after the page |
| GSAP | Landing sequence: the camera, titles and panels |
| Lenis | Landing scrolling |
| React Bits | Landing: rising titles and lit panels, both adapted (`THIRD-PARTY-NOTICES.md`) |
| CSS | Sign-in pages: the living picture, with a pause button (D36). `transform`, `scale` and `opacity` of whole elements only, so the graphics chip does it alone. On phones the crystal stands free between the logo and the title, and turns (D102) |
| CSS | Work pages: opening menus and dialogs, changed numbers, messages, the check of a finished record, arriving pages, the menu marker, icons, beams, progress steps and hover colors, up to 350 ms |
| Web Animations API | The gap that closes when one entry leaves a list (`lib/use-close-gap.ts`). Map: the moving lights, with a pause button. Transforms only, so the graphics chip moves them |
| React `ViewTransition` | Work pages: the old page fades out, and what both pages show glides over, such as the title and the chain of a finding, and the mark of the chosen tab (`components/page.tsx`) |
| Motion | Work pages, only for what CSS cannot do: cards of the task board glide to their new column |
| Our own code | A card of the board that is being dragged (`features/tasks/card-drag.ts`). It uses `translate`, and Motion uses `transform` |

Two tools never animate the same element. With reduced motion set, nothing moves by itself. Anything that keeps moving has a pause button. Without WebGL, on slow devices and with reduced motion, the landing page shows a picture of the same hall and downloads no 3D (D53).

**Small motion has a reason and gives way** (D86).
- A menu grows out of its button, and a dialog a little from the control that opened it. Both are under 200 ms and can be closed before they have finished. By keyboard, menus and the search are there at once.
- A changed number rolls up when it grows and down when it shrinks. The check of a finished task or finding draws itself. A page that opens with one shows it without motion.
- Messages stack: the newest is in front, at most two wait behind it.
- While a list loads, its rows are drawn in grey after 200 ms, so nothing jumps when it arrives.
- What is triggered often is a transition, because a transition turns around halfway and an animation starts again.
- After a step of a task or finding, the next button takes no press for 0.6 seconds, so a double click is one step (`lib/use-one-step.ts`).

**Starting the 3D hall.** The picture comes first. Once it is on the screen and the browser is idle, the hall is loaded, built, compiled and drawn once out of sight, in steps that give the page back in between (`lib/idle.ts`, `scene/stage.ts`, `scene/world.ts`). Something new in the hall belongs in one of these steps. When the hall is slow, it is drawn with fewer pixels after a second, and gives way to the picture if that does not help. Leaving the page gives everything back and stops every loop. Only data saving and a network of "2g" hold the hall back, until that changes. Once it was loaded, nothing does. "3g" does not: browsers guess it, and are often wrong for minutes.

**One crystal.** The first picture of the landing page and the one behind the sign-in pages are taken from the 3D scene, so the change to the scene is hardly seen. After changing the scene, take them again with `node scripts/hall-picture.mjs` while the app is running, and check that the lights in `features/door/hall.module.css` still lie on the rings.

**Dragging.** A mouse drags at once, a finger after resting on the card for a third of a second, so that scrolling keeps working. Columns that take the card get a dashed edge and an arrow, the others fade and get a "no" sign. Escape, or letting go anywhere else, puts the card back. With reduced motion the card follows the pointer and nothing else moves: the page does not scroll along at its edges, and cards appear in place. Everything that can be dragged also has a menu.

## Tables and forms
- A table follows the room it has, not the window: columns when it is wide enough, otherwise one block for each row with the name of each value (`columns:` and `rows:` in `globals.css`). Nothing is ever cut off.
- Every filter has a visible name. Filters and searches are in the address, so a list can be shared and survives a reload.
- Where a list can be sorted, the headings are buttons with an arrow. The first press gives the order people ask for most, such as the highest priority, and the next one turns it around. Rows without headings get a "Sort by" choice as the last filter, at the same width. Clearing the filters keeps the order.
- "Download as CSV" stands above the list, across from the number of rows. What went wrong or was left out is said below it.
- An answer that cannot be undone is never chosen in advance.
- A click outside does not close a dialog in which something was typed, and Escape asks first.
- The title and the buttons of a dialog stay in view (`ModalFields` in `components/ui/modal.tsx`). Only the fields scroll, and a fading edge shows that there are more. Where that leaves too little room, such as on a phone with letters twice as large, the whole dialog scrolls.
- A choice that is missing is asked for in words, such as "Choose who fixes it." (`chosenId` in the contracts). A choice whose list still loads is switched off and says so.
- A comment that is not sent waits for its writer while they look at other pages. It is only in the memory of the tab, and the browser asks before that is lost (`lib/drafts.ts`).

## Accessibility
WCAG 2.2 AA. Everything works by keyboard with visible focus. Forms have real labels, and errors sit next to the field and are announced. The map has the same content as a list.

## Words
- Plain and short, in sentence case. Say what happened and what to do next.
- Buttons name the action: "Record the retest", not "Submit".
- Good: "Someone else has to retest this. You made the fix."
- Avoid: "Forbidden", "Oops", "seamless", "powerful".
- The same thing has the same name everywhere. See the word list in `product-spec.md`.

## Images
Originals stay in `design/brand`. The app uses compressed copies. The drawn wordmark there is not used any more. Nothing from `design/inspiration` is copied, traced or shipped.
