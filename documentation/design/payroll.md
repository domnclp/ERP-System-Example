# Design: Payroll screens

Part of the [design system](../DESIGN.md).

## The Payroll cutoff page

`payroll/cutoffs/[id]`, top to bottom (workspace redesign ticket 05; the day strip moved to the Dashboard on 2026-10-31):
1. **Header:** "Payroll for October 16–31, 2026", with no page icon and no line under it. Actions: Export (a menu with the four cutoff downloads and "Note: exports are marked as draft until approved", in italics) and Menu. The run's primary action (Send for review, Approve payroll or Lock cutoff) sits in the switcher row, left of Create new cutoff; its reason form and messages float under it, so the page never grows.
2. **Switcher row:** Previous, the cutoff list and Next on the left (the list is a button that opens a floating panel: cutoffs under month headings, the chosen one ticked, Current and Upcoming marked with a **Status** dot, ↑ and ↓ to move, Escape to close; `cutoff-select.tsx`, shared with Attendance and the payslip page) (on phones the arrows drop their labels), then a quiet **Attendance** link with its sidebar icon that opens the same cutoff's attendance; on the right the callout (item 4), the run button and Create new cutoff as an outlined button (`btnOutline`).
   - `[` and `]` move to the previous and next cutoff, like the arrows, except while typing in a field or select or with a dialog open; the arrows name the keys in their tooltip and `aria-keyshortcuts`.
   - On Payroll an open payslip peek goes along (`?payslip=`).
