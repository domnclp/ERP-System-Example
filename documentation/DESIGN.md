# Design system

How every screen looks. Color values live in `src/app/globals.css`; the topic files name them and say where each goes. Design skills (Frontend Design, web design guidelines, `emil-design-eng`) work within these rules; they never restyle the system (DES-4). The UI loop in `WORKFLOW.md` says when each runs. Skill findings that conflict with these rules are not findings; raise one only if you think the rule itself should change.

Read this index first, then only the topic file you need. Every design rule lives in one file under `design/`.

- [Foundations](design/foundations.md): Brand, Color, Dark mode, Type, Icons, Focus and depth, Fields and errors.
- [PDFs](design/pdfs.md): the shared look of every generated PDF.
- [Sign-in and the app shell](design/shell.md): Sign-in screens, the Workspace style, Shell, Canvas, the Dashboard, Navigation.
- [Components](design/components.md): Tables, Status, Buttons, Menus, Dialogs, Choice lists (the modern dropdown: `ChoiceField`, never a native select), Date fields, Time fields.
- [Payroll screens](design/payroll.md): the Payroll cutoff page, Payslip peek, the payslip page.
- [Attendance screens](design/attendance.md): the Attendance cutoff page, an employee's attendance sheet.
- [Reports](design/reports.md): Payroll reports, Reports & Exports.
- [Settings and records](design/settings.md): Settings pages, Holidays, Employees, Maintenance.
- [Itinerary](design/itinerary.md): the Itinerary list and the itinerary form.
- [Inventory](design/inventory.md): the item table, Receive Items, Release Items, the item page and its Average unit price chart, the Inventory value over time chart.
- [Help](design/help.md): the Help frame, its shared parts and how Help copy is written.
