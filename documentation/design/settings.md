# Design: Settings, holidays, employees and maintenance

Part of the [design system](../DESIGN.md).

## Settings pages

Work schedule and Deductions (payroll-menu ticket 05) use `SettingsSection` (`src/components/settings-section.tsx`):
- **Sections.** Each section has a hairline above it. From 768px up, the section's title (16px semibold ink) and a short slate line sit in a column on the left (15rem; on Payroll settings 28% of the section, at most 15rem), with its fields on the right; on phones they stack. Deductions has no cards; Payroll settings puts each group in a `SettingsCard` (below).
- **Saving:** a form that spans sections ends with a hairline, its message, then the primary Save button.
- **Day toggles** (rest days): seven 56 × 44px outlined buttons ("Sun" to "Sat") over real checkboxes. A chosen day is navy-800 with on-navy text.
- **Work day and breaks** (ATT-7, 2026-11-20): no boxes. A Morning row and an Afternoon row, split by a hairline. Each starts with a line: a small dot (notice-amber for Morning, navy-200 for Afternoon), the session's name in semibold, and its paid time in slate ("4h 15m paid": start to end less its short break, updating as times are typed). Under it, four time fields, four to a row where there is room (Payroll settings, below): Starts at, Ends at, then a hairline, Short break from, Until.
- **Grace period:** its own section, a 160px number field with "minutes" in slate inside it.
- **Night differential** (PAY-11): its own section after Grace period, a 160px number field with "%" in slate inside it, 10 to 100. Saved with the work schedule.
- **Deductions:**
  - **SSS, PhilHealth, Pag-IBIG:** one section each.
    - The left column says when the table in force started and how many brackets it has.
    - On the right, a "Show the 61 brackets" link opens the table (open from the start when it has five rows or fewer): monthly pay, employee share in ink, employer share and EC in slate, with column lines like every table.
    - A share is a peso amount or a percent.
    - Under it, "Versions" lists each version, newest first, between rule lines: "From Jan 1, 2025", "in force" or "upcoming" in slate, then an Edit link, or a slate lock icon and "Used by the approved cutoff ending …" once approved payroll used it.
    - Payroll Edit gets outlined **Add version** and **Upload CSV** buttons under the list.
    - With no table in force, a notice-amber line says payslips take ₱0 for it.
  - **Withholding tax:** one section after the three agencies. The left column names the BIR table in force and what taxable pay is. On the right, its six rows always show: taxable pay per cutoff, and the tax ("₱937.50 + 20% over ₱16,667.00"). Other versions and the no-table notice work as above.
  - **Minimum wage:** a section before Rates by kind of day. Each version, newest first between rule lines ("₱645.00 from Jan 1, 2026", "in force" or "upcoming"), then a daily rate field and a date; a quiet outlined "Add minimum wage" and Cancel show only once a rate is typed, and Cancel clears it. The message after saving names who was raised.
  - **Rates by kind of day** (PAY-11, PAY-13): a table of every kind of day with Work, Overtime, Late hour deducts and Night differential, as percents, from the same rates the payslip uses. Under it, "Where these come from", folded by default (a chevron opens it): one short plain-English paragraph per rule with its Labor Code article, and a last line pointing to DOLE's Handbook on Workers' Statutory Monetary Benefits. The late rule says it follows from DOLE's holiday pay rules rather than a written DOLE rule.
  - **Contribution and tax tables** (PAY-4, PAY-14): SSS, PhilHealth, Pag-IBIG, Withholding tax and the Annual tax table each have a **Brackets** dropdown (open when the table has 5 brackets or fewer) and, under it, a folded "Where these come from" in the same small style: one paragraph with the rule and its legal basis (RA 11199 and SSS Circular 2024-006; RA 11223 and PhilHealth Circulars 2018-0001 and 2020-0005; RA 9679 and Pag-IBIG Circular 460; RA 10963, RA 9504 and BIR RR 8-2018 and 11-2018 for both tax tables).
