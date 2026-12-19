# Delete only what was never used, archive the rest

Status: Accepted · 2026-10-23 · changed 2026-11-13, 2026-11-27 and 2026-12-14

Resigned employees still need their payroll history, 13th-month pay records and BIR paperwork for years, and an audit trail is worthless if rows can vanish. So a record that has been used is archived: it leaves everyday lists and is kept permanently.

Until 2026-11-13 nothing could be deleted at all. Every typing mistake (a duplicate department, a role nobody holds, an invite to the wrong email, an employee added twice) then stayed on the archived lists for good. Now a record can be deleted while it was never used, meaning nothing refers to it, archived rows included. Nothing was paid or recorded from such a record, so deleting it loses no history. PAY-2 already lets a daily rate be edited until it's used, for the same reason.

The alternatives were a fixed list of record kinds that can be deleted, which people would have to learn and which ignores what actually happened to a record, and letting the Super Admin delete anything, where one wrong click loses payroll history.

On 2026-11-27 the Super Admin asked to delete any archived account. History still names the person: a used account's row is marked deleted, its email, role and employee record are cleared, and Supabase Auth soft-deletes its sign-in. Everyday lists never show it again.

On 2026-12-14 "kept permanently" ended for people. The Data Privacy Act keeps personal data only as long as needed (RA 10173 Sec. 11(e)), and BIR needs 5 years. A separated employee is kept for the retention period, 5 years after the year-end BIR filing for their last year of work. Then the yearly clearing blanks their personal details and turns their name into their employee number. The row, payslips and amounts stay, so closed years still add up and nothing that was saved is deleted. Audit log entries go after 5 years (REC-4, REC-9).

## Consequences

- Every table that holds people, pay or attendance needs an archived marker, and lists and lookups must filter it.
- REC-1 lists each record kind that can be deleted and when. The database allows a delete only there, and its foreign keys refuse to delete a row that anything points at.
- "Delete" in the permission list covers archiving anything and deleting what was never used.
- A deleted record leaves no trace until the audit log (REC-4) is built.
- Payslips, cutoff history, attendance and anything that came from a request are never deleted.
- A separated employee's personal details are cleared after the retention period (REC-9).
