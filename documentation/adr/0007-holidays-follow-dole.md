# Holidays follow DOLE: a regular holiday counts by itself, a special non-working day is no work, no pay

Status: Accepted · 2026-11-09

Holidays come from a yearly calendar the admin edits (PAY-16). Payroll treats the three kinds by DOLE's rules (PAY-17):

- **Regular holiday**: paid one day without work. Once its date has passed it counts as Holiday on every eligible employee's attendance by itself, with nothing entered, Sundays included. It can't be Absent or annual leave. Someone who works it gets 200% through holiday pay (260% on a rest day).
- **Special non-working day**: no work, no pay. It is never a marked holiday. Work on it earns a 30% premium (50% on a rest day).
- **Special working day**: an ordinary working day.

An unworked regular holiday is not paid to someone **absent on the last working day before it**. Looking back, rest days and holidays they didn't work are skipped (up to two weeks, into the previous cutoff if needed). A day worked, a holiday included, or paid leave keeps the holiday paid. Only an Absent entry blocks it, not a day left unentered.

The database enforces the kinds: only a regular holiday can be marked Holiday, and it can't be Absent or annual leave; a special non-working day can't be Absent either (`attendance_holiday_on_holiday`). A pay day can't fall on a holiday or rest day (PAY-18).

## Considered Options

- **Enter holidays by hand on each employee's attendance**: simple to build, but a forgotten entry silently drops a paid day, and 120 employees means 120 entries per holiday. Rejected.
- **Pay every holiday of every kind**: easier to explain, but it overpays special non-working days, which DOLE treats as no work, no pay. Rejected.
- **Skip the absence rule**: fewer lookups, but it pays a holiday DOLE says isn't owed. Rejected.

## Consequences

- While a cutoff is Open only passed holidays count. Once it is sent for review every holiday in it counts, so approving early never leaves one out.
- Adding or removing a holiday changes Open cutoffs only. Approving saves every payslip as computed, so a later holiday change never alters one (ADR 0006).
- The pay day can end up on a day that has since become a holiday. The cutoff is flagged and can't go to review until the pay day changes.
- The absence rule looks back across cutoffs, so the first payslip of a cutoff can depend on the last days of the one before it.
- The calendar needs a yearly update when proclamations are issued (2026 is loaded from Proclamation No. 1006; Eid'l Fitr and Eid'l Adha are added when proclaimed).
- Which holidays are paid is no longer an open question (PAY-17 is settled). Late and undertime (PAY-13) stay separate.
