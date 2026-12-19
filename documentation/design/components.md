# Design: Components: tables, buttons, menus, dialogs and fields

Part of the [design system](../DESIGN.md). The components live in `src/components/` and their class names in `ui.ts`; this file holds the rules for using them.

## Page frame

- **Title:** an h1 in Playfair Display (`text-title`) in `heading`, a noun ("Employees"). Cutoff pages name the period month first: "Payroll for October 16–31, 2026" (`formatLongPeriod`). An optional slate line under it. No page icons.
- **Actions** sit at the right of the title row: at most one secondary and one primary, plus a "⋯" **Menu** for the area's other pages.
- **The back link** (`BackLink`) returns to the page you came from in this tab, named by that page's title, and falls back to the page's parent. Form pages you leave by saving are skipped. Going back, by the link or the browser's Back, returns to that page's place in the trail, so it never loops between two pages. The trail lives in session storage.
- **Cards** (`card`) hold forms and settings; tables sit in a table card; headline figures sit in a band between two hairlines with no card. No tinted tiles, no icons on figures.

## Tables

Tables people work in use `DataTable` (DES-7). Government remittances' lists use `RemittanceList` instead (design/reports.md).

- Every table sits in a `card`. Rows are one line, split by a `rule` hairline, with column lines between columns. Text too long for its line ends in "…" in a `fill` column, which takes the rest of the row: the audit log's **Change**. The row opens to show it whole, where a `wrap` line keeps its line breaks, one changed field a line.
- **Day groups** (`group`): while the table is unsorted, the toolbar sits in its own card, and each group gets its own table card under a heading. The heading is card-heading type with the group's count in `slate` beside it, like the audit log's "Today, Dec 15 · 3 changes", and a `KeyboardArrowDown` chevron in front. Clicking the heading hides or shows that group's table (`<details>`); every group starts open. One search, one set of filters and one page count cover every group. Sorted, it's one table again.
- Columns hide by the table's own width (a container query), never the window's, so a table never runs wider than the page. Hidden columns show in the row's **Details**. A row whose details are all blank has no Details button.
- **Header:** slate, sentence case. Sort buttons fill their cell and show the arrow on hover, focus and while sorted.
- **Toolbar:** the card heading and the row count on the left, with **Clear** while a search, filter or sort is on, so the search and filters never move. Search and filters on the right. A table whose cells use icons can add a key to them after the filters (`legend`): each icon at 16px and its name, `slate` text-xs, like the Admins list's sign-in setup.
- **Drawn cells** (`rich`): one column per table can take its cells from the server, keyed by row. The row keeps a plain-text value for search and sort.
- Search, filters, sort and page are kept in the address (`?q=`, `?sort=`, `?page=`) with `history.replaceState`, so a reload or copied link shows the same rows.
- **Numbers** are right-aligned and tabular, with two decimals for pesos and thousands separators. A missing value is a slate dash; a real zero is printed (₱0.00). Negative amounts are red.
- **Totals bar:** floats at the window's bottom under its columns while the table scrolls (from 768px; the header sticks too). Totals follow the search and filters.
- **Employee column:** initials disc, the name as the row header (`th scope="row"`) with a link covering the row, then flags. People no longer active have slate names and sort to the bottom.
- **Paged tables** (`pageSize`): a footer docks under the table in place of the totals bar, with the range, the pages and the totals of every shown row, not only this page. A new search, filter or sort goes back to page 1.
- **Count chips** (`countChip`) follow a switch or filter label with its count; no chip for 0.
- Smaller tables that aren't worked in (holidays, archived lists) use the `th` and `td` classes, with no card.

## Status

**Never use a status pill or badge.** Every status is a micro-dot + label or an outline icon + label, built with `Status`. The colour sits on the mark only (amber, navy, green, slate grey or red); the label stays ink.

