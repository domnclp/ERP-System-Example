# Design: Payroll screens

Part of the [design system](../DESIGN.md).

## The Payroll cutoff page

- The run's one primary action (Send for review, Approve payroll or Lock cutoff) sits in the switcher row; its messages float, so the page never grows.
- **Totals card:** Gross pay − Deductions + Adjustments / others = Net pay. Deductions add up the payslips' own deduction lines, never gross minus net, so the sum holds to the centavo. Adjustments / others always shows, at ₱0.00 when there are none.
- The comparison under net pay compares with last month's cutoff with the same mark (first with first, second with second).
- **Deductions donut:** always shown. Amounts add up to the total to the centavo and percents to 100.
- **Approval workflow status:** any step can be looked at, whatever the status. Looking never moves the cutoff; only the run buttons do.
- **Needs attention** shows only what needs fixing, and nothing otherwise. It sits at the foot of the workflow card as an amber row (`notice-bg`, `notice-line`, `notice-ink`, warning triangle): "N items need review before sending", with "N to fix · N notices" under it. Opened, its list floats over the page (in the card under 1024px) in two groups. **To fix** rows link to where each is fixed: requests waiting, payslips, attendance, empty days, an earlier cutoff to approve. **Notices** have no link: a month with no second cutoff yet, contributions not taken, and final pay due more than 30 days after the last day of work, which blocks nothing (PAY-26).
- **Callout:** "N employees need a look" with **Show them**, kept as `?look=yes`. Hidden on an Approved or Locked cutoff.
- **Due line** (PAY-21): on Payroll it sits in the cutoff switcher row, left of the callout and the run buttons. Under 1024px it takes its own line below, like the callout.

## Payslip peek

The register's payslip peek (DES-11), `payslip-peek.tsx`.

- A plain click on a name opens the peek; a modified or middle click stays a link to the full payslip page. Under 1024px there's no peek.
- Read-only. Adjustments / others are made on the full page.
- **Keys:** ↑ and ↓ move through the shown rows in the register's order and stop at the ends. Escape closes. None act while typing, in a dialog, or with a modifier held.
- **Address:** `?payslip=<employee id>`. Opening adds a history entry, so Back closes it; moving to another employee replaces it. `[`, `]` and the cutoff list keep it.
- **Focus:** opening moves focus to the name; closing returns it to the row's link. Screen readers hear "Payslip: <name>".
- With reduced motion, opening, closing and stepping are instant.

## The payslip page

- **Body order** (page and peek): Earnings, Deductions, Adjustments / others (always shown), then Net pay, so the payslip reads in the order its sum works. Each adjustment is Paid, Deducted or Other benefit (PAY-14) with its reason.
- Every line shows its working ("2 h × ₱80.63 × 125%").
- **Final pay** (PAY-26): a final payslip opens with "Final pay · Resigned · Last day of work: …". Once approved, the employee page links to the leaver's 2316.
- **Year-end tax** (PAY-23): on December's second cutoff or final pay, the Withholding tax line shows the year's working. A refund is a negative amount.
- **Premium** (PAY-17) and **leave** (PAY-9) lines show only when there is some.
- **Adjustments / others form** (PAY-14, PAY-20): one sentence under Reason says the tax choice, with a Change link. Other benefit and the days-worked kinds have no tick. Changing Type resets Kind and the tick.
- Other cutoffs: every cutoff has its own address, and a cutoff the employee isn't on shows "No payslip in this cutoff".
