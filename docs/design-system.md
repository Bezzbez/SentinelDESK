# Design system

The visual target is `design/prototype`. This file wins where they differ.

## Direction
- **Landing and sign-in:** cinematic. The glass corridor and the crystal.
- **Work pages:** calm, dark and nearly flat. No 3D, no background image, normal scrolling.
- The hexagon crystal is the one symbol: app icon, loading mark, 3D centerpiece.

## Color
| Token | Value | Use |
|---|---|---|
| `bg` | `#080d18` | Page |
| `panel` | `#0d1626` | Panels and rows |
| `navy` | `#111d32` | Raised areas |
| `line` | `#22314d` | Dividers, decoration only |
| `field` | `#5b7199` | Borders of inputs and checkboxes |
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

- Severity colors mean severity and nothing else. Late, Blocked, At risk and Suspended use an icon and a word.
- Color never carries meaning alone. Severity always shows its name.
- Text contrast was calculated on every background above: the lowest is 6.1 to 1, and WCAG AA needs 4.5.
- The prototype's input borders are too faint, at 1.8 to 2.0 to 1 where 3 is needed. `field` fixes this at 3.4 or better.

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
Spacing in steps of 4 px. Corners: 8 px for controls, 14 px for panels. Controls are at least 44 px tall. The lit blue-to-violet edge is for the one or two most important panels on a page.

## Widths to support
1440, 1366, 1200, 860 and 390 px. No sideways page scrolling at any of them. Lists come before decoration. On phones, tables become labelled rows and the map becomes an outline.

## Every screen needs
Loading, empty, error, no-permission and success states. An empty state says what belongs there and offers the next step. `folder` art is for the archive and `panels` for other empty states.

## Motion
| Tool | Owns |
|---|---|
| React Three Fiber | Landing corridor and crystal |
| GSAP | Landing sequence |
| Lenis | Landing scrolling |
| React Bits | Two or three landing effects at most |
| CSS | Sign-in pages: the living picture, with a pause button (D36) |
| CSS | Work pages: arriving pages, the menu marker and hover colors, up to 200 ms |
| Motion | Work pages, only for what CSS cannot do. Not needed so far |

Two tools never animate the same element. With reduced motion set, nothing moves by itself. Without WebGL, a still image is shown.

## Accessibility
WCAG 2.2 AA. Everything works by keyboard with visible focus. Forms have real labels, and errors sit next to the field and are announced. The map has the same content as a list.

## Words
- Plain and short, in sentence case. Say what happened and what to do next.
- Buttons name the action: "Record the retest", not "Submit".
- Good: "Someone else has to retest this. You made the fix."
- Avoid: "Forbidden", "Oops", "seamless", "powerful".
- The same thing has the same name everywhere. See the word list in `product-spec.md`.

## Images
Originals stay in `design/brand`. The app uses compressed copies, and the wordmark is redrawn as an SVG. Nothing from `design/inspiration` is copied, traced or shipped.