3. **Totals:** three cards side by side, **Totals**, **Deductions** and **Approval workflow status** (Super Admin, 2026-11-22; `totals-card.tsx`).
   - Each is a `card`: 1px hairline border, 8px corners, no shadow.
   - A card opens with the 16px semibold ink heading only (padding 16px 20px 0), with no line under it.
   - Its body (padding 16px 20px 20px) is a flex column with 16px gaps that fills the card's height.
   - The cards have the same height, stretched to the tallest, with 16px between them.
   - The band measures its own width (a container query): from 1024px it is three equal columns.
   - Narrower, the three stay in one row that scrolls sideways: each card is `min(340px, 88%)` of the band wide and snaps to its start, so the next card's edge shows.
   - The scrollbar is hidden at 600px of band or less (phones).
   - The cards never stack.

   **Chart behaviour** (the Deductions donut and the workflow steps): pointing at a part, tapping it, or focusing it (one tab stop, arrow keys between parts) makes it active. The other parts dim and the details change. Escape, the pointer leaving, focus leaving or a tap outside brings back the default. Motion is 200ms ease-out, nothing on page load, and none with reduced motion. Screen readers get a label per part, or the legend table.

   - **Totals card**: a plain sum, one row per term, the amounts right-aligned in one column. Labels are 14px; the signs (−, +, =) sit in a 14px slate column before the labels, and Gross pay has none. The rows spread evenly over the card's height, so the card never ends in an empty band.
     - **Gross pay** in `entered` navy 600, **− Deductions** in `pay-less` brick 600, **+ Adjustments / others** in ink 600, a hairline, then **= Net pay**: the label 600 ink and the figure 24px bold in `pay-net` green. Adjustments / others is always shown, at ₱0.00 when there are none, so the card keeps its shape. A negative adjustments total shows "−" before its amount. The signs are read out as "minus", "plus" and "equals".
     - Deductions add up the payslips' own deduction lines, never gross minus net, so the sum holds to the centavo.
     - **Comparison** under net pay, right-aligned, 12px slate: "▲ ₱7,025.12 (0.7%) from Oct 1–15, 2026", "▼", or "No change". It compares with last month's cutoff with the same mark (first with first, second with second). ▲ is `pay-net` green and ▼ `pay-less` brick. Nothing shows when there is no such cutoff.
     - There is no chart of earnings. Earnings parts stay on the payslip and in the register.
   - **Deductions card** (a donut), always shown so the band keeps three cards. With no deductions yet (an upcoming cutoff) the donut is a grey `copy-2` ring with "No entry yet" in its middle and every legend row dashed.
     - **Card wider than 404px:** the donut beside a one-column legend (13px: label, amount, percent, 12px gap before each percent). The legend's rows spread to the card's height, so this card fills whatever height the other two set. The donut is `clamp(88px, 100% − 276px, 190px)` wide, so it grows to use spare width and the legend stays 264px. The middle shows total deductions (up to 16px 600 ink) over "total deductions" (up to 12px slate); both shrink with the donut.
     - **Card 404px or narrower** (the Expanded sidebar, phones): no legend on screen. The donut takes the space, `clamp(120px, 100%, 190px)` wide, centred, and pointing at, tapping or focusing a slice shows its amount, name and percent in the middle. The legend table stays in the page, visually hidden, for screen readers.
     - It draws only parts above ₱0, one fixed chart colour each (`deduct-sss` … `deduct-loan`, see Color in foundations.md) on the donut and its legend swatches, with a thin surface-coloured line between slices.
     - The legend lists every part in that order, ₱0 ones in slate with an empty swatch and a dash. Amounts add up to the total to the centavo and percents to 100.
     - Active slice: grows 5% outward with a 2.5px arc in its colour just outside it (this also marks keyboard focus), its legend row gets a `copy-2` fill, and the middle shows its amount over "SSS · 42.4%". Pointing at a legend row does the same.
     - The Due to remit line is not on this page; it sits on the Reports & Exports page's Government remittances card (design/reports.md).
   - **Approval workflow status card** (deductions-and-totals ticket 12): the four steps as a line of dots in four equal columns, ●━━━○───○───○. Colours: Open `step-open` slate, In review `step-review` saffron (`deduct-pagibig`), Approved `step-approved` green (`pay-net`), Locked `step-locked` navy.
     - A finished step has a filled dot and a solid line to the next in its colour. The current step has a filled dot with a pale ring of its colour. Later steps have hollow dots ringed in their colour at 55%, joined by a hairline.
     - Under each dot: the step name (current 600 ink, done ink, later slate; screen readers also hear "done" or "current step"), then a 12px slate line, which may wrap in a narrow card ("Needs Payroll Approve" on three lines): when it finished ("Oct 29, 3:04 PM"; after a send-back, the latest pass), "Now" for the current step, or what a later step needs ("Needs Payroll Edit", "Needs Payroll Approve").
     - What to do next sits under the whole line, full width.
     - Any step can be looked at, whatever the status.
       - The active step's dot grows a little (a later step's hollow dot fills with its colour), the other steps' words dim while every dot and line keeps its colour, and the line under the steps, led by a dot in the step's colour, changes to e.g. "Approved: Payslips are saved…", one line each, with who finished a done step and when ("Sent for review by Juan Dela Cruz, Oct 29, 3:04 PM.") and its send-back note under it.
       - Screen readers hear the change politely.
       - The line keeps the height of its longest version, so looking never makes the card taller.
       - Looking never moves the cutoff; only the run buttons do.
       - Workflow approval history is on Payroll settings.
   - **Needs attention**, at the foot of the workflow card while the cutoff is Open or In review: a one-line disclosure (an amber micro-dot, "3 items need review before sending" in `notice-ink`, a small chevron, a rounded hairline border).
     - From 1024px it opens a list that floats over the page, so the card never grows; while the cards scroll sideways the list opens inside the card instead, since a floating one would clip; each line has a `notice-ink` alert icon and every link ends in a small arrow.
     - It shows only what needs fixing, and nothing otherwise.
     - "3 payslips need a look" (to the register), "2 employees' attendance needs a look" (to the cutoff's Attendance page, counting people it marks Needs a look), "2 working days have no attendance" (to Enter attendance; shown only while someone is expected to attend, so a cutoff with only separated employees never shows it), "November 2026 has no second cutoff yet, so its PhilHealth and the rest of its SSS aren't taken", "Approve Oct 1–15 first" (to that cutoff), and one "Contributions not taken for Juan Dela Cruz: SSS ₱100.00. The company remits it. To recover it, add a deduction adjustment." line per person (in a month with maternity leave it ends "Don't take it back: it's a maternity leave month."), and one "Juan Dela Cruz's final pay is due by October 2." line per leaver whose final cutoff pays more than 30 days after their last day of work (PAY-26; a notice, it blocks nothing).
     - The pay day and the headcount aren't shown here.
   - **Run dialogs:** Send for review, Approve and Lock list the cutoff, net pay, employees, **Payslips to check** and **Attendance to check** (each a count or "None"). Pressing the button first re-reads these figures (the button is disabled meanwhile) and refreshes the page, so a change since load shows without a reload. The pay day shows under Settings › Change dates, and in the notice when it lands on a day off (PAY-18).
4. **Callout** (DES-7; table cards, Super Admin 2026-11-22): in the switcher row, after the cutoff list and before the run button (Send for review, Approve, Lock) and Create new cutoff.
   - A notice-amber box, 36px tall like the buttons, one line, padding 0 4px 0 12px, 8px gaps: the alert icon, "**N employees** need a look. Check them before sending for review." (or "before approving"), and a **Show them** button.
   - While it's on, it turns plain surface, says who is shown, and the button reads **Show everyone**.
   - It's `?look=yes` in the address, so it survives a reload.
   - Under 1024px it drops to its own full-width line under the row and may wrap.
   - With nothing to look at, or on an Approved or Locked cutoff, it isn't shown and the row closes up.
   - The payslip peek covers it while open.
   - Attendance keeps its callout in its band.
5. **The register** (`DataTable`) in its table card, headed "Register" (or "Needs a look" while the callout's filter is on).

The callout is `LookCallout` and the register is `FlaggedTable`, both in `components/flagged-table.tsx`; they share `useLookFilter`. Rows that need a look carry `look: "yes"`. A Contributions only payslip's row shows the amber flag "Contributions only" instead of "Needs a look". A final payslip's row shows "Final pay · Resigned" (the separation reason, PAY-26), with " · Needs a look" added when it has a warning or blocker.

## Payslip peek

The register's payslip peek (DES-11), in `payroll/cutoffs/[id]/payslip-peek.tsx`:
- **Opening:** a plain click on a name opens that employee's payslip beside the register. A click with ctrl, cmd, shift or alt, or the middle button, stays a link to the full payslip page. Under 1024px there's no peek; a click opens the full page.
- **Layout**: a 420px card floating over the page, 12px in from the window's top, right and bottom edges: surface, a `hairline` border all round, 8px corners like every card, and the floating shadow (`shadow-float`). The page keeps its width, so the peek covers the register's last columns (deductions and net pay); the register's sticky header and totals bar keep working. While it's open the page behind is dimmed (`bg-backdrop`), with no blur; clicks pass through, so another name still opens its payslip. The dim fades in and out with the peek.
- **Motion** (the app's first, in `globals.css`): a click that opens the peek slides it in from the right with a fade (220ms, eased out, no bounce); closing by ✕, Escape or Back slides it back out (160ms), and it takes no input while it leaves.
  - A reload, a shared link or `[`/`]` to another cutoff opens it in place, with no slide.
  - Stepping to another employee keeps the panel still and fades the payslip over (120ms); the scroll position stays, so the same line stays in view.
  - With reduced motion turned on, all three are instant.
  - The name and buttons sit in a fixed 64px header, the payslip scrolls under it, and the three actions sit in a fixed footer.
  - The open row has the `active` tint, a 3px `navy-900` bar on its left edge, and `aria-current`.
- **Contents, read-only:** a header with only the employee's name (20px bold ink, cut short with an ellipsis; net pay is at the payslip's foot), then Previous (↑), Next (↓) and Close (✕) as quiet 44px squares with an 18px slate icon, like a dialog's close button, with tooltips and `aria-keyshortcuts`; the blockers and warnings in the notice-amber list; then the payslip body the full page uses (`components/payslip-sheet.tsx`).
  - Narrower than 512px (the peek, or a phone) the body puts its info one across, and each line's label and amount share the first line with the detail under them at full width; from 512px (the payslip page) label, detail and amount sit on one line; then Open full page (outlined; opens in a new tab), Attendance sheet and Payslip PDF (Payroll Export only).
  - Adjustments / others are made on the full page.
- **Payslip body groups** (page and peek): Earnings, Deductions, then **Adjustments / others**, always shown, before Net pay, so the payslip reads in the order its sum works. Each entry is Paid, Deducted or Other benefit (PAY-14) with its reason as the detail, then a total; with none, one "No adjustments / others" line at ₱0.00. SSS, PhilHealth and Pag-IBIG have no detail when this cutoff takes them, and "taken on the … cutoff" or "waits for …" when it doesn't. The PDF keeps its own layout.
- **Keys:** ↑ and ↓ move through the shown rows, in the register's search, filter and sort order, and stop at the ends. Escape closes. None of them act while typing in a field or select, in an open dialog, or with a modifier held. With no peek open, the arrows scroll the page as usual.
- **Address:** `?payslip=<employee id>`. Opening adds a history entry, so Back closes the peek; moving to another employee replaces it. A reload or a shared link reopens it. `[`, `]` and the cutoff list keep it, so the peek follows the employee to another cutoff. A peek for an employee who isn't shown (not on that cutoff's payroll, or hidden by the search or filters) closes.
- **Focus:** opening moves focus to the name, which takes no focus ring since it isn't a control; closing returns it to the row's link.
- **Payslip page header** (`payslips/[employeeId]/payslip-header.tsx`): a top row with the back link on the left and the cutoff switcher on the right, a hairline under it, then the title row.
  - The name is in the page title style, with the cutoff's status beside it (outside the `h1`, which the back-link trail reads).
  - The status is a **Status** mark (Components): a dot, green for Open, amber for In review, navy for Approved; Locked is grey with a lock icon in place of the dot.
  - Nothing sits under the name.
  - On the right of the title row, Attendance sheet (`btnOutline`, calendar icon) and Payslip PDF (`btnPrimary`, download icon, Payroll Export only).
  - Under 640px the rows stack.
- **Payslip page, other cutoffs:** the switcher is one joined 32px control: a chevron button, the same list button ("Nov 16–30, 2026 Current", the panel opening toward the left) and a chevron button, split by hairlines.
  - It works like Payroll's (`[` and `]`), with the employee fixed.
  - Every cutoff, the current one too, has its own address, `payroll/cutoffs/<id>/payslips/<employee id>`, and each switch adds a history entry.
  - Upcoming and open cutoffs show the live payslip; the subtitle's status is the only warning.
  - A cutoff the employee isn't on shows the header, the switcher and "No payslip in this cutoff".
- **What it covers:** docked over the page, the peek also covers the page header's actions (Export, Menu), the switcher row's callout, run button and Create new cutoff, and the register's filters while it's open. Escape or ✕ gives them back. Screen readers hear the panel as "Payslip: <name>".

## The payslip page

What the payslip body (page and peek) shows beyond the groups above.

- **Final pay heading** (PAY-26): a final payslip's body, on the page and in the peek, starts with one 14px semibold ink line, "Final pay · Resigned · Last day of work: September 2, 2026". Other payslips have none. The employee page shows where final pay stands in one 14px ink line under the header. Once final pay is approved, the line ends in a medium `text-link` download link, "Certificate of Compensation (BIR 2316)" (with Payroll Export), to the leaver's own 2316 worksheet.
- **Year-end tax on the payslip** (PAY-23): on December's second cutoff, or a leaver's final pay, the Withholding tax line keeps its place and its working reads "Tax on ₱261,050.00 for the year: ₱1,657.50, less ₱3,000.00 withheld", adding "(₱2,000.00 by the previous employer)" when there is one. A refund is a negative amount. The payslip PDF uses the same working.
- **Overtime on the payslip:** the hourly rate sits in 12px slate under the daily rate.
  - Approved overtime is an Earnings line above Gross pay, one part per rate ("2 h × ₱80.63 × 125%, 1 h × ₱80.63 × 260%"), and **Night differential** follows it when there is some ("1 h after 10 PM, 10% of the overtime rate").
  - **Night differential, regular hours** follows when it's above ₱0 ("4 h after 10 PM in regular hours, 10% of the day's rate").
  - The register's Night column, on screen and in the PDF, holds both; the register CSV has them in separate columns.
  - A minimum wage earner's tax line reads "Minimum wage earner: tax exempt", or "Minimum wage earner, on ₱3,000.00 taxable pay" when an adjustment ticked Taxable is taxed.
  - At year end it shows the year's working once the year has taxable pay.
  - An adjustment ticked Taxable says "taxable" after its reason; an other benefit says "other benefit".
- **Premium on the payslip** (PAY-17): DOLE's premium for work on a rest day or holiday is an Earnings line after Holidays ("2 days on a rest day or holiday, DOLE rates"), shown only when there is one; the PDF always lists it. The register has a Premium column beside Overtime (a dash for ₱0, widest screens only), the register PDF a Premium column, and the CSV Premium pay.
- **Leave on the payslip** (PAY-9): Annual leave and Sick leave are separate Earnings lines ("2 × ₱850.00"); the register counts them as one **Paid leave** part.
  - On December's second cutoff and a leaver's final pay, **Unused leave** ("3 × ₱850.00, annual leave not taken") is a line above Gross pay; the register has one **Leave** column beside Premium (widest screens only, a dash for ₱0): the pesos paid for annual and sick leave plus any unused leave paid out and the CSV adds Sick leave, Unused leave days and Unused leave pay.
  - On a leaver's final pay, **13th month** ("Basic pay for the year so far ÷ 12") is the next line, above Gross pay; the register has no column for it (it's in Gross), and the CSV adds 13th month pay.
