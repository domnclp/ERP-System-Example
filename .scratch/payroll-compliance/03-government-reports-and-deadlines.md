# 3. Government reports and deadlines

| | |
|---|---|
| Priority | Medium: these can be done by hand at first, but by hand for ~120 people they're slow and easy to get wrong. The first deadlines of a 2027 go-live are 1601-C for January (Feb 10, 2027) and the agencies' January remittances (February 2027) |
| Size | Large if all formats are built; small for the deadline view and the 1601-C figures |
| Depends on | Item 2 (loans) for the agency loan lists. Item 1 for the 2316 figures |
| Status | Needs grilling: `/grill-with-docs .scratch/payroll-compliance/03-government-reports-and-deadlines.md` |

From [research.md](research.md) 2.3 (upload files, due dates) and 2.5, and [payroll-check.md](payroll-check.md) section 7.

**Works today:** monthly SSS, PhilHealth and Pag-IBIG remittance lists as CSV and PDF with each employee's ID, employee share, employer share and EC (PAY-21, under Payroll › Reports › Remittances), and 2316 worksheets per employee (PAY-21, Reports › Certificates). Both read saved payslips only.

## 3.1 BIR 1601-C, monthly

**Rule.** The monthly remittance return of income taxes withheld on compensation (NIRC Sec. 58; RR 2-98 as amended, unverified). Due the 10th of the next month; eFPS filers by group from the 11th to 15th; December's by January 15 (BIR calendars, secondary).

**Today.** The withholding tax is on each saved payslip. No report adds it up by month as the form asks (total compensation, non-taxable parts such as minimum wage earners' pay, de minimis and contributions, taxable compensation, tax withheld, adjustments).

**Fix (proposed).** A 1601-C page under Reports: pick a month, see the form's lines filled from that month's saved payslips (a cutoff counts in its marked month, PAY-3), with a CSV and PDF. Copy the figures into eBIRForms or eFPS by hand.

## 3.2 BIR 1604-C with the alphalist, 2316 copies and Annex F

**Rule.** RR 11-2018 Sec. 2.83.1 (read): give each employee a 2316 by January 31 (a leaver on the last pay day). Send BIR the 2316 duplicates with the list of employees qualified for substituted filing (Annex F) by February 28. The annual 1604-C with its alphalist of employees is due January 31 (deadline from BIR calendars, unverified).

**Today.** 2316 worksheets to copy onto the official form. No alphalist, no Annex F list, no 1604-C figures.

**Fix (proposed).**

- The alphalist as a CSV in the column order BIR's Alphalist Data Entry module asks for, one schedule for employees with tax and one for minimum wage earners. Check the current schedule layout with the bookkeeper first.
- A **substituted filing** flag per employee: one employer in the year (no previous-employer figures), pay only from this employer, and the year-end adjustment made, so tax due equals tax withheld (RR 11-2018 Sec. 2.83.4). The Annex F list is everyone flagged.
- The 2316 on the official BIR form layout as a PDF, if the bookkeeper wants it.

## 3.3 Agency upload files

**Rule.** Each agency takes the monthly list through its portal in its own file format: SSS contribution collection list (R-3 replaced by the portal's list), PhilHealth RF-1 or its electronic premium report, Pag-IBIG MCRF (agency portals, unverified). Already open as PAY-22.

**Today.** CSV and PDF lists with the figures, not the formats.

**Fix.** Wait for the formats (PAY-22). Get each one from the agency portal or the company's current uploads, then add one export per agency beside the CSV. Include loans once item 2 builds them.

## 3.4 Remittance due dates and late warnings

**Rule.** SSS: the last day of the month after the applicable month, paid with a PRN (sss.gov.ph, read). Late: 2% a month (RA 11199 Sec. 22, unverified). PhilHealth and Pag-IBIG have their own windows by employer number or name (secondary, not confirmed). BIR 1601-C: 3.1.

**Today.** Remittances record a paid date (PAY-21), but nothing shows when each is due or warns when one is late.

**Fix (proposed).** On the remittances page, each month shows each agency's due date, and turns to a warning when the due date passes with no paid date. The due-date rule per agency is a setting, so the company enters its own window once.

## 3.5 Taxpayer size

**Rule.** Under EOPT (RA 11976), micro and small taxpayers pay a 10% surcharge instead of 25%, and lower interest. Size is by gross sales. For the accountant. Affects risk, not code.

## Questions for the grill

1. **Who files today, and how?** The bookkeeper on eBIRForms or eFPS, and each agency's portal? Recommended: build what saves the most retyping first.
2. **Which first: 1601-C, the alphalist, or due dates?** Recommended: due dates and 1601-C (small, and needed from February 2027), then the alphalist before January 2028.
3. **eFPS or eBIRForms?** Decides the 1601-C deadline group.
4. **The 2316 on the official form**, or keep worksheets? Recommended: keep worksheets until the bookkeeper asks.
5. **The agency formats (PAY-22)**: can the bookkeeper send one sample file from each portal? Needed before 3.3.
6. **PhilHealth and Pag-IBIG due windows**: which window is the company in? Get it from the employer numbers.

## Docs to update when built

PAY-10, PAY-21, PAY-22, the Reports Help pages, `DESIGN.md` reports file, open-questions.md (PAY-22).
