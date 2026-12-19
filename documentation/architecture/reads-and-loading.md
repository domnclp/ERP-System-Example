# Reads and loading

How pages load and read data. Part of [Architecture](../ARCHITECTURE.md). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md).

## Pages load inside Suspense

`cacheComponents` is on, so anything that reads request data (the session, the database) must sit inside a `<Suspense>` boundary. Every page's default export renders the heading skeleton and a `Suspense` fallback, and an inner async component does the loading:

```tsx
export default function EmployeesPage() {
  return (
    <Suspense fallback={<PageHeader title="Employees" sub="Loading employees…" />}>
      <EmployeeTable />
    </Suspense>
  );
}
```

## Reads past 1,000 rows

- Supabase returns at most 1,000 rows per query (`max_rows` in `supabase/config.toml`, and the cloud default) and gives no error when it stops.
- A cutoff of 120 employees has about 1,700 attendance rows, and a year has about 2,900 payslips.
- So any read that can pass 1,000 rows goes through `selectAll` (`lib/select-all.ts`), which fetches 1,000-row pages with `.range()` until a page comes back short.
- The query must order by a unique column (`id`).
- Payroll uses it for attendance, overtime, historical rates, saved payslips and other reads that can reach the cap.
- If a page fails, loaders stop and the screen or download reports a load error.
- If `max_rows` is ever lowered below 1,000, lower `PAGE_SIZE` to match.

## Each read once per request

After every save, the server rebuilds the whole page, so a read that runs twice costs every click. Loaders that several components share are wrapped in React's `cache()`, which keeps one result per request and shares nothing between requests or admins. These are `getCurrentAdmin`, and in `payroll/data.ts` the payroll settings row (rest days and the work day are read from it), holidays and a cutoff's attendance. `cache()` matches arguments by identity, so `loadCutoffAttendance` passes plain values to its cached inner function, never an object.

- So a cutoff page and the payslips it works out read the same settings and attendance once.
- The payslips read holidays one day past the period end, so overtime past midnight on the last day is priced from the next day's kind (PAY-11).
- An employee's attendance sheet saves every changed day with `saveDays` in one upsert, all or none; it matches each day to its entry by date on the server rather than trusting an id from the page.
- A day set back to the empty choice goes in the same upsert as its entry, unchanged but archived, so clearing needs Payroll Delete like any archive.
- The Payroll page counts entered days from that attendance for Needs attention (`enteredByDay` in `lib/cutoffs.ts`).
- Pages start every read that doesn't depend on another together: the admin, the cutoff, rest days and the cutoff list go in one batch, before the permission check, since RLS hides the rows from anyone without access.
- The Attendance page starts its section's attendance read early (`void loadCutoffAttendance(...)`), and the section picks up the cached result.
- One employee's attendance sheet passes `employeeId`, so it reads that person's rows, not the whole cutoff.

Signing out is a Server Action (`(app)/session-actions.ts`), followed by a full page load to `/login`. Signed-in pages therefore don't load the Supabase browser client; only sign-in and two-factor do.