- **Adjustments / others form** (payslip page, PAY-14, PAY-20): Type (Pay the employee, Deduct from pay), Kind (only that Type's kinds), Paid or deducted in, and Amount in a two-column grid, then Reason (its placeholder is the kind's example).
  - Type, Kind and the cutoff are choice lists at the 48px height of the text fields.
  - Under Reason, one 14px ink sentence says the tax choice ("Counts as taxable pay.", "Doesn't count toward tax.", "Lowers taxable pay." or "Doesn't change tax.") then "Usual for <kind>." in slate and a Change link.
  - Change shows the box ("Taxable pay", or "Lowers taxable pay" on a deduction) with a 12px slate hint, which adds "Usually ticked for <kind>. You changed it." when it differs.
  - "Other pay" and "Other deduction" show the box at once, unticked.
  - **Other benefit** has no tick and no Change link: one 14px ink sentence says it isn't taxed on this cutoff and the year-end tax adjustment taxes the year's 13th month and other benefits over ₱90,000.
  - **Unpaid days worked** and **Overpaid days** have no tick either: one 14px ink sentence says it counts as basic pay, like the days it pays (or takes back), in taxable pay, contributions and the 13th month.
  - Changing Type resets Kind and the tick.
- **Leave section on the payslip page** (leave-benefit ticket 03): a card after Adjustments / others, "Leave 2026", read-only: Annual leave and Sick leave side by side, each "3 of 5 left · 2 used" on a `rule` line. December's second cutoff and final pay add "3 unused days of annual leave are paid on this cutoff."
