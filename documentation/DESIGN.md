# Design system

How every screen looks. Color values live in `src/app/globals.css`; the topic files name them and say where each goes. Building works within these rules and never restyles the system. New screens and redesigns are explored first in Claude Design, where layouts are open and only the brand is fixed (DES-4). The UI loop in `WORKFLOW.md` says when each happens.

Read this index first, then only the topic file you need. Every design rule lives in one file under `design/`.

- [Foundations](design/foundations.md): Brand, Color, Dark mode, Type, Icons, Focus and depth, Fields and errors.
- [PDFs](design/pdfs.md): the shared look of every generated PDF.
- [Sign-in and the app shell](design/shell.md): Sign-in screens, the Workspace style, Shell, Navigation.
- [Components](design/components.md): Page frame, Tables, Status, Buttons, Menus, Dialogs, Choice lists (the modern dropdown: `ChoiceField`, never a native select), Charts, Date fields, Time fields.
- [Payroll screens](design/payroll.md): the Payroll cutoff page, Payslip peek, the payslip page.
- [Attendance screens](design/attendance.md): the Attendance cutoff page, an employee's attendance sheet.
- [Reports](design/reports.md): Payroll reports, Remittances, Reports & Exports.
- [Settings and records](design/settings.md): Settings pages, Roles, Admins, Holidays, Employees, Maintenance.
- [Itinerary](design/itinerary.md): the Itinerary list, form and page.
- [Inventory](design/inventory.md): the item table, Count, Year-end, the item page, Movements, Receive Items, Release Items.

These files hold only rules the code and the built screens can't show. How a screen is laid out is in the screen itself and its chosen Claude Design direction, so new designs aren't anchored to the old layout.
- [Help](design/help.md): the Help frame, its shared parts and how Help copy is written.
