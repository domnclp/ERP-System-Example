# Attendance

ATT-* (attendance, the terminal and requests).

Status: **Settled** (agreed), **Built** (settled and in the code), **Open** (needs an answer), **Deferred** (agreed to decide later). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). [Back to the index](../REQUIREMENTS.md).

Find a requirement by its ID: each has its own heading below.

## Attendance

| ID | Topic | Status |
|---|---|---|
| ATT-1 | Automatic attendance | Settled |
| ATT-2 | The terminal | Settled |
| ATT-11 | Terminal punches | Built |
| ATT-3 | Face photos | Settled |
| ATT-4 | Manual entries | Built |
| ATT-5 | Grace period | Built |
| ATT-6 | Daily attendance | Built |
| ATT-7 | Work schedule | Built |
| ATT-8 | Marked checked | Built |
| ATT-9 | Requests and approvals | Built |
| ATT-10 | Sending a cutoff for review | Built |
| ATT-12 | Time record | Built |

## ATT-1: Automatic attendance

**Status:** Settled

- Automatic attendance is the core input to payroll.

## ATT-2: The terminal

**Status:** Settled

- A ready-made face recognition terminal by the door sends each **punch** to the server.
- The model is a ZKTeco SpeedFace-V3L (Lite) with WiFi, the only version in stock (Super Admin, 2026-11-11), sending punches with its ADMS push.
- It uses a LAN cable where one can reach it, and WiFi otherwise.
- Hardware comes last, after the website.
- Until the terminal takes over, attendance comes from the Comix time cards, typed by the attendance clerk. The first real cutoff runs on both and the cards decide; the terminal replaces them from the next cutoff if they matched. The time clock and blank cards stay by the door for a day the terminal is down (Super Admin, 2026-12-15).

## ATT-11: Terminal punches

**Status:** Built

### Punch windows

- The terminal's in/out state (check in, break out, overtime out) is ignored.
- Each punch counts by the **punch window** it falls in: morning time in 7:20–8:00, morning time out 12:00–12:15, afternoon time in 12:50–1:30, afternoon time out 5:00–5:15, each end included to the minute (Super Admin, 2026-11-14; lunch out moved to 12:00–12:15 on 2026-11-21, so queuing before 12:00 is never undertime).
- The punch windows are fixed in the code and don't follow the work schedule settings (ATT-7). They match the real schedule; if the schedule changes, move them in `src/lib/terminal.ts` (2026-12-15).
- The terminal stays on all day: it can't lock itself to times in T&A PUSH mode, so the server enforces the windows.
- Late arrivals, early leaves and overtime are typed by hand.
- In a window the earliest time in and the latest time out count.

### Matching and filling days

- The User ID on the terminal is the employee number's digits:
- AEP-2019-001 is 2019001 (Super Admin, 2026-11-21).
- A punch fills a day the terminal started, even after an admin typed a time on it: it fills empty times and never changes a typed time (Super Admin, 2026-11-21).
- A day the terminal never touched, entered by hand or imported, isn't changed.
- Every punch is kept once, and one that can't be used (unknown User ID, outside the windows, a cutoff past Open, a day not from the terminal, a time typed by hand, field staff) is kept with the reason, and listed on Attendance › Unused punches for Attendance View, look only (Super Admin, 2026-11-21).
- The terminal never adds or fills a day for field staff: each of their punches is kept unused with the reason "Field staff" (D13, 2026-11-26).

## ATT-3: Face photos

**Status:** Settled

- Face photos are never stored on the server: only employee ID and punch time.

## ATT-4: Manual entries

**Status:** Built

- Off-site staff such as drivers are entered by a supervisor as **manual entries**, each recorded with who entered it.
- **Field staff** (REC-2) work on a flexible schedule, and an attendance clerk types their days (ATT-6, 2026-11-26).

## ATT-5: Grace period

**Status:** Built

