# Database tables

Saved payslips, contribution tables, departments and job designations, Maintenance and migrations. Part of [Architecture](../ARCHITECTURE.md). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md).

## Saved payslips

- **A cutoff's payroll** comes from one place: `loadCutoffPayroll` in `payroll/payslips.ts`.
- The cutoff page, one employee's payslip page, the downloads and approval all call it.
- It returns the payslips, `source` (`saved` once approved, else `live`; only approval forces live) and a summary: totals, deduction parts, earnings parts (`earningsParts`: each part with its counts and percent of gross, plus "Not split" for payslips saved without parts), what's due to remit, the payslip count, the employees **expected to attend**, how many payslips need a look, and who has an **approval blocker**.
- The loader only reads the database; `buildCutoffPayroll` in `lib/cutoff-payroll.ts` decides who is paid (not archived, and not separated unless it's their **final cutoff** or something is entered for them), builds each payslip and the summary, and is tested in `cutoff-payroll.test.ts`.
- `computePayslip` keeps approval blockers (a day with no daily rate) apart from warnings, so approval never reads warning text.

### Approving and saved payslips

- Approving a cutoff calls `approve_cutoff` with the computed payslips.
- The function locks the cutoff and saves the batch and status change in one transaction under the caller's permissions.
- A failed write rolls back the whole approval.
- The database checks who approves, not the amounts: it saves the payslips it is given.
- So Payroll Approve stays with the Super Admin only; before another role gets it, the amounts need checking in the database.
- Reports (remittances, 13th month, Certificate of Compensation (BIR 2316)) read saved payslips from Approved and Locked cutoffs.
- Downloads from those cutoffs also read the saved payslips.
- The reports load them with `loadSavedPayslips(from, to)` in `payroll/payslips.ts`, which reads each one back with `fromSaved`; only `lib/payslip.ts` knows the older stored versions (v1 had no employer shares, basic pay or withholding tax, and reads back as ₱0 and basic pay = gross; before v5 there were no earnings parts, and `earnings` reads back as null; before v6 there was no split or employment type: those read back as regular, with every contribution taken on the second cutoff).
- Later changes to rates, holidays or settings therefore never alter a payslip that has been approved.
- Since v14 a final payslip saves `finalPay` (the separation reason and `separatedOn`, PAY-26).
- Which cutoff is a leaver's final one is decided by `finalCutoff` in `lib/final-cutoff.ts`, from the cutoffs and those saved marks that `loadFinalPayRecords` reads; `loadCutoffPayroll` passes the result to the builder as `finalPay`, and the employee page uses the same rule.
- `monthContributions` marks a first-cutoff payslip that already worked out the whole month (`contributionHalf` `month_end`) as `wholeMonth`, and the builder then leaves that leaver off the month's second cutoff.

## Contribution tables

### Versions and access

- `contribution_tables` holds one version per agency and start date, its brackets in a `rows` JSON array (pay from, pay to, employee share, employer share, EC; each share `fixed` or `percent`).
- The shape is described at the top of its migration and typed in `lib/contributions.ts`, which finds the table in force and the bracket for a month's pay.
- Viewing needs Payroll View; adding or changing a version needs Payroll Edit; delete is revoked.
- The guard trigger `table_version_rules` (on both tables) refuses changing a version an approved or locked cutoff used, and a new or moved version that such a cutoff would then use; `contribution_version_user` and `withholding_version_user` find that cutoff (a contribution table is looked up on a cutoff's `pay_month`, so every cutoff of a month counts).
- `lib/table-rows.ts` turns grid rows (strings) into the stored shape after the row checks, with row-numbered messages, and `firstUse` tells the pages which versions are locked.
- `saveTableVersion` in `payroll/deduction-actions.ts` saves from the editor at `/payroll/deductions/[table]` (`sss`, `philhealth`, `pagibig` or `withholding`; `?version=<id>` fixes that version, without it a new one starts from a copy of the rows in force).

### Reading uploads

- **Reading uploads:** `rowsFromCsv` in `lib/table-rows.ts` reads a CSV by its headings (`CSV_COLUMNS`; a share ending in % is a percent) and runs the same row checks, so the upload page at `/payroll/deductions/[table]/upload` reads the file in the browser and previews the stored rows.
- It posts them to `saveTableVersion` as a new version, and the server checks them again.
- `csvTemplate` gives the headings-only template: one for contribution tables, one for withholding.
- **PDF reading:** on the withholding table the page also takes the BIR's PDF.
- It loads `unpdf` (a serverless build of PDF.js) only when a PDF is chosen, takes each page's text in the browser, and `withholdingRowsFromPdf` reads the SEMI-MONTHLY block (the prescribed taxes, then each "+ 15% over P 10,417") into rows for the same checks.
- A PDF with no text on any page is a scan and is refused.
- Contribution circulars aren't read:
- SSS Circular 2024-006 is a scan.
- The test reads the real Annex E text saved in `lib/fixtures/bir-annex-e.json`.
- **On the payslip PDF:** `contributionBasis` and `withholdingBasis` write the working beside each government line ("2.5% × ₱18,261.88 month pay", the SSS bracket, the BIR step).
- `loadCutoffExport` (`payroll/exports.ts`) reads them from the versions in force on the cutoff's end, which never change once an approved cutoff has used them.

### Withholding tables and how pay is taxed

- `withholding_tables` holds the BIR withholding tables the same way: one version per kind and start date, its rows in a JSON array (from, fixed amount, percent over), with the same access.
- `kind` is `semi_monthly`, the table each cutoff uses, or `annual`, the table the year-end tax adjustment uses (PAY-23); `loadWithholdingTables(kind)` reads one kind, and the guard trigger locks a version among versions of its own kind.
- `lib/withholding.ts` finds the version in force on a cutoff's period end and the tax on its taxable pay.
- The minimum wage (anyone at or below it is a minimum wage earner and pays none), `adjustments.taxable` and `adjustments.kind` are the other tax inputs (PAY-14).
- `kind` is `other` (the default), `other_benefit`, `basic_correction` or `thirteenth_month_shortfall`; a check refuses an other benefit or a 13th-month shortfall that's a deduction or ticked Taxable.
- A basic correction (unpaid days worked, or overpaid days as a deduction) and a wage differential add to the payslip's basic pay, so the 13th month counts them, and to the pay contributions and tax are worked out on (PAY-8, v18); `addAdjustment` always saves a basic correction ticked Taxable.
- The form's entry kinds name what each saves (`saves` in `lib/adjustment-kinds.ts`).
- An other benefit is never taxed on its cutoff: the payslip saves it, with unused leave past 12 days, as `otherBenefits` (v17), and `yearTaxablePay` adds the year's 13th month and other benefits over ₱90,000 (PAY-23).
- `adjustment_kinds.test.sql` covers the checks.
- `employees.employment_type` is a label only; payslips saved before v12 mark a contractual or part-time one `notCovered`.
- `payroll_settings.night_differential_percent` (10 to 100) prices night differential (PAY-11).
- The rates for each kind of day (work, overtime, late) live in one place, `dayRates` in `lib/holiday-pay.ts`, which the payslip, the Holidays guide and the Deductions page and rail all read; `dayExtras` there prices one day for the rail as the payslip does.
- The payslip takes approved overtime per date (`PayslipInput.overtime`) so each record gets its date's rate.
- Saved payslips are v13; v13 pays a separated employee's holidays up to their last day of work (`PayslipInput.separatedOn`, PAY-17).

### Year-end tax adjustment

- The year-end tax adjustment (PAY-23): `loadCutoffPayroll` fills `PayrollSnapshot.yearEnd` on December's second cutoff, or when a separated employee is on the payroll, with each employee's taxable pay, tax withheld and basic pay summed from the pay year's earlier saved payslips (`loadSavedPayslips`), their `previous_employer_pay` row, the annual table and the first earlier cutoff not yet approved; `buildCutoffPayroll` passes it to everyone there, and `computePayslip` replaces the cutoff's tax with the year's tax due less what was withheld, saving the figures as `yearEnd` (v11).
- `yearTaxablePay` in `lib/yearly.ts` is the one definition of the year's taxable pay, shared with the Certificate of Compensation (BIR 2316).
- `thirteenth_month_payments` holds the 13th-month payment (PAY-8): one row per employee and year (unique), with the basic pay counted, the estimated days, the daily rate used, the amount, `paid_on` (Manila today) and `saved_by`.
- Payroll View reads it, Payroll Approve inserts it; update and delete are revoked.
- The guard trigger `thirteenth_month_payment_rules` refuses a row before December's first cutoff of that year is approved or locked, while an earlier cutoff of the year is Open or In review, or once the next January's first cutoff is approved or locked.
- `cutoff_keeps_thirteenth_month` on `cutoffs` refuses sending December's first cutoff back once the year is paid, and December's second once the next January's first cutoff is approved or locked too.
- `loadThirteenthMonthPayments` in `payroll/payslips.ts` reads a year's rows (null when there are none), `loadThirteenthMonth` in `payroll/yearly-data.ts` works out the register's stage (earning, owed, paid) with `thirteenthMonthOwed` in `lib/yearly.ts`, and `payThirteenthMonth` in `payroll/yearly-actions.ts` saves every row in one insert.
- The payments reach `PayrollSnapshot.yearEnd.payments`, so final pay and `yearTaxablePay` count the 13th month paid that year, and the 2316 the same way.
- On January's first cutoff the loader fills `PayrollSnapshot.thirteenthMonthTrueUp` from last year's register, and `buildCutoffPayroll` adds each shortfall as a `thirteenth_month_shortfall` adjustment, like a wage differential; it's never saved as an adjustment row.
- `thirteenth_month_payment.test.sql` covers the table.
- `government_loans` holds an employee's government loans (PAY-4): `kind` (text, checked against the four kinds in `lib/government-loans.ts`, which also gives each kind's agency), `monthly_amount`, `first_month` and `last_month` (each a month's first day) and `archived_at`. Payroll View reads, Payroll Edit inserts and updates, delete is revoked. The guard trigger `government_loans_rules` refuses an amount of ₱0 or less, a last month before the first, and any change but archiving or restoring. Two active loans of one kind may share months (20261127022913 removed a one-per-kind check). `government_loans.test.sql` covers it; the employee page reads it with `loadGovernmentLoans` and writes it in `employees/loan-actions.ts`.
- `previous_employer_pay` holds one row per employee and year (taxable pay, tax withheld), with Payroll View and Edit access, revoked delete and a guard trigger refusing changes once an approved payslip that year carries a year-end adjustment.
- `remittances` holds one recorded remittance or BIR filing per agency (`remittance_agency`: the three contribution kinds and `bir`) and month (its first day), unique on both: `paid_on`, `reference_no`, `note`, `updated_by`, `updated_at`, and no amount (PAY-21). Payslip contributions keep `contribution_kind`.
- Payroll View reads it, Payroll Edit inserts and updates, delete is revoked.
- Its guard trigger `remittance_rules` refuses a month whose second cutoff isn't approved or locked, and a date paid before the month's last day or after today in Manila; a check keeps `reference_no` 1–40 characters after trimming and `note` to 300.
- On update it refuses a change of `agency`, `month`, `id` or `created_at`, so a record can't be moved off its month.
- `cutoff_keeps_remittances` on `cutoffs` refuses sending an approved second cutoff back while its month has a recorded remittance or BIR filing.
- The trigger trims the reference number and note and stamps `updated_by` and `updated_at`.
- `loadRecordedRemittances` in `payroll/reports/report-data.ts` reads a month's records with who changed them, and `recordRemittance` in `reports/remittances/actions.ts` upserts by agency and month.
- `due_date_rules` holds one due-date rule per `remittance_agency` (its key): `day` (1–28 of the next month, null for its last day) and `december_day` (December's day of January, null to follow `day`). The migration adds the four starting rules. Payroll View reads, only the Super Admin updates, insert and delete are revoked.
- `moved_due_dates` holds one agency's month due on another date: `agency`, `month` (its first day; the two are the key) and `due_on` (not before the month's last day; null sets it back to the rule). Payroll View reads, only the Super Admin inserts and updates, delete is revoked.
- `loadRecordedRemittances` also returns each agency's rule and moved date, and `dueDate` and `dueStatus` in `lib/due-dates.ts` work out the date and status. `saveDueDateRules` in `reports/remittances/actions.ts` writes the rules. Nothing writes `moved_due_dates` since 2026-12-12; rows moved before still apply. `due_dates.test.sql` and `remittances.test.sql` cover both tables and BIR filings.
- `report_downloads` logs report downloads (PAY-10): `report` (`report_kind`: `sss`, `philhealth`, `pagibig`, `bir_1601c`, `thirteenth_month`, `bir_2316`, `alphalist`, `annex_f`), `period` (the month's first day; January 1 for the year-end reports, by a check), and `downloaded_by` and `downloaded_at`, filled only by their defaults. Insert-only: Payroll Export inserts `report` and `period` (a column grant), Payroll View reads, update and delete are revoked. `logDownload` in `payroll/exports.ts` writes a row from the export routes and ignores a failure; `loadDownloads` in `reports/report-data.ts` reads a period's rows with names. `report_downloads.test.sql` covers it.
- The Monthly withholding return (BIR 1601-C): `loadWithholdingReturn` in `reports/report-data.ts` reads January to the month with `loadSavedPayslips` and the year's `thirteenth_month_payments`, and `withholdingReturn` in `lib/withholding-return.ts` gives items 14 to 36 as each employee's `certificateFigures` to the month less those to the month before. The BIR 1601-C tab of `reports/remittances` shows it; its CSV is `bir-1601c.csv` on the export route, logged as `bir_1601c`.
- The cards on Reports & Exports come from `lib/report-cards.ts`, one pure function per card. `loadCutoffFact` reads when a cutoff was last approved from `cutoff_events`, so only a later download ticks. `loadUrgentMonth` with `urgentMonth` in `lib/due-dates.ts` gives the Payroll line (`reports/due-warning.tsx`).
- `employee_personal_details` holds one row per employee (its key is `employee_id`): `sex` and `civil_status` (enums of the same names, both nullable), `solo_parent`, `solo_parent_id_no` and `solo_parent_id_expires`; a check keeps the ID only for a solo parent (REC-7).
- The employee form shows Solo parent as a civil status: it saves `solo_parent` true with `civil_status` null (`splitCivilStatus` in `lib/personal-details.ts`), and `createEmployee` and `updateEmployee` upsert the row with the employee.
- `deliveries` holds an employee's deliveries: `delivered_on`, `note` (up to 200 characters) and `archived_at`.
- Employees View reads `employee_personal_details` and Employees Edit inserts and updates it; only Payroll Approve reads, inserts or updates `deliveries`; delete is revoked on both.
- `confidential_leave_extensions` holds the extra Confidential leave days a protection order gives (PAY-27): `employee_id`, `year`, `extra_days` (1–366), `order_ref` (the only note, 1–80 characters) and `archived_at`, with the same access and revoked delete.
- `loadPersonalDetails` in `employees/data.ts` reads the details, deliveries and maternity periods, `loadStatutoryLeave` reads the year's extensions, and `employees/personal-actions.ts` adds, archives and restores deliveries and extensions.
- `minimum_wages` holds the dated minimum wage (PAY-24), with the same access and revoked delete; `loadMinimumWages` in `payroll/data.ts` reads it.

### The payroll loader

- The payroll loader (`payroll/payslips.ts`, `monthContributions`) reads the cutoff's mark.
- A first cutoff gets the tables and the label of its second cutoff; a second cutoff gets the tables and, from its month's approved first cutoff, what each employee's saved payslip took (pay, SSS, Pag-IBIG).
- `splitContributions` in `lib/payslip.ts` does the split (PAY-4).
- The SSS and Pag-IBIG base, saved as `contributionBase`, is the pay plus the adjustments saved as `other` and ticked Taxable; `tookOf` hands the month end the first cutoff's base and those adjustments, so PhilHealth still sees the pay without them (PAY-4).
- On the second cutoff it looks SSS and Pag-IBIG up on the month's base and PhilHealth on the monthly basic salary, `PHILHEALTH_DAYS_A_MONTH` (26) × the daily rate on the period end, saved as `philhealthBase` (payslip v9; older saved payslips keep their month-pay PhilHealth).
- While the first cutoff is still Open or In review, the second cutoff's draft takes no contributions or withholding tax and warns "Contributions and withholding tax wait for Nov 1–15"; the database refuses sending it for review until then anyway.
- `buildCutoffPayroll` lists **Contributions not taken**: what payslips couldn't take, and the rest owed for anyone the first cutoff paid who isn't on the second cutoff.
- It also adds each regular's **wage differential** (`wageDifferentials`, PAY-24) when a minimum wage started inside the previous cutoff: that cutoff's payslip from the start day, priced at the difference instead of the rate.
- The loader reads the previous cutoff's attendance only then.
- The employer shares, EC, the pay they were worked out on, what the month owes, what the first took and what wasn't taken go into the saved payslip's lines.

## Departments and job designations

- `admin_accounts.deleted_at` marks a deleted account that history still names (REC-1). A check (`admin_accounts_deleted`) requires a role while it's empty; once set, the account is archived with no role or employee record.
- `job_designations` belongs to one department (REC-2, REC-5).
- A name is unique per department among active designations, case-insensitive (`job_designations_name_active`), trimmed and at most 80 characters (`job_designations_name_trimmed`).
- `employees.department_id` and `employees.job_designation_id` are required, and the composite foreign key `employees_job_designation_in_department` (job designation, department) to `job_designations (id, department_id)` makes the database refuse a designation from another department.
- RLS follows `departments`: read with Employees View, Payroll View or Attendance View, add with Employees Create, change with Employees Edit; delete is revoked.
- `field_staff` (boolean, default false) marks the designation's holders as field staff; Driver and Liaison Officer in Logistics start true.
- It changes under the same policy and guard triggers as a rename, and nothing recomputes saved days when it changes.
- Reads take the name through the relation, `...job_designations(job_designation:name)`, so screens still get `job_designation` as text.
- The 9 departments (`…b000-00000000000D`) and their designations (`…b100-0000000000DK`, department D's Kth) have fixed ids from their migration, which the seed and data scripts use.

## Maintenance

`maintenance_equipment` keeps the unit, due date, availability, photo and archive date. `maintenance_problems` keeps reports and links a repaired report to a service entry for the same unit. `maintenance_service` records repairs and scheduled maintenance. `maintenance_receipts` links files to each service entry. The carousel reads a summary for each unit and loads the history for the open panel.

- Vehicles also keep a fuel type, a starting odometer reading and a next-due mileage; a check keeps these empty for other categories.
- Service entries keep an odometer reading and, for a passenger car PMS, the PMS mileage.
- The summary takes the highest reading as the latest.
- `maintenance_checklist` keeps one row per PMS task with its mark and the reported problem it opened.
- The PMS schedule lives in code (`lib/maintenance.ts`); the Server Action builds the task list from it, and the rows keep the tasks as they were on the day.
- A guard trigger lets a correction change only the mark, and a task keeps its problem once linked (MAINT-17).

Maintenance View and the authenticator step gate reads through RLS. Write functions check the Maintenance permission for the operation. They lock the unit before changing its history, so a repair and its selected report closures save together or roll back together. Archiving and restoring require Maintenance Archive. The app never deletes the unit or history.

The signed-in browser uploads files directly to the private Maintenance bucket. A write function checks that each file belongs to the uploader before linking it. A replacement switches the link after the upload succeeds. Unlinked files stay private and cannot be opened through the app. The file route downloads through Storage RLS and sends each file without shared caching.

## Inventory

`inventory_categories` holds the nine categories, each with its stockroom (`inventory_stockroom`: Office or Materials). The migration inserts them, so they exist everywhere; there are no write grants (INV-3). `inventory_items` keeps the category, name, size (optional), unit, archive date, reorder level (null until set) and lead time in days (7 by default, INV-14); a unique index on the trimmed, lower-case name and size refuses the same item twice (INV-4). Inventory functions that name an item in a message or report line add its size. `inventory_movements` and `inventory_movement_lines` hold each movement and its item lines; A receipt can hold items from both stockrooms, so it keeps no stockroom; every other kind needs one. A release keeps the employee who took the stock (`employee_id`), and a Materials release its job order number (INV-6). A receipt also keeps its receiver (`employee_id`), supplier, proof kind (`inventory_proof_kind`), proof number and photo path, and who delivered it: our rider (`delivered_by`, an employee) or an outside delivery (`delivered_by_name`), never both (INV-5). `inventory_suppliers` keeps each supplier's name, address (up to 200 characters), phone (up to 40), contact person (up to 120) and archive date. The three details are nullable, since suppliers saved before 2026-12-04 have no address, and never blank when set; the `inventory_suppliers_keep_address` guard refuses clearing a filled address (INV-5). A unique index on the trimmed, lower-case name refuses the same name twice. A line's line total is VAT included, after discounts, before EWT; the unit price is never stored (INV-5). A line's quantity is positive and the kind gives the direction; an adjustment's is signed.

An adjustment keeps its reason (`inventory_adjustment_reason`). A return keeps `linked_id`, the receipt or release it came on (INV-7); a write-off keeps its reason and photo. `inventory_counts` keeps each count: the item, the counted quantity, the balance when it was counted, who counted and when, the state (`inventory_count_state`: applied, waiting or refused), who decided and when, and the adjustment it made. It is read with Inventory View; writes go through the count functions only, and delete is revoked (INV-10 to INV-12). A count sent in a Year-end count keeps `year_end_count_id`. `inventory_year_end_counts` keeps each Year-end count: the stockroom, the year, who sent it and when, unique per stockroom and year. It is read with Inventory View; only `inventory_send_year_end_count` writes it, and update and delete are revoked (INV-10). `inventory_year_end_lists` keeps each saved Year-end list: the year (unique), who saved it and when. `inventory_year_end_list_lines` keeps its lines: the stockroom, the item, its name and size and unit copied as text, the quantity, the unit cost (the unrounded average, null for stock with no cost) and the total cost. Both are read with Inventory View; only `inventory_save_year_end_list` writes them, and guard triggers refuse any update, delete or truncate, whoever asks (INV-20).

A cancelled movement keeps when it was cancelled, who cancelled it and the reason (`cancelled_at`, `cancelled_by`, `cancel_reason`, up to 200 characters); the `inventory_movement_cancelled` check keeps the three set together or not at all (INV-9).

`inventory_changes` is the change log for movements and lines: the movement, the line (none for a change to the movement itself or a removed line; no reference, so a removed line's earlier entries stay), the old values of the changed columns as JSON, who changed them and when (INV-9).

`inventory_balances` is a view (security invoker) that sums each item's signed line quantities, cancelled movements left out, 0 for an item with no lines. No balance is stored (INV-2). `inventory_last_prices` (each item's unit price on its newest priced receipt line, half-up to the centavo) and `inventory_supplier_totals` (each supplier's receipts, total spent and last receipt date) are views (security invoker) that leave cancelled receipts out (INV-5, INV-13). Tested in `inventory_price_reads.test.sql`.

## Itinerary

`itineraries` keeps the date (`itinerary_date`), the optional vehicle (`vehicle_id`, a `maintenance_equipment` row), the optional Departure time (`departure_time`), the admin who prepared it (`prepared_by`), when it was made and the archive date. `itinerary_people` links it to its employees, one row per employee. `itinerary_stops` keeps its stops by `position` (1 to 10, the key with the itinerary): the optional time (`stop_time`), the purpose (up to 1,000 characters), the contact person (up to 120), the contact number as digits only, the optional Instructions (up to 500) and the optional Google place (`place_id`) (ITIN-2 to ITIN-4, ITIN-8). `itineraries` also keeps the route: the optional `start_place_id` and `end_place_id`, and `finish_at_last_stop` (off by default). The Office place is `employer.office_place_id`, changed by the Super Admin only through the Employer's update policy.

- Only Google place IDs are kept, never Google names, addresses or coordinates (Google's terms). Checks refuse a place ID that isn't letters, digits, `-` and `_` (`itineraries_start_place_id`, `itineraries_end_place_id`, `itinerary_stops_place_id`, `employer_office_place_id`), and an end place together with `finish_at_last_stop` (`itineraries_finish_or_end`). The date lock below covers the place columns too.
- Checks refuse a position outside 1 to 10, which caps an itinerary at 10 stops (`itinerary_stops_at_most_10`), and a contact number that isn't `09` and 9 more digits (`itinerary_stops_mobile_number`).
- The `itinerary_guard` trigger refuses a new or changed date before today in Manila, and a vehicle that isn't active equipment in a vehicle category (`maintenance_is_vehicle`). `itinerary_people_guard` refuses an archived or separated employee. Once the date has passed, `itinerary_guard` refuses any change to the itinerary except `archived_at`, and `itinerary_children_lock` (the `itinerary_people_lock` and `itinerary_stops_lock` triggers) refuses adding, changing or removing its people and stops (ITIN-6). All of these hold for trusted code too, except that `itinerary_expire` may remove them (below).
- `itinerary_save(p_id, p_date, p_vehicle, p_departure, p_people, p_stops, p_start, p_end, p_finish_at_last_stop)` is the only write. A new id needs Itinerary Create and records `auth.uid()` as the preparer; a saved id needs Itinerary Edit and replaces the route, people and stops. `p_stops` is a JSON list of `{time, purpose, contact_person, contact_number, instructions, place_id}` in stop order. The three route parameters default to none. It refuses an archived itinerary and one whose date has passed, then checks the people, the stop count and the numbers, with the sentences the form shows.
- `itinerary_set_archived(p_id, p_archived)` archives or restores an itinerary on any date. It needs Itinerary Archive (the module's `delete` action) and says when the itinerary is already in that state.
- `itinerary_list()` returns each itinerary, archived ones too, with its vehicle name and id, its people's names ("First Last", by last name), their ids in the same order (`employee_ids`, for the employee filter and the edit form), its stop count and `archived_at`. `itinerary_choices()` returns the employees who can be picked ("Last, First") and the active vehicles with their identifier and Out of service flag, for Itinerary Create or Edit. `itinerary_busy()` returns each itinerary from today on (Manila) with its vehicle id and its people's ids and names, archived ones included, for the clash warnings (ITIN-7); the pure `itineraryWarnings` in `lib/itinerary.ts` does the matching. `itinerary_office_place()` returns the Office place ID to Itinerary View, without Payroll View (which the Employer needs). All four are security definer, so Itinerary View (or Create or Edit) reads the names without Employees or Maintenance View.
- `loadItinerary` in `itinerary/data.ts` reads the route from `itineraries` and the stops with their places. Google names are looked up in the browser (`components/google-place.tsx`) and never saved.

Itinerary View and the authenticator step gate reads through RLS. - `itinerary_expire()` runs nightly from the `pg_cron` job `itinerary-expire` (`5 16 * * *` UTC, 00:05 Manila). It archives itineraries more than 7 days past and deletes those archived more than 30 days ago, with their people and stops (ITIN-12, ADR 0009). It sets `app.itinerary_expiring` for its transaction, which `itinerary_children_lock` lets through for deletes only. Execute is revoked from every API role.

Authenticated admins get select only: insert and update go through `itinerary_save`, and delete is revoked. Tested in `itinerary.test.sql`; the Office place in `employer.test.sql`.

## Migrations

- Each migration covers one phase of the build, in order: access and employees; job designation; employee IDs and daily rates; pay schedule, cutoffs and holidays; pay days; attendance; contributions and payroll settings; the payroll run; leave allowances; starter roles; manual cutoffs (the pay schedule becomes `payroll_settings`: rest days, the work day and the deduction switches); cutoff date rules; admin preferences; department colours; contribution tables (which replace the contribution rates); the second cutoff waiting for its month; withholding tax; the table version guard; the leave benefit (sick leave, allowances by kind, the leave settings and balances); the payroll history guards; the overtime percent; the payslip signatories; the cutoff calendar; automatic employee numbers; employment types; first and second cutoff marks; the contributions split; the minimum wage and rate rules; marks from dates; the Holiday attendance status; regular holidays only (PAY-17); the leave benefit, its refusal wording, the year's balances in one read, and leave on working days only (PAY-9); the Employer and its signatory check (PAY-25); the checked mark on attendance days (ATT-8); the settled pay rules (PAY-11, PAY-13, PAY-14: the late switch and overtime percent dropped, night differential, taxable adjustments, undertime decisions); the employee's home address and birthday; deleting archived accounts and roles (REC-1); the face terminal's punches (ATT-11); the separation reason and the last day of work (REC-5); departments and job designations (REC-2, REC-5); the starter roles for heads and office staff (ACC-7); the job designation guards (REC-2, REC-5).
- Starter data the cloud needs too (the 2026 holidays, default payroll settings, contribution tables and the withholding table, the Super Admin and Admin roles, the 15 roles for heads and office staff, the departments and their job designations) is in migrations.
- Fake test data is only in `seed.sql`.

