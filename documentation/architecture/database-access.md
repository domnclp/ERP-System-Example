# Database access and triggers

Who can read and write what, and the triggers that guard the rules. Part of [Architecture](../ARCHITECTURE.md). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md).

## Access

- **`has_permission(module, action)`** is the heart of access. It's true only for a signed-in, non-archived admin whose session has passed the authenticator code (assurance level `aal2`) and who holds the permission through their **role** or an unexpired **grant**. The Super Admin role holds everything. Every RLS policy calls it, wrapped as `(select public.has_permission(...))`, and wraps `auth.uid()` the same way. Its answer doesn't depend on the row, so Postgres runs it once per query instead of once per row. Before this, a cutoff's 1,650 attendance rows meant 1,650 checks: 34 ms, down to 2.5 ms.
- **`is_super_admin()`**, **`my_account()`** and **`my_permissions()`** let the app ask who the caller is and what they may do, so the screens can match what the database will allow.
- **`sign_in_setup()`** (security definer, read-only) returns each account's sign-in setup: whether a password is set, the number of verified security keys (WebAuthn factors), whether a verified authenticator code (TOTP factor) exists, the last sign-in and whether sign-in is blocked (ACC-9). The Super Admin gets every account; any other admin past the second step gets only their own row; anyone else gets nothing. It reads Auth's own tables (`auth.users`, `auth.mfa_factors`) because Auth's admin API can't say whether a password is set, and it makes the Admins pages one call in place of two per admin. `loadSignInSetup` (`users/data.ts`) calls it, and `lib/sign-in-setup.ts` turns a row into the sign-in state and the setup line. Tested in `sign_in_setup.test.sql`.
- **`clear_generated_password(user_id)`** (security definer, secret key only) removes the random password Supabase Auth gives an account made without one, so `sign_in_setup()` reads "No password" (ACC-2). It only touches an account that has never signed in. Add account (`createAccount`) and `scripts/bootstrap-super-admin.mjs` call it right after they create the account. Tested in `clear_generated_password.test.sql`.
- **`clear_password_and_sessions(user_id)`** (security definer, secret key only) removes an account's password and ends its open sign-ins, which Auth's admin API can't do. The second-step reset (`resetTwoFactor`), restoring an account and `scripts/reset-authenticator.mjs` call it before they clear the second step, so only Google can set up the new one (ACC-9). Tested in `clear_password_and_sessions.test.sql`.
- **`start_fresh_tap(challenge_id, purpose, secret, factor_id)`**, **`name_new_key(challenge_id, secret, factor_id, credential_id)`** and **`set_own_password(password, challenge_id, secret)`** (security definer, a full sign-in's own account only) are the browser's side of a fresh tap (ACC-2, [adr/0012](../adr/0012-fresh-tap-for-sign-in-setup.md)). The first ties one of Auth's key challenges to one change before the key answers; for an admin with no key yet it takes a challenge for their authenticator code (a fresh code). The second names the new key an answered tap may add. The third saves the admin's password as Auth hashes it (bcrypt, cost 10), refuses under 15 characters, and ends the admin's other sign-ins. `name_new_key` and `set_own_password` need the secret the browser chose. `lib/supabase/security-keys.ts` calls them. Rows live in `fresh_taps`, which no client role can read. Tested in `fresh_tap.test.sql`.
- **The count of sign-in tries** (ACC-2, [ADR 0013](../adr/0013-passwords-and-codes-are-checked-through-the-server.md)): three functions, security definer, that only the secret key may call. `signInWithPassword` (`(auth)/sign-in-actions.ts`) and `checkCodeOnServer` (`(auth)/code-check.ts`, behind `checkCode` at sign-in and `checkFreshCode` on Your account) call them around Supabase Auth's own check. Tested in `sign_in_tries.test.sql`.
  - **`password_try(email)`** counts one password try and returns the account and the minutes to wait (0 means go ahead). It returns no row when no account with a password has that email. It reads `auth.users`.
  - **`code_try(user, challenge)`** counts one authenticator code try and returns the minutes to wait. At 0 it makes the challenge usable by setting its `created_at` to now (see `code_challenge_starts_expired` below). It refuses a challenge that isn't for that account's verified authenticator app.
  - **`sign_in_try_right(user, step)`** clears the count after a right password or code.
  - Both count through `sign_in_try(user, step)`, which nobody may call directly. It locks the account's row in `sign_in_tries`, so tries sent at the same moment are counted one by one. A try counts as wrong from the start and is cleared when it turns out right, so tries sent together can't all be checked before the count moves.
  - `authPassword` in `lib/auth-password.ts` mixes a password with `PASSWORD_SECRET` (HMAC-SHA256, 64 hex characters). `signInWithPassword` sends only that to Auth, and `savePassword` (`account/actions.ts`) hands only that to `set_own_password`, with the admin's fresh tap. `scripts/auth-password.mjs` does the same for `dev-accounts.mjs`, `check-data-api.mjs` and `e2e-access.mjs`.
- **Admins, Employer and Roles** (the `users` module) offers View only (ACC-5). Users View reads `admin_accounts`, `roles`, `role_permissions` and `permission_grants`; only the Super Admin (`is_super_admin()`) adds or changes them. A check on `role_permissions` and `permission_grants` refuses every other `users` action. Tested in `admins_employer_roles.test.sql`.
- **Own rows only:** `admin_preferences` (each admin's theme, DES-8) can be read, added and changed by that admin alone, whatever their role; it sits apart from `admin_accounts`, whose rows only the Super Admin changes. The sidebar loads it (`(app)/data.ts`) and `saveTheme` (`(app)/preferences-actions.ts`) upserts it; a `theme` cookie mirrors it so the `<head>` script in the root layout can set `<html data-theme>` before the page draws.
- **`admin_names(ids)`** returns just the names (no email or role) of the admins asked for, archived ones included, to anyone with Payroll, Attendance, Inventory, Itinerary or Employees View. An admin without Users View can read only their own account, so the trail on the attendance sheet, the cutoff's run panel ("Approved by Ana Cruz") and Waiting counts (who counted), the itinerary PDF (Prepared by) and the certificate of employment prints (printed and released by) read names through it. `admin_names.test.sql` covers it.
- **`payslip_signatories()`** returns the names of the two admins picked on the Employer page, labelled `prepared_by` and `approved_by`, to anyone with Payroll View, for the payslip's signature lines; an archived signatory drops out, and reading `admin_accounts` itself still needs Users View (PAY-25).
- **`employer_letterhead()`** returns the business name (the registered name if there's none), address, phone numbers, email and the live Approved by signatory's display name to anyone with Employees View, for the certificate of employment, without Payroll View (PAY-25). It returns no row without Employees View. Tested in `employer_letterhead.test.sql`.
- **`itinerary_employer()`** returns the business name (the registered name if there's none) and the TIN to anyone with both Itinerary View and Itinerary Export, for the itinerary PDF, without Payroll View or Users View (ITIN-10). It returns no row without both, and `loadItineraryEmployer` (`itinerary/pdf-data.ts`) then refuses the download. Tested in `itinerary.test.sql`.
- **`employer`** is one row (PAY-25): the Employer's tax details, its SSS, PhilHealth and Pag-IBIG employer numbers (digits and dashes, for the remittance PDFs) and the two payslip signatories, and the BIR 2316 signer's printed name and title (`certificate_signer_name`, `certificate_signer_title`, up to 100 characters each; tested in `certificate_signer.test.sql`). It also holds `phone_numbers` (up to 100 characters) and `email` (checked for a name, an @ and a domain), for the certificate of employment's letterhead. It's read with Payroll View or Users View and changed only by the Super Admin (`is_super_admin()`); insert and delete are revoked.
- **`certificate_prints`** (REC-8) is read, inserted and released with Employees View. An insert with pay also needs Payroll View. Column grants allow inserting `employee_id` and `with_pay` only, and updating `released_at` only; the triggers below set the number and the release. Delete is revoked. Tested in `certificate_prints.test.sql`.
- **`leave_balances_for_year(year)`** and **`leave_balances(employee, year)`** give each employee's annual and sick leave for a year: the allowance, where it comes from (set, hire month or yearly) and the days used (PAY-9). The allowance rule lives only here; the screens, the December and final pay payouts and the checks below read it. `annualLeaveLeft` in `lib/cutoff-payroll.ts` keeps the annual balances and counts days cashed out at an earlier final pay that year (the saved `unusedLeaveDays` of a final payslip) as used.
- **`current_cutoff_calendar()`** returns the schedule of the cutoff that covers today in Manila (its period, the rest days, and the holidays inside it with their kind), and no other cutoff, to any signed-in admin past the authenticator code, Payroll or not. It fed the Dashboard's day strip, removed 2026-12-12; nothing calls it now (DES-10). Nothing else leaves: no cutoff id, status, pay day or attendance, and the cutoffs, holidays and payroll settings tables keep their Payroll View or Attendance View policies.
- **Employees, departments and job designations** can be read with Employees View, Payroll View or Attendance View, since every payroll screen, export and report joins each payslip to its employee and department, and the Attendance pages list every employee.
- **The Attendance module** (ACC-5, `attendance_module.test.sql`).
  - `attendance_days` is read with Attendance View or Payroll View, added with Attendance Create, and changed with Attendance Edit or Archive; `attendance_edit_or_decide` splits archive (Attendance Archive) from other edits (Attendance Edit).
  - The legacy `overtime` table follows the same mapping.
  - `terminal_punches` is read with Attendance View.
  - Attendance View also reads `cutoffs`, `holidays` and `payroll_settings`; writing them stays Payroll.
  - `leave_balances(employee, year)` is security definer, for Payroll View or Attendance View, so the sheet shows a set entitlement without reading `leave_entitlements`.
  - `fill_present_days`, `import_attendance_days` and `approve_empty_day` run as the caller, so the insert policy (Attendance Create) applies.
  - The guards that check a day against pay tables (leave balance, statutory leave, maternity days) are security definer and work for an Attendance-only admin.
  - Cash advances stay Payroll.
  - A check on `role_permissions` and `permission_grants` refuses Attendance Export.
- **The Inventory module** (INV-4, `inventory.test.sql`). Every inventory table and `inventory_balances` are read with Inventory View. `inventory_items` is added with Inventory Create (name, size, category and unit only) and edited with Inventory Edit (name, size, unit and category). The unique name index refuses a name and size another item has. The `inventory_item_unit_locked` trigger (security definer) refuses a new unit, or a category in the other stockroom, once the item has a count that wasn't refused or a release that isn't cancelled (INV-4). Called by `editItem` (`inventory/actions.ts`). Tested in `inventory_item_edit.test.sql`. Its reorder level and lead time have no column grants. Its archive date has none either: `inventory_archive_item` (0 available stock and no waiting count), `inventory_restore_item` and `inventory_delete_item` (no movement line, cancelled ones included, and no count; change-log mentions are text) are security definer, need Inventory View and Archive (the delete action), and are called by `setItemArchived` and `deleteItem` (`inventory/actions.ts`). Delete stays revoked. The `inventory_archived_item_stays_empty` trigger, on movement lines and on a cancel, refuses any write that leaves an archived item's balance above 0. Tested in `inventory_item_archive.test.sql`. A migration gives the Procurement Head starter role Inventory Archive (INV-16). Movements have no insert or update grants. `inventory_suppliers` is edited, archived and restored with Inventory Edit (name, address, phone, contact person and archive date). The unique name index refuses a name another supplier has, and the `inventory_suppliers_keep_address` trigger refuses clearing a filled address.
  - `inventory_record_receipt` (security definer, Inventory View and Create) saves a receipt, its lines, a typed new supplier and new items in one call, all or nothing. It locks each item row, refuses an archived item or supplier and a date after today, and checks the photo is the caller's own upload. A check constraint makes a receipt keep its supplier, proof kind and number, photo and receiver. Its optional `p_delivered_by` (an active employee) or `p_delivered_by_name` saves who delivered it, never both. Its optional `p_supplier_address`, `p_supplier_phone` and `p_supplier_contact` give the supplier's details: a new supplier, or a saved one with no address, needs an address, and a given detail fills only an empty field, so Inventory Create never changes filled details (INV-5). The Server Action turns a price for each unit into the line total first (`lineTotal` in `lib/inventory.ts`).
  - `inventory_record_issue` (security definer, Inventory View and Create) saves a release and its lines in one call, all or nothing (INV-6). It locks every item row in id order first, refuses an archived item, an item from the other stockroom and a date after today, and checks an optional slip photo is the caller's own upload. A Materials release needs a job order number; an Office release keeps none. A check constraint (`inventory_issue_job_order`) holds the same rule and makes a release keep the employee who took the stock.
  - `inventory_save_count(id, item, counted)` (security definer, Inventory View and Create) saves a blind count and returns its state (INV-10 to INV-12). It locks the item, refuses an archived item and a second count while one waits (`inventory_counts_one_waiting`), and compares the count with the balance. Within 2% (the difference plus the count differences applied without approval since the item's last other movement or approved count, against the balance before them; no tolerance at a balance of 0) it adds an adjustment with the reason "Count difference" at once and the count is applied. A bigger difference waits. An item with no movements and no counts takes the count as an adjustment with the reason "Opening balance". The balance never comes back to the caller.
  - `inventory_save_count` checks access and calls `inventory_count_item(id, item, counted, on, year_end)` (security definer, not granted to anyone), which holds the count rules above and dates the adjustment `on`.
  - `inventory_send_year_end_count(id, stockroom, year, rows)` (security definer, Inventory View and Create) sends a stockroom's Year-end count (INV-10). `rows` is `[{ id, item, counted }]`. It takes this year's count in December and last year's in January only, reading today from `inventory_today()` (Manila; a database test replaces it inside its transaction to pick the date), locks the stockroom's items in id order, then refuses a second one for the stockroom and year, a count waiting on any item in the stockroom, a movement line (not cancelled) in the stockroom dated after December 31, a row for an item that isn't active in the stockroom or twice, and an active item with no row. Then it saves the `inventory_year_end_counts` row and calls `inventory_count_item` for each row, dated December 31, all in one transaction. Sending the same id again changes nothing. Tested in `inventory_year_end_count.test.sql`.
  - `inventory_decide_count(count, approve)` (security definer, Inventory View and Approve) locks the item, then the waiting count. Approving adds the "Count difference" adjustment (counted minus the balance at the count), dated today, or December 31 of its year for a Year-end count; refusing adds none. Both keep who decided and when; a decided count is refused, and so is a decision by the person who counted. Tested in `inventory_counts.test.sql`.
  - `inventory_save_year_end_list(id, year, lines)` (security definer, Inventory View and Approve) saves a Year-end list (INV-20). `lines` is `[{ item, quantity, unit_cost }]`, what the page showed from `yearEndList` (`lib/year-end.ts`); the page sends them to `saveYearEndList`, which checks them with zod. It locks every item in id order, then refuses a second list for the year, a year without both stockrooms' Year-end counts and a Year-end count difference waiting. It stores each item with stock at Dec 31 from its own average (`inventory_average_at`), with the item's stockroom, name and unit, and each total half-up to the centavo. It refuses, and rolls back, when the caller's lines aren't exactly those items, quantities and unit costs to the centavo ("Stock or a price changed while you looked"). Sending the same id again changes nothing. Called by `saveYearEndList` (`inventory/year-end/actions.ts`). Tested in `inventory_year_end_list.test.sql`.
  - `inventory_average_at(item, on)` (security invoker, granted to signed-in users, reads through RLS) returns an item's balance and moving weighted average after its last line on or before a date. It starts from the item's line on the latest saved Year-end list before that date (quantity and unit cost, or nothing) and replays only the lines dated after it; a return to supplier still reads its receipt's price in a closed year. It follows `movingAverages` in `lib/inventory.ts` rule for rule; change both together. A bolt history in `inventory_year_end_list.test.sql` and `lib/year-end.test.ts` pins both to ₱14.00 (INV-1, INV-20).
  - `inventory_set_reorder(item, level, lead time)` (security definer, Inventory View and Approve) sets an active item's reorder level (null clears it) and lead time in days (INV-14). Check constraints keep the level at 0 or more and the lead time from 0 to 365. Tested in `inventory_reorder.test.sql`.
  - `inventory_change_movement(id, date, employee, job order, proof number, photo, lines, supplier, proof kind, delivered by, delivered by name, reason)` (security definer, Inventory View and Edit) changes a movement's date, employee (receipts and releases), job order number (Materials releases), a receipt's supplier, proof kind, proof number and delivered by (a rider or an outside delivery, never both), a return's or write-off's reason (required for a write-off, up to 200 characters), the photo, and each line's quantity and a receipt's line total (INV-9). A receipt or release line also takes an item (`item`; left out keeps it), which must be active and, for a release, in its stockroom; a line's own archived item still saves. A line sent with `remove: true` is deleted, refused when no other line would stay. A return's or write-off's line keeps its item. The last five arguments default to null; the first four apply to receipts only. It checks them with Receive Items' rules: an active supplier and employee (when changed), a proof kind and number, a date on or before today, quantities above 0 with up to 2 decimals and line totals of 0 or more. It locks the movement's items and the items its lines move to in id order, refuses a count's own adjustment, and checks a new photo is the caller's own upload. It writes only what changed. The triggers below lock the date and quantities, log and check balances. Called by `changeReceipt` and `changeMovement` (`inventory/actions.ts`). Tested in `inventory_changes.test.sql`, `inventory_change_kinds.test.sql` and `inventory_change_lines.test.sql`.
  - `inventory_cancel_movement(id, reason)` (security definer, Inventory View and Edit) cancels a movement of any kind (INV-7, INV-9). It locks the movement's items in id order, then the movement, and refuses a missing movement, one already cancelled ("Someone already cancelled this. Refresh the page."), a count's adjustment, one with a linked return that isn't cancelled ("Stock came back on this. Cancel the return first.") and a reason that is blank or over 200 characters. It sets `cancelled_at`, `cancelled_by` and `cancel_reason`; the triggers below refuse it under the count lock or when a balance would go below 0 on any date, and log it. `inventory_change_movement` refuses a cancelled movement, and `inventory_record_return` a cancelled receipt or release. Called by `cancelMovement` (`inventory/actions.ts`). Tested in `inventory_cancel.test.sql`.
  - A cancelled movement counts for nothing: `inventory_balances`, the balance triggers, what a return may take back (`inventory_return_within_source`, `inventory_return_after_source`) and `inventory_save_count` (an item's untouched state and the INV-11 window) leave it out. Guard trigger `inventory_cancelled_stays` refuses any update of a cancelled movement, so a cancel can't be undone.
  - Only counts make adjustments: `inventory_record_adjustment` was dropped on 2026-12-05. A check constraint (`inventory_adjustment_reason`) makes every adjustment keep its reason.
  - `inventory_set_opening_cost(item, unit cost)` (security definer, Inventory View and Edit) sets the line total on an item's opening balance line to unit cost × quantity, rounded to the centavo (INV-12). It locks the item and refuses an archived item, one with no opening balance and a unit cost below 0 or with more than 2 decimals. Guard trigger `inventory_priced_adjustment` on `inventory_movement_lines` refuses a line total on any other adjustment line, and on an opening balance line once the item has a receipt that isn't cancelled. Called by `setOpeningCost` (`inventory/actions.ts`). Tested in `inventory_opening_cost.test.sql`.
  - `inventory_record_return(id, linked, date, reason, photo, lines)` (security definer, Inventory View and Create) records a return in one call, all or nothing, and returns its kind (INV-7). A linked receipt makes it a return to supplier, with no stockroom like its receipt; a linked release makes it a return from job in the release's stockroom. It locks every item row in id order, refuses a date before the linked movement or after today, and checks an optional photo is the caller's own upload. A check constraint (`inventory_return_linked`) makes exactly the two return kinds keep `linked_id`.
  - `inventory_record_write_off(id, item, date, quantity, reason, photo)` (security definer, Inventory View and Create) records one item's write-off (INV-7). A check constraint (`inventory_write_off_proof`) makes every write-off keep its reason and photo.
  - Guard trigger `inventory_return_within_source` on `inventory_movement_lines`: an item's returns linked to a receipt or release never pass what that receipt or release holds for the item. It runs for a return's lines and for the receipt's or release's own lines, so a changed quantity can't drop below what came back. It refuses an item that isn't on the linked movement and a return linked to the wrong kind. Guard trigger `inventory_return_after_source` keeps a changed date from putting a return before its receipt or release. Tested in `inventory_returns.test.sql`.
  - `inventory_stock_card_changes(item default null)` (security definer, Inventory View) lists the change log entries for an item's movements and its own lines, or every item's without one. Each has the movement's kind, the old values and the new ones (the next change's old value, or what the row holds now), with employee, rider and supplier names in place of their ids (`inventory_change_names`, not callable by clients), and the changer's name. A cancel is logged but not listed. A line's item change has the old item's name and size under `item`, and the line's item now as its new value. A removed line is a change to its movement under `removed` (its item, quantity, unit and line total), with no new value; the earlier changes of a removed line aren't listed. Read by `loadChanges` for the stock card, Receipts' View and Movements. `inventory_changes` is read with Inventory View and has no write grants. Tested in `inventory_changes.test.sql`.
  - `inventory_count_status` is a view (security invoker, Inventory View) with each item's last count date (Manila) and state and whether it moved since that count, a count's own adjustment aside. It has no balance; the count list reads it.
  - `inventory_stock_card(item)` (Inventory View) and `inventory_employees()` (Inventory Create or Edit) are security definer, so the stock card shows recorder and employee names, the job order number and a movement's reason (a return shows its receipt's supplier, proof and receiver, or its release's employee and job order number), a cancelled movement's reason, canceller and time, whether a count locks the movement and whether a return that isn't cancelled is linked to it, and the receipt and release forms list employees without Users View or Employees View.
  - `inventory_report_lines(from, to, job order)` (security definer, Inventory View) gives every item's movement lines with the same names, text and signed quantities as the stock card, plus the item's name, size and unit, a cancelled movement's reason, canceller and time, and whether a count locks the movement (the stock card's rule), narrowed by a date range and a job order number (trimmed, any case; a return carries its receipt's supplier and proof or its release's job order and employee). Movements reads it by month, or one supplier's lines over all months filtered on the supplier name, and Receipts reads its receipt lines the same way (INV-5, INV-15). Tested in `inventory_reports.test.sql`, the cancel columns and lock in `inventory_cancel.test.sql`.
  - The private `inventory` bucket takes JPG, PNG, WebP or PDF up to 6 MB. Uploading needs Inventory Create or Edit, into `movements/<own user id>/`. Reading needs Inventory View and a movement that links the file, or a change log entry that kept it as a replaced photo. `/inventory/files/[...path]` downloads through Storage RLS, like Maintenance's file route. Tested in `inventory_receipts.test.sql`.
- **Nothing is open without signing in.** The `anon` role and `PUBLIC` hold no grant on any table, sequence or function, and signed-in users hold no truncate, references or trigger grant. The default privileges are set the same way for tables and sequences. A new function is still callable through `PUBLIC`, so its migration ends with `revoke execute on function ... from public, anon`. A security definer helper that only triggers call (`rate_on`, `minimum_wage_on`, `minimum_wage_user`, `contribution_version_user`, `withholding_version_user`) is revoked from signed-in users too. So is every trigger function: Postgres doesn't check execute when a trigger fires, so a new trigger function's migration revokes it from `public, authenticated`.
- **`security_baseline.test.sql`** checks across the whole catalog that:
  - every table has RLS on, and every view is `security_invoker`;
  - `anon` and `PUBLIC` hold no table grant and no function execute; signed-in users hold no truncate, references or trigger grant;
  - signed-in users delete only from `roles`, `role_permissions` and `departments` (REC-1);
  - every security definer function sets `search_path`;
  - the security definer functions a signed-in user can call match a list, each read once for its own access check (security week ticket 02). A new one fails the test until it is read and added;
  - no signed-in user can call a trigger function, and a trigger still fires for them;
  - every storage bucket is private, with a size limit and a file type list.
- **`npm run check:data-api`** calls every table, view and RPC on local Supabase from outside: with no session, as `admin-test` without its authenticator code, and as `no-access-test` (a role with no permissions) with it. It fails on any row that isn't the caller's own account. Both signed-in callers also ask Auth to change their own email, and it fails unless Auth refuses (`account_email_fixed`).
- **Government ID numbers, home address and birthday** are in `employee_private`, one row per employee (REC-3). Employees View or Payroll View reads it, Employees Create or Edit adds, Employees Edit changes, delete is revoked. Attendance View reads `employees` without them. Pages embed `...employee_private(...)` in an `employees` select, which gives nulls to anyone without the permission. Tested in `employee_private.test.sql`.
- **The audit log** (`audit_log`, REC-4) is read with Audit View (`has_permission('audit', 'view')`; the Super Admin has it), and no client role, the secret key included, has an insert, update or delete grant. `audit_log_locked` also refuses update, delete and truncate, for the owner too. Only `audit_row` (the trigger function), `audit_sign_in_setup` (the trigger function on Auth's tables) and `audit_two_factor_reset` (security definer, Super Admin only, called by `resetTwoFactor`) write it. Tested in `audit_log.test.sql` and `audit_sign_in_setup.test.sql`.
- **Delete is revoked** from signed-in users on every table.
  - Archiving is an update that sets `archived_at`.
  - REC-1 settles which unused records may be deleted.
  - Built so far: departments, roles and accounts.
  - A department is deleted with Employees Delete. The employees foreign keys refuse a used one; its job designations cascade.
  - The Super Admin deletes any role but their own (a delete policy). An account holding it refuses through its foreign key, and its permissions cascade.
  - An unused archived account is deleted through Supabase Auth (`deleteAccount` first sets `delete_requested_by`, so the audit log names who asked), which deletes the auth user; the account, its extra permissions and its theme cascade, and `delete_archived_account_only` refuses an active one.
  - An archived account something still refers to (`archived_accounts_in_use()`, Super Admin only, read from every foreign key to the user or account) keeps its rows. Auth soft-deletes the sign-in, which frees the email, and the account gets `deleted_at`, a placeholder email and no role or employee record. `guard_deleted_account` allows this only to the Super Admin, only on an archived account that isn't an Employer signatory, and refuses any later change. `admin_names` still returns the name.
  - `delete_employee(id)` (security definer, Employees Delete) deletes an archived employee with their rates, pay basis switches, leave entitlements, previous-employer pay, personal details, government IDs and address, and deliveries. Any other foreign key (attendance, payslips, an account and the rest) refuses a used one with 23503, and nothing is deleted. Called by `deleteEmployee` (`employees/actions.ts`).
  - `deletes.test.sql` covers all four.
- **The secret key** bypasses RLS. It's used only in `src/lib/supabase/admin.ts`, for the Super Admin's account work that Supabase Auth requires it for (creating accounts, blocking sign-in on archive, the second-step reset), and only after `requireSuperAdmin()` has checked the caller through RLS. Two other uses:
  - The face terminal's push (`src/app/iclock/[...path]/route.ts`), which has no sign-in: it answers only serial numbers in `TERMINAL_SERIALS` and can only run `record_terminal_punches`.
  - Approving payroll (`approveCutoff` in `payroll/run-actions.ts`, security week ticket 09). The admin's own session must pass `has_permission('payroll', 'approve')`, authenticator step included. Then the server calls `approve_cutoff` with the payslips it worked out and the admin's ID. Only `service_role` may execute it. It sets that admin as the transaction's `sub` (role `service_role`, `aal2`) until it returns, checks Payroll Approve again, and so `saved_by`, `cutoff_events` and the audit log name them. Signed-in users hold no insert or update grant on `payslips`, so a browser can't save or set aside amounts. Tested in `payroll_guards.test.sql`.
  - Paying the 13th month (`payThirteenthMonth` in `payroll/yearly-actions.ts`, PAY-8) works the same way through `pay_thirteenth_month`. Signed-in users hold no insert grant on `thirteenth_month_payments`. Tested in `thirteenth_month_payment.test.sql`.

## Guard triggers

Triggers enforce the rules that make payroll trustworthy. Each raises a plain-English error, which the app shows as is or maps to a friendlier sentence (`explainDbError`).

Find a trigger by its function name. This table lists them, and each has its own section below.

| Trigger function | Tables |
|---|---|
| `enforce_edit_or_archive` | most tables |
| `account_email_fixed` | `auth.users` |
| `protect_super_admin_role`, `keep_one_super_admin` | roles, admin accounts |
| `rates_are_append_only` | employee rates; leave allowances |
| `cutoff_dates_fixed_after_open` | cutoffs |
| `cutoff_marks_from_dates`, `cutoff_halves_in_order` | cutoffs |
| `employee_rate_rules` | employee rates |
| `cutoff_review_minimum_wage` | cutoffs |
| `minimum_wage_rules` | minimum wages |
| `employee_regular_at_minimum`, `employee_leaves_regular_month_settled` | employees |
| `pay_basis_rules`, `pay_basis_append_only` | employee pay basis |
| `employee_fixed_pay_stays_regular` | employees |
| `attendance_checked_mark`, `attendance_check_only_missing_time` | attendance |
| `attendance_trail` | attendance |
| `attendance_days_a_not_own`, `own_employee_id`, `is_admin_employee` | attendance |
| `not_own_record`, `admin_accounts_employee_super_only` | pay tables, employees, admin accounts |
| `attendance_day_request_guard`, `attendance_edit_or_decide` | attendance |
| `payroll_settings_work_day` | payroll_settings |
| `cutoff_requests_must_be_decided`, `attendance_lock_request_cutoff` | cutoffs, attendance |
| `cash_advance_request_guard`, `cash_advance_lock_request_cutoff` | cash advances |
| `attendance_leave_within_balance` | attendance |
| `attendance_statutory_leave_qualifies` | attendance |
| `maternity_leave_period_rules`, `maternity_leave_fill_days`, `attendance_maternity_days`, `add_maternity_pay`, `adjustment_keeps_maternity_pay`, `maternity_periods_between` | maternity leave periods, attendance |
| `leave_entitlement_covers_used` | leave allowances |
| `employer_signatories_live` | employer |
| `attendance_holiday_on_holiday` | attendance |
| `cutoff_pay_interval` | cutoffs |
| `cutoff_pay_day_is_working_day` | cutoffs |
| `cutoff_status_rules` | cutoffs |
| `attendance_time_request_guard` | attendance |
| `attendance_days_no_overlap` | attendance |
| `attendance_needs_open_cutoff`, `adjustment_needs_open_cutoff` | attendance, bale, overtime, adjustments |
| `attendance_overtime_request_guard` | attendance |
| `payslips_rules` | payslips |
| `employee_designation_active` | employees |
| `job_designation_guard` | job_designations |
| `employee_number_fixed` | employees |
| `employee_archive_keeps_pay` | employees |
| `attendance_days_by_last_day`, `employees_last_day_after_attendance` | attendance, employees |
| `employees_last_day_locked_by_final_pay` | employees |
| `inventory_balance_not_below_zero` | inventory movement lines |
| `inventory_unchanged_after_count`, `inventory_log_change` | inventory movements and lines |
| `inventory_line_leaves_item` | inventory movement lines |
| `inventory_date_keeps_balance`, `inventory_cancelled_stays` | inventory movements |
| `inventory_closed_year` | inventory movements and lines |
| `inventory_counted_year` | inventory movements and lines |
| `certificate_print_number`, `certificate_print_release` | certificate prints |
| `touch_updated_at` | most tables |

### `enforce_edit_or_archive`

**Tables:** most tables

- Archiving needs the module's Delete permission; any other change needs Edit.
- On cutoffs it skips an update that only moves the status (and its note): `cutoff_status_rules` checks the permission for each step.

### `account_email_fixed`

**Tables:** `auth.users` (Supabase Auth's own table)

- An account's email never changes (ACC-2). Any signed-in browser can ask Auth for a new email with `auth.updateUser({ email })`, and Auth has no setting that turns that off. Auth then mails a link to the current address, and opening it changes the email; a Google account with the new address would sign in as that admin while the Admins page showed the old email.
- The trigger refuses an update that changes `email` or sets a new `email_change` (the request, before any link is opened). It fires for every role, Auth's own and the secret key's admin API included, so no code path changes an email.
- Creating an account, blocking sign-in, passwords and deleting still work. Auth's soft delete of a used account (REC-1) blanks the email while it sets `deleted_at`, and the trigger lets that through.
- The function lives in `public`: Supabase keeps a trigger on an `auth` table only when its function is outside the `auth` schema. Tested in `account_email_fixed.test.sql`, and from outside by `check:data-api`.

### `protect_super_admin_role`, `keep_one_super_admin`

**Tables:** roles, admin accounts

- The Super Admin role can't be changed or archived, there's only one, and at least one active Super Admin account always exists.

### `rates_are_append_only`

**Tables:** employee rates; leave allowances

- A saved row never changes; a wrong one is archived and a new one added. (PAY-2 settles a softer rule for daily rates, not built yet.)

### `cutoff_dates_fixed_after_open`

**Tables:** cutoffs

- A cutoff's dates, month (`pay_month`) and mark (`half`: first or month end) can change only while it's Open.

### `cutoff_marks_from_dates`, `cutoff_halves_in_order`

**Tables:** cutoffs

- An insert without a month or mark gets what the form fills in (`suggestedHalf` in `lib/cutoffs.ts`); a month's first cutoff ends before its second cutoff starts.
- The unique index `cutoffs_one_half_per_month` allows one of each per month.

### `employee_rate_rules`

**Tables:** employee rates

- An admin's new rate starts on an Open cutoff's first day or after the last cutoff, and no regular's rate is below `minimum_wage_on(date)` (PAY-24).
- `checkRate` in `lib/rates.ts` runs the same first.

### `cutoff_review_minimum_wage`

**Tables:** cutoffs

- Open → In review is refused while a regular's rate on the period end is below the minimum.

### `minimum_wage_rules`

**Tables:** minimum wages

- A version in force on any day of a cutoff In review, Approved or Locked can't change or be archived (PAY-24). `minimum_wage_user` finds the first such cutoff.
- A new, moved or restored version can't be in force on a cutoff In review, since approval works its payslips out again. It may start before an approved or locked cutoff: their payslips are saved, and a late wage order still raises the regulars on the next cutoff.
- Tested in `payroll_guards.test.sql`.

### `employee_regular_at_minimum`

**Tables:** employees

- Changing someone to Regular is refused while their rate today, or any later rate, is below the minimum in force when it applies. A minimum that starts during a rate is left to the payslip blocker and the review check.

### `employee_leaves_regular_month_settled`

**Tables:** employees

- Changing a regular to another type is refused while the latest pay month with an approved or locked first cutoff took their SSS or Pag-IBIG (read from `payslips.lines`) and that month's month-end cutoff isn't approved or locked. Older months are ignored, so an archived month end can't hold anyone back. The month end works out nothing for a non-regular, so what the first took would never be settled.

### `pay_basis_rules`, `pay_basis_append_only`

**Tables:** employee pay basis

- An admin's new switch starts on an Open cutoff's first day or after the last cutoff (PAY-28), and after every cutoff past Open. Scripts may load earlier history, as with rates.
- A fixed switch needs a regular employee, from anyone.
- A saved switch never changes, and a removed (archived) one stays removed.
- Removing one is refused once a payslip in an approved or locked cutoff was paid with it: the cutoff starts on or after it and before the next switch. It's also refused while such a cutoff is In review ("Send Mar 16–31 back to Open before removing this switch.").

### `employee_fixed_pay_stays_regular`

**Tables:** employees

- Changing a regular to another type is refused while they're on fixed pay on the first day of the earliest Open or In review cutoff, or on a switch after it. With no such cutoff, the day after the last cutoff counts. The message names them: "Switch Juan back to daily pay first."

### `attendance_checked_mark`, `attendance_check_only_missing_time`

**Tables:** attendance

- Only a Present day missing a time can be marked checked (ATT-8).
- The server sets the author and time, and clears the mark when status, times, date or employee changes.

### `attendance_trail`

**Tables:** attendance

- The server records who entered a day and when.
- A pre-existing excuse’s author and time remain on historical attendance.
- Late and undertime decisions now have their own trail.

### `attendance_days_a_not_own`, `own_employee_id`, `is_admin_employee`

**Tables:** attendance

- Nobody enters or decides their own attendance (ACC-3, `own_attendance.test.sql`).
- `own_employee_id()` (security definer) gives the employee linked to the signed-in admin's account.
- The trigger, named to run before the other attendance guards, refuses any insert or update of an `attendance_days` row whose employee (old or new) is that employee, for any signed-in admin, the Super Admin included:
- "You can't enter or decide your own attendance. Ask another admin with Attendance access."
- That covers the sheet, the archive, the decision functions (security definer, but the signed-in admin's claims still apply) and maternity days filled by a period on their own record.
- The same trigger refuses a decision (`day_decision`, `day_request_off`, `late_decision`, `undertime_decision`, `overtime_decision`) on the day of an employee linked to an active account whose role isn't Super Admin, unless the Super Admin decides it:
- "Only the Super Admin decides the attendance of an employee who is also an admin."
- The sheet reads `is_admin_employee(employee)` (security definer) to hide the decision controls from anyone else.
- `admin_accounts_employee_super_only` refuses setting or changing `admin_accounts.employee_id` for anyone but the Super Admin, and for their own account (`not_own_record` below).
- Trusted code (the terminal, seeds) has no signed-in admin and isn't blocked.
- `fill_present_days` returns `added` and `skipped` (their own days left empty); `import_attendance_days` returns their own rows' line numbers in `own`.
- The sheet reads `own_employee_id` to hide its entry and decision controls, and its bale controls (`not_own_record` below).

### `not_own_record`, `admin_accounts_employee_super_only`

**Tables:** adjustments, cash advances, employee rates, employee pay basis, leave entitlements, previous employer pay, government loans, maternity leave periods, Confidential leave extensions, deliveries, employees, employee personal details, employee private, admin accounts

- Nobody changes their own record or its pay, the Super Admin included (ACC-3, `own_record.test.sql`).
- `not_own_record(column, module)` (security definer) runs as `<table>_a_not_own`, before each table's other guards, on insert and update. It refuses a row whose employee (old or new) is `own_employee_id()`, for any signed-in admin:
- "You can't change your own pay or employee record. Ask another admin with Payroll access." The employee tables (`employees`, `employee_personal_details`, `employee_private`) say Employees access.
- That covers the decision and pay functions too (`decide_cash_advance`, `add_maternity_pay`), since the signed-in admin's claims still apply.
- `admin_accounts_employee_super_only` also refuses a change to the Super Admin's own `employee_id`: "You can't change your own account's employee record. Ask another Super Admin." The Recovery Super Admin links it at go-live.
- Left out: `certificate_prints` and `report_downloads` (they log a download), payroll settings (everyone's pay at once, audited) and the legacy `overtime` table (admins only read it; reopening a cutoff archives everyone's rows).
- Trusted code (seeds, the secret-key client, so `approve_cutoff` and `pay_thirteenth_month`) has no signed-in admin and isn't blocked.
- The employee page and the Admins page read `own_employee_id` and the account to hide the controls and show the sentence. A new minimum wage skips the admin's own record when it raises regulars.

### `attendance_day_request_guard`, `attendance_edit_or_decide`

**Tables:** attendance

- `decide_day_request` checks Attendance Approve and locks the Open cutoff and the day.
- The guard sets the decision author and time and keeps the original entry author.
- Rejection keeps the requested status and times so undo can restore them.
- Editing status or times clears the decision.
- A note edit keeps it, including when an imported punch has seconds.
- The decision records whether it was for rest day or holiday work so an ordinary half-day approval cannot carry over after a calendar change.
- Direct writes cannot set the decision or its trail.

### `payroll_settings_work_day`

**Tables:** payroll_settings

- The work day is in order: morning start < morning end ≤ afternoon start < afternoon end, and each short break starts before it ends, inside its session (ATT-7).
- `work_start` is the morning's start and `work_end` the afternoon's end.

### `cutoff_requests_must_be_decided`, `attendance_lock_request_cutoff`

**Tables:** cutoffs, attendance

- Open → In review and In review → Approved require zero waiting requests.
- `waiting_requests` counts them per employee for the gate, Attendance, and Payroll. It leaves out the attendance and empty days of anyone on fixed pay on the period start, but still counts their undecided cash advances (PAY-28, `fixed_pay_waiting_requests.test.sql`). It reads fixed pay through `fixed_pay_on`, so an admin with Attendance View and no Payroll View gets the same count (`fixed_pay_on.test.sql`).
- Its `attendance_short_minutes` helper uses the same half-day start and grace period as the app when counting late requests and validating late decisions.
- Attendance writes lock the cutoff so a request cannot enter while it moves to review.
- It also counts each empty working day before today, for an employee hired by then who is active (or separated, up to `separated_on`), as an absence waiting (ATT-6); `approve_empty_day` saves one as Absent and decides it in one step.

### `cash_advance_request_guard`, `cash_advance_lock_request_cutoff`

**Tables:** cash advances

- `decide_cash_advance` checks Payroll Approve.
- The server records the decision author and time.
- A change to the amount, employee or cutoff clears the decision.
- Cash advance writes lock the cutoff before review can proceed.

### `attendance_leave_within_balance`

**Tables:** attendance

- Service incentive leave or sick leave only on a working day (not a rest day, regular holiday or special non-working day), and never past that kind's balance for the year (PAY-9).

### `attendance_statutory_leave_qualifies`

**Tables:** attendance

- A statutory leave day only for someone who qualifies, within its cap (PAY-27): paternity leave for a married man, on a working day on or after a delivery that isn't archived, 7 days per delivery, first 4 deliveries; solo parent leave for a solo parent 6 months after the hire date, 7 days a calendar year; special leave for women (`special_leave_women`) for a woman 6 months after the hire date, refused 2 months or more after the first day of its unbroken run (rest days, holidays off work and other leave, maternity leave included, don't break it), with the working days left to its last day as its days left; the maternity leave allocation (`maternity_leave_allocation`) for anyone, of any sex or civil status, on a working day on or after a delivery that isn't archived and that their own maternity leave period doesn't cover, 7 days per delivery shared by every employee with the same delivery date; Confidential leave (stored as `vawc_leave`, never shown by that name) for a woman, 10 days a calendar year plus that year's `confidential_leave_extensions`.
- Security definer, so an attendance clerk's save is checked against personal details, deliveries and extensions they can't read.
- The rules live in `statutory_leave_check`, which the API can't call; `statutory_leave_open(employee, from, to)` gives the sheet each day's days left and the reason a kind is closed, for the kinds the employee can have only (as `statutoryKinds` in `lib/personal-details.ts`), with no personal details, to anyone with Payroll View or Attendance View.
- `attendance_is_day_request(status)` lists the statuses that make a day request, for `decide_day_request` and `waiting_requests`.

### `maternity_leave_period_rules`, `maternity_leave_fill_days`, `attendance_maternity_days`, `add_maternity_pay`, `adjustment_keeps_maternity_pay`, `maternity_periods_between`

**Tables:** maternity leave periods, attendance

- `maternity_leave_periods` (employee, `starts_on`, `days` 60, 105 or 120, `filed_on`, `archived_at`) is read and written with Payroll Approve only; delete is revoked (PAY-27).
- A period is for a woman, 120 days needs her marked a solo parent, and it may not overlap another live period or any cutoff past Open.
- It never changes: only archiving, never restoring.
- Its after-insert trigger archives the live entries on the working days in it (`pay_day_off_reason` is null) and inserts a `maternity_leave` day on each, whether or not a cutoff covers it yet; archiving the period archives those days.
- `attendance_maternity_days` (security definer, so an attendance clerk's save is checked against periods they can't read) refuses `maternity_leave` on a day no live period covers, and any other entry, change or archive on a day one does:
- "Mar 5, 2031 is in a maternity leave period. A Payroll approver can change the period on the employee page."
- The import skips those days because they hold a live entry.
- Maternity leave isn't in `attendance_is_day_request`.
- Archiving a replaced entry still needs Attendance Archive (`attendance_edit_or_decide`).
- Maternity pay: `sss_benefit` and `paid_cutoff_id` are set together, once, on an Open cutoff; after that the period refuses any change, archiving included.
- `add_maternity_pay(period, cutoff, benefit, differential)` (security invoker, so RLS applies; it needs Payroll Approve for the period and Payroll Edit for the adjustments) sets both and inserts the untaxed adjustments in one transaction: the advance, and the differential when it's above ₱0.
- Each carries `adjustments.maternity_leave_period_id`, and `adjustment_keeps_maternity_pay` refuses archiving a linked adjustment.
- `addMaternityPay` in `employees/personal-actions.ts` works out the differential with `maternityPay` (`lib/maternity-pay.ts`) through `loadMaternityPay` in `employees/data.ts`.
- `maternity_periods_between(from, to)` (security definer, for anyone with Payroll View or Attendance View) gives only the live periods' employee and dates; `loadMaternityPeriods` in `payroll/data.ts` reads it for `loadCutoffPayroll` and the employee's sheet, so `holidayStatuses` doesn't pay a regular holiday inside a period that wasn't worked.
- `loadCutoffPayroll` asks for the whole pay month too, and reads `adjustments.maternity_leave_period_id`: a month with maternity leave keeps its contributions going, and they can come out of the two linked adjustments (PAY-4).
- `maternity_leave.test.sql` covers it.
- `loadCutoffPayroll` reads the pay month's `government_loans` (not archived) into `PayrollSnapshot.governmentLoans`; `buildCutoffPayroll` keeps those active in the month and `computePayslip` takes them last (PAY-4). The month end reads what the first cutoff took for each loan from its saved payslip (`FirstTook.loans`, by loan id with its kind, saved since v19). What the first cutoff took of loans archived since counts once against the new loans of their kind, in order, each up to its own monthly amount.

### `leave_entitlement_covers_used`

**Tables:** leave allowances

- An allowance can't be set below the days of its kind already used that year (PAY-9).

### `employer_signatories_live`

**Tables:** employer

- A newly picked Approved by or Prepared by must be an admin whose account isn't archived (PAY-25).

### `attendance_holiday_on_holiday`

**Tables:** attendance

- Only a regular holiday can be marked Holiday, a regular holiday can't be Absent or service incentive leave (PAY-17), and a special non-working day can't be newly marked Absent (ATT-6).

### `cutoff_pay_interval`

**Tables:** cutoffs

- On insert, and on update of the dates or `archived_at`, an active cutoff's pay day is at most 16 days after the pay day of the active cutoff ending the day before it starts, and at most 16 days before the pay day of the one starting the day after it ends (PAY-18, Labor Code Art. 103).
- Across a gap there's no check.
- Raises a check violation worded like `checkCutoff`.
- Takes a transaction lock first, so two cutoffs saved at the same moment are checked one after the other.

### `cutoff_pay_day_is_working_day`

**Tables:** cutoffs

- A pay day, when entered or changed, is a working day: not a rest day (`payroll_settings.rest_days`) and not a holiday unless it's a special working day (PAY-18).
- `pay_day_off_reason(date)` names why a day isn't one; this trigger and `cutoff_status_rules` share it.
- Check constraints add that a cutoff covers at most 16 days (`cutoffs_at_most_16_days`) and is paid on or up to 16 days after its end (`cutoffs_pay_day_within_16_days`), both Labor Code Art. 103 and added `not valid` so older rows don't block a push; `cutoffs_no_overlap` keeps active cutoffs apart.
- `checkCutoff` in `lib/cutoffs.ts` runs the same rules first, so the form can put each error under its field.

### `cutoff_status_rules`

**Tables:** cutoffs

- The run moves Open → In review → Approved → Locked, with the right permission for each step and a reason for going back. Payroll Approve covers every step; Payroll Edit covers only Open and In review, both ways (PAY-19).
- Open → In review is refused while the pay day isn't a working day ("Change the pay day first: Nov 30 is Bonifacio Day."), since a holiday or rest-day change saved later can land on it (PAY-18).
- A second cutoff's Open → In review is also refused while its month's first cutoff is Open or In review ("Approve Oct 1–15 first. …"), because its contributions use that cutoff's pay (PAY-4).
- A first cutoff can't go back from Approved or In review while its second cutoff is past Open ("Nov 16–30 is the second cutoff and is past Open … Send it back first.").
- An approved cutoff can't go back while a later cutoff of its pay year is approved or locked, since that one's year-end tax and wage differential came from its payslips (PAY-23).
- Only an Open cutoff can be removed (archived), and only once its adjustments and cash advances are removed, or they'd never be paid.
- A locked cutoff never changes ([adr/0006](../adr/0006-locked-cutoff-never-changes.md)).
- Every move is logged in `cutoff_events`.
- `period_label(start, end)` writes periods in these messages as the app does.

### `attendance_time_request_guard`

**Tables:** attendance

- `decide_time_request` checks Attendance Approve and records a late or undertime decision and its trail.
- Waiving a deduction requires a reason.
- Changes to attendance or times clear the decisions.
- The migration maps old undertime decisions and excuses only in Open cutoffs.

### `attendance_days_no_overlap`

**Tables:** attendance

- A next-day time out can't be later than the next day's first time, so no minute counts on both days (ATT-6).
- It runs after the statement, so a sheet saving both days at once is judged on the result.

### `attendance_needs_open_cutoff`, `adjustment_needs_open_cutoff`

**Tables:** attendance, bale, overtime, adjustments

- These can be added or changed only while their cutoff is Open.
- One exception, at any cutoff status: an update to bale or an adjustment that changes only `signed_on`, from empty to a date (PAY-6, PAY-20). `cash_advance_lock_request_cutoff` lets it through too. Once set, it never changes, and a check (`*_signed_on_not_future`) refuses a date after today in Manila. The Payroll Edit update policies decide who. Tested in `consent_signed_on.test.sql`.

### `attendance_overtime_request_guard`

**Tables:** attendance

- `decide_day_overtime` checks Attendance Approve and caps approved minutes at `attendance_overtime_minutes`, the early and late minutes outside the schedule (PAY-11), a next-day time out read as 24 hours later, and on a day on a flexible schedule (the `field_day` column marks one) the minutes past time in + 480, which matches `overtimeMinutes` in `lib/attendance-requests.ts`.
- A reason is required.
- Undertime on the day doesn't block it.
- The old overtime table is read-only for admins and preserves payroll history.
- Manual overtime in Open cutoffs was archived.
- Returning a historical cutoff to Open also archives its manual overtime so the new review uses the punches.

### `payslips_rules`

**Tables:** payslips

- Payslips are saved only when an in-review cutoff is approved, and are never edited. Only `approve_cutoff`, run by the server, saves them.
- They're archived only while their cutoff is in review (approving again) or by `cutoff_status_rules` when an approved cutoff goes back.

### `employee_designation_active`

**Tables:** employees

- A newly picked department and job designation must be active; an employee already holding an archived designation keeps it (REC-5).

### `job_designation_guard`

**Tables:** job_designations

- No designation is added or restored in an archived department, and none is archived while active or on-leave employees hold it (REC-2).

### `employee_number_fixed`

**Tables:** employees

- An employee number never changes, since attendance CSVs match people by it.

### `employee_archive_keeps_pay`

**Tables:** employees

- An employee can't be archived while they have attendance, a cash advance or an adjustment in an Open or In review cutoff, since payroll leaves archived employees out; mark them Separated instead.
- Nor while they have a payslip with pay on a month's first cutoff (other than a final payslip that worked out the whole month, `contributionHalf` `month_end`, PAY-26) and that month's second cutoff is missing, Open or In review, since the second cutoff's payslip saves the month's employer share (PAY-4).

### `attendance_days_by_last_day`, `employees_last_day_after_attendance`

**Tables:** attendance, employees

- No attendance day after the employee's `separated_on`, from the sheet, the import or the terminal (the terminal saves the sentence as the punch's problem).
- `separated_on` can't be set before a day already entered:
- "Juan's last day of work is September 2. Remove the entries after it first."
- Check constraints add that `separated_on` and `separation_reason` are set exactly when the status is Separated (`employees_separated_on_when_separated`, `employees_separation_reason_when_separated`) and that `separated_on` is on or after the hire date (`employees_separated_on_after_hire`).
- `fill_present_days` and `waiting_requests` count a separated employee's days up to `separated_on` (REC-5).

### `employees_last_day_locked_by_final_pay`

**Tables:** employees

- Once a saved payslip has `lines.finalPay.separatedOn`, a new `separated_on` other than the latest saved one is refused unless attendance falls after it (a rehire):
- "Juan's final pay is approved with September 2, 2026 as the last day of work. To change it, send that cutoff back first. A rehire needs attendance after that day."
- This holds through Active too; going back to Active (the date cleared) is allowed (PAY-26).

### `inventory_balance_not_below_zero`

- After a movement line is added or its item or quantity changes, the trigger locks the item row and works out its running balance in stock card order (date, then time recorded; at the same time, stock coming in first), cancelled movements left out (INV-2, INV-6, INV-8).
- A balance below 0 today is refused: "<Item> has an available stock of <n> <unit>. Lower the quantity." The number is the available stock before that line.
- When the line brings stock in (a receipt or return from job whose quantity was lowered), the refusal says how much it needs instead: "This leaves <item> below 0. Enter at least <n> <unit>." Tested in `inventory_changes.test.sql`.
- A balance below 0 on any date from the movement's date on is refused too, so a backdated release can't take stock that hadn't arrived: "<Item> has only <n> <unit> on <date>. Lower the quantity or change the date."
- It runs for every writer, so a later write function can't skip it. Tested in `inventory_issues.test.sql`.

### `inventory_unchanged_after_count`

- Before a movement's date, its cancel, or a line's quantity or item, changes, or a line is removed, it looks for a count of an item on it (for a line, its old and its new item) that is applied or waiting and was saved after the movement was recorded (INV-9). Other fields (price, supplier, proof, people, photo) aren't locked.
- If there is one, the change is refused: "This movement is locked: <item> was counted on <date>. A count fixes a wrong quantity."
- A refused count doesn't lock. Tested in `inventory_changes.test.sql`.

### `inventory_log_change`

- After a movement or line is updated, it writes the old values of the columns that changed, the changer and the time to `inventory_changes` (security definer; the table has no write grants, so the log can't be edited) (INV-9).
- A line's item change also saves the old item's name and size as `item`. A removed line is written as a change to its movement: `removed` with its item, quantity, unit and line total. `inventory_changes.line_id` has no reference, so a removed line's earlier entries stay.

### `inventory_line_leaves_item`

- After a line moves to another item or is removed, it checks the old item (INV-7, INV-9). Some of that item came back on the movement through a return that isn't cancelled: "Some <item> already came back on this <receipt or release>. Cancel the return first."
- The old item's running balance below 0 on any date: "Changing this item leaves <item> below 0 on <date>. Change or cancel what took that stock first." (or "Removing this line leaves…"). `inventory_balance_not_below_zero` checks the new item. Tested in `inventory_change_lines.test.sql`.

### `inventory_date_keeps_balance`

- After a movement's date changes or it is cancelled, it works out the running balance of every item on it in stock card order, cancelled movements left out. A balance below 0 on any date is refused: "This date leaves <item> below 0 on <date>. Choose another date.", or for a cancel "Cancelling this leaves <item> below 0 on <date>. Cancel or change what took that stock first." (INV-2, INV-9)

### `inventory_cancelled_stays`

- Before any update of a cancelled movement, it refuses: "This movement was cancelled, so it can't be changed." A cancel can't be undone (INV-9). Tested in `inventory_cancel.test.sql`.

### `inventory_closed_year`

- Before a movement is inserted or updated (a change or a cancel), or a line is inserted, updated or removed, it reads the latest saved Year-end list (security definer, past RLS). A movement whose old or new date, or a line whose movement's date, is on or before that list's December 31 is refused: "Movements up to Dec 31, <year> are closed: that year's Year-end list is saved. Date the correction in <next year>." (INV-20, ADR 0008). It's a 23514 with its own message, so `explainDbError` shows it as is.
- It runs for every writer, trusted code included. Tested in `inventory_closed_year.test.sql`.

### `inventory_counted_year`

- A sent Year-end count fixes its stockroom's stock up to its December 31 until the list closes the year (INV-10). Before a movement's date or cancel changes, or a line is inserted, removed, or changes quantity or item, it reads the Year-end counts (security definer, past RLS). When the line's items, or the movement's lines' items, are in a stockroom with a Year-end count whose December 31 is on or after the movement's old or new date, it refuses: "The <stockroom> stockroom's Year-end count for <year> is sent, so its stock up to Dec 31 is fixed. Date this in <next year>."
- Adjustments pass, so the count's own adjustments and approved differences land. Prices, proof and photos stay changeable until the list is saved. A new movement is checked when its lines are added. Tested in `inventory_year_end_count.test.sql`.

### `certificate_print_number`, `certificate_print_release`

**Tables:** certificate prints

- A new print gets its Manila print year and the next number in that year, under an advisory lock (REC-8).
- Release is the only change, once: a second release is refused ("This certificate is already marked as released."), and so is any other change. Released by and at are the caller and now.

### `code_challenge_starts_expired`

**Table:** `auth.mfa_challenges` (Supabase Auth's own), before insert

- Sets `created_at` to the year 2000 on a challenge for a verified authenticator app, so the challenge is expired from the start (ACC-2, ADR 0013). Supabase Auth refuses an expired challenge before it looks at the code, so a code sent straight to Auth is never checked. Only `code_try` makes a challenge usable, after it counts the try.
- A security key's challenge is left alone, and so is the challenge for the first code of an authenticator app being set up.
- It does nothing until `code_try` has run once: `code_try` moves the sequence `code_checks_through_server` on every try, and the trigger reads whether it has moved. So the migration can reach the cloud before the app that checks codes on the server, and the app before it keeps working ([PRODUCTION.md](../PRODUCTION.md#roll-back)).

### `audit_row`

**Tables:** every table except `audit_log`, `itinerary_people`, `itinerary_stops` and `sign_in_tries` (the server's count of wrong tries, which no admin can change), as `<table>_audit`

- Writes the audit log (REC-4). Inserts, updates and deletes are logged on the tables that hold people, access, the Employer, cutoffs and anything that changes pay; only deletes elsewhere.
- An update keeps only the columns that changed, and adds nothing when none did. `id`, `created_at`, `updated_at`, `created_by` and `delete_requested_by` are left out.
- Ids of people, departments, designations, roles and cutoffs are written as their names (`audit_label`), so the log reads the same after a rename or delete.
- A new daily rate carries the rate before it as its old value.
- The actor is `auth.uid()`, or on a delete with no signed-in user, the account's `delete_requested_by`. That covers Auth's delete of an account and its cascaded extra permissions and theme, which `audit_account_deleted` (before delete on `admin_accounts`) keeps for the rest of the transaction, with the account's name. `guard_delete_requested_by` lets only the Super Admin set it, to themselves.
- `record_id` is the row's `id`, or its `user_id` or `employee_id` when it has none.
- `source` is `app` (a signed-in admin), `server` (the secret key) or `database` (a migration, script or scheduled job).
- A new table needs the trigger; `audit_log.test.sql` fails without its delete trigger.

### `audit_sign_in_setup`

**Tables:** `auth.mfa_factors` (`audit_second_step_added`, `audit_second_step_removed`) and `auth.users` (`audit_password`)

- Writes the audit log when an admin's sign-in setup changes (REC-4, ACC-2). The browser makes these changes straight in Supabase Auth, so no Server Action sees them. The triggers sit on Auth's own tables, and the function lives in `public`, as Supabase asks for triggers on its schemas.
- A security key (`webauthn`) or authenticator code (`totp`) is logged as added when its status becomes `verified`, and as removed when a verified one is deleted. The entry keeps its name. A half-finished one is never logged.
- A password is logged as set (none before) or changed. Clearing one isn't logged, and the password's hash is never written.
- Auth connects with no signed-in user, so the database can't see who asked. Auth makes these changes only for the admin's own sign-in or for the secret key, so the entry's actor is the account's own admin, with source `app`.
- A removal is skipped when the account has no row in `auth.sessions`. A second-step reset and restoring an account end every sign-in first (`clear_password_and_sessions`), then remove the keys with the secret key, and the reset writes its own entry. Keep that order in `clearSecondStep`, or each key is logged as removed by its admin.
- Only accounts in `admin_accounts` whose Auth row is still there, so deleting an account logs the delete alone.
- An error here would stop Auth's own change, so the function reads and inserts only. Tested in `audit_sign_in_setup.test.sql`.

### `require_fresh_tap`, `record_fresh_tap` and `record_fresh_code`

**Tables:** `auth.mfa_factors` (`fresh_tap_to_add`, `fresh_tap_to_finish_adding`, `fresh_tap_to_remove`, `record_fresh_tap`), `auth.users` (`fresh_tap_for_password`) and `auth.mfa_challenges` (`record_fresh_code`)

- Refuse a change to an admin's sign-in setup without a fresh tap (ACC-2, [adr/0012](../adr/0012-fresh-tap-for-sign-in-setup.md)): a second step becoming verified, a key's credential being saved or swapped, a verified second step being deleted, and a password being set. The browser makes these changes straight in Supabase Auth, and a stolen sign-in can too.
- `record_fresh_tap` marks a fresh tap as tapped when Auth writes an answered `request` challenge to `mfa_factors.last_webauthn_challenge_data`. Auth does that only after the key's signature checks out, and deletes the challenge's own row. It swallows its own errors, because it runs at every sign-in with a key.
- `record_fresh_code` does the same for an admin with no key yet, when Auth sets `mfa_challenges.verified_at` on a challenge for their verified authenticator code. Auth does that only after the code checks out. `start_fresh_tap` takes a code challenge only while the admin has no verified key.
- Who is guarded: every database role except `postgres` and `supabase_admin`. Auth connects as `supabase_auth_admin` for an admin's sign-in and for the secret key alike, and the database can't tell them apart. Migrations and our own security definer functions run as `postgres`.
- What passes without a tap: an account that is deleted or being deleted; an account with no row in `auth.sessions` (only the secret key can be asking, after `clear_password_and_sessions`), except for a password, which a thief's request could otherwise slip in during a reset; an account with no verified second step yet (first set-up). Clearing a password isn't guarded.
- With a second step and an open sign-in: adding or removing needs a tapped, unused fresh tap at most five minutes old that names the factor, and for a new key its credential id; a password through Auth is always refused (`set_own_password` saves it); an authenticator code is never added.
- The secret key's `deleteFactor` and password update are refused while the account has an open sign-in. Keep `clear_password_and_sessions` before the removal in `clearSecondStep`.
- The setting `app.acting_as_auth = 'on'` puts the guard on trusted SQL too. It only adds the guard; the database tests use it to stand in for Auth.
- Proven against local Auth 2.199 with a software key. In the cloud since 2026-12-19, not yet checked there ([FIRST-PAYROLL.md](../FIRST-PAYROLL.md#1-finish-the-sign-in-rollout) step 1).

### `touch_updated_at`

**Tables:** most tables

- Keeps `updated_at` current.

- Not a trigger, but the same idea: `employees.employee_no` is filled by the `employees_number_given` insert trigger from `next_employee_no(hire_date)`:
- `AEP-<hire year>-<n>`, the highest n in use for that year (archived employees included) plus one, under a transaction lock so two saves at once can't share a number. Add employee sends one only when the admin typed it (REC-6); the unique constraint refuses a taken one.
- `departments.colour` defaults to `next_department_colour()`, which picks the first of the 8 swatches no active department uses, or else the one used least (REC-2).
- A check constraint (`departments_colour_swatch`) allows only the 8 chart colour keys (indigo, terracotta, teal, saffron, plum, coral, steel, nutmeg), which match `DEPARTMENT_SWATCHES` in `lib/labels.ts` and the `chart-*` colour tokens. The 2026-12-09 migration mapped the old swatches to the nearest new ones.