- The grace period for late arrivals is 15 minutes, in each session.
- Attendance Approve can make an **attendance override** by choosing Excuse (no deduction) in the Late tab and giving a reason.
- Undertime has its own decision (PAY-13).

## ATT-6: Daily attendance

**Status:** Built

### Entry kinds and sessions

- Attendance is one entry per employee per day: present, half day, absent, service incentive leave, sick leave (within the balance, PAY-9), paternity leave, solo parent leave, special leave for women, Confidential leave and maternity leave allocation (for those who qualify, PAY-27), maternity leave (written by a maternity leave period on the employee page, never picked on the sheet, PAY-27), or holiday (only on a regular holiday, and automatic once it has passed, PAY-17).
- A day worked has two sessions, each with a time in and out (ATT-7, Super Admin, 2026-11-14).
- On the sheet the day is picked by hand (Super Admin, 2026-11-20): present is the whole day, half day is one session, and the times measure late, undertime and overtime.
- Picking Present on a day with no times fills in the work schedule's times (07:30, 12:00, 1:00 PM, 5:00 PM by default), which can then be changed (Super Admin, 2026-12-09). On a flexible schedule it gets the schedule's start and start + 8 hours (07:30 to 3:30 PM), the same as Fill present, so no overtime waits (2026-12-15).
- Present with a session empty is missing a time; a half day with both sessions filled is refused.

### Next-day time out

- Only the afternoon can end after midnight: its time out is ticked **Next day**, must be 07:00 or earlier and no later than its time in, and the day still belongs to the date it started (Super Admin, 2026-11-25).
- An afternoon time out earlier than its time in without the tick is refused ("Tick Next day for a time out after midnight."), and so is a next-day time out after 07:00 ("A next-day time out must be 07:00 or earlier.").
- A next-day time out can't be later than the next day's first time ("A next-day time out must be before the next day's time in."), so no minute is counted twice.
- The terminal never sets the tick.

### Flexible schedule

- Field staff work on a **flexible schedule** (2026-11-26, named 2026-12-16): a day has one time in and one time out, with no meal break, and no session windows, so the time in can be any time on the date.
- Its time out is after its time in, or ticked Next day as above.
- It has no late, and a day saved on a flexible schedule stays on it after a designation change or a change to the mark (D15).
- Absences, leave, rest days and holidays work as for everyone.
- Absent and leave have no times.

### Import, terminal and sheet entry

