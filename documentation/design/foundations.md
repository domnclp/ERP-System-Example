# Design: Foundations: brand, color, type, focus and fields

Part of the [design system](../DESIGN.md).

## Brand

The logo is a red outlined cut diamond (crown filled with an X crosshatch, pavilion lines meeting at the point) with a blue "ae" monogram inside, above a bold white "ACME ENTERPRISES" wordmark, usually on royal blue. Company materials use deep navy, saturated red and light gray. On screen, navy leads: it fills primary buttons and selected states. Burgundy `#8B2635` is a brand mark only, never a control (Super Admin, 2026-11-20).

Until the logo file is supplied (DES-3, `public/logo.png` or `.svg`), a **logo tile** stands in: a `brand-navy` square with 6px corners and a bold white "ae" monogram at 36% of its size. The real logo replaces it at the same size.

Don't invent customers, clients, agency names, certifications or statistics in any copy.

## Color

Cool, navy-tinted neutrals on a cool-white ground, near-black text, navy as the primary colour and the action colour, burgundy as a brand mark, and a bright error red (DES-8). Every token has a light and a dark value (see **Dark mode**).

| Token | Name | Use |
|---|---|---|
| `ink` | Ink | All text: body, labels, values, section headings, sublines, tags. Near-black `#18181b`, not navy |
| `heading` | Heading Navy | Page titles (every h1, the sign-in screens' too) in brand navy `#14213d`; pale navy `#c3d0f2` in dark mode, where brand navy can't be read |
| `slate` | Slate | Only hints, table headers, icons, legends, and people no longer active (`#4b5563`) |
| `placeholder`, `faint` | Hint, Faint | Placeholder text; disabled marks |
| `navy-900` | Deep Navy | The primary colour: the worked days of a cutoff, the Locked step, the totals row outline, report bars. A fill or line, never text |
| `navy-800` | Action Navy | The action fill: the primary button and selected states (calendar day, chosen time, chosen tab or month, rest-day toggles, checkboxes and radios, the selected table row's edge). `#1c2c52`; white on it is 14:1 |
| `navy-600`, `navy-900` | Hover Navy, Pressed Navy | The primary button and chosen items on hover and while pressed |
| `burgundy-900` | Burgundy | The brand mark: the sidebar's glow and active pill, the admin's initials. `#8b2635`. Never a button or selected state |
| `navy-200` | Pale Navy | Quiet borders: secondary-button hover, holiday cells |
| `link`, `link-hover` | Link Navy | Links and inline actions; the focus ring and caret |
| `brick` | Brick | Burgundy (`burgundy-900` in light mode). Accents only: the rule under "Welcome", a holiday in the day strip, and the brick department swatch. Never a control. As text, only inside a department tag or a holiday day, and as the deductions figure (`pay-less`) |
| `brand-navy`, `brand-brick` | | The logo tile's colours, the same in both themes (the logo keeps its own red) |
| `mist` | Ground | The page, cool white `#f3f7fc`, under the `--ground-*` layers (shell.md › Shell). Secondary panels and status notices. The greys (`hairline`, `rule`, `copy-*`, `active`, `line`, `placeholder`, `faint`) carry the same cool tint |
| `rail` | Rail | The sidebar and the phone menu in pale navy `#e7edf7` (deep navy `#182238` dark). The `.navy-rail` class in `globals.css` points the tokens inside at the `--rail-*` set: navy text and `#57678f` hints in light mode, white text and `#aeb8d3` hints in dark, with matching hover, card and hairline. The texture, icon tiles and active pill are in **Shell**. |
| `surface` | Surface | Cards, fields, menus, dialogs (white in light mode). Use it, never `bg-white` |
| `line`, `line-strong` | Line, Firm Line | Field and control border at rest, on hover. At least 3:1 against the surface in both themes |
| `hairline`, `rule` | Hairline, Rule | Card borders and table lines. Strong enough that table lines read clearly; Rule stays lighter than Hairline |
| `copy-2`, `copy-3`, `copy-edge`, `active` | | Row and item hover, the initials disc, the secondary button border (3:1, like `line`). Hover fills are a clear step from what they sit on, in both themes: light `copy-2` `#e6e9f0` on `mist`, `copy-3` `#d8dde6` for a hover inside a hovered row, `active` `#dfe3eb` on the `rail` |
| `on-navy` | | Text and icons on a navy or burgundy fill (white in both themes). Use it, never `text-white` |
| `done-day`, `entered`, `entered-track` | | The day strip: a day with all attendance entered, and the bar showing how much is entered |
| `att-present`, `att-absent`, `att-late`, `att-overtime` | `#17804F`, `#C8323E`, `#A85305`, `#2160D8` | The attendance colours, as text only: Present (green), Absent (red), Late and undertime (amber), Overtime (blue) on the day sheet and its summary. Lighter in dark mode |
| `holiday-bg`, `holiday-ink` | | A holiday in the day strip: a brick wash with brick text |
| `pay-net`, `pay-less` | | The cutoff totals: net pay in green (the upcoming-cutoff green), deductions in brick (mixed toward ink in dark mode, like `holiday-ink`). Gross uses `entered` |
| `chart-indigo`, `chart-terracotta`, `chart-teal`, `chart-saffron`, `chart-plum`, `chart-coral`, `chart-steel`, `chart-nutmeg` | | The chart colours (2026-12-09): one set of 8 for every chart series, department and inventory category, so the modules match. The Spice hues (indigo, terracotta, cedar teal, saffron, plum, coral, nutmeg) plus steel blue, each a `hue-*` toned toward slate (`color-mix(in oklab, var(--hue-x) 78%, var(--slate))`) and lifted toward white in dark mode. No green, so green still means pay. Colours with a meaning (pay, deductions, absent, steps) keep their own tokens |
| `deduct-sss` … `deduct-loan` | | The Deductions donut's seven parts, each a chart colour: SSS indigo, PhilHealth teal, Pag-IBIG saffron, Withholding tax plum, Cash advance terracotta, Late / undertime coral, Government loans nutmeg |
| `backdrop` | | Behind an open dialog |
| `danger`, `danger-bg` | Error Red, Error Blush | Inline errors and invalid fields; error fills. `#d92d20`, brighter than brick |
| `tag-bg`/`tag-ink` | | The department tag, the navy status mark (approved requests, waiting rows), done run steps |
| `leave-bg`/`leave-ink`, `notice-*` | | The amber status mark (On leave, Needs a look, Draft, Waiting), warning notices |
| `cutoff-past-*`, `cutoff-current-*`, `cutoff-upcoming-*` | | Days that belong to another cutoff in a date field's calendar: grey, blue, green |

- **Department tags** (`src/components/department-tag.tsx`, REC-2): each department stores one of the 8 chart colours. Inventory categories use the same tag and cycle through the chart colours in their saved order (`categoryColour` in `lib/labels.ts`).
- The tag is 22px tall with 4px corners: a wash of the swatch (16% in light mode, 24% in dark), text mixed from the swatch and ink, and a 6px dot in the swatch itself, so colour is never the only cue.
- The Departments page picks the swatch with a row of 32px round buttons, the chosen one ringed in ink.
- A designation marked Field staff shows a navy micro-dot `Status` "Field staff" after its name, and Employees Edit gets a row button beside it, "Mark Field staff" or "Remove Field staff".
- The `.dept-tag` and `.dept-dot` classes in `globals.css` read `--dept`, set inline from the colour.

**Red means wrong.** Error Red is for failures only and never fills a button, link, badge or chart series. A risky action in a confirm dialog (archive, delete, remove, reset) is an Error Red outline with red text (`btnDanger`), never a fill. Burgundy is a red too, so it never sits on a control: people read red-family fills as "stop", and a burgundy Approve would look like a burgundy Archive. As `brick` it's a thin rule or bar, never text outside the cases above.

**The action ladder.** Deciding a request (attendance, overtime, cash advance) is the exception: Approve is a filled green button (`btnApprove`) and Reject a red outline (`btnDanger`). The primary button is navy-800 at rest, navy-600 on hover, navy-900 pressed. A second action beside it is a Link Navy outline (`btnOutlineNavy`), then quiet text buttons. Links stay Link Navy and darken on hover.

## Dark mode

- DES-8.
- Each admin chooses **Light** or **Dark** at the foot of the nav; the choice is saved to their account (`admin_preferences`) and mirrored in a `theme` cookie.
- An account saved as System before 2026-11-22 still follows the device.
- A script in `<head>` sets `<html data-theme>` before the page draws: the admin's choice, or for System the device's setting, which it keeps following.
- The same script, and the switch, set the `theme-color` meta to the ground colour, so a phone's browser bar matches the page.
- The dark values live in `globals.css` under `:root[data-theme="dark"]`. (Not CSS `light-dark()`: the build turns it into a media query, which ignores the admin's choice.)

- **Cool dark:** ground `#1a1b1f`, surfaces `#242529`, text `#e9ebef`, navy-tinted grey for hints and lines.
- **Brand in the dark:** the primary button and selected states are a brighter navy (`#33509a`, hover `#4b69ba`, white on them 5:1 or more), other navy fills `#3d5aa8`, burgundy marks a brighter burgundy (`#a63a4f`), links a light navy-blue (`#9fb3e6`), brick a lighter burgundy (`#c9586c`) for thin bars and mixed text, errors a light red (`#f97066`). Status colours have dark versions of the same hues.
- **Always light:** PDFs and printing. The screen setting never reaches them.
- New colours go in as a token with both values, never a raw colour in a class.

## Type

- **Playfair Display** (variable, 400–900; Tailwind `font-display`): page titles at 700 and the company name at 600. Never below about 24px, never for numbers (it has no tabular figures).
- **IBM Plex Sans** (variable; Tailwind's default `font-sans`): everything else, sign-in included. 400 for text, 500 for labels, 600 for buttons, 700 for section, card and dialog titles.
- **Tailwind's own sizes at 110%** (DES-6). The root font size is 110%, so every rem size grows with it, like the browser's zoom, while screen-width breakpoints stay put. The body is 16.5px; tables and controls use `text-sm` (15.4px) and table headers `text-xs` (13.2px). Iconoir icons grow too (a 16px icon draws at 17.6px). The payroll register alone stays at 100% (the `unscaled` class), so all its columns fit without a sideways scroll. Use the Tailwind scale or rem, never pixel sizes in classes, or they won't scale.
- **Tabular figures** for anything compared or typed digit by digit: amounts, codes, quantities, dates in tables.
- No third typeface.
- **Dates read month first** everywhere: screens, PDFs, CSVs and database messages. Short: "Oct 15, 2026", "Nov 30", "Oct 16–31, 2026". In full on the cutoff pages: "October 16–31, 2026". September is "Sept". Stamps: "Oct 24, 2026, 3:39 PM". Always through `lib/dates.ts`, never a hand-made format.

## Icons

- Iconoir (`iconoir-react`) is the icon library. Import each icon directly from `iconoir-react`. Keep one style: outline, at Iconoir's 1.5px stroke.
- Don't draw a custom SVG when Iconoir has an equivalent. If Iconoir has none, ask the Super Admin before adding another icon library. The one custom icon is `UserCog` (`src/components/user-cog-icon.tsx`), drawn to Iconoir's grid and stroke because Iconoir has no user-with-a-gear. Receive Items and Release Items use Iconoir's `BoxIso` with Iconoir's `PlusCircle` or `MinusCircle` on its lower right corner, the circle filled with the button's background (`BoxIcon` in `inventory/page.tsx`), because Iconoir has no box-plus or box-minus.
- Nav icons: Dashboard `ViewGrid`, Inventory `Package`, Payroll `LotOfCash`, Attendance `CalendarCheck`, Employees `Community`, Maintenance `Wrench`, Admins `UserCog`, Roles `Lock`.
- Colour comes from the text colour classes (icons draw in `currentColor`).
- Iconoir takes SVG props, so set the size with `width` and `height` (no `size` prop). Icons sit at 16px in buttons and nav, and 18px in field toggles and dialog close buttons.
- An icon beside text is `aria-hidden="true"`. An icon-only button gets an `aria-label`.

## Focus and depth

- Focus is a 2px Link Navy outline at 2px offset everywhere; fields draw it flush and turn their border Link Navy.
- Focus never hides under a sticky bar: the page keeps 96px of scroll padding at the top and 72px at the bottom, so tabbing or jumping to an anchor stops clear of the phone top bar, a table's sticky header and its floating totals bar.
- Every page keeps room for the scrollbar (`scrollbar-gutter: stable`), so the header and its buttons don't shift between a short page and a long one.
- The first Tab stop on every signed-in page is **Skip to content**, hidden until focused, which moves focus past the navigation to the page.
- A sign or symbol that carries meaning ("−", "=", "▲") is hidden from screen readers, with the word beside it for them ("minus", "equals", "up").
- Flat by tone. There are two shadows: the sign-in card's (`0 24px 60px` in the floating shadow's colour, so it deepens in dark mode), and the floating shadow (`shadow-float`: `0 8px 24px` at 12% in light mode, deeper in dark) for something that floats over the page, such as the date field's calendar or a menu. App cards have none. No glows, no hard offset shadows.

## Fields and errors

Shared by every form, sign-in and app alike:

- The label sits above the field (Plex Sans 500, ink), 6px above it. The field is surface (white in light mode), with a 1px Soft Line border, 6px corners, 12px side padding and a Hint Slate placeholder. It's 44px tall on sign-in and 48px in the app.
- Hover firms the border to Firm Line; focus turns it Link Navy with the flush outline.
- An error sits 6px under its own field in Error Red, with `aria-invalid` on the field, `role="alert"` on the message and `aria-describedby` linking them. The field's border turns Error Red too (the shared `input` class does it from `aria-invalid`). Errors are per field, never collected into a banner. `FieldError` (`src/components/field-error.tsx`) draws the message with a 16px WarningCircle before it; the employee form uses it, and other forms move to it as they're touched.
- The browser's own pop-up warning never shows. `FieldWarnings` (`src/components/field-warnings.tsx`, in the root layout) catches every failed browser check (`required`, `min`, `max`, `type="email"`, `reportValidity`) and draws a `FieldError` under the field, or under its row when a button or unit sits beside it. The message clears when the field is edited. The words are in `src/lib/field-warning.ts`.
- An icon toggle inside a field's right edge (password show/hide) is a 44px square with an 18px slate icon, `aria-label` and `aria-pressed`.
- Saved-credential autofill stays on the surface colour with ink text.
- A **status notice** for neutral information: Mist fill, ink small text, 6px corners, `role="status"`, just above the action.
