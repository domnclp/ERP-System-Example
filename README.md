<div align="center">

<h1>ERP System Example</h1>

<p>
  A payroll and operations system for a government procurement services company in the Philippines.<br>
  It replaces the company's manual Excel work for about 120 employees and is built for 10–20 admins.
</p>

<p>
  <a href="https://github.com/domnclp/ERP-System-Example/actions/workflows/ci.yml"><img src="https://github.com/domnclp/ERP-System-Example/actions/workflows/ci.yml/badge.svg" alt="CI"></a>
</p>

<p>
  <b>Next.js 16</b> · <b>React 19</b> · <b>TypeScript</b> · <b>Tailwind CSS v4</b> · <b>Supabase</b> · <b>Vercel</b>
</p>

<p>
  <a href="#what-it-does">What it does</a> ·
  <a href="#screenshots">Screenshots</a> ·
  <a href="#engineering-highlights">Engineering</a> ·
  <a href="#testing-and-delivery">Testing</a> ·
  <a href="#run-it-locally">Run it locally</a> ·
  <a href="documentation/README.md">Documentation</a>
</p>

<a href="documentation/images/payroll.webp"><img src="documentation/images/payroll.webp" alt="Payroll for one pay period: totals, deductions, approval steps and the employee register" width="100%"></a>

<p><sub>One pay period's payroll. Every name and amount in these screenshots is fake.</sub></p>

</div>

This is a portfolio copy. The company name (shown as "Example ERP"), people, addresses and cloud identifiers are placeholders, and all data is fake.

I'm the only developer. I gather the requirements, design the screens and the database, write and test the code, and run the deployment.

**Status:** deployed, with CI holding every production release. The company's first real payroll is still ahead. Development uses fake data only.

## What it does

- **Payroll:** takes a pay period from attendance to review, approval, payslips and lock. It covers overtime, night differential, holidays, leave, cash advances, SSS, PhilHealth and Pag-IBIG contributions, withholding tax, 13th-month pay and final pay.
- **Government forms:** fills in seven official PDF forms from saved payslips, including BIR 2316, BIR 1601-C, SSS R-3 and PhilHealth RF-1.
- **Attendance:** records time by hand or from a CSV import, and sends late, undertime and overtime through approval. An endpoint for a face recognition terminal is built; the terminal comes later.
- **Inventory:** tracks receipts, releases, returns, write-offs, stock counts and year-end lists, with a running balance for every item.
- **Maintenance:** keeps service schedules, reported problems and repair history for company equipment.
- **Itinerary:** plans a day's trips and stops, with a route map, a suggested order and a PDF.
- **Administration:** invite-only accounts, roles with permissions for each module, an audit log and built-in Help pages.

## Screenshots

The system has a light and a dark mode. Select a picture to see it full size.

### Payroll and government forms, in light mode

<table>
  <tr>
    <td>
      <a href="documentation/images/payslip.webp"><img src="documentation/images/payslip.webp" alt="A payslip open beside the payroll register, with the calculation under each earning" width="100%"></a>
      <br><b>Payslip</b><br>
      Each line shows how it was worked out.
    </td>
  </tr>
</table>

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="documentation/images/remittances-sss.webp"><img src="documentation/images/remittances-sss.webp" alt="The monthly SSS remittance with employee and employer shares and masked SSS numbers" width="100%"></a>
      <br><b>SSS remittance</b><br>
      The month's total and each employee's share, with ID numbers hidden until needed.
    </td>
    <td width="50%" valign="top">
      <a href="documentation/images/remittances-bir-1601c.webp"><img src="documentation/images/remittances-bir-1601c.webp" alt="The monthly BIR 1601-C return with compensation, non-taxable pay, taxable pay and tax withheld" width="100%"></a>
      <br><b>BIR 1601-C</b><br>
      The monthly tax return, item by item, in the order of the form.
    </td>
  </tr>
</table>

### Attendance, employees and inventory, in dark mode

