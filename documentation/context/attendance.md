# Glossary: attendance, requests and maintenance

Part of the [glossary](../CONTEXT.md). Pay terms are in [Payroll pay](payroll-pay.md).

## Attendance

**Punch**:
One recorded clock-in or clock-out at the face-recognition terminal by the door.
_Avoid_: log, swipe, tap

**Punch window**:
One of the four time slots when a punch counts: morning time in, morning time out, afternoon time in, afternoon time out. The window decides whether a punch is a time in or a time out; a punch outside every window isn't used. The terminal's punch state (check in, break out, overtime out) is ignored.
_Avoid_: slot, period, open hours

**Unused punch**:
A punch that reached the server but didn't fill an attendance day, kept with the reason: outside the punch windows, an unknown User ID, a day entered by hand or imported, a time typed by hand, or a cutoff past Open. Seen on the Attendance page, never on a sheet or payslip.
_Avoid_: stray punch, rejected punch, error

**Session**:
One of the two parts of a work day, the **morning** and the **afternoon**, each with its own time in and time out. The lunch break between them isn't recorded.
_Avoid_: half, shift, AM/PM

**Next day**:
An afternoon time out after midnight, ticked on the sheet, up to 07:00. It's read as 24 hours later, so it has no undertime and its overtime and night minutes run across midnight. The day belongs to the date it started.
_Avoid_: overnight, next-day shift

**Short break**:
One of the two 15-minute breaks, one in each session (10:00 and 15:00). Nobody punches for it. It isn't part of the 8 paid hours, so late or undertime that covers a short break leaves it out.
_Avoid_: coffee break, snack break

**Attendance day**:
One employee's attendance on one date: present (the whole day), half day (one session, morning or afternoon), absent, service incentive leave, sick leave, or holiday, with a time in and out for each session worked. On the sheet it's picked by hand; the times measure late, undertime and overtime. Entered by hand, imported, or (later) sent by the terminal.
_Avoid_: DTR row, log

**Not worked**:
A special non-working day nobody worked. It saves nothing, pays nothing and isn't an absence.
_Avoid_: absent, day off, no work

**No entry yet**:
Today, with no times yet for someone expected to attend. It needs nothing and is never counted as absent. Once a working day has passed with no times, it counts as an absence, Waiting for a decision, until someone decides it or enters times.
_Avoid_: missing, blank, not entered

**Manual entry**:
An attendance time typed in by a supervisor for someone who couldn't punch, such as a driver on the road. Always recorded with who entered it.
_Avoid_: encoding, manual log

**Grace period**:
The minutes after each session's start time during which an arrival doesn't count as late.

**Late**:
Minutes after a session's start time, once an arrival is past the grace period, counted from the start time. Both sessions' minutes add up to one late request for the day. Deducted at the hourly rate per minute, at the day's late rate on a premium day. It's a request, decided one of three ways: **excused** (no deduction, with a reason), **allowed** (deducted), or **not approved** (deducted).
_Avoid_: tardiness, tardy

**Undertime**:
Time left before a session's end time. Both sessions' time adds up to one undertime request for the day. Deducted at the hourly rate for the hours short, at the day's late rate on a premium day. It's a request, decided one of three ways: **allowed without deduction** (with a reason), **allowed with deduction**, or **not approved** (deducted).
_Avoid_: UT, early out

**Request**:
One item for one employee in a cutoff that waits for a decision: a bale, overtime, undertime, late, a half day, an absence, service incentive leave, sick leave, or rest day or holiday work. It is **Waiting** until someone with Payroll Approve decides it, and changing what was decided makes it Waiting again. A cutoff can't be sent for review while any of its requests is still Waiting.
_Avoid_: approval item, exception, pending entry

**Rest day or holiday work**:
A Present or Half day entered on a rest day or a holiday off work. It's a request: approving it keeps the day and earns the premium; rejecting it restores the rest day, or Holiday on a regular holiday.
_Avoid_: day off work, day-off work

**Attendance override**:
An admin correcting or excusing an attendance result, such as a missed punch or a late arrival beyond the grace period. Excusing late, or allowing undertime without deduction, needs Payroll Approve and a reason.
_Avoid_: manual edit, adjustment

**Time record**:
One employee's attendance days for one cutoff, with the times in and out, printed on one page with a place to sign at the bottom.
_Avoid_: time card (that is the Comix card), DTR, timesheet

**Time records sheet**:
Everyone's hours for one cutoff on one printed table, by department, with a space for each employee to sign their own row. It replaces the signed Comix time cards.
_Avoid_: timesheet, attendance sheet (that is an employee's sheet on screen)

## Maintenance

**Equipment**:
A physical unit the company tracks for maintenance, such as one truck, printer or air conditioner.

**Category**:
The kind of equipment, which decides how it is maintained. Categories sit in three groups:
- **Vehicles**: **Passenger car** (sedans, hatchbacks and SUVs that carry people), **Motorcycle**, **Utility vehicle** (pickups, vans, AUVs and trucks).
- **Office equipment**: Computer, Printer, Air conditioner.
- **Field equipment**: Generator set, Welding machine.
_Avoid_: Vehicle (too broad; name the category), Motor vehicle, labor materials (materials are used up; that is Inventory).

**Service checklist**:
The fixed list of tasks for one category's scheduled maintenance, such as an oil and filter change for a passenger car. Each task has its own mileage interval, so the tasks due depend on the **PMS mileage**. The admin marks each task done, not done or found a problem when logging the work.
_Avoid_: inspection, pre-trip check (a daily driver check is a different thing and is not tracked).

**PMS mileage**:
The mileage step a preventive maintenance service is for, such as the 20,000 km service. It decides which checklist tasks are due. It is a label for the service, not the odometer reading.
_Avoid_: service level, interval.

**Fuel type**:
Gasoline or diesel, recorded on each vehicle. It decides which service checklist the vehicle follows.

**Odometer reading**:
The distance a vehicle shows when its work is logged, in kilometres.

**Next-due mileage**:
The odometer reading at which a vehicle's next scheduled maintenance is due. Maintenance is due at this mileage or the next maintenance date, whichever comes first.

**Reported problem**:
A fault reported for one piece of equipment. The same unit can have several open problems.

**Repair**:
Completed work to fix a fault.

**Scheduled maintenance**:
Routine work to keep equipment in working order, such as an oil change or air conditioner cleaning.

**Service history**:
The record of repairs and scheduled maintenance completed on a piece of equipment.

**Out of service**:
Equipment that an admin has marked unavailable for use.
