# A closed inventory year never changes; corrections are dated in the new year

Status: Accepted · 2026-12-06

Stockroom stock is BIR inventory (E1), valued at the moving weighted average. Once a year's **Year-end list** is saved, its year is closed: no movement dated on or before its December 31 can be added, changed or cancelled. A mistake found later is corrected with a movement dated in the new year. The database enforces this, so no screen or script can reopen a closed year.

The moving weighted average depends on every receipt before it. If a December receipt changed after the list was filed, the system would work out a new December average, and the list filed with BIR would no longer match the system.

## Considered Options

- **No lock; changes work the averages out again**: the system stays tidy, but the filed list and the system disagree after any late change. Rejected.
- **Keep the list as saved and let movements still change**: the list stays true, but the stock card, stock value and the list no longer agree with each other. Rejected.

## Consequences

- Corrections to a closed year show in the new year's stock card and averages, not the old one's.
- Before the list is saved, movements can still be changed or cancelled as INV-9 allows. Saving the list is the point of no return.
- This follows the same rule as payroll ([ADR 0006](0006-locked-cutoff-never-changes.md)).
