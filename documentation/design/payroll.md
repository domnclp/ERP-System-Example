# Design: Payroll screens

Part of the [design system](../DESIGN.md).

## The Payroll cutoff page

- The run's one primary action (Send for review, Approve payroll or Lock cutoff) sits in the switcher row; its messages float, so the page never grows.
- **Totals card:** Gross pay − Deductions + Adjustments / others = Net pay. Deductions add up the payslips' own deduction lines, never gross minus net, so the sum holds to the centavo. Adjustments / others always shows, at ₱0.00 when there are none.
- The comparison under net pay compares with last month's cutoff with the same mark (first with first, second with second).
- **Deductions donut:** always shown. Amounts add up to the total to the centavo and percents to 100. A refund (Pag-IBIG on a second cutoff, the year-end tax refund) is below ₱0: it's listed with a dash and not drawn, and percents are of what was taken.
- **Approval workflow status:** any step can be looked at, whatever the status. Looking never moves the cutoff; only the run buttons do.
- **Needs attention** shows only what needs fixing, and nothing otherwise. It sits at the foot of the workflow card as an amber row (`notice-bg`, `notice-line`, `notice-ink`, warning triangle): "N items need review before sending", with "N to fix · N notices" under it. Opened, its list floats over the page (in the card under 1024px) in two groups. **To fix** rows link to where each is fixed: requests waiting, payslips, attendance, empty days, an earlier cutoff to approve. The payslips row also filters the register to them, like **Show them** (`?look=yes`), and closes the list. **Notices** have no link: a month with no second cutoff yet, contributions not taken, and final pay due more than 30 days after the last day of work, which blocks nothing (PAY-26).
- **Callout:** "N employees need a look" with **Show them**, kept as `?look=yes`. Hidden on an Approved or Locked cutoff.
- **Due line** (PAY-21): on Payroll it sits in the cutoff switcher row, left of the callout and the run buttons. Under 1024px it takes its own line below, like the callout.

## Payslip peek

The register's payslip peek (DES-11), `payslip-peek.tsx`.

- A plain click on a name opens the peek; a modified or middle click stays a link to the full payslip page. Under 1024px there's no peek.
- The page behind the peek is dimmed. A click anywhere outside the peek closes it, a click on another name included; ↑ and ↓ move to another employee.
- Read-only. Adjustments / others are made on the full page.
- **Footer:** Open full page, Attendance sheet and Payslip PDF are icon-only 44px squares with a border, 12px apart. Each name is its label and its tooltip.
- **Keys:** ↑ and ↓ move through the shown rows in the register's order and stop at the ends. Escape closes. None act while typing, in a dialog, or with a modifier held.
- **Address:** `?payslip=<employee id>`. Opening adds a history entry, so Back closes it; moving to another employee replaces it. `[`, `]` and the cutoff list keep it.
- **Focus:** opening moves focus to the name; closing returns it to the row's link. Screen readers hear "Payslip: <name>".
- With reduced motion, opening, closing and stepping are instant.

## The payslip page

- **Body order** (page and peek): Earnings, Deductions, Adjustments / others (always shown), then Net pay, so the payslip reads in the order its sum works. Each adjustment is Paid, Deducted, Other benefit (PAY-14) or Retirement pay (PAY-26) with its reason.
- Every line shows its working ("2 h × ₱80.63 × 125%").
- **Final pay** (PAY-26): a final payslip opens with "Final pay · Resigned · Last day of work: …". Once approved, the employee page links to the leaver's 2316.
- **Year-end tax** (PAY-23): on December's second cutoff or final pay, the Withholding tax line shows the year's working. A refund is a negative amount.
- **Premium** (PAY-17) and **leave** (PAY-9) lines show only when there is some.
- **Fixed pay** (PAY-28): one line, Fixed days, "13 × ₱650.00" with its amount, replaces Days worked through the night differentials. The 13th month at final pay still follows it; fixed pay has no unused leave line. The payslip PDF prints it the same way ("13 days × ₱650.00"); the register's Paid days shows 13.
- **Adjustments / others form** (PAY-14, PAY-20): one sentence under Reason says the tax choice, with a Change link. Other benefit and the days-worked kinds have no tick. Changing Type resets Kind and the tick.
- **Retirement pay calculator** (PAY-26): on a Retired employee's open final pay, a bordered box under the adjustments list shows the working ("13 years of service × 22.5 days × ₱700.00 daily rate = ₱204,750.00") and **Add**, or why they don't qualify.
- Other cutoffs: every cutoff has its own address, and a cutoff the employee isn't on shows "No payslip in this cutoff".
