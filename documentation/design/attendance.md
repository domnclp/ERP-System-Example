# Design: Attendance screens

Part of the [design system](../DESIGN.md).

## The Attendance cutoff page

`attendance/cutoffs/[id]` follows the Payroll page (ticket 07), so moving between the two barely changes the heading: "Attendance for October 16–31, 2026", with no page icon and no line under it. Actions: **Unused punches (N)** (secondary, Iconoir `FaceId`, for Payroll View), then, while the cutoff is Open, **Import CSV** (primary navy, Iconoir `PageUp`) and **Fill in present days**. Fill in present days shows only on local test data, never on the website. The cutoff switcher is Payroll's, list panel and `[` and `]` keys included.

- Under it, the **chart cards** (`AttendanceBand`): Payroll's three totals cards (`BandCard`, design/payroll.md), the same row in the same place, so switching pages barely moves anything.
- From 1024px of row width they are three equal columns of one height; below that they stay in one row that scrolls sideways, each snapping to its start with the next one's edge showing, with no scrollbar on phones.
- Each card opens with a 16px semibold ink heading, the same as Payroll's cards; the day-by-day headline and the donut's middle still outrank it.
- The day donut is the Deductions card's: in a card 404px wide or less its legend is hidden on screen and the ring takes the space.
1. **The day**, as Payroll's donut: "Today, Nov 12" on the current cutoff, "Last working day, Oct 31" on a past one, "Starts Nov 16" on one that hasn't started (then just "14 people expected").
   - It counts the people expected to attend as On time (`chart-teal`), Late (`chart-saffron`; a half day counts by its time in), Absent (`pay-less`, the brand burgundy) and **No entry yet** (`chart-coral`) for today; once a day has passed, an empty day counts as Absent, an absence waiting for a decision (ATT-6).
   - The middle says "12 of 14 came in".
   - People on leave aren't counted, and nothing under the chart mentions them.
   - On a rest day or holiday the column says so and counts any day-off work.
2. **Arrivals, day by day**: a column for every working day of the cutoff (a 12-day cutoff always shows 12, even when only 4 have passed).
   - Days still to come are dashed outlines with no fill.
   - Each filled column is full height and split among the people expected that day: On time, Late, Absent (empty days included once they pass) and No entry yet, in the day donut's colours and counted the same way.
   - The headline is the latest day: "12 of 14 came in", with "Today, Nov 12 · 2 late, 1 absent, 3 no entry" under it (on time is the headline less the late ones, zeros are left out, and a day with no gaps reads "all on time").
   - The line is kept short and wraps in its own column, so the legend stays beside it.
   - The legend sits beside the headline in two rows, so the 96px columns keep the band no taller than the donut; the first date, "5 of 12 days" and the last date sit under the columns.
   - A day still to come reads "Not yet" in the headline.
   - Pointing at a day, tapping it, or focusing it (one tab stop, arrow keys between days, Escape to leave) puts that day in the headline and fades the other columns, the same as Payroll's charts.
3. **Ready for review (N)** (while Open), N being the people who need a look: the first three.
   - Each has their department's colour dot, their name linking to their sheet and the reason in slate ("3 requests waiting · 1 missing time").
   - A muted row under them says "and N more people…", then **Show all N in the table** with a north-east arrow in blue text sets the same `?look=yes` filter as the table (it reads **Show everyone** while on).
   - With nobody to check: "Ready to send for review." in green with a link to send it in Payroll.
   - Past Open, the column is **Review**: the cutoff's step, who moved it there and when ("Approved by Juan Dela Cruz, Nov 11, 2026, 3:01 PM."), and a link to the cutoff in Payroll.

Then the attendance table.

## Unused punches

`attendance/cutoffs/[id]/unused-punches`: a back link to the cutoff's Attendance, the heading "Unused punches" with "For Nov 16–30, 2026. Punches the terminal sent that didn't fill a day. Use them to check times typed by hand.", then one `DataTable`, newest first: Day, Time, Employee (linking to their sheet, or "No employee" for an unknown User ID), User ID and Reason (filterable: Outside the punch windows, Unknown User ID, Day entered by hand or imported, Time typed by hand, Cutoff past Open, Field staff). Look only (ATT-11). With none, the empty state "No unused punches".

