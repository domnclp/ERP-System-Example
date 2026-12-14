# Design: Settings, holidays, employees and maintenance

Part of the [design system](../DESIGN.md).

## Settings pages

- Settings use `SettingsSection` and `SettingsCard`. Save and Cancel show only once a field differs from what's saved; Cancel puts the saved values back.
- Without the Edit permission the fields are disabled, with a line saying so.
- A version used by an approved cutoff is locked: it shows a lock and "Used by the approved cutoff ending …", never an Edit.
- With no table in force, a notice says payslips take ₱0 for it.
- Each deduction and tax table has a folded "Where these come from" with its rule and legal basis. Rates by kind of day point to DOLE's Handbook (PAY-11, PAY-13).
- Compute pay and Compute a holiday save nothing.
- **Editing a table:** while there are unsaved changes, leaving by a link asks "Leave without saving?", and reloading or closing the tab gets the browser's warning.
- **Uploading a table:** a file that fails lists its row-numbered problems and says "Nothing is saved." Save stays disabled until there's a preview.
- **Employer** (PAY-25): only the Super Admin gets Edit.
- **Cutoff management:** for Payroll Delete only; archive and restore each confirm.

## Holidays

- Holidays follow DOLE (ADR 0007).
- The pay percents come from the payslip's own premiums (`lib/holiday-pay.ts`), and a test checks every row against `computePayslip`.

## Employees

- Every field is required except Middle name, which says "(optional)". Every dropdown is a `ChoiceField`.
- The form turns off the browser's own checks, so every error comes from the server and shows under its field; after a failed save the first field with an error gets focus.
- Job designation lists the department's active designations and clears when the department changes.
- Choosing Separated adds a required Reason and Last day of work; any other status hides and sends neither.
- Government ID numbers show only their last four digits until the eye button shows them all.
- Status shows as a `Status` micro-dot. Without Employees Edit, or on an archived employee, there's no Edit.
- Leave is read-only on the employee page: it's used on the attendance sheet and set in Payroll settings.
- Notes on deliveries and protection orders ask for no medical or case details (REC-7).
- A Field staff tick saves on change and goes back if the save fails.
- Archive, never delete; Delete shows only on the Archived side, and only while unused (REC-1).

## Maintenance

- Equipment without a photo shows a **No photo** placeholder.
- The service-history checklist shows each mark as a `Status`: green Done, amber Not done or Found a problem, grey Not applicable.