- **Micro-dot:** states of a row or record (On leave, Separated, Draft, the cutoff status).
- **Outline icon:** decisions and states that can't change: Waiting a clock, approved a check circle, rejected an x circle, Locked a lock.
- Four exceptions use a quiet tinted badge (the tone's ink on a pale wash, `FILLED` in `status.tsx`): the inventory item table's Status column (INV-14, `kind: "pill"`), the due badges on Reports & Exports, Government remittances and Year-end reports (`StatusBadge`), "1 request waiting" after a name in the attendance table (amber with a clock, `requestFlag`), and an amber flag after a name, like Needs a look (`flag`). Both stand out from the row because they ask for a look.

## Meta lines

A row of short facts under a title uses `MetaLine`: items split by a thin vertical rule, never a middle dot. Page titles in `metadata.title`, PDF text and text lists inside a sentence keep the dot.

## Buttons

- One primary per page (`btnPrimary`). The ladder is in foundations.md › Color.
- Everything else is quiet: `btnSecondary`, or `btnRow` inside cards and rows. Things that can't be clicked never take a button's border.
- A destructive action is a text or outlined button with the consequence in words, never filled red.
- Under 768px every button's tap area is at least 44px tall.
- Pressing a button shrinks it to 96% and it springs back on release (`globals.css` › Press). Links styled as buttons get it through the `press` class in `btn` and `rowIcon`. None with reduced motion.
- Most buttons are text only. A button gets an icon when it names a common action people scan for (add, edit, archive, restore, download, print, upload, export, filter, search, share), or when the buttons beside it have icons.
- Form and dialog buttons (Save, Cancel, Back, Next, Confirm), a danger confirm, actions repeated on every row, and a short clear button that stands alone stay text only.
- One action has one icon everywhere: Add, Edit, Archive, Undo for restore, Download, Print. The icon is 16px, `aria-hidden="true"`, before the text.

## Switches and tabs

- The picked option's pill or underline is one `SlidingHighlight`, last in its row, that slides to the new option in 300ms on `ease-slide`, a fast start with a long soft landing (none with reduced motion). The row has `relative isolate`; the options have no background or border colour of their own when picked, only the text colour, weight and icon colour, which fade with the same timing.
- Pill switches (Light / Dark, stockrooms, Receipts / Suppliers, Show filters) pass the pill's radius and colour. Tab rows (inventory categories, agency and report tabs, request cards) pass `bar` for the 2px underline.
- Rows of links pass a `name`, so the pill slides across the page load the link starts. A row of links that stays on screen (the sidebar) passes none, and the pill slides on the click.
- The Active / Archived buttons on Maintenance and Roles are buttons, not switches, and don't slide.

## Menus

`Menu`: a quiet button with a chevron that opens a short floating list. A destructive item is red text set apart by a rule, never filled. When an action isn't available, the menu says why. Choosing, a click outside or Escape closes it.

A row with more than one quiet action keeps them in a text-only `Menu` (`btnRow`, with `name` saying which row), so the row shows its primary and one menu. The cash advance and adjustment rows use `RowMenu` (`payroll/signed-on-form.tsx`): Print consent form, Enter signed date, then Remove in red below a rule. Whether the consent form is signed shows as a `Status` under the row's decision or reason (grey dot or green check), and the date is entered in a narrow dialog with `DatePicker`.

## Combo field

`ComboField` is a text field that suggests saved values, for a value that may be new (an item, a unit, a supplier). It follows the ARIA combobox pattern. Use `ChoiceField` when the value must be one of the list.

## Choice lists

**The modern dropdown.** Use `ChoiceField` (form) or `ChoiceSelect` for every new dropdown, never a native `<select>`.

- Put a qualifier in the choice's `hint`, not the label. A choice that can't be picked stays in the list in slate and says why ("No days left").
- `search` for long lists such as employees. `compact` in table rows. `tone` colours the chosen label.
- The list is fixed to the window, so a scrolling table can't clip it. ↑ ↓ move, Enter picks, Escape closes and returns focus.
- The button is named for screen readers with the field and its choice ("Attendance on Nov 18: Present").
- **Native selects** still in use get the same look through `appearance: base-select` in `globals.css`.

## Dialogs

`Dialog` for a short form that changes something from the screen you're on. Longer forms get their own page.

- A native `<dialog>` with `showModal()`, so focus stays inside and Escape closes it.
- Cancel, then the primary action last, at the right of the foot. Errors go under their own fields.
- **Confirmations** use `useConfirm`, never the browser's confirm box. The title asks the question ("Archive Maria Santos?"), one or two sentences say what happens, and the primary button names the action ("Archive employee"). While it runs both buttons are disabled and it reads "Archiving…". When the action is itself a cancel, Cancel reads **Keep it**. A refusal shows in red in the dialog, which stays open. Every Remove asks first.
- **Review dialog** (`useReview`) decides a request. Each decision is a card in its colour: green to approve, navy to allow with deduction, burgundy to reject. **Confirm decision** stays off until one is picked.
- Run dialogs (Send for review, Approve, Lock) restate the cutoff, net pay, the headcount and what needs a look, re-reading the figures when pressed.

## Charts

Hand-drawn SVG; no chart library.

- Pointing at a part, tapping it or focusing it (one tab stop, arrow keys between parts, Escape to leave) makes it active: the others dim and the details change.
- Motion is short and eased out, nothing on page load, and none with reduced motion.
- Screen readers get a label per part, or a hidden legend table or summary.

## Date fields

- Our own calendar (`DatePicker`, `DateRangePicker`); no native date inputs. It shows the date month first ("Oct 15, 2026") and submits YYYY-MM-DD.
- Days that can't be picked are struck through with the reason on hover (a holiday's name, "Rest day", "Outside this cutoff").
- Days already in another cutoff can't start or end a new one. A period can't run past the next cutoff or 16 days.
- `pickYear` adds a year list for dates years back (Birthday).
- An optional date can't be cleared yet.
- `DateRangePicker` has an X that goes back to every date. The audit log hides it (`noClear`): that screen always shows a range.
- Keys: arrows move a day or a week, Page Up and Page Down a month, Enter picks, Escape closes the calendar only.

## Time fields

`TimeField`, in place of the browser's time input.

- Shows "8:16 AM" and takes typed times ("8:16 am", "17:00", "5pm"). One it can't read says "Type a time like 8:16 AM." and changes nothing.
- An empty field opens on the work schedule's start or end.
- It hands back HH:MM (24-hour), as the database stores it.
