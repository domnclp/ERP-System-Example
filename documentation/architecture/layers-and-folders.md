# Layers and folders

The layers, the folder map and testing. Part of [Architecture](../ARCHITECTURE.md). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md).

## The layers

A request passes through four layers. Each has one job, so a rule lives in exactly one place.

| Layer | Where | Job |
|---|---|---|
| Pages | `src/app/**/page.tsx` | Compose a screen: load data, render server components, hand interactive parts to client components. |
| Loaders and actions | `data.ts`, `actions.ts`, `*-actions.ts` beside each route | Read from and write to Supabase as the signed-in admin. Actions validate input and explain errors. |
| Pure logic | `src/lib/*.ts` | Payroll math and date rules, with no database and no React. The part most worth testing. |
| Database | `supabase/migrations/` | Tables, Row Level Security, and triggers. The final word on who may do what and what may change. |

**Why the database has the final word.** One developer writes and reviews everything, and payroll is the most sensitive data the company has. If permission checks lived only in TypeScript, one forgotten check would expose pay ([adr/0001](../adr/0001-database-enforces-access-with-rls.md)). So every query runs as the signed-in admin, RLS filters the rows, and triggers refuse forbidden changes. The app checks permissions too, but only to decide which buttons and menus to show.

**Why payroll math is pure.** The payslip (PAY-12) has to match the company's Excel sheet to the centavo. Keeping it in `src/lib/payslip.ts`, with no database or framework, means it can be tested line by line with plain inputs and outputs, and the same function produces the live register, the saved payslip and the PDF.

## Folder map