<table>
  <tr>
    <td width="50%" valign="top">
      <a href="documentation/images/attendance.webp"><img src="documentation/images/attendance.webp" alt="Attendance for one pay period with a chart of the last working day, arrivals by day and the employee table" width="100%"></a>
      <br><b>Attendance</b><br>
      Who came in, who was late and the hours behind each payslip.
    </td>
    <td width="50%" valign="top">
      <a href="documentation/images/employees.webp"><img src="documentation/images/employees.webp" alt="The employee list with headcount by department" width="100%"></a>
      <br><b>Employees</b><br>
      Headcount by department and every employee record.
    </td>
  </tr>
</table>

<table>
  <tr>
    <td>
      <a href="documentation/images/inventory.webp"><img src="documentation/images/inventory.webp" alt="The inventory screen with total value, a value chart, waiting counts and the item table" width="100%"></a>
      <br><b>Inventory</b><br>
      Stock, value over time and counts waiting for review.
    </td>
  </tr>
</table>

## Engineering highlights

**The database decides who sees what.** Every table has Row Level Security, and app queries run as the signed-in admin. A permission check forgotten in the app can't expose someone's pay. The few server-only exceptions are written down. [Decision 0001](documentation/adr/0001-database-enforces-access-with-rls.md)

**Payroll history can't be rewritten.** Once a pay period is locked, Postgres triggers refuse changes to its attendance and payslips. A mistake is corrected with an adjustment on a later payslip, so filed reports stay true. [Decision 0006](documentation/adr/0006-locked-cutoff-never-changes.md)

**Money is exact.** Payroll math uses decimal arithmetic, rounded to the centavo. It lives in pure TypeScript functions with no database or framework code, and one function produces the live register, the saved payslip and the PDF. [payslip.ts](src/lib/payslip.ts)

**Sign-in takes two steps.** Admins use Google or a password, then a security key or an authenticator code. The database returns no payroll data until the second step passes. [Decision 0011](documentation/adr/0011-google-or-password-then-security-key.md)

## How it fits together

```mermaid
flowchart TD
    Browser["Admin's browser"] --> Pages["Pages<br/>React Server Components"]
    Browser --> Actions["Server Actions<br/>validate input with zod"]
    Pages --> Loaders["Loaders<br/>read as the signed-in admin"]
    Loaders --> DB[("Postgres<br/>Row Level Security and triggers")]
    Actions --> DB
    Pages --> Logic["Pure logic<br/>payroll, tax and date rules"]
    Actions --> Logic
```

[Layers and folders](documentation/architecture/layers-and-folders.md) explains each part.

## Testing and delivery

- **1,100+ unit tests** (Vitest) cover pay, tax, dates and the government forms.
- **1,400+ database assertions** (pgTAP) check access rules and triggers as different roles.
- **A browser test** covers sign-in, security keys and what each role can do. It runs by hand.
- **CI on every push** runs the type check, lint, unit and database tests, production build, dependency audit, secret scan and Supabase security advisors. It also calls the data API from outside to check that no rows leak. Production waits for CI to pass.

I use Claude Code as a coding assistant. Work moves from written requirements to a spec, small tickets, tests and review, as described in [the workflow](documentation/WORKFLOW.md).

## Where to look first

| To see | Open |
|---|---|
| Payroll rules and their tests | [payslip.ts](src/lib/payslip.ts), [payslip.test.ts](src/lib/payslip.test.ts) |
| Access rules tested in the database | [supabase/tests/database](supabase/tests/database) |
| The CI pipeline | [ci.yml](.github/workflows/ci.yml) |
| Big decisions and what was rejected | [Decision records](documentation/adr/) |
| Requirements, architecture and design system | [Documentation index](documentation/README.md) |

## Run it locally

You need Node.js 24 and Docker Desktop. First-time setup also needs local keys, test accounts and Google sign-in. Follow [Local setup](documentation/SETUP.md), then:

```bash
npm install
npx supabase start
npm run dev
```

Open http://localhost:3000.