- An import or the terminal has no pick, so its times decide: both sessions worked is present, one is a half day.
- A special non-working day starts on **Not worked**, which saves nothing and pays nothing, and offers Present and Half day, never Absent or leave, so staying home that day never costs a regular holiday's pay (PAY-17).
- It's entered on each employee's sheet for a cutoff, where changed days are saved together with one Save or put back with Cancel, filled in as present at regular hours for every working day up to and including today not yet entered (field staff, on a flexible schedule, get the schedule's start to start + 8 hours, 07:30 to 15:30, 2026-12-15), or imported from a CSV (employee_no, date, morning_in, morning_out, afternoon_in, afternoon_out; a session left empty makes a half day, attendance-sessions ticket 06).
- The import reads an afternoon time out earlier than its time in as the next day and sets the tick; the preview marks the row "Next day", and a next-day time out after 07:00 is a row problem (Super Admin, 2026-11-25).
- For field staff the same CSV holds a day on a flexible schedule: morning_in is the time in and afternoon_out the time out, a time out earlier than the time in is the next day, and the preview marks the row "Flexible schedule".
- A field-staff row with morning_out or afternoon_in filled is a row problem: "Field staff have one time in and one time out. Leave morning_out and afternoon_in empty." (D19, 2026-11-26).
- An import never overwrites a day entered by hand.
- Each saved day shows how it got there (Manual entry, Imported, Attendance terminal, or Automatic for a passed regular holiday); a day saved on the sheet always becomes Manual entry, shown with who last entered it (Super Admin, 2026-12-09).

### Empty days

- On a rest day, holiday or not, nothing entered reads **Rest day**, which saves nothing and pays nothing; a rest day offers Present and Half day, plus Holiday on a regular holiday, never Absent or leave, and a holiday on a rest day is labelled with both.
- A saved day keeps the empty choice ("Rest day", "Not worked", or "No entry yet" on a working day), so a day entered by mistake can be cleared; Save archives its entry.
- A working day before today with nothing entered, for an active employee hired by then, counts as an absence waiting for a decision (Super Admin, 2026-11-14).
- It isn't saved until Attendance Approve approves it, which saves it as Absent, or someone enters times, which replaces it.
- Today and later days are **No entry yet** and count for nothing.

### Listing and decisions

- The Attendance page lists every employee who isn't separated, and a separated employee while they have saved days or bale that wasn't rejected (Super Admin, 2026-11-21).
- Half days, absences and every leave kind but maternity leave wait for a decision while the cutoff is Open.
- Under the status, the sheet shows the day's late, undertime and overtime as times are typed ("15m late · 1h 30m overtime").
- They count as entered in the draft register.
- Nothing changes once the cutoff is past Open.

## ATT-7: Work schedule

**Status:** Built

- The work day is two sessions with an unpaid lunch between them: morning 07:30 to 12:00 and afternoon 13:00 to 17:00, each with a 15-minute short break (10:00 and 15:00) that nobody times in or out for (Super Admin, 2026-11-14). The short breaks aren't part of the 8 paid hours (accepted risk, [open questions](open-questions.md#att-7-short-breaks-and-unpaid-overtime)).
- The sessions, short breaks and grace period (15 minutes) are set on Payroll › Menu › Settings (Work schedule), with the rest days (Sunday).
- The hourly rate is the daily rate divided by the paid hours, both sessions less both short breaks: 8 hours.
- Late and undertime are counted in each session worked, as PAY-13 sets out.

## ATT-8: Marked checked

**Status:** Built

- Only a Present day missing a time can be **marked checked** on the employee’s sheet.
- It then stops counting toward "Needs a look", on the Attendance page and in the review dialog, and the sheet shows who checked it and when, with Undo.
- A day with nothing entered can't be checked; it has to be entered.
- Changing the day's attendance or times clears the mark; a note change keeps it.
- Marking needs Attendance Edit and an Open cutoff.

## ATT-9: Requests and approvals

**Status:** Built

### Request cards

- Each employee’s sheet has two request cards, **Attendance requests** and **Leave requests**.
- It shows the request, who entered it and when, its approval, and its actions.

### Deciding

- Attendance Approve can approve a half day, absence or any leave kind, or reject it and save Present, Half day or Absent as the replacement.
- A half day worked out from the session times can only be rejected as Absent: to make it Present, enter the other session's times, and the day becomes Present by itself (Super Admin, 2026-11-14).
- The original kind stays in the request history.
- Attendance Approve also decides overtime, late, undertime and rest day or holiday work.
- Nobody decides their own days (ACC-3).
- Cash advances stay Payroll:
- Payroll Approve decides them, and the Cash advance tab shows only with Payroll View.
- Approving rest day or holiday work keeps it.
- Rejecting it restores a rest day or Holiday on a regular holiday, where PAY-17 still applies.

### Confirmation and history

- Confirm every decision and undo.
- The database records who decided or undid a decision and when.
- A Present day missing a session time shows no overtime request until the time is entered.
- An attendance or time change clears the decision.
- Editing a note keeps it.
- Saving annual or sick leave still asks for confirmation.

## ATT-10: Sending a cutoff for review

**Status:** Built

- A cutoff can go from Open to In review only when all requests are decided, absences from empty days included (ATT-6).
- An employee on fixed pay on the cutoff's first day isn't **expected to attend**: their attendance and requests never hold the cutoff up (PAY-28).
- Their sheet on that cutoff shows "On fixed pay. No attendance is kept." in place of the attendance days and requests. Bale is still entered there. A CSV import skips their rows with the same words. The Attendance page keeps their row with the same words and no counts, and they get no time record (ATT-12).
- Attendance entered before the switch stays saved and isn't used. Their sheet on an earlier daily-pay cutoff is unchanged.
- Attendance's Ready for review column lists who has requests waiting (Super Admin, 2026-11-12).
- Payroll’s Needs attention and the Send for review dialog show the number of requests waiting, read with Payroll View, though Attendance Approve decides them.
- The Send for review dialog warns and its confirm button is disabled, and the server refuses it, while any employee’s attendance still "Needs a look" or any request waits.
- The database checks again at approval in case a calendar or schedule change added requests during review.

## ATT-12: Time record

**Status:** Built 2026-12-16. The time records sheet built 2026-12-19

From the Omnibus Rules Implementing the Labor Code, Book III, Rule X, Sec. 7 to 9 and 12. It replaces the signed Comix time card once the terminal takes over (ATT-1).

- There are two papers. The **time records sheet** has everyone on one table, and employees sign it each cutoff (Super Admin, 2026-12-19). The **time record** is one employee's own page, with the times, for when someone asks or a day is in question.
- **The time record:** one A4 page per employee per cutoff, signed once at the bottom: "I hereby certify that the above records are true and correct.", a signature over the printed name and a date line. Sec. 7 asks for a signature on "each daily entry"; whether one signature per cutoff meets it wasn't confirmed with a lawyer (Super Admin, 2026-12-16). The sheet wasn't checked either, and it doesn't show the times in and out. A lawyer should check both before the first real payroll (Super Admin, 2026-12-19).
- The page shows the company block, the employee's name, employee number and department, the cutoff's dates and the schedule, or "Flexible schedule" for field staff. One row per date, in date order: the date and weekday, the status (Present, Half day, Absent, the leave kind, Holiday, Rest day, Not worked, No entry yet), the four times with "(next day)" on a next-day time out, and late, undertime and overtime as measured. A flexible schedule has only Time in and Time out. Confidential leave prints as "Confidential leave" (PAY-27). No decisions, no totals, no pay. The footer says when it was printed.
- **The time records sheet:** one table per department, in name order, with "No department" last. Employees are by last name, then first name, numbered from 1 in each department. Each row has the hours per date, then total hours, late, undertime and overtime, and a space to sign: "By signing, each employee certifies that their own row is true and correct." Departments share pages.
  - A date shows the regular hours worked: the paid hours less late and undertime, without overtime ("8", "4", "7:06"). Late, undertime and overtime are as measured, like the time record. A Present day missing a time shows its paid hours, as payroll pays it; the time record shows the gap.
  - Other dates show "A" for an absence, "L" for any leave, "H" for a regular holiday, "–" for no entry yet, and nothing on a rest day or a special non-working day not worked. After approval a dash can still show for dates before the hire date or after the last day of work.
  - Each department ends with its totals: the hours per date rounded to the hour, then hours, late, undertime and overtime.
  - Employees see each other's rows while they sign, so it has no pay, no decisions and never the kind of leave (PAY-27). The clerk passes it around one department at a time.
- Attendance View prints both, at any time (ACC-5 is unchanged: no Export). **Print time records** on the cutoff's Attendance page gives the sheet, with everyone on its list except those on fixed pay (PAY-28). **Print time record** on an employee's sheet gives their page.
- Before the cutoff is Approved, a dialog warns first ("This cutoff isn't approved yet. Days may still change.") and each page says "Not final: cutoff not yet approved." at the top. It's signed on pay day with the payslip; if a day changes after printing, the clerk reprints.
- Printing records nothing, and signing isn't recorded in the system: the paper is the record. A changed time keeps no old value (REC-4).

