# Coding conventions

Server Actions, money, dates, labels, archiving and new tables. Part of [Architecture](../ARCHITECTURE.md). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). Each rule in `CLAUDE.md` is here with its reason and an example.

## Server Actions

Every action reads the form with `typedValues`, validates with zod, and returns a `FormResult`: `error` for the form as a whole, or `fields` with one error per field name so each shows under its field. Database errors are translated with `explainDbError` and a `KNOWN_ERRORS` map keyed by part of the constraint name or trigger message, so admins read a plain sentence, not a Postgres error:

```ts
const KNOWN_ERRORS = {
  departments_name: "A department with that name already exists.",
  rates_one_per_date: "There's already a rate starting on that date. Archive it first.",
};
const explain = (error: { code?: string; message: string }, what: string) =>
  explainDbError(error, what, KNOWN_ERRORS);
```

After a write, `revalidatePath` refreshes the affected screens. An action that creates a record and opens it (`createCutoff`) calls `redirect` last, outside any `try`. `createCutoff` and `updateCutoffDates` share one reader that runs the pure cutoff rules, leaving the cutoff being changed out of the overlap and gap checks.

An action that calls an outside service, such as `suggestOrder` in `itinerary/actions.ts` (ITIN-9), writes nothing. It checks the permission with `getCurrentAdmin().can`, reads its server-only key from `process.env` (here `GOOGLE_MAPS_SERVER_KEY`, never `NEXT_PUBLIC_`), sends the request with a timeout, and returns a typed result or one plain sentence. Building the request and reading the reply are pure functions in `lib/itinerary.ts` (`routesRequest`, `readRoutesReply`, `applyOrder`) with Vitest cases, so no test needs the key. The page learns whether the key is set from a server-side `canSuggestOrder()` and passes a boolean to the form, so the key never reaches the browser. The route map's driving line (ITIN-13) works the same way (`lineRequest`, `readLineReply`), but as a POST Route Handler, `itinerary/route-line/route.ts`, which the shared `RouteMap` calls about a second after each change. The client runs Server Actions one at a time, so a slow line there would hold up Save. It needs Itinerary View and returns null instead of an error when the key isn't set, so the map shows its pins quietly.

## Money

JavaScript numbers can't hold ₱0.10 exactly, and payroll must match Excel to the centavo. All amounts are `Decimal` from `lib/money.ts`: `peso()` rounds half-up to two places, `sum()` adds, `formatPeso()` displays. Each payslip line is rounded, and totals add the rounded lines, so a payslip always adds up.

```ts
const gross = peso(dailyRate.times(paidDays)); // never dailyRate * paidDays as numbers
```

## CSV exports

A supplier, item or employee name starting with `=`, `+`, `-` or `@` would run as a formula when the file opens in Excel. Every export writes its CSV with `toCsv` from `lib/csv.ts`, never `Papa.unparse` directly. It puts a `'` before such a value, unless the whole value is a plain number, so `-150.00` stays a number and totals still add up.

## Dates

The business runs on Manila time, and a server in Singapore (or UTC during builds) would get "today" wrong around midnight. `todayInManila()` gives today's date as `YYYY-MM-DD`; dates are passed around as those strings and shown with the formatters in `lib/dates.ts` (`formatDate`, `formatPeriod`, `formatStamp`, …), which write them month first ("Oct 16–31, 2026"). Database messages that name a date use `public.month_day(d)` ("Nov 30", "Sept 24") so they read the same way (migration `month_first_dates`).

## Labels

Status and kind labels (employee status, cutoff status, holiday kind) and the department swatches live once in `lib/labels.ts`, and modules and actions in `lib/access-labels.ts`, so every screen uses the same words.

## Archive, and delete only what was never used

A record that has been used is archived, never deleted ([adr/0003](../adr/0003-delete-only-unused.md)); REC-1 lists the unused records that may be deleted instead. Itineraries are the exception: they expire on their own (ADR 0009). To archive, set `archived_at`, filter `archived_at is null` in everyday lists, and clear it to restore. Archived records have their own page per area.

## New tables and migrations

1. `npx supabase migration new <name>`. Never edit a migration that has run.
2. Enable RLS and write policies with `(select public.has_permission('<module>', '<action>'))`, inside the select so it runs once per query. Revoke delete.
3. Add guard triggers for any rule that must never be broken.
4. Add a pgTAP test in `supabase/tests/database/` for who can read and write, and for each trigger.
5. `npm run db:types` to refresh `database.types.ts`.

## Open rules stay configurable

Payroll rules that aren't settled yet (late and undertime, PAY-13; which holidays are paid, PAY-17; the Pag-IBIG rate) are settings or switched-off lines, so settling them is a configuration change, not a rewrite.

