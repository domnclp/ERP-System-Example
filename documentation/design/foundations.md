# Design: Foundations: brand, color, type, focus and fields

Part of the [design system](../DESIGN.md). Token values live in `src/app/globals.css`; this file says what each is for.

## Brand

- The logo is a red outlined cut diamond with a blue "ae" monogram. It keeps its own colours in both themes. Until the file is supplied (DES-3), `BrandMark` draws a navy logo tile in its place.
- On screen, navy leads: it fills primary buttons and selected states.
- Burgundy (`burgundy-900`, `brick`) is a brand mark only: the sidebar's glow and active pill, the admin's initials, holidays, the deductions figure. It never sits on a control (Super Admin, 2026-11-20).
- Don't invent customers, clients, agency names, certifications or statistics in any copy.

## Color

Cool neutrals on a cool-white ground, near-black text, navy for actions, burgundy as a brand mark, a bright error red (DES-8). Use the token, never a raw colour in a class. A new colour goes in as a token with a light and a dark value.

| Job | Tokens |
|---|---|
| Text | `ink` for all text; `slate` only for hints, table headers, icons, legends and people no longer active |
| Page title | `heading` |
| Actions and selection | `navy-800` fill, `navy-600` hover, `navy-900` pressed, `on-navy` text (never `text-white`) |
| Primary colour as a fill or line | `navy-900`: worked days, the Locked step, the totals bar outline, report bars. Never text |
| Links and focus | `link`, `link-hover` |
| Surfaces | `surface` for fields, menus and dialogs (never `bg-white`); `card` for cards; `mist` for the ground |
| Lines | `line`, `line-strong` for fields (3:1 against the surface); `hairline` for cards; `rule` between rows |
| Hover | `copy-2`; `copy-3` inside a hovered row; `active` on the rail |
| Errors | `danger`, `danger-bg` |
| Status marks | `tag-*` navy, `leave-*` and `notice-*` amber, `pay-net` green, `slate` grey, `danger` red |
| Pay | `entered` gross, `pay-net` net, `pay-less` deductions |
| Attendance, as text only | `att-present`, `att-absent`, `att-late`, `att-overtime` |
| Charts, departments, inventory categories | `chart-*`: one set of 8 for every series, so modules match. No green, so green still means pay. Colours with a meaning keep their own tokens |

- **Department tags** (`DepartmentTag`, REC-2): each department stores one chart colour; inventory categories cycle through them (`categoryColour`), and each employment type has one (`EMPLOYMENT_TYPE_COLOUR`). The tag has a dot as well as colour, so colour is never the only cue.

**Red means wrong.** `danger` is for failures only and never fills a button, link, badge or chart series. A risky action in a confirm dialog (archive, delete, remove, reset) is a `danger` outline with red text (`btnDanger`), never a fill. Burgundy is a red too, so it never sits on a control: people read red-family fills as "stop".

**The action ladder.** One primary (`navy-800` fill), then a `link` outline beside it (`btnOutlineNavy`), then quiet text buttons. Deciding a request (attendance, overtime, cash advance) is the exception: Approve is a filled green button (`btnApprove`) and Reject a red outline (`btnDanger`).

## Dark mode

- DES-8. Each admin picks Light or Dark at the foot of the nav, saved to their account (`admin_preferences`) and a `theme` cookie. An account saved as System before 2026-11-22 still follows the device.
- A script in `<head>` sets `<html data-theme>` and the `theme-color` meta before the page draws.
- Dark values live under `:root[data-theme="dark"]` in `globals.css`. Not CSS `light-dark()`: the build turns it into a media query, which ignores the admin's choice.
- PDFs and printing are always light.

## Type

- **Playfair Display** (`font-display`): page titles, the company name and report row names. Never below about 24px, never for numbers (no tabular figures).
- **IBM Plex Sans** (`font-sans`): everything else, sign-in included.
- No third typeface.
- **110% root size** (DES-6): every rem grows together. Use the Tailwind scale or rem, never pixel sizes in classes, or they won't scale. The payroll register alone stays at 100% (`unscaled`).
- **Tabular figures** for anything compared or typed digit by digit: amounts, codes, quantities, dates in tables.
- **Dates read month first** everywhere (screens, PDFs, CSVs, database messages), always through `lib/dates.ts`: "Oct 15, 2026", "Oct 16–31, 2026", "Sept" for September, "Oct 24, 2026, 3:39 PM" for stamps.

## Icons

- Google's Material Symbols Light only: the Outlined style at weight 300, imported directly from `@material-symbols-svg/react/w300`. Size with `width` and `height`; colour from the text colour.
- Sidebar icons the Super Admin picked: Payroll `Redeem`, Attendance `CalendarMonth`, Employees `Group`.
- No custom SVG when Material Symbols has an equivalent. If it has none, ask the Super Admin before adding another library.
- An icon beside text is `aria-hidden="true"`. An icon-only button gets an `aria-label`.

## Focus and depth

- Focus is a 2px `link` outline at 2px offset everywhere; fields draw it flush.
- Focus never hides under a sticky bar: the page keeps scroll padding at the top and bottom.
- Every page keeps `scrollbar-gutter: stable`, so the header doesn't shift.
- The first Tab stop on every signed-in page is **Skip to content**.
- A sign that carries meaning ("−", "=", "▲") is hidden from screen readers, with the word beside it for them.
- Flat by tone. App cards have no shadow. Only floating things (menus, calendars, the open sidebar) take `shadow-float`, and only the sign-in card takes its own shadow. No glows.

## Fields and errors

- The label sits above the field. Fields use the shared `input` class.
- An error sits under its own field in `danger`, with `aria-invalid`, `role="alert"` and `aria-describedby`. Errors are per field, never collected into a banner. Use `FieldError`.
- The browser's own pop-up warning never shows: `FieldWarnings` (root layout) turns every failed browser check into a `FieldError`. The words are in `src/lib/field-warning.ts`.
- An icon toggle inside a field (password show/hide) has a 44px tap area, `aria-label` and `aria-pressed`.
- A **status notice** for neutral information: `mist` fill, `role="status"`, just above the action.