## An employee's attendance sheet

- `attendance/cutoffs/[id]/employees/[employeeId]`: an editorial page with no containers around its top half.
- The summary sits on the page ground: six figures (Days worked, Half days, Leave, Absent, Late, Undertime), each a 12px slate label over a 24px 600 number, split by hairlines, with one hairline under the whole row.
- A zero is slate; a nonzero Absent is `att-absent` and a nonzero Late or Undertime `att-late`; the rest are ink.
- Under it, **Attendance** is one sheet edited together (`DaySheet`), its day rows straight on the page.
- Each day is a soft row: white, a `hairline` border, 8px corners, 8px apart, its cells centred top to bottom.
- The columns share the width 10%, 15%, 15%, 15%, 15%, 23% and 7% (a long cell can still widen its column; under 56rem the sheet scrolls sideways).
- Every column starts at the left, its heading too; the Edit button sits at the right.
- It shows **Date** ("Nov 16" 600 over the weekday in 12px slate), **Attendance** (a compact choice list, 32px, its label in 500 and a muted colour: Present `att-present`, Half day `att-late`, Absent `att-absent`, leave `tag-ink`, Holiday `holiday-ink`, Rest day slate; plain text when the day can't be edited), **Morning** and **Afternoon** ("7:30 AM – 12:00 PM", with "+1 day" in slate for a Next day time out, a dash when the times are locked), **Input** (slate: Manual entry, Imported, Attendance terminal, Automatic, or a dash when nothing is saved), **Notes / remarks** (the note, two lines at most, or a slate **Add note** button that opens the editor at the note) and a borderless **Edit** action with a 14px outline `EditPencil`, both in Link Navy at medium weight, no resting fill or shadow, and a faint `tag-bg` tint (50%) on hover.
- It keeps the padding, touch area and visible focus outline of the shared row button.
- Edit opens one editor joined to the row: the row's lower corners square off, the row and editor both use the white `surface`.
- They share a cool-gray `hairline` border, with one hairline between them and no extra line above the editor heading.
- Editor field labels use `slate`; fields and outlined buttons use quiet `hairline` edges, fields keep white `surface` backgrounds even when disabled, and focus and validation keep their usual colours.
- Apply changes stays navy.
- No shadows or extra containers.
- It holds "Edit attendance · November 16" (14px 600), then Attendance, Morning in, Morning out, Afternoon in and Afternoon out side by side (two columns on small screens, one on phones), Notes / remarks as a two-line text area, and a footer with "Changes are pending until saved." (12px slate), **Cancel** (outlined) and **Apply changes** (primary).
- The button turns into an outlined **Close**.
- Edits show in the row as they're typed; Apply changes and Close keep them, Cancel and Escape put the day back as it was when the panel opened.
- Only one panel is open at a time.
- The attendance is picked from a choice list (components.md › Choice lists); the times only measure late, undertime and overtime (Super Admin, 2026-11-20).
- The times stay locked until Present or Half day is picked.
- The same muted status colours appear in both attendance fields and the open list; unavailable choices stay slate.
- Subtext wraps within the list and is trimmed to two lines, with its full text available on hover, so long Paternity leave explanations never cause horizontal scrolling.
- Each choice has a line under it: Present "Whole day", Half day "Morning or afternoon only", Absent "No work, no pay", Annual leave and Sick leave "Paid · 3 days left" (the employee's balance less days picked but not saved; with none left the row reads "No days left" and can't be picked), Holiday "Paid without work", No entry yet "Nothing saved", Rest day "Day off", Not worked "No work, no pay".
- The list per kind of day, the first choice being where it starts:

On the admin's own record (ACC-3), the sheet is read-only: the header says "read-only", the entry and decision controls are hidden, and an amber status notice (`notice-bg`, `notice-ink`, a 16px WarningTriangle) sits above the sheet: "You can't enter or decide your own attendance. Ask another admin with Attendance access."

| Day | Choices |
|---|---|
| Working day, or special working day | No entry yet, Present, Half day, Absent, Annual leave, Sick leave |
| Rest day | Rest day, Present, Half day |
| Regular holiday, on a rest day or not | Holiday (set by itself once the day passes), Present, Half day |
| Special non-working day | Not worked, Present, Half day |
| Special non-working day on a rest day | Rest day, Present, Half day |

- The afternoon's Out has a **Next day** tick under it in the panel ("Next day: time out after midnight", 12px `ink`, a 16px navy-800 checkbox) while the times are open; tick it for a time out after midnight, up to 7:00 AM (ATT-6).
- The overtime under the list counts across midnight, and the day shows no undertime.
- Save refuses a time out earlier than the time in without the tick ("Tick Next day for a time out after midnight.") and a next-day time out after 7:00 AM ("A next-day time out must be 07:00 or earlier.").
- The import preview's Check column reads "Next day" (slate) for a row whose afternoon time out is earlier than its time in, and shows the same 7:00 AM message (danger) as a row problem.
- A field-staff row reads "Field day" (or "Field day, Next day"), and one with morning_out or afternoon_in filled shows "Field staff have one time in and one time out. Leave morning_out and afternoon_in empty." (danger).
- The line under the file field says field staff put the time in under morning_in and the time out under afternoon_out.

A **field day** (ATT-6) has one cell across the Morning and Afternoon columns: its time in to time out ("2:00 PM – 10:00 PM", "+1 day" in slate after a next-day time out), with "Field day" in 12px slate under it. Its panel has **Time in** and **Time out** in place of the four session times, with the Next day tick under Time out. Its Half day choice reads "4h expected" (half the paid hours) in place of "Morning or afternoon only". It never shows late; its undertime under Notes / remarks counts against 8 hours (4 on a half day) as the clerk types. Office days look as before.

- Half day is one choice; the session whose times are typed is the one worked ("Half day · morning" under the list).
- Present with a session empty is flagged "Missing time in and out" and its empty times get the `notice-ink` edge.
- A Half day with both sessions filled shows "A half day has one session." in 12px 500 `notice-ink` under the list, and Save refuses it: "A half day has one session. Clear the other session's times or pick Present."
- Absent, Annual leave, Sick leave, Holiday, Rest day and Not worked empty and lock the times.
- Under the attendance in the row, in 12px, go what the day counts as when it says more than the choice ("Half day · morning", Absent for an empty day) and "waits for approval" in `notice-ink` when it does.
- The day's late or undertime (`att-late`) and overtime (`att-overtime`) lead its Notes / remarks, each followed by a hairline-coloured bar: "1h overtime | Rush delivery", or "30m late | 2h overtime | Add note".
- A changed day's row takes the `active` tint.
- A day that makes the Attendance page say "Needs a look" is highlighted: the row takes `notice-bg`, the reason shows under the date in 12px 500 `notice-ink` ("Entered on a day off"; "Missing time out"; joined with " · " when there are two), and the field to fix gets a `notice-ink` edge (the attendance list for the first two, the empty time of the session with one time for the third).
- It follows what's on screen, so it clears as soon as the day is fixed, before Save.
- The rules are `dayLook` in `lib/attendance.ts`, the same ones the Attendance page counts.
- Under the reason, a saved Present day missing a time shows **Mark as checked** (12px 500 `link`) for anyone with Payroll Edit while the cutoff is Open (ATT-8).
- It saves at once, on its own; the highlight goes, and the line reads "Checked by Juan Dela Cruz, Nov 10, 3:04 PM · Undo" in 12px slate.
- The mark counts only while the day shows what was saved, so editing the attendance or times brings the highlight back, and saving the change clears the mark.
- Nothing saves until **Save**, in a bar stuck to the bottom of the window at the card's foot: "3 days changed" (or "No changes") on the left, then Cancel (quiet) and Save (primary), both off until something changes.
- On Save, the cursor shows a wait indicator only while a save is running.
- Save writes every changed day at once, all or none, and says "Saved 3 days."; a refusal names the day ("October 19: Time out must be after time in.").
- Cancel puts every day back as it was saved.

**Holidays on the sheet** (PAY-17, Super Admin, 2026-11-09): a regular holiday that has passed, with nothing entered, shows **Holiday** already chosen and "Automatic" in the Input column. It isn't a change, so it doesn't count toward Save. When they were Absent on the last working day before it, the day stays empty and the line under the date says "Not paid: absent the working day before" in `danger`. On a regular holiday the attendance list is Present, Half day and Holiday, without Absent, Annual leave or Sick leave.

**Rest days on the sheet**: a rest day starts on "Rest day"; picking Present or Half day records work on a day off. The list adds Holiday on a regular holiday, never Absent. Under the date it says "Rest day", or both facts for a holiday on a rest day: "Rest day · All Saints' Day (special)". The choices come from `dayChoices` in `lib/attendance.ts`.

- **Leave on the sheet** (PAY-9): Annual leave and Sick leave are offered only for a regular employee, and only on working days, so a special non-working weekday offers Present, Half day and Absent, and a rest day Present and Half day ("Nov 1 is All Saints' Day, not a working day. Leave is only for working days." if it's tried another way).
- A leave day past the balance is refused at Save with the database's words ("No sick leave is left for 2026.", "Only 1 day of annual leave is left for 2026."), and nothing is saved.
- The sheet no longer shows a leave count; balances are on the employee page and the payslip page.
- Holiday isn't offered on any other day, including a special non-working day (no work, no pay).

- **Requests on the attendance sheet** (ATT-9): two cards under Days, **Attendance requests** (Overtime, Undertime, Late, Half days, Absent, Day off work, then Cash advance, with Add cash advance under it) and **Leave requests** (a tab per leave kind that can be picked on the sheet, shown even at 0).
  - Each card's heading row ends with an amber "N awaiting review" with a dot, or a slate "No pending requests".
  - A tab shows its count after the label only when there are requests, amber and bold while any wait.
  - The first tab with a waiting request opens, then the first with any request, then the first tab.
  - One line under the tabs gives the tab's rule.
  - The table has Request date (Leave date), Duration (Session, Day or Amount where that fits), Reason, Decision and Actions, on a `mist` header row, with a "3 requests" count under it.
  - Request date shows the day in 600 and the entry trail under it.
  - Reason shows the note, then the approver's reason under it when it differs ("No reason given" when there's neither).
  - Decision shows the outline-icon status (clock amber for Waiting, check navy for approved or allowed, cross grey for rejected), the name and time, "Decision undone at …" after an undo, and the replacement status if rejected.
  - A waiting row has one navy **Review request** button that opens the review dialog (components.md › Dialogs); a decided row has a quiet **Undo** that asks first.
  - A waiting cash advance also has Remove.
  - An empty tab shows a Calendar icon and "No … requests".
  - Below 768px the header row hides and each row stacks with its action on the right.
  - There is one row per leave day.
  - Payroll Approve can decide requests and undo decisions while the cutoff is Open.
  - Rejecting half days, absences and leave asks what attendance to save instead.
  - Rejecting day-off work restores the rest day or regular holiday.
  - Rejecting a cash advance is only for one never handed out.
  - Excusing late and allowing undertime without deduction ask for a reason and show it in Reason.
  - Approving overtime shows the calculated hours and lets the approver reduce them and enter a reason.
  - The register shows overtime on the widest screens, and the CSV includes hourly rate, overtime hours and overtime pay.
- **Requests waiting** (ATT-10): Attendance shows the waiting employee count in a navy callout beside the slate Needs a look callout. On each employee row, the navy waiting dot sits beside the amber attendance dot. Payroll’s Needs attention links the waiting request count to Attendance. The Send for review dialog reloads the count when opened and disables confirmation while any wait.
