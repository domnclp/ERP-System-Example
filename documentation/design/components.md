# Design: Components: tables, buttons, menus, dialogs and fields

Part of the [design system](../DESIGN.md).

## Tables

Tables people work in use `src/components/data-table.tsx` (workspace redesign ticket 03, DES-7).
- **Card** (table cards, Super Admin 2026-11-22): every table sits in a `card` (`ui.ts`), like the cutoff totals cards: surface, 1px hairline border, 8px corners, no shadow. The card has no `overflow: hidden`, so the header and totals bar can stick; under 768px the table's sideways-scrolling box rounds its bottom corners to fit the card. The table runs edge to edge inside it, and the card's border is the table's outer line. Rows are 38px, one line each, split by a `rule` hairline, and a row turns `copy-2` on hover.
- **Column lines:** a `rule` line runs between columns, through the header, rows and totals, so a row is easy to follow across a wide table, and the card's border closes it at both edges.
  - Every cell has 8px of space on each side (the payroll register's 6px, so all 18 of its columns fit), except that the first and last columns get 20px on their outer side, so their text lines up with the card heading.
  - The details toggle column has no line of its own.
  - A column hidden at a width takes its line with it.
  - Columns hide by the table's own width (a container query), not the window's, since the sidebar takes up to 192px from 1024px up: `sm` shows a column from 640px of table, `md` 768, `lg` 1024, `xl` 1280, `2xl` 1696 and `wide` 2128 (measured: the register needs 1670 for its 12 columns and all 18 fit from `wide`).
  - So a table never runs wider than the page.
  - The register shows the four contributions and withholding tax from `xl` (about a 1580px window) and Overtime, Late / undertime and Gov. loans from `wide` (about a 1900px window); the payslip peek shows every line at any width.
- **Header:** 12px slate, sentence case, on the Mist ground with one hairline under it. Each sort button fills its header cell; the arrow shows on hover, on focus, and while the column is sorted (ascending, descending, off).
- **Paged tables** (`pageSize`, the Inventory item table): rows show a page at a time, and a footer docks under the table in place of the floating totals bar. It has no fill and a hairline above it, 44px tall: "16–30 of 46 items" in slate on the left, the range in ink; in the middle a ← arrow, the page numbers (the first, the last and those beside the current one, with "…" for a longer gap) and a → arrow, the arrows icon-only ("Previous page", "Next page") and faded at either end. The numbers are marked like the category tabs: the current page in ink 600 with a short 2px navy line on top, over the hairline (only under that number), the others slate, with a hairline on hover. On the right each total column's total of every shown row, not only this page ("Total stock value ₱3,632,060.04" with the amount in 16px bold ink, or "Filtered stock value" while a search or filter is on). The page is kept in the address (`?page=2`); a new search, filter or sort goes back to page 1.
- **Notes under figures:** a note on a right-aligned figure (like "per piece") can sit on its own line under it (`subBelow`), so the figures above each other line up.
- **Strong money:** a bold money column (Stock value, Net pay) shows ₱0.00 in slate at normal weight, so the rows with an amount stand out.
- **Totals row:** a floating bar: the totals stay under their columns, in a bar the colour of the table (`mist`) with a `navy-900` outline, ink figures, the row label and "Avg" in slate, `rule` column lines, 8px corners and a soft shadow below, floating 12px above the window's bottom edge. At rest, after the last row, it sits 8px above the card's bottom edge. A money column can show its average instead of a total ("Avg ₱712.82", blanks left out), like the register's Daily rate.
- **Sticky:** from 768px up, the header and the totals bar stick to the top and bottom of the window while the page scrolls, because the table scrolls with the page instead of inside a box. Between 768px and 1024px the header sits under the 52px top bar. Under 768px the table scrolls sideways in its own box, and nothing sticks.
- **Toolbar**, the card's top row, padding 12px 12px 12px 20px, with a hairline under it: the card heading on the left ("Register", "All employees"; an `h2` in 16px semibold ink that labels the card, like the totals cards), then the row count ("10 employees", or "3 of 10" while searching or filtering) with **Clear** after it when a search, filter or sort is on; on the right, a quiet search box and quiet filter dropdowns (no border, a pale fill on hover and focus).
  - The count and Clear sit on the left so the search and filters never move when they change.
  - Footer totals follow the search and filters.
  - The row wraps on narrow cards; on phones the search takes its own line.
  - The search placeholder ends with "…". Once something is typed, a ✕ at the box's right clears it and puts focus back in the box.
  - The search, filters and sort are kept in the address (`?q=`, `?department=`, `?sort=gross` or `-gross`), replaced rather than added to the history, so a reload or a copied link shows the same rows.
- **Employee column** (`kind: "employee"`): a 22px initials disc in the department's colour (a neutral disc when the table has no department), the name as a link in ink that underlines on hover, then small flags: On leave in amber, Separated in grey, and a third flag in notice amber for what needs a look ("Needs a look", "No TIN yet"). The name cell is the row header (`th scope="row"`), and the link covers the whole row. People no longer active have slate names.
- **Department column** (`kind: "department"`): the department tag.
- The employee number, TIN and email get their own columns where a table needs them. A short note can follow a value on the same line (`sub`), in slate, or in notice amber when it needs a look.
- Numbers are right-aligned and tabular, with two decimals for pesos and thousands separators on every figure ("1,593.5" paid days). A missing value is a slate dash; a real zero is printed (₱0.00). Negative amounts are red.
- Active people come first; on leave and separated sort to the bottom.

- **Date column** (`kind: "date"`): an ISO date shown month first in full ("November 5, 2026") and sorted by date.
- **Details** (`details`, a list of column keys): a chevron button at the end of each row opens a block under it, on `copy-2`, listing those columns as label and value; a `strong` column's label is semibold. The button sits above the row's link. It only shows while some of those columns are hidden for width, so on a wide screen the table looks as usual. On phones the block is pinned to the left of the sideways-scrolling table, so it reads without scrolling.

Smaller tables that aren't worked in (holidays, archived lists, a day-by-day attendance sheet) use the `th` and `td` classes in `ui.ts`: the same 12px slate headers and row hairlines, with no column rules and no card.

## Status

**Never use a status pill or badge.** Every status, on every screen, is a micro-dot + label or an outline icon + label: pick the one below that suits the context, and build it with `Status` (`components/status.tsx`). No fill, border or rounded box. The label is 12px ink at weight 500; the colour sits on the mark only (amber, navy, green, slate grey or red). The one exception is the item list's Status column, a quiet tinted pill (design/inventory.md).

- **Micro-dot** (6px): states of a row or record, such as On leave, Separated, Needs a look, Missing, Draft, a waiting count and the cutoff status. Active and Complete stay plain slate text.
- **Outline icon** (14px Iconoir): decisions and states that can't change, where the icon adds meaning. Waiting is a clock, approved or allowed a check circle, rejected an x circle, Locked a lock.

## Meta lines

A row of short facts under a title (a page's `sub`, an equipment's category and location) uses `MetaLine` (`components/meta-line.tsx`): the items split by a thin vertical rule (1px, `hairline`), never a middle dot. Empty items are skipped, and a wrapped line never starts with a rule. Employee numbers use `tabular-nums`. Page titles in `metadata.title` and PDF text keep the dot. Text lists inside a sentence or a table cell keep it too, until a ticket moves them.

## Buttons

- 32px tall with 6px corners, 14px at weight 500, an optional 16px icon before the label (`ui.ts`). They replace the sign-in pill inside the app.
- Under 768px each button's tap area is at least 44px tall, through an invisible 7px strip above and below, while it still looks 32px.
- One primary per page: navy-800 with white text (hover navy-600). A risky action in a confirm dialog is a red outline instead (foundations.md › Red means wrong).
- Everything else is quiet: no border or fill, slate text (`btnSecondary`), or ink inside cards and rows (`btnRow`), with a pale `copy-2` fill on hover.
- **Outlined** (`btnOutline`): ink text on surface with a 1px `copy-edge` border, like the cutoff list beside it. Only Create new cutoff on the cutoff pages uses it. Things that can't be clicked never take its border.
- A destructive action (archive) is a text or outlined button with the consequence in words. It's never filled red.

## Menus

`src/components/menu.tsx`. A secondary button with a trailing chevron that opens a short list floating under it, right-aligned: a card with the floating shadow and 6px padding. Where right-aligning would push it off the left of a phone screen, it shifts right to the 16px gutter. Items (`menuItem` in `ui.ts`) are 14px ink rows with a 16px slate icon and a pale navy hover; a destructive item is Error Red text, set apart by a rule, never filled. When an action isn't available, the menu says why in slate instead. Choosing an item, a click outside or Escape closes it.

## Combo field

`ComboField` (`src/components/combo-field.tsx`) is a text field that suggests saved values, for a value that may be new: an item, a unit, a supplier. The list stays closed until something is typed, then shows up to 8 matches (any part of the label) in the Choice list's card under the field, each with an optional slate hint line. A typed value that isn't saved shows a note under the matches, such as "New item: Glue stick". Focus stays in the field: ↑ and ↓ move the highlight, Enter picks it, Escape closes. It follows the ARIA combobox pattern (`role="combobox"`, `aria-activedescendant`). `icon` puts a 16px slate icon inside the left edge. Use `ChoiceField` instead when the value must be one of the list.

## Choice lists

**The modern dropdown.** Use `ChoiceField` (a `ChoiceSelect` that posts a hidden input) for a new dropdown in a form. The native `<select>`s left (table filters, short forms) get the same look from `globals.css` (Dropdowns, below). Beside 48px inputs it takes `className="h-12! text-sm!"` so it lines up with them; give it the field's `id`, the label text as `label`, and a `defaultValue` (the first choice when the old select had no default). Put a qualifier in the choice's `hint` instead of the label ("120 days" with "Solo parent" under it). Table rows use `compact`.

- `src/components/choice-select.tsx` (`ChoiceSelect`), in place of a plain select where each choice needs a word of explanation; first used for the attendance on the day sheet.
- A 40px field with the chosen label and a trailing 16px ink chevron (`NavArrowDown`, in the look of a native select's arrow) opens a floating list in the cutoff picker's look: a card with the floating shadow and 6px padding, each row a 14px label (ink by default, or the `tone` on the choice) over a 12px slate line, the chosen row on `mist` with a navy tick.
- A choice that can't be picked stays in the list in slate and says why on its second line ("No days left").
- `icon` puts a 16px slate icon before the label, as on Receive Items' proof kind.
- `search` adds a search box above the list for long lists, such as employees. It takes focus when the list opens and filters by label. Enter picks the first match, ↓ moves into the list, and "No matches" shows when nothing fits.
- The list is fixed to the window, so a scrolling table can't clip it, and opens upward when there's no room below; scrolling the page closes it. ↓ or ↑ opens it, ↑ and ↓ move, Enter picks, Escape closes and returns focus, a click outside closes.
- The button is named for screen readers with the field and its choice ("Attendance on Nov 18: Present").
- A field to fix takes the `notice-ink` edge.
- `compact` makes it 32px with a 14px label, for a table row; `tone` colours the chosen label (the day sheet's attendance), falling back to the `tone` on the choice.
- Choice subtext wraps and is trimmed to two lines, with the full text on hover; the text column can shrink so long hints never cause horizontal scrolling.
- `ChoiceField` is the form version: it posts the choice as a hidden input and can show a slate placeholder ("Choose a type") until one is picked.
- The employee form (Add and edit) uses it for every dropdown.
- The employee form groups its fields into four sections: Personal information, Contact and residence, Employment details, Government ID numbers.

## Dropdowns

- Every native `<select>` takes the Choice list's look through `appearance: base-select` (`globals.css`): the same floating card, hover fill, chosen row on `mist` with a navy tick, and a chevron that turns while open. Rows are at least 44px on phones.
- The browser places the list, flips it when there's no room, and handles the keyboard.
- It needs Chrome or Edge 135, or Safari 27. Other browsers show their own dropdown.

## Dialogs

For a short form that creates or changes something from the screen you're on (Create new cutoff; Change dates). `src/components/dialog.tsx`. Longer forms get their own page, like Add employee.

- A native `<dialog>` opened with `showModal()`, so focus stays inside and Escape closes it. The backdrop is `backdrop` (near-black at 40%, darker in dark mode); there's still no shadow.
- The panel is a card (surface, 1px hairline, 8px corners) up to 768px wide with 20px padding and a 16px gutter on phones.
- Its heading row: the title (20px, 700) with one ink line under it, and a 44px close button (an 18px slate X, `aria-label="Close"`) at the right.
- Fields sit side by side in one row from `sm` and stack on phones. Errors go under their own fields, as everywhere.
- The buttons sit at the right of the foot: Cancel, then the primary action last. Forms on a page keep the primary action first, on the left.
- **Roles page:** centred on the page, up to 1024px wide. The header holds **New role**, which opens a short dialog. Under it, Maintenance's toolbar: **Active** and **Archived** quiet buttons (the picked one with a pale fill), the count of roles shown, and Search roles at the right. The Super Admin card shows its admin count in slate after the name, the names of its admins under it and a grey lock `Status`, "Locked", at the right. Each other role card is one quiet row: its name and admin count in slate, the admins who hold it under them as a numbered list in slate, then at the right **View** (Iconoir `Eye`; **Hide** with `EyeClosed` when open) and **Edit** for a role with permissions. **Archive** shows only while the card is open (viewing or editing). View opens one row per module: the module on the left, its permissions as small mist chips on the right. A role with none adds **+ Assign permissions** in place of both, which opens the tick boxes. Delete shows only on the Archived side, so a role is archived first (REC-1). Archive's confirm names the admins who hold the role in an amber notice, since they lose every permission; with none, it says where the role goes. The Archived side lists archived roles as cards with Restore, and Delete while unused.
- **Confirmations** use the same dialog, never the browser's confirm box (`useConfirm` in `src/components/confirm-dialog.tsx`, 448px wide). The title asks the question ("Archive Maria Santos?"), one or two sentences say what happens, and the primary button names the action ("Archive employee", "Lock October 16–31"). While the action runs, both buttons are disabled and the primary reads "Archiving…" or "Locking…". Cancel and Escape change nothing; when the action is itself a cancel, the Cancel button reads **Keep it** (`keepLabel`). An action that returns a refusal shows it in red in the dialog, which stays open. Every Remove asks first, a payslip adjustment's included, and its dialog names what goes.
- **Review dialog** (`useReview` in `src/components/review-dialog.tsx`, 448px wide) decides a request, such as Review late request on an attendance sheet.
  - The title and the long date sit under the close button's row.
  - A `mist` box shows the amount in words (700 ink) and the reason (slate), split by a hairline.
  - Under "Select a decision" (600) each choice is a card with no icon: its title in its colour (600), a 12px slate line, and a drawn radio on the right.
  - The picked card takes a tint and border in its colour: green (`pay-net`) to approve with no deduction, navy (`tag-ink` on `tag-bg`) to allow with deduction, burgundy (`brick` on `holiday-bg`) to reject.
  - Fields for the picked choice (a reason, approved minutes, "What was the day?") show in a card beside the dialog from 1024px (so the dialog keeps its height) and under the cards below that.
  - A full-width hairline sits above the foot: Cancel, then **Confirm decision**, off until a card is picked and then in the picked card's colour (`btnApprove`, `btnPrimary`, `btnReject`).
  - While it runs both buttons are disabled and it reads "Saving…".
  - Undo uses the plain confirmation above.
- The payroll run's dialogs (Send for review, Approve payroll, Lock cutoff) also restate the cutoff, net pay, the headcount and how many payslips need a look, in amber when there are any. Undo approval and Send back to Open are quiet buttons that open the reason form.

## Date fields

- Our own calendar (`src/components/date-picker.tsx`), chosen over the browser's date input, which looks different in every browser and can't show a written-out date.
- Every date field uses it, or its range version below; there are no native date inputs.
- A field limited to a cutoff shades the period and marks the days outside it "Outside this cutoff", which can't be picked.
- The calendar has no way to clear a date yet, so an optional date (an extra permission's Until) can be set or changed, but not emptied.
- A field for dates years back (Birthday) passes `pickYear`, which puts a year list, the last 100 years, beside the month name. It opens as a grid, four years to a row, with the chosen year on navy.

- The field is the usual 48px field. It shows the date month first with a short month, "Oct 15, 2026" and "Sept 24, 2026" (`formatFieldDate`), so it fits three to a row, with an 18px slate calendar icon at the right, and "Choose a day" in Hint Slate while empty.
- Clicking it opens the calendar floating under the field, the field's width and at least 18rem, over whatever is below; near the window's right edge it opens leftwards; it opens upwards when there isn't room below. A click outside closes it. Inside a dialog, the dialog lets it overflow. It's a card with the floating shadow: the month name between Previous and Next month buttons, then six weeks from Sunday, each day a 40px button.
- The chosen day is navy-800 with white text. Today is underlined. Days outside the month are slate. A period being picked against (the cutoff, when choosing its pay day) is shaded in `active` grey.
- Days already in another cutoff can't start or end a new one. They're filled by that cutoff's timing, past grey, current blue, upcoming green, with a legend under the calendar and the cutoff on hover. The period end also can't run past the next cutoff or 16 days.
- Other days that can't be picked are Hint Slate and struck through, with the reason on hover (a holiday's name, "Rest day", "Before the period end"). The pay day's calendar uses this for rest days, holidays, days before the period end, and days more than 16 days from the pay day of the cutoff just before or just after ("More than 16 days after Nov 20").
- Keys: arrows move a day or a week, Page Up and Page Down a month, Enter picks, Escape closes the calendar (not the dialog around it) and returns to the field.
- The field submits YYYY-MM-DD under its name, like a native date input.

**Date ranges** (`src/components/date-range-picker.tsx`, used for Movements' dates) are a quiet 32px toolbar field (with `outline`, as on the Itinerary list, it is outlined like a compact `ChoiceSelect`, with a Working Navy border while set): a 15px calendar icon and "Every date" in slate, or the range in ink on `copy-2` ("Nov 3 – Nov 10, 2026", the year once when both days share it) with a ✕ that clears it. It opens a 288px calendar card under the field, right-aligned (left-aligned on phones), with the same header and keys. Days outside the field's limits can't be picked, days of other months are left blank, and the month arrows stop at the limits. The first click picks the first day; then the range follows the pointer (or the arrow keys), shaded `active` between two navy-800 ends and broken at each week's edge; the second click picks the last day, in either order, and closes the card. The first Escape drops a half-picked range, the next closes. A line under the calendar says "Pick the first day.", "Pick the last day." or "8 days picked. Pick a new first day to change it."

## Time fields

Our own time field (`src/components/time-field.tsx`), matching the date fields, in place of the browser's time input. Used for In and Out on the attendance sheet.

- A 40px text field showing "8:16 AM" (`formatClock`), with an 18px slate clock icon button at the right. You can type a time ("8:16 am", "8:16", "17:00", "5pm"; `parseClock`); one it can't read turns the border `danger` and says "Type a time like 8:16 AM." under it, and nothing changes.
- The clock or the Down arrow opens a floating card (240px) with the floating shadow: three thin-scrollbar columns, hour (1–12), minute (00–59) and AM/PM, each choice a 36px button. It floats over the page at the field, upwards when there isn't room below, because the sheet's table scrolls sideways; it follows the field when the page or table scrolls, and closes on a click outside.
- The chosen time is navy-800 with white text. An empty field opens on the work schedule's start (In) or end (Out), shown with the `active` tint and a link-blue ring but not filled in; picking any column fills the whole time.
- Keys: Up and Down move within a column and pick, Tab moves between columns, Enter or Escape closes and returns to the field.
- It hands back HH:MM (24-hour), the form the database stores.
