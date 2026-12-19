# Design

DES-* (the look of the system; the rules themselves are in [DESIGN.md](../DESIGN.md)).

Status: **Settled** (agreed), **Built** (settled and in the code), **Open** (needs an answer), **Deferred** (agreed to decide later). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). [Back to the index](../REQUIREMENTS.md).

Find a requirement by its ID: each has its own heading below.

## Design

| ID | Topic | Status |
|---|---|---|
| DES-1 | Colours and navy | Built |
| DES-2 | Sign-in screen | Built |
| DES-3 | Logo | Open |
| DES-4 | Design rules and skills | Settled |
| DES-5 | Workspace style | Built |
| DES-6 | Typography | Built |
| DES-7 | Tables | Built |
| DES-9 | Screens | Built |
| DES-10 | Dashboard | Deferred |
| DES-11 | Payslip peek | Built |
| DES-12 | Totals cards | Built |
| DES-8 | Colour redesign | Built |

## DES-1: Colours and navy

**Status:** Built

- Navy is the primary color: the sidebar, page titles, links, focus, the day strip's progress, the Locked step.
- Navy also fills primary buttons and selected states; a risky action in a confirm dialog is a red outline (Super Admin, 2026-11-20).
- Burgundy `#8B2635` is a brand mark only, never a control: it marks the sign-in backdrop, the active nav bar, holidays in the day strip and the deductions figure on a cutoff's totals.
- The page ground is cool white `#F3F7FC` (Super Admin, 2026-11-12).
- Full system in [DESIGN.md](../DESIGN.md).

## DES-2: Sign-in screen

**Status:** Built

- Sign-in: a centered card on a blurred navy-and-red backdrop, Google button, then the authenticator step.

## DES-3: Logo

**Status:** Open (file not supplied)

- The real logo file goes in `public/logo.png` (or `.svg`) and replaces the placeholder tile automatically.

## DES-4: Design rules and skills

**Status:** Settled

- Built UI follows [DESIGN.md](../DESIGN.md). Claude Design runs the design loop from brief to pick; no design skills are used (2026-12-11).
- A new screen or a redesign is explored first in a Claude Design session: three distinct directions on one design canvas, with different layouts. They keep the brand (colours, type, logo, icons, plain-English copy); layouts are open. The Super Admin picks one before any screen changes (2026-10-27; three variations since 2026-11-22; explored in Claude Design since 2026-12-11).
- The Claude Design design system is a copy of the repo's design rules. Changes go repo first, then a re-sync; it is never edited by hand (2026-12-11).

## DES-5: Workspace style

**Status:** Built

- Every signed-in screen uses the Workspace style (Super Admin, 2026-10-27, replacing the Ledger style): a left sidebar (Dashboard, Inventory, Payroll, Attendance, Employees, Maintenance, then Admins, Employer and Roles) (DES-8 sets the colours).
- Sign-in keeps its own design.
- Details in [DESIGN.md](../design/shell.md#app-screens-the-workspace-style).

## DES-6: Typography

**Status:** Built

- Playfair Display for page titles and the company name.
- IBM Plex Sans for everything else, sign-in included.
- Text uses Tailwind's own sizes, and the whole interface shows at 110% (2026-11-11): 16.5px body, 15.4px tables and controls.
- The payroll register stays at 100% so all its columns fit.

## DES-7: Tables

**Status:** Built

- Tables people work in have a search box, a dropdown filter per category, and click-to-sort headers.
- Rows are one line, with no column separators.
- Each employee shows an initials disc in their department's colour and their name as a link, and each department shows as its tag.
- Government remittances' lists are read and checked, not worked in: they follow its picked direction (2026-12-12) with search and pages, no sort, filter or initials disc, and a totals row.
- The header and totals stay in view while the page scrolls.
- On the Payroll cutoff page, when any payslip has warnings, a callout above the register says how many employees need a look, and **Show them** filters the register to those rows.
- Payroll and Attendance open on the current cutoff; previous and upcoming cutoffs are reached with Previous, Next, or the cutoff list.

## DES-9: Screens

**Status:** Built

- Screens split 2026-10-27:
- Attendance has its own screen (it was a section of Payroll), with the same cutoff switcher and the Payroll permissions.
- Everyone opens on the Dashboard after sign-in (DES-10).

## DES-10: Dashboard

**Status:** Deferred

- The Dashboard is an empty scaffold for now: its title only. The day strip and the due line were taken off it until the new Dashboard is designed (Super Admin, 2026-12-12).
- Inventory candidates for the new design: the Low stock and Out of stock counts (INV-14) and Waiting counts (INV-11) (Super Admin, 2026-12-14).
- What it showed until then:
- The **Dashboard** showed a **day strip** for the cutoff that covers today, one tile per day (Super Admin, 2026-10-31).
- Working days, today, rest days and holidays look different; each working day has a bar for how many of the cutoff's employees (not counting separated ones) have attendance entered, and a day after today that already has attendance counts as "filled ahead", never as done.
- Everyone sees the schedule; the bars, counts and the link to that cutoff's Attendance need Attendance View, and the Payroll link needs Payroll View.
- The counts read only employees and attendance, never pay (ACC-5).
- With no cutoff covering today it says "No cutoff covers today."
- Looks and phone layout:
- [DESIGN.md](../DESIGN.md).

## DES-11: Payslip peek

**Status:** Built

- The **payslip peek** (Super Admin, 2026-10-30): on the Payroll cutoff page, a plain click on a name in the register opens that employee's payslip, read-only, in a panel on the window's right edge.
- It shows the blockers and warnings, the employee's info, every payslip line, adjustments / others and net pay, with links to the full page, the Attendance sheet and the Payslip PDF. ↑ and ↓ step through the shown rows; Escape, Close or a click outside the peek shuts it.
- It's kept in the address, so Back closes it.
- Ctrl-click opens the full page in a new tab, and under 1024px a click opens the full page.
- Details in [DESIGN.md](../design/payroll.md#payslip-peek).

## DES-12: Totals cards

**Status:** Built

- The cutoff's **totals cards** (Totals, Deductions, Approval workflow status) respond to pointing, a tap or the keyboard (Super Admin, 2026-10-31): a Deductions donut with the total in the middle.
- The stacked gross bar was dropped 2026-11-22:
- Totals is a plain sum of gross, deductions, adjustments and net pay.
- Only on the cutoff's Payroll page.
- Details in [DESIGN.md](../DESIGN.md).

## DES-8: Colour redesign

**Status:** Built

- Colours redesigned 2026-10-27: warm neutrals, near-black text (navy is no longer a text colour except links), grey only for hints and table headers, bold page and section titles, errors in a brighter red than brick.
- Dark mode: each admin picks Light or Dark, saved to their account (an account saved as System before 2026-11-22 still follows the device); PDFs and printing are always light.
- Details in [DESIGN.md](../design/foundations.md#color).