- **Payroll settings** (`/payroll/settings`, Payroll › Menu › Settings): one page in place of the separate Work schedule and Leave pages.
  - The groups go from this cutoff to what every cutoff uses, with the one destructive action last, each in a card (`SettingsCard`: a 16px semibold title on the left of a header line, a note on the right, then its sections, 20px apart).
  - **This cutoff** first (the cutoff the Menu was opened from, else the current one), its status on the right as a `Status` mark (a lock once Locked): a **Dates** row listing the Period, Pay day (with the weekday) and Pay month ("November 2026 · First cutoff") side by side, each a 12px slate label over a semibold value, with an outlined **Change dates** (opens the dialog) on the right while it's Open, or a line saying why the dates are fixed.
  - Then **Work schedule**, with a mist pill on the right summing up the saved schedule ("8h paid work · 1h unpaid lunch · 6 work days a week", paid work being both sessions less both short breaks), holding Rest days, Work day and breaks, Grace period and Night differential.
  - Then **Leave**, "Regular employees" on the right (Days a year: Annual leave and Sick leave; Hired during the year: 12 month fields, six to a row).
  - Each group's Save and Cancel show only once a field differs from what's saved; Cancel puts the saved values back.
  - Last, for Payroll Delete, **Cutoff management**: one card with no title.
  - **Current cutoff** (while it's Open): "Archive this cutoff" with a slate line and a red-outlined **Archive cutoff** (Iconoir Archive, with a confirm).
  - Below a hairline, **Archived cutoffs** with the count on the right, then a row per archived cutoff: the period in semibold, "Archived" and the date in slate, and a quiet **Restore** (Iconoir Undo, with a confirm).
  - Section labels are 12px semibold uppercase slate.
  - The card is hidden when there's nothing to archive or restore.
  - Without Payroll Edit the fields are disabled with a line saying so.
  - The page has no width cap.
  - From 1280px the settings take 70% and **Workflow approval history** (for the same cutoff) 30%, 24px apart.
  - Time fields stop at 48rem in all and month fields at 42rem.
  - Where the fields have less room, times go two to a row (under 36rem) and months three to a row (under 28rem).
  - The history is a card that stays in view; below that it follows the settings.
  - Its header has the period on the right.
  - Moves are grouped by day, newest first: the time in slate, then the move in semibold ("Sent for review", "Approved", "Locked", "Sent back to Open", "Approval undone") with "by" and the admin on the line under it.
  - A move back is notice-amber with an Iconoir `Undo`.
  - A note shows under it as "Reason: …".
  - With no moves it says "Nobody has moved this cutoff yet."
- **Employer** (`/employer`, its own screen in the sidebar between Admins and Roles, Iconoir `Building`, PAY-25): one card laid out like the employee details card, each section showing its saved values with its own **Edit** (Cancel and **Save changes** when open, "Saved." after).
  - "Tax details": registered name, business name, TIN, registered address (two columns), ZIP code and RDO code, three to a row from 1024px.
  - "Agency numbers": SSS employer number, PhilHealth employer number and Pag-IBIG employer ID, three to a row, printed on the remittance PDFs.
  - "Payslip signatures": Approved by (Proprietress) and Prepared by (Payroll Administrator), two to a row, each a list of live admins with "Nobody (a blank line)" first.
  - "Office place" (ITIN-8): the Google place each new itinerary starts and ends at, shown as the itinerary place line (below). Edit opens Google's search box. Without the browser key the section says "Google Maps isn't set up yet." and saving keeps the saved place.
  - Only the Super Admin gets Edit; without Users View the lists show only the current signers.
- **Deductions** (`/payroll/deductions`, laid out like Holidays): full width with no page box.
  - Rows on the left, each under a hairline and read left to right: the name and one slate line, then the table in force (at most 42rem wide), then its versions (Edit while no approved cutoff used it) with Add version and Upload CSV.
  - The tables lead: their names are 20px bold with more air around the row, while Minimum wage sits back with a 14px semibold name, a 12px slate line and tighter spacing.
  - Versions are 12px slate (the version in force in ink), and Add version and Upload CSV are quiet links with their 14px icons, not buttons.
  - The rows, in order: SSS, PhilHealth, Pag-IBIG, Withholding tax, Annual tax table (the BIR yearly table the year-end adjustment uses, laid out like Withholding tax, PAY-23), Minimum wage (the minimums, with the add form on the right) and Rates by kind of day (the table across both columns, its sources under it).
  - The three parts are 10rem, the rest and 14rem from 56rem of the area's own width (a container query), and 13rem, the rest and 17rem from 72rem; narrower, they stack.
  - SSS's 61 brackets stay folded.
  - On the right a rail (20rem, 22rem from 1280px) that stays in view, under a 16px bold **Compute pay** heading like the Holidays rail: one panel with two tabs as the house segmented control (a `line` border, the chosen tab `navy-900` with white text), and one daily rate (starting at today's minimum wage) under them that both share.
  - **Overtime pay** takes the kind of day, overtime hours, hours after 10 PM, and late and undertime minutes, and leads with a headline figure, "Overtime and night pay" over the amount at 30px in `pay-net` green between hairlines, with the late and undertime it loses in slate under it; then the hourly rate, overtime pay, night differential, late and undertime, each with its working in slate ("₱80.63 × 2 h × 125%").
  - Monthly deduction leads the same way with Take-home pay.
  - **Monthly deduction** adds paid days (26), showing the month's pay, then SSS and Pag-IBIG on it, PhilHealth on the basic salary (rate × 26) with EC under SSS, employee and employer side by side, and withholding as two equal cutoffs.
  - **How the month is split** folds out under it.
  - It saves nothing.
  - On phones the rail comes after the blocks.
- **Editing a table** (`/payroll/deductions/[table]`): a "Starts on" date, then one row per bracket of 36px fields, right-aligned figures, with a slate row number and a ghost ✕ to remove the row.
  - A share is an amount with a ₱ or % select beside it.
  - The last row's Pay to shows "and up" as its placeholder.
  - **Add row** under the grid; the row checks' messages show together in the danger box, one per line; **Save table** and **Cancel** sit after a hairline.
  - A new version starts as a copy of the rows in force.
  - A locked version shows an empty state instead.
  - While there are unsaved changes, leaving by a link (Cancel, the back link, the sidebar) asks "Leave without saving?" first, and reloading or closing the tab gets the browser's own warning.
  - The browser's Back button isn't caught.
- **Uploading a table** (`/payroll/deductions/[table]/upload`): "Starts on", the file field and an outlined **Download template** in one row, then a slate line naming the columns. A file that fails shows its row-numbered problems in the danger box and "Nothing is saved." A good file shows a preview table, columns as in the template, figures formatted as saved (₱, %, "and up"), with column lines. **Save as new version** stays disabled until there's a preview. On the withholding table the file field says "CSV or PDF file" and takes the BIR's PDF too.

## Holidays

`payroll/holidays` (payroll-menu ticket 04): admins come here mostly to look up what a day pays, so the year's calendar and a pay rail share the screen, at full width with no page box.
- **Header:** "Holidays for 2026", a sub line counting all three kinds, then the outlined year switcher from Reports and **Add holiday** as the primary.
- **Layout:** the calendar on the left and the rail on the right (20rem, 22rem from 1280px), both starting on one line under 16px bold headings; the rail stays in view while the calendar scrolls. On phones the rail comes first.
- **Calendar:** sized by its own width (a container query): one month across, two from 30rem, three from 44rem, four from 56rem and six from 84rem, so a 1920px screen shows the year in two rows. Each month sits under a hairline: a 14px semibold name, one-letter weekdays (rest days in `placeholder`), and 28px-tall day cells, so wide columns don't make tall squares. Today has a 1px `entered` ring.
- **Kinds:** a regular holiday is solid `holiday-ink` with surface text; a special non-working day is `holiday-bg` with `holiday-ink` text (the day strip's holiday look); a special working day, a normal paid day, is only a dashed `line-strong` outline. The legend (the kinds and Today) sits in the Calendar heading's row, so the calendar ends with December; there's no "click a holiday" hint. 
- **Each month names its holidays** under its grid, so there's no separate list: a dot in the kind's tint, the day number in slate and the name (past ones in slate), cut short with an ellipsis, with the full name and kind on hover and read to screen readers. Remove shows on hover or keyboard focus with a mouse, floating over the end of the row so the name keeps its width, and always on touch screens; it stays while it shows an error.
- **Clicking a holiday**, in the grid or its month's list, puts its kind of day into Compute a holiday (a regular holiday on a Sunday becomes "Regular holiday on a rest day"), rings that day in `link`, and names it under Compute a holiday.
- **Compute a holiday** (the rail's first panel, a hairline-bordered surface): a daily rate (starting at today's minimum wage), the day, and Whole day, Half day or Not worked as a segmented control; the result shows "₱1,500.00 × 130% = ₱1,950.00" in a `copy-2` band, read politely to screen readers. It saves nothing.
- **Holiday computation table** (under it; was "Pay by day"): every kind of day (an ordinary working day; Rest day (Sunday), named from the rest-day setting; a special non-working day, alone and on a rest day; a special working day; a regular holiday, alone and on a rest day) with what a whole day, a half day and an unworked day pay as a percent of the daily rate, zero in slate, and the selected row tinted `copy-2`.
  - Under it, **More rules** opens the notes: no work, no pay on special days, the absent-before rule, half days, no leave on days off, and what isn't built yet against DOLE (double holidays, overtime at rest-day and holiday rates, night differential).
  - The percents come from the payslip's own premiums (`lib/holiday-pay.ts`), and a test checks every row against `computePayslip`.
- **Add holiday:** a dialog like Create new cutoff, with the date picker (it names holidays already on a day and marks rest days), the name, and the kind as three radio buttons. It closes once the holiday is added, and the message shows under the button.

## Employees

- **List:** heading like Attendance's: "Employees" with no page icon and no line under it, then quiet Departments and Archived buttons (no count) and the Add employee primary.
  - Below the heading, Headcount and By department sit in two of Payroll's totals cards, in the same row as Payroll and Attendance: under 1024px of row width it scrolls sideways, and from 1024px the two cards share it equally.
  - Headcount is a tree.
  - One slate trunk runs from the total on payroll straight through the middle to a short spine, and curved links branch from the spine to two columns of departments, so the tree is half as tall as one list.
  - The right column takes the larger half; when the rows are odd, the left column's middle row stays empty for the trunk.
  - Unassigned employees get a branch when needed.
  - Each link is in the department's colour and as thick as its headcount, and pointing at a department fades the others.
  - The tree's 12px labels fill its card's height, at least 22px a row.
  - By department shows one tile per person on payroll, grouped by department colour.
  - The legend flows into columns beside the waffle in a 128px chart area.
  - Point, tap or use the arrow keys to inspect a chart.
  - Then the table: Employee, Employee no. (from 1024px), Job designation, Department, Employment type (from 768px, with a filter), Hired (from 768px) and the daily rate for admins who can see pay.
- **Employee form:** four sections.
  - Personal information: the three names, Birthday (its calendar has a year list), Sex and Civil status.
  - Contact and residence: Home address and Contact number, side by side from 640px, both required.
  - Employment details: Employee number, Department, Job designation, Employment type, Hire date, then Status.
  - Job designation lists the picked department's active designations; it's disabled ("Choose a department first") until a department is picked, and clears when the department changes.
  - For admins with Employees Create, its last choice is **Add new**, which opens a small field under it with Add and Cancel buttons (Enter adds, Escape cancels).
  - The new designation is added to the department and selected, and the rest of the form keeps what was typed; an error such as "That department already has this designation." shows under the field.
  - Government ID numbers follow.
  - Choosing Separated adds **Reason** (a required dropdown, "Choose a reason" until chosen) and **Last day of work** (a required date) right after Status; any other status hides them and sends neither.
  - Every dropdown is the shared choice list (`ChoiceField`).
  - Every field is required except Middle name, which says "(optional)".
  - The form turns off the browser's own checks, so every error comes back from the server and shows the same way, under its field; after a failed save the first field with an error gets focus.
  - Employment type is a required dropdown ("Choose a type" until chosen), with no hint line.
- **Employee page layout:** from 1280px the details card and the Compensation card split 70:30 with a 20px gap, top-aligned, each as tall as its content; below that the Compensation card follows. The cards sit 16px under the header.
- **Employee details card** (the employee page): the same four sections, each showing its saved values (a 12px slate label over a 14px medium value, "Not set" in slate when empty) with an **Edit** on the right of its heading, styled like the attendance sheet's Edit as text only (a quiet link-coloured button, no icon).
  - From 1024px the sections use three columns: Personal information is the three names, then Birthday, Sex and Civil status; Contact and residence is Home address across two columns and Contact number; Employment details shows Employee number, Job designation and Department, then Hire date, Employment type and Status (its open fields keep Department before Job designation, which depends on it); Government ID numbers use two columns.
  - Sections are 16px apart, values 16px apart.
  - Edit opens that section's fields with Cancel and **Save changes** at its bottom right; opening another section or Cancel drops what was typed.
  - A save sends every field, and a section with an error opens by itself.
  - "Saved." shows in slate under the section after a save.
  - Government ID numbers show only their last four digits ("••-••••870-2") until the quiet eye button beside Edit shows them all (Iconoir `Eye` / `EyeClosed`).
  - Status shows as a `Status` micro-dot.
  - Without Employees Edit, or for an archived employee, there's no Edit.
- **Compensation card** (the employee page, side column, Payroll View): one card holding the rate, Previous employer, Cash advances, Government loans and Deliveries, each under a rule.
  - The rate part: "Daily rate" with an outlined text-only **Add rate** for Payroll Edit, "Current daily rate" in 12px slate, the rate at 30px semibold, "Effective Jan 1, 2026" in 12px slate, then **Rate history** under a rule: a flat list, newest first, one row per rate between rules with the date on the left (the rate in force gets "Current" in 12px slate under it), the rate right-aligned in medium tabular figures, and a quiet slate Archive on the far right (with a confirm).
  - Add rate opens a mist box under the history with Daily rate and Starting on side by side, a slate hint that past cutoffs keep their rate, and Cancel and Add rate at its bottom right.
- **Add employee:** full width like the employee page. From 1280px the form is two cards: the four sections on the left, and a 380px Daily rate card on the right with Daily rate and Starting on, one under the other (side by side when the card sits below the details), both required, then the Add employee button. Below 1280px the Daily rate card follows the details. Without Payroll Edit there's no rate card and the button stays in the one card.
- **Previous employer** (PAY-23): in the Compensation card after the rate: "Previous employer" with the year in 12px slate beside it. It applies to someone hired during the tax year, or when figures were saved. Otherwise it reads "Not applicable for this tax year." in slate with no action. When it applies: a 12px slate line naming the BIR 2316, then Taxable pay and Tax withheld as two flat rows (slate label, amount right-aligned), or "None entered." in slate. Payroll Edit gets Enter figures (Change figures once saved), which opens two peso fields with Save and Close.
- **Cash advances** (PAY-6): in the Compensation card after Previous employer: "Cash advances" with the total in 16px semibold on the right of the heading, "1.5 days · 1 cutoff" in 12px slate under it, then each cutoff, newest first (the period as a link to that attendance sheet, the days and note in slate, the amount on the right), or "None yet." in slate.
- **Government loans** (PAY-4): in the Compensation card after Cash advances, the same rows as Deliveries: the kind, then "December 2026 to November 2027 · 12 months left" in 12px slate, the monthly amount on the right with "a month" under it, then Archive for Payroll Edit. Active loans first, or "None yet." in slate; archived ones under a 12px slate "Archived" label with Restore. Payroll Edit gets Add loan, which opens Kind, Monthly amount, and First and Last month as month fields side by side.
- **Deliveries** (REC-7): only for Payroll Approve, last in the Compensation card.
  - "Deliveries", one ink line ("None yet." or "2 deliveries recorded."), then a compact list, newest first: the date in medium weight with its note in slate under it, and Archive (with a confirm).
  - An archived one shows "Archived" after its date in slate with Restore.
  - An outlined text-only **Add delivery**, matching Add rate, on the right of the heading opens the form inline under the list, with no box or rule: Date and an optional Note stacked, whose hint asks for what was received and no medical details, then Cancel and Add delivery at its bottom right.
  - It closes after a save, with "Delivery added." in slate, or after Cancel.
  - "None yet." is slate.
  - An archived employee's card is read-only.
- **Personal information** (REC-7) in the employee form: the three names, Birthday, then Sex and Civil status (both start on "Not set"). Civil status ends with Solo parent; choosing it shows Solo parent ID number and ID expires on, both optional. A notice-amber box with a warning triangle shows above the form when a solo parent's ID is missing or expired.
- **Maternity leave** (PAY-27) follows for a woman, or when a period was recorded: each period, newest first, as "Mar 2 – Jun 14, 2026 · 105 days" with "Filed with SSS Feb 20, 2026 · Advance due by Mar 22, 2026" in slate under it and Archive (with a risky confirm saying her days are archived too); an archived one stays in slate with "Archived" and no button.
  - Under a live period without pay, an outlined **Add maternity pay** opens the form inline (no box): SSS maternity benefit (a text field) and Pay on (a `ChoiceField` of the open cutoffs, oldest first, the first chosen), then Full pay for the period and Salary differential (a dash until the benefit is valid) as right-aligned figures, and Cancel and Add maternity pay at its bottom right; the confirm names the cutoff, both amounts and that the period then can't change.
  - With no open cutoff it says so in slate instead; with a day missing a rate, a danger line says to add her rate.
  - Once paid, the slate line reads "SSS benefit ₱63,000.00 · Pay added to the Mar 1–15 cutoff" and there's no Archive.
  - An outlined **Record leave** on the right of the heading opens the form inline under the periods: First day, Length (a `ChoiceField`: 105 days; 120 days with "Solo parent" under it; 60 days with "Miscarriage or emergency termination") and Filed with SSS on, with a slate hint that every working day becomes Maternity leave at ₱0 and replaces what's there, then Cancel and Record maternity leave at its bottom right.
  - It closes after a save or Cancel.
  - "None recorded." is slate.
  - It shares one card with Confidential leave under the Leave table, each part under a rule; the card hides when neither shows.
  - An archived employee's card is read-only.
- **Archive employee** (the employee page, last in the main column, Employees Delete): one compact card row, 12px top and bottom. "Archive employee" in 14px semibold over one 12px slate line on the left, and a red text **Archive employee** on the right (with a risky confirm). Once archived it reads "Archived employee" with an outlined **Restore employee**.
- **Employee page:** the title is the name; the line under it gives the employee number, job designation, department (plain text), then the status as a `Status` micro-dot (Active green, On leave amber, Separated and Archived grey).
  - Its **Leave** table (PAY-9, PAY-27) sits in the main column under the details form, for anyone with Payroll View: a `DataTable` headed "Leave 2026" with Kind, Allowed, Used, Left and Days taken ("Jan 14, May 2", a dash when none).
  - Annual leave and Sick leave always show, with a slate note after the kind when the allowance isn't the yearly days ("Fewer days for the hire month", or "Allowance set: <note>").
  - For Payroll Approve only, each statutory kind shows when the employee qualifies or took some that year; Paternity leave's note is "Per delivery"; Solo parent leave's note is the ID warning, or "Opens 6 months after the hire date"; Confidential leave's note is "Includes extra days" when an extension counts; Special leave for women shows only when some was taken that year, with "Up to 2 months from the first day" as its note and a dash for Allowed and Left.
  - Maternity leave allocation shows the same way, with "7 days per delivery, ₱0 for now" as its note.
  - Under the table, when Confidential leave shows, **Confidential leave** (its extra days for the year) opens the card under the table.
  - It lists each extension as "5 extra days · <reference>" with Archive or Restore (with a confirm; archived ones in slate), or a slate "None. A protection order can give more than 10 days."
  - An outlined **Add extra days** on the right of the heading opens Extra days and Protection order reference inline, with Cancel and Add extra days at the bottom right; it closes after a save or Cancel.
  - The hint asks for the reference only, no case details.
  - An archived employee's list is read-only.
  - Under 768px of table, Days taken opens from the row's Details.
  - It's read-only: leave is used on the attendance sheet and the days are set for everyone in Payroll settings (2026-11-12).
- **Archived:** a plain table with the department tag and the archive date, and a quiet Restore button per row.
- **Departments:** list and detail in one card, centred on the page (2026-12-09). On the left, every department's tag and headcount (current staff: not archived, not separated), the chosen one marked with a mist fill and a thin rule outline; an Add field for Employees Create, which opens the new department; and a closed **Archived departments (n)** with a quiet Restore and, while no employee belongs to it, a red **Delete department** (REC-1). The chosen department is in the address (`?department=<id>`); none chosen shows the first. Below 768px the list sits above the detail. On the right: the department name, its colour dot right after it, and a quiet **Edit** at the far right of that row that opens a rename field for Employees Edit (a compact 32px field with Save and Cancel; Enter saves, Escape cancels, and focus goes back to the button). The colour dot opens the swatches; a choice saves on click. Then a table of active job designations: name, **Held by** (up to four initials and "+n"; clicking them lists every name, and the count and first three names are read out), a **Field staff** checkbox saved on change (the tick moves at once and goes back if the save fails; a 44px target under 768px), and in the last column a quiet **Edit** that opens the same rename field in the name cell and a slate **Archive** that turns red on hover (with a confirm). Under the table a quiet **+ Add job designation** opens a compact field for Employees Create; it stays open for the next name. Archived designations show in slate under the table, each with a quiet Restore. Last, above a thin rule: the field staff and office counts and a link to the department's employees (`/employees?department=<name>`), with a red **Archive department** (with a confirm) at the right. Without Edit, names and the field staff mark are plain text. Every error shows under its own control. A success shows as the change itself: the new name, tick, colour or row. After an Add, focus goes back to its field.

## Maintenance

Maintenance sits below Employees. The toolbar switches between Active and Archived and includes search, category and status filters. The equipment cards scroll sideways with arrow buttons, keyboard arrows or a swipe. Each card shows the equipment photo, last repair, next maintenance and status. A unit without a photo has a **No photo** placeholder.

**Open details** opens a drawer on the right and a full-screen panel on phones. It shows reported problems and service history, with receipt links and the actions the admin can use. Admins can choose a photo when adding equipment and change or remove it later if they have Maintenance Edit.

The category dropdowns group categories under Vehicles, Office equipment and Field equipment headings (`<optgroup>`). Vehicle forms add fuel type and odometer fields. Logging scheduled maintenance on a passenger car shows the PMS mileage and a checklist: one row per task, labelled "task · action", with a mark dropdown. Found a problem opens a description field. In the service history, the checklist folds under the entry and shows each mark as a Status (green Done, amber Not done or Found a problem, grey Not applicable).