Sessions are signed with an asymmetric key (ES256), so `getClaims()` in the proxy checks each token against Auth's public key, which auth-js fetches and keeps for 10 minutes across requests, instead of calling the Auth server on every request. Locally the key is `supabase/signing_keys.json`, made per laptop and git-ignored (SETUP.md). In the cloud it's a project setting ([PRODUCTION.md](../PRODUCTION.md#supabase)).

- Each attendance day keeps a morning and an afternoon time in and out (`morning_in`, `morning_out`, `afternoon_in`, `afternoon_out`).
- There is no single time in or out (attendance-sessions ticket 07).
- The before-trigger `attendance_days_aa_sessions` (named to fire first) clears the sessions on a day that isn't Present or a Half day.
- A day entered by hand keeps its picked status (ATT-6, 2026-11-20) and is refused as a Half day with both sessions; an imported or terminal day gets its status from the sessions.
- Overtime reads the day's last time out (`coalesce(afternoon_out, morning_out)`).
- `ends_next_day` marks an afternoon time out after midnight (ATT-6): `attendance_days_afternoon` lets it be earlier than the time in, and `attendance_days_next_day` keeps it at or before 07:00 and no later than the time in.
- `attendance_short_minutes` and `attendance_overtime_minutes` (its `p_next_day`) read it as 24 hours later, as `outMinutes` does in the app (`sessionsFromRow` gives it as `nextDay`).
- The sessions trigger drops the tick once there's no afternoon time out, except on a turned-down day keeping its times for Undo.
- Changing the tick clears the late, undertime and overtime decisions and records who entered the day, like a time change.
- A rejected request keeps its original sessions in `requested_morning_in` to `requested_afternoon_out`, so Undo puts them back.
- In the app, `timesFromRow` gives a row's sessions and its first time in and last time out for the day rules, read by its status (`pickedTimes`: Present needs both sessions, a half day is the session with times).
- Late and undertime are counted per session in both places as well: `attendance_short_minutes` (with `attendance_break_minutes` leaving out the short breaks) in the database, and `sessionMinutes` in the app.

- `attendance_days.field_day` marks a day on a flexible schedule (ATT-6, PAY-13, `field_day.test.sql`).
- The before-trigger `attendance_days_a_field_day` (security definer, named to fire before the others) sets it on insert from the employee's designation (`job_designations.field_staff`) and keeps it on every update, so nothing changes it after (D15).
- On an upsert of a saved day the saved row's flag wins, found by id or by the live day on the same employee and date.
- A day on a flexible schedule keeps its time in in `morning_in` and its time out in `afternoon_out`; `attendance_days_field_day` refuses `morning_out` or `afternoon_in` on one and checks the time out against the time in (after it, or with `ends_next_day` at or before it).
- The sessions trigger doesn't refuse a half day on a flexible schedule for having both times, and `attendance_check_only_missing_time` counts a day on a flexible schedule whole with its two times.
- `attendance_short_minutes` gives a day on a flexible schedule no late and undertime = the paid minutes (half on a half day) − the minutes worked, when positive.
- In the app `sessionsFromRow` gives the flag as `fieldDay`, `pickedTimes` reads the two times, and `sessionMinutes` counts the same rule.
- The sheet gets each day's flag from its saved row, or from the designation for a day not saved yet.
- `fill_present_days` writes field staff, on a flexible schedule, the schedule's start and start + 8 hours (07:30 to 15:30; a start of 16:00 or later ends the next day).

Live attendance has an index by date (`attendance_days_live_by_date`, `where archived_at is null`) for the cutoff reads. With one cutoff of data Postgres still scans the table, which is cheaper at that size. The index takes over as cutoffs pile up.

## Inventory averages start from a Year-end list

- `loadAverageRows` (`inventory/data.ts`, cached per request) feeds the Inventory screen, its value chart, the Year-end page and Receipts' **Needs a look** (INV-1, INV-20).
- `loadAverageStart` takes the latest saved Year-end list before the value chart's 12 months. `loadAverageRows` reads only the movement lines dated after its December 31, and adds each list line as a `Year-end list` line that `movingAverages` starts the item from. An item read with no list line (it was at 0) gets a `Year-end list` line of 0, so older lines read for it only price a return. A return to supplier after it also reads its receipt's lines, for the price. Before any list it reads every line.
- Receipts dated on or before `loadAverageStart`'s December 31 have no average before them, so Receipts says they aren't checked for price (INV-5).
- Receive Items' last price hint reads `inventory_last_prices` and the suppliers tab reads `inventory_supplier_totals`, two views (security invoker) that sum up in the database (INV-5, INV-13).
- Starting before the chart's 12 months keeps every month end on the chart right, at the cost of reading up to about two years.
- `inventory_average_at` does the same in the database. Closed years never change (ADR 0008), so both give the answer a full replay gives; `lib/inventory.test.ts` checks it.
- The item page still reads its whole stock card, which is one item's lines.

## The CSV import is one write

- `importAttendance` sends the validated rows, each with its two sessions' times, to `import_attendance_days` in one batch.
- A field-staff row (from a saved import day's `field_day`, else the employee's designation; the database reads it the same way) has only `morning_in` and `afternoon_out`; `src/lib/attendance-import.ts` holds its checks, shared with the preview, and the database reads its time out before its time in as Next day; the sessions trigger works out Present or Half day.
- The database inserts new days and updates live days whose source is still Import when the write runs.
- It returns the counts, the file row numbers it skipped, and in `own` the rows for the admin's own employee, which it doesn't import (ACC-3).
- Archived days stay archived.
- The caller's permissions and the attendance triggers still apply.
- `attendance_import.test.sql` covers the batch.

## The terminal's punches

- The face terminal (ZKTeco ADMS push, T&A PUSH) calls `/iclock/cdata` and `/iclock/getrequest` over plain text, outside `src/proxy.ts`.
- With no sign-in, it answers only a serial in `TERMINAL_SERIALS` sent from an address in `TERMINAL_IPS` (Vercel's `x-real-ip`); anything else gets 403.
- A GET to `cdata` returns its options; a POST with `table=ATTLOG` carries punches, one per line.
- `src/lib/terminal.ts` parses them and finds each one's window (ATT-11); the route sends the batch to `record_terminal_punches` with the secret-key client.
- The function keeps each punch once in `terminal_punches` (unique by serial, terminal ID, date and time, since the terminal resends after a failure), then fills the session on the employee's day, or adds a day with source Terminal.
- A punch for field staff is kept unused with "Field staff" and writes no day (D13).
- On a day the terminal started (one of its punches was used there) it fills an empty time, and moves a time a punch made to an earlier time in or a later time out.
- A time no used punch made was typed, so it stays, and the punch is kept with "The time was typed by hand."
- A day the terminal never touched isn't changed.
- Attendance View reads the table; nobody writes it but the function.
- Other log tables are answered OK and dropped.
- The terminal must be set to T&A PUSH (System › Device Type Settings): in A&C PUSH it sends `DeviceType=acc` and loops on `/iclock/registry`, which isn't supported.
- Tested 2026-11-21 with firmware ZMM510-NF24VC-Ver1.2.11.
- An error answer makes the terminal send the punches again later.
- `terminal_punches.test.sql` covers it.
- The cutoff's unused punches are read by `attendance/cutoffs/[id]/unused-punches/data.ts` (`loadUnusedPunches` through `selectAll`, and `countUnusedPunches` for the Attendance page's button).

## Fill in present days is one write

- `fillPresentDays` works out the cutoff's working days up to and including today (Manila time) in TypeScript (`lib/cutoffs.ts`, which knows rest days and holidays), then calls `public.fill_present_days(days)`.
- The function adds a present day with both sessions at the scheduled hours (from `payroll_settings`) for every active employee on each of those days that has no live entry and was on or after their hire date, and returns how many it added and how many of the admin's own days it skipped (ACC-3).
- It runs as the caller (`security invoker`), so the insert policy (Attendance Create), the open-cutoff trigger and the one-per-day index check every row.
- The action no longer reads the cutoff's attendance to find the free days.
- `fill_present_days.test.sql` covers it.
- It's for local test data only: the button shows and the action runs only when Supabase is local (`usesLocalSupabase` in `lib/supabase/env.ts`, Super Admin 2026-11-21).

## Tables skip unchanged rows

After a save, the server sends the whole page again, and every `DataTable` row arrives as a new object. Each row is a memoized `TableRow` that compares its values (and the table's columns, as one JSON string), so React redraws only rows whose values changed. On the 117-row register that's most of the browser's work after Send for review.

