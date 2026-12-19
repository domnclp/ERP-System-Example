# Design: Attendance screens

Part of the [design system](../DESIGN.md).

## The Attendance cutoff page

- It mirrors the Payroll cutoff page (same heading form, cutoff switcher and card row), so moving between the two barely changes the screen.
- **Import CSV** shows only while the cutoff is Open. **Fill in present days** shows only on local test data, never on the website.
- Counts cover the people expected to attend. People on leave aren't counted. Once a day has passed, an empty day counts as Absent, waiting for a decision (ATT-6).
- **Requests waiting** (ATT-10): the waiting count shows beside Needs a look. Send for review stays disabled while any request waits.
- **Everyone filter:** Complete, Needs a look, and Requests waiting while anyone has one. A row with a waiting request is listed under Requests waiting, even when it also needs a look.
- **Fixed pay** (PAY-28): the row keeps its link and bale, with "On fixed pay. No attendance is kept." under the name, dashes for the attendance counts, and Complete. The chart band leaves them out.

## Unused punches

Look only (ATT-11): punches the terminal sent that didn't fill a day, with the reason.

## An employee's attendance sheet

- The attendance is picked from a choice list; the times only measure late, undertime and overtime (Super Admin, 2026-11-20). Times stay locked until Present or Half day is picked.
- The choices per kind of day come from `dayChoices` in `lib/attendance.ts`. Leave (PAY-9) is offered only to a regular employee, only on working days, and only while days are left. Holiday is offered only on a regular holiday.
- A regular holiday that has passed with nothing entered shows Holiday, "Automatic" (PAY-17). When the employee was Absent on the working day before, it stays empty: "Not paid: absent the working day before".
- **Next day** (ATT-6): a time out after midnight, up to 7:00 AM, needs the Next day tick.
- **Flexible schedule** (ATT-6): one time in and one time out. It never shows late; undertime counts against 8 hours (4 on a half day).
- A half day has one session. Save refuses both sessions filled.
- **Needs a look:** the same rules as the Attendance page (`dayLook`). It follows what's on screen, so it clears as soon as the day is fixed, before Save.
- **Mark as checked** (ATT-8): for Payroll Edit while Open, on a saved Present day missing a time. It saves at once. Editing the day brings the highlight back.
- Nothing saves until **Save**. Save writes every changed day at once, all or none; a refusal names the day. Cancel puts every day back as saved.
- **Fixed pay** (PAY-28): an empty state card, "On fixed pay. No attendance is kept.", replaces the counts and the days. Print time record is hidden. With Payroll View the requests card shows only Cash advance; without it, nothing below the notice.
- **Own record** (ACC-3): read-only, with an amber notice: "You can't enter or decide your own attendance. Ask another admin with Attendance access."
- **Requests** (ATT-9): Payroll Approve decides requests and undoes decisions while the cutoff is Open. Rejecting half days, absences and leave asks what attendance to save instead. Rejecting a cash advance is only for one never handed out. Excusing late and allowing undertime without deduction need a reason.
