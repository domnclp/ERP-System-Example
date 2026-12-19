# Design: Settings, roles, admins, holidays, employees and maintenance

Part of the [design system](../DESIGN.md).

## Settings pages

- Settings use `SettingsSection` and `SettingsCard`. Save and Cancel show only once a field differs from what's saved; Cancel puts the saved values back.
- Without the Edit permission the fields are disabled, with a line saying so.
- A version used by an approved cutoff is locked: it shows a lock and "Used by the approved cutoff ending …", never an Edit.
- With no table in force, a notice says payslips take ₱0 for it.
- Each deduction and tax table has a folded "Where these come from" with its rule and legal basis. Rates by kind of day point to DOLE's Handbook (PAY-11, PAY-13).
- The Deductions page sets its tables on the ground, not in a card, so its lines are darker: `line` at 60% between table rows and columns, `line` under headings and between sections.
- Compute pay and Compute a holiday save nothing.
- **Editing a table:** while there are unsaved changes, leaving by a link asks "Leave without saving?", and reloading or closing the tab gets the browser's warning.
- **Uploading a table:** a file that fails lists its row-numbered problems and says "Nothing is saved." Save stays disabled until there's a preview.
- **Employer** (PAY-25): only the Super Admin gets Edit. Its section index marks a section Done when every value is set and Not set otherwise, as a `Status`; an empty payslip signer counts as Not set. Without the Office place, an amber notice says new itineraries have no start or end (ITIN-8); only the Super Admin gets its link. Its sections use `Section`'s `boxed` look: a card each, one-line rows, the hint always shown. The Employees page keeps one card with dividers.
- **Cutoff management:** for Payroll Delete only; archive and restore each confirm.
- **Your account** (ACC-2): one `SettingsSection` per card of the admin's own sign-in, on the ground. Security keys lists each key in a hairline card, one row each: the key icon, the name, "Added" and the date, and a red Remove that confirms. "Add security key" is an outlined button that opens the name field in place, with a line on the key's PIN and Windows' choice. Each change shows a one-line confirmation under the card; a refusal shows in red in the same place. The Authenticator app section shows only while the admin's code is on: one row in a hairline card with the phone-lock icon, "Authenticator code still on" and the date added. Its red Remove shows only once the admin has a key, and confirms; without a key, a line says to add one first. After a removal the section stays until the page is left, to show the confirmation. The Password section comes last: one row in a hairline card with the password icon, "Password set" or "No password" and a `slate` line on what it means, then an outlined "Set a password" or "Change password" that opens the form in place. The form has one New password field with a show and hide eye inside it, a meter of four bars with the rating word beside it (weak `danger`, one bar; fair and good `notice-ink`, two and three; strong `pay-net`, four), the reason it can't save yet in `ink`, a `slate` hint on random words and 15 characters, and a navy Save password that stays off until the password rates strong.

## Roles

- The picked role is kept in the address (`?role=`) with `history.replaceState`. Without one, the first role after Super Admin is picked.
- The picked item in the role list has the `copy-2` fill and a 3px `navy-800` edge on its left, like a selected `DataTable` row.
- The permission grid uses the house table cells (`cardTh`, `cardTd`). An action a module doesn't offer shows a faint dash with a tooltip.
- Admins without the Super Admin role see the tick boxes disabled, with no New role, Archive, Restore or Delete.

## Admins

- The Super Admin sees each admin's sign-in setup (ACC-9) as marks (picked 2026-12-18, `.scratch/passwords-and-security-keys/direction.md`). The three methods always come in this order and use Material Symbols: password (`Password`), security keys (`VpnKey`) and authenticator code (`MobileLockPortrait`).
  - **Admins list:** a Sign-in setup column between Sign-in and Last signed in, drawn on the server (`rich`). The cell holds three fixed slots: each method's icon at 18px in `ink`, with the security keys' count after it. A method that isn't set up shows a `slate` dash, so the slots line up. Each slot's tooltip says its state, like "2 security keys" or "Authenticator code still on". The cell's one label reads the whole setup, like "Password set, 2 security keys, authenticator code still on", or "Nothing set up". The toolbar's `legend` names the three icons at 16px in `slate`. To make room, Extra permissions shows only once the table is 1,280px wide (an admin's page lists them too).
  - **An admin's page:** the Sign-in row is a `Status`, as in the list. After the card's rows and a `rule` line, a Sign-in setup heading heads one line a method: the icon at 20px, the method's name, and its state on the right ("Set" or "Not set", the key count or "None", "Still on" or "Off"). A method that isn't set up is `slate`, icon included. With no second step, a `slate` line says "They set up a second step at their next sign-in."
- The reset button reads "Reset second step", sits right under the setup list, and shows only while the admin has a security key or an authenticator code.

## Holidays

- Holidays follow DOLE (ADR 0007).
- The pay percents come from the payslip's own premiums (`lib/holiday-pay.ts`), and a test checks every row against `computePayslip`.

## Employees

- Every field is required except Middle name, which says "(optional)". Every dropdown is a `ChoiceField`.
- The form turns off the browser's own checks, so every error comes from the server and shows under its field; after a failed save the first field with an error gets focus.
- Job designation lists the department's active designations and clears when the department changes.
- Choosing Separated adds a required Reason and Last day of work; any other status hides and sends neither.
- Government ID numbers show only their last four digits until the eye button shows them all. A TIN keeps its branch code: `•••-••6-789-000`.
- Status shows as a `Status` micro-dot. Without Employees Edit, or on an archived employee, there's no Edit.
- Leave is read-only on the employee page: it's used on the attendance sheet and set in Payroll settings.
- Pay basis (PAY-28) sits under the Daily rate in the Compensation card, in the same layout: the bold title with an outline **Switch to fixed pay** or **Switch to daily pay** button (`SwapHoriz`), the current basis with a `slate` line on how it pays, then the switches newest first, each marked Current or Upcoming, with Remove while no cutoff past Open pays with it. The form picks the start from a `ChoiceField` of cutoffs, and Switch opens a confirm dialog. The button to fixed pay shows only for a regular, and only with Payroll Edit.
- On the employee page, the Certificate of employment (REC-8) and the Certificate of Compensation (BIR 2316) share one card in the right column, under Compensation. Each section has the same layout: a bold title, a `slate` sub line, then one outline button with an icon (Print, or Download and the year).
- Notes on deliveries and protection orders ask for no medical or case details (REC-7).
- A Field staff tick saves on change and goes back if the save fails.
- Archive, never delete; Delete shows only on the Archived side, and only while unused (REC-1).
- The Privacy notice page (REC-9) is one centred column. The notice sits on a `surface` sheet, not a `card`, so it reads like the paper the employee signs. Print opens the PDF, so the page's look never changes the printed copy.

## Maintenance

- Equipment without a photo shows a **No photo** placeholder.
- The service-history checklist shows each mark as a `Status`: green Done, amber Not done or Found a problem, grey Not applicable.
