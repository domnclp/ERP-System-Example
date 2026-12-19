# A locked cutoff never changes; corrections go into a later cutoff

Status: Accepted · 2026-10-24

Once a cutoff is locked, nothing in it can change: not its attendance, its payslips, nor its status. A mistake found later (an employee marked absent who actually worked, a wrong bale) is corrected with an **adjustment** on a later, open cutoff's payslip: an amount paid or deducted, with a reason and a link to the cutoff it corrects (PAY-20). The database enforces this, so no screen or script can reopen a locked cutoff.

The payslip an employee already received stays true, the remittance lists and Certificate of Compensation (BIR 2316) figures built from locked cutoffs don't shift after they're filed, and the record shows both the mistake and when it was fixed.

## Considered Options

- **Unlock, correct and regenerate the cutoff**: the corrected payslip looks clean, but the one already paid out no longer matches the system, government reports already filed would disagree with it, and the history of the mistake is lost. Rejected.
- **Edit the saved payslip directly**: the same problems, and the payslip would no longer match its attendance. Rejected.

## Consequences

- Corrections reach the employee one cutoff late.
- Before a cutoff is locked it can still go back (Approved → In review or Open) with a reason; that is the time to fix mistakes in place. Locking is the point of no return.
- An adjustment is added after contributions, so a correction doesn't recompute SSS, PhilHealth or Pag-IBIG for the earlier cutoff.
- One field changes after locking: Signed on, the date a bale's or deduction's consent form was signed (2026-12-14). It is set once, from empty, and changes no amount.