```
src/
  proxy.ts                    refreshes the Supabase session on every request
  app/
    (auth)/login, two-factor  Google sign-in, then the second step: a security key
                              (lib/supabase/security-keys.ts) or the authenticator code.
                              sign-in-actions.ts checks a password or a code on the
                              server, which counts the tries (ACC-2, ADR 0013)
    auth/callback             OAuth callback
    (app)/                    signed-in shell: layout, sidebar, mobile nav, theme switch
      account/                Your account (ACC-2): the signed-in admin's own security
                              keys. data.ts lists their factors; controls.tsx adds and
                              removes keys straight from the browser through Supabase
                              Auth. No Server Action for keys: the key answers the
                              browser, and Auth itself requires aal2 to add or remove a
                              factor, so RLS and the secret key aren't involved.
                              actions.ts saves the admin's password (savePassword)
      dashboard/              the opening screen after sign-in (empty for now)
      attendance/             the current cutoff, cutoffs/[id] (employees/[employeeId],
                              import, time-records/route.ts: the time records
                              sheet PDF, or one time record with ?employee=,
                              ATT-12); actions.ts.
                              Uses the Payroll permissions
      employees/              list, [id], new, archived, departments
      inventory/              the item table, Receive Items and Release Items (form-parts.tsx holds their shared parts), receipts/ (Receipts, INV-5: data.ts reads a month's, a supplier's or one receipt's lines through `inventory_report_lines` with their line totals and linked returns to supplier, `receiptFlags`, `comparisonDays` and `findsReceipt` from `lib/receipts.ts`; `ReceiptList` in controls.tsx searches and pages in the browser; receipt-band.tsx holds the month's cards; supplier-controls.tsx edits, archives and restores a supplier; [id]/export/route.ts streams one receipt as CSV; old `/inventory/suppliers` links redirect here in `next.config.ts`), count/ (the Count screen: its own data.ts, which never sends the available stock to the browser, count-form.tsx, and the `saveCounts` Server Action, which calls `inventory_save_count` once per filled row and reads each saved count back for `countResult` in `lib/inventory.ts`, INV-10 to INV-12; in December and January the page shows the Year-end count card, `yearEndYear` in `lib/year-end.ts` picks the year, `?year-end=Materials` turns the form into that stockroom's Year-end count, and `sendYearEndCount` calls `inventory_send_year_end_count`), waiting-counts/ (Waiting counts for Inventory Approve: its data.ts reads waiting counts and the counters' names through `admin_names`, and the `decideCount` Server Action calls `inventory_decide_count`, INV-11; the Inventory screen's callout counts them with `countWaiting`), items/[id]/ (one item, its stock card, read through `inventory_stock_card`, with each return line's linked receipt or release read from `inventory_movements.linked_id` under Inventory View, and in controls.tsx the reorder level form for Inventory Approve; its Server Action `setReorderLevel` calls `inventory_set_reorder` with the lead time unchanged, INV-14), items/[id]/write-off/ (the write-off form, write-off-form.tsx; the `recordWriteOff` Server Action in write-off-actions.ts calls `inventory_record_write_off` with an id made in the browser and the photo the browser uploaded, INV-7), returns/new/ (the return form, return-form.tsx: `loadReturnSource` in data.ts reads the receipt or release with `returnable` from `lib/inventory.ts`, and the `recordReturn` Server Action calls `inventory_record_return` with an id made in the browser, INV-7; the stock card uses `returnable` too, keyed by movement, to show **Return**), movements/ (Movements: one month of every item's movement lines, or with `?supplier=` one supplier's over all months, through `loadMovements` in data.ts, which reads `inventory_report_lines` and marks changed lines from `loadChanges`; the page sends the lines to `MovementList` in controls.tsx, which filters by kind, date and search in the browser with `showsKind` and `findsMovement` from `lib/inventory.ts`, and the row text `movementDetails`, shared with the stock card, INV-15), movements/[id]/change/ (Change a movement, INV-9: `loadMovementToChange` in data.ts reads the movement and the first count since it was recorded, which locks its date and each counted line's item and quantity, and the page loads the items a line may move to with `loadItems`; change-receipt-form.tsx with the `changeReceipt` Server Action for a receipt, change-movement-form.tsx with `changeMovement` for a release, return or write-off, both calling `inventory_change_movement`; `changeable` in `lib/inventory.ts` says which stock card rows offer Change), change-controls.tsx (the change list and the stock card's **Changed** mark, from `loadChanges` in data.ts, which reads `inventory_stock_card_changes`, and `changeLines` in `lib/inventory.ts`; the receipt View on Receipts shows the same list, INV-9), files/[...path]/ (streams a receipt or release photo from the private `inventory` bucket through the signed-in user's client, so Storage RLS decides), data.ts, actions.ts and upload.ts (INV-1, INV-3 to INV-8, INV-11, INV-14). Uses the Inventory permissions
      maintenance/            equipment carousel, service history and private files
      payroll/                cutoffs/[id] (register, payslips, export files;
                              the page loads the cutoff, its payslips, and
                              the days with no attendance for Needs attention; the
                              register's payslip peek is ?payslip=<employee
                              id>, drawn from those same payslips, already
                              formatted, so it never loads anything itself),
                              schedule, holidays, deductions,
                              consent/[kind]/[id] (the consent form PDF
                              for a bale or an adjustment below ₱0,
                              PAY-6, PAY-20), reports
                              (Reports & Exports, whose export/[file]
                              route serves the agency lists, the
                              SSS R-3 (sss-r3.pdf, quarter-end
                              months), the
                              PhilHealth RF-1 (philhealth-rf1.pdf),
                              the Pag-IBIG MSRF (pagibig-msrf.pdf)
                              and STLRF (pagibig-stlrf.pdf),
                              the BIR 1601-C's figures and form
                              (bir-1601c.csv, bir-1601c.pdf)
                              and the 2316, ?employee= for a
                              leaver's own,
                              then remittances, year-end (the four
                              year-end reports as tabs; data.ts loads
                              them and their cards), and the year-end
                              files: certificates/form (the 2316 on
                              BIR's form), alphalist/export (the
                              DAT file, the schedule CSVs and
                              BIR's 1604-C form),
                              annex-f (data.ts checks the 2316
                              figures with lib/substituted-filing.ts;
                              export/route.ts serves the PDF),
                              thirteenth-month/export/[file] (the
                              year's 13th-month files named in
                              lib/exports.ts). /payroll/downloads and
                              /payroll/exports redirect to Reports &
                              Exports, and the four old year-end page
                              addresses to their tabs, with a
                              permanent 308 from next.config.ts)
      users/                  admins, roles, archived
      audit-log/              the audit log (REC-4), Super Admin only
      help/                   Help (SYS-11): the contents layout, parts.tsx (the shared Help
                              parts and HelpArticle, which checks the chapter's view
                              permission), and one static page per chapter/page
  components/                 page-header, data-table, department-tag, back-link, brand-mark, date-picker, menu, dialog, settings-section, payslip-sheet, time-field, ui.ts
  lib/
    payslip, payslip-sheet, payslip-peek, attendance, attendance-band, cutoffs, rates, yearly, money, gov-ids, dates, theme   pure logic (+ *.test.ts)
    cutoff-membership         who a cutoff is about: expected to attend (on a date, in a cutoff), an empty day, "passed", bale that wasn't rejected, who the Attendance page lists; the Attendance page, the sheet, Needs attention and payroll all ask here
    attendance (saved day)    savedDay reads a saved attendance row once: the decided entry, the entry before decisions, the sessions and the time out for overtime (none while a session time is missing). Days before the cutoff go through it too
    time-record               a time record page's rows (ATT-12): the sheet's status, the saved times, and late, undertime and overtime as measured before decisions. Also the time records sheet's: each employee's hours and marks per date, the department totals, and which rows go on which page
    attendance-totals         an employee's bale days (a Decimal) and approved and pending overtime for a cutoff; the Attendance table and payroll both read it, so the table matches the payslip
    employee-record           the copy of an employee's record (REC-9): saved payslips grouped by the year of their pay month with each year's total, and the sentence that names the sections with no rows
    holiday-pay               the Holidays pay guide and PAY-17's one rule, `holidayStatuses`: each regular holiday in a cutoff is paid, automatic, blocked or not paid; the payslip pays from it and the employee's sheet shows automatic and blocked from it. Its look-back helpers (`lookbackDays`, `holidaysPaidBefore`) live here too
    payroll/data.ts loadLookback  the holidays and each employee's attendance in the 14 days before a cutoff; payroll's loader and the sheet both call it (the sheet for one employee)
    help                      the Help list: chapters (each needs its module's view permission), pages and sections; drives the contents, "On this page", breadcrumb, Previous/Next and the sidebar's Help link
    exports                   a cutoff's downloads: menu steps, file names, paper sizes (one list for Export, Reports & Exports and the export route)
    forms, labels, access-labels, auth                                  shared helpers
    second-step               the last-second-step rule and the plain messages for a failed key (ACC-2)
    supabase/                 server, client, admin (secret key), proxy, env, database.types.ts;
                              security-keys.ts adds a key and signs in with one, in the browser
    pdf/documents.tsx         payslip and register PDFs (Noto Sans from pdf/fonts, traced into /payroll routes by next.config.ts); documents.test.ts reads their text back with unpdf
    form-placements           what every official form shares (PAY-21): the Placement type (position, text), formAmount, capitals, ID digits, TINs in BIR's boxes, MM-DD-YYYY dates, text on a line, text in a cell, one-character-per-cell boxes and text wrapped over rows of them
    certificate-form          the BIR 2316's placements: one employee's figures and details as (position, text) on BIR's September 2021 form, positions measured once from its boxes
    r3-form                   SSS's R-3 placements: the quarter's three SSS lists merged into one row per employee, as pages of 15 rows on the REV. 08-99 form, with page totals, "Nothing follows", and the grand total and recorded remittances per month on the last page
    rf1-form                  PhilHealth's RF-1 placements: the month's PhilHealth list as pages of 10 rows on the February 2014 form, with page totals, the grand total and the recorded remittance
    msrf-form                 Pag-IBIG's MSRF placements: the month's Pag-IBIG list as pages of 12 rows on the V07 form, with the total remittance on the last page
    annual-return-form        BIR's 1604-C placements: the year's twelve 1601-C item 25 amounts with each month's recorded BIR filing, totals, item 11's refund date and the employer's Part I, on the January 2018 form's one page
    withholding-return-form   BIR's 1601-C placements: the BIR 1601-C tab's items 14 to 36 and the employer's Part I, one character a cell, on the January 2018 form's two pages
    stlrf-form                Pag-IBIG's STLRF placements: the month's Pag-IBIG loan payments taken, one row per loan (contributions.ts loanPayments), as a set of 14-row pages per loan kind on the V06 form, each with its loan type and total
    pdf/form-filler.ts        the one filler for every official form: draws pages of placements over the form's own PDF, one of its pages under each (the 1601-C uses both) (pdf/forms, named by form and version, traced into /payroll routes) with pdf-lib, the one PDF tool not @react-pdf/renderer; pdf-lib edits an existing PDF, which @react-pdf can't. pdf/bir-2316.ts passes the 2316's PDF; form-filler.test.ts checks each form loads
    pdf/reports.tsx           the remittance contribution lists, BIR 2316 worksheets, Annex F, the employee record copy, the time record and the time records sheet as PDF, with the documents' fonts and greys; reports.test.ts checks the 2316 sums and the pages of the time records sheet
supabase/
  migrations/                 schema, RLS, triggers, starter data (holidays, roles, defaults)
  tests/database/             pgTAP tests, one file per area
  seed.sql                    fake local data only
  config.toml                 local auth settings
scripts/
  dev-accounts.mjs            local test accounts (run by db:reset)
  bootstrap-super-admin.mjs   the first cloud Super Admin
  reset-authenticator.mjs     the second-step reset, for when nobody can do it in the app
  e2e-access.mjs              browser check of sign-in and access
.github/
  workflows/ci.yml            the checks on every push; production waits for them
  dependabot.yml              weekly update PRs for npm and GitHub Actions
```

## Testing

| Kind | Command | Covers |
|---|---|---|
| Unit (Vitest) | `npm test` | Everything pure in `src/lib`: payslip lines and totals, attendance results, cutoff membership, the Attendance band's day and on-time trend, working days in a cutoff and the rules for its dates, rate resolution, 13th month and the Certificate of Compensation (BIR 2316), money rounding, government ID formats, date formatting. |
| Database (pgTAP) | `npm run test:db` | Each area's RLS (who can read and write) and its guard triggers, run as different roles. Doesn't touch the local data. |
| Browser | `npm run test:e2e -- http://localhost:3000` | Sign-in with the authenticator app (chosen in place of the first-sign-in key setup), adding a security key and signing in with it (a virtual authenticator), removing the authenticator app, the last key that can't be removed, the Users screens, what each role can see and do, that archiving, a removed permission and sign-out take effect at once, and that a second-step reset ends old sign-ins at their next token refresh and leads to setting up a key, in Microsoft Edge against a production build. Resets the local database first. |
| Build | `npx next build` | Types, prerendering, and the Suspense rules. |

CI runs the unit, database and build checks on every push, with `check:data-api` and the Supabase security and performance advisors ([SETUP.md](../SETUP.md#7-ci-and-dependabot)). The browser check stays manual.

Manual browser checks use http://localhost:3000.
