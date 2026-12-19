# Coding conventions

Server Actions, entry points, security headers, sign-in cookies, money, dates, labels, archiving and new tables. Part of [Architecture](../ARCHITECTURE.md). Terms in **bold** are defined in [CONTEXT.md](../CONTEXT.md). Each rule in `CLAUDE.md` is here with its reason and an example.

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

## Entry points

Route Handlers and Server Actions are the only ways in from the network. A Server Action's arguments come from the network too, so a TypeScript type is not a check. Each entry point passes this checklist (read for all of them in security week ticket 03):

1. **Session:** every database call uses the session client (`lib/supabase/server.ts`), so RLS decides. The secret-key client runs only after `requireSuperAdmin()`. Three exceptions: `/iclock`, which has no sign-in and answers only a listed serial from a listed address; `approveCutoff` and `payThirteenthMonth`, after the admin's session passes Payroll Approve; and `signInWithPassword` and `checkCode` (`(auth)/sign-in-actions.ts`), which count a sign-in try before the caller is signed in and call only `password_try`, `code_try` and `sign_in_try_right` (ADR 0013).
2. **Input:** form fields go through `typedValues` and zod. Any other argument is checked before use: an ID with `isId`, a boolean with `typeof`, a choice against its list.
3. **Errors:** database errors go through `explainDbError`, so no raw Postgres text reaches the screen. Route Handlers answer with a fixed sentence and a status.
4. **Downloads** send `Cache-Control: no-store` (`csvResponse`, `pdfResponse`). The Storage file routes (`inventory/files`, `maintenance/files`) accept only `<folder>/<uuid>/<uuid>.<ext>`, read with the session client, and send `Content-Security-Policy: sandbox` and `nosniff`. Storage RLS lets an admin upload only into their own folder and read only a file a record links to; the write functions check a linked file is the caller's own (`file_paths.test.sql`).
5. **Uploads** go from the browser straight to Storage. Each bucket caps files at 6 MB and allows JPG, PNG, WebP and PDF. A file's name never becomes its path: the path is a new UUID. CSV and PDF imports are read in the browser; the 1 MB Server Action body limit caps the rows.
6. **No `"use cache"`** on anything that reads per-admin or payroll data. If one is ever added, the admin must be in its arguments, and it must never read with the secret-key client.

## Security headers

`next.config.ts` sends these on every route, as OWASP lists them: `Strict-Transport-Security` (2 years, subdomains), `X-Content-Type-Options: nosniff`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy` with camera, microphone and location off, `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy: same-origin`, `X-Frame-Options: DENY` and `X-Robots-Tag: noindex`. `poweredByHeader: false` drops `X-Powered-By`. `Cross-Origin-Embedder-Policy` is left off because it breaks Google Maps.

The Content-Security-Policy is a fixed header. A nonce needs every page rendered per request, which `cacheComponents` rules out, and Next streams inline scripts, so `script-src` keeps `'unsafe-inline'` (and `'unsafe-eval'` in development only). The policy still blocks plugins, other sites framing the app, form posts and `<base>` to other sites, and requests to any host but Supabase, Google Maps and the leaked-password list (`api.pwnedpasswords.com`, ACC-2). It is report-only, with no report endpoint, until [FIRST-PAYROLL.md](../FIRST-PAYROLL.md#3-pass-the-security-gate) step 3 enforces it: watch the browser console for policy errors. A new outside host goes into the policy in the same change.

## Sign-in cookies and Server Actions

`@supabase/ssr` keeps the sign-in in `sb-…-auth-token` cookies with `SameSite=Lax`. They aren't `HttpOnly`, because the browser client reads them on the sign-in and authenticator pages. All three Supabase clients (`lib/supabase/server.ts`, `client.ts`, `proxy.ts`) add `Secure` when the app talks to the cloud; local Supabase runs on http, so local cookies go without it. The sign-in lasts at most 9 hours and ends after an idle hour (ACC-11, ACC-12). The access token lasts 15 minutes, and an issued token stays valid until it expires. A copied cookie can't change the admin's sign-in setup: that takes a fresh tap of their security key ([adr/0012](../adr/0012-fresh-tap-for-sign-in-setup.md)).

Server Actions accept a POST only when the `Origin` host matches the app's host. `serverActions.allowedOrigins` stays unset, so only the same origin is allowed. A request with no `Origin` header is let through with a warning (Next's `serverActions.md`); `SameSite=Lax` keeps the sign-in cookie off cross-site POSTs.

## CSV exports

A supplier, item or employee name starting with `=`, `+`, `-` or `@`, their full-width forms `＝ ＋ － ＠`, a tab, a return or a line feed would run as a formula when the file opens in Excel. Every export writes its CSV with `toCsv` from `lib/csv.ts`, never `Papa.unparse` directly. It puts a `'` before such a value, unless the whole value is a plain number, so `-150.00` stays a number and totals still add up.

## Dates

The business runs on Manila time, and a server in Singapore (or UTC during builds) would get "today" wrong around midnight. `todayInManila()` gives today's date as `YYYY-MM-DD`; dates are passed around as those strings and shown with the formatters in `lib/dates.ts` (`formatDate`, `formatPeriod`, `formatStamp`, …), which write them month first ("Oct 16–31, 2026"). Database messages that name a date use `public.month_day(d)` ("Nov 30", "Sept 24") so they read the same way (migration `month_first_dates`).

## Labels

Status and kind labels (employee status, cutoff status, holiday kind) and the department swatches live once in `lib/labels.ts`, and modules and actions in `lib/access-labels.ts`, so every screen uses the same words.

## Archive, and delete only what was never used

A record that has been used is archived, never deleted ([adr/0003](../adr/0003-delete-only-unused.md)); REC-1 lists the unused records that may be deleted instead. Itineraries are the exception: they expire on their own (ADR 0009). To archive, set `archived_at`, filter `archived_at is null` in everyday lists, and clear it to restore. Archived records have their own page per area.

## New tables and migrations

1. `npx supabase migration new <name>`. Never edit a migration that has run.
2. Enable RLS and write policies with `(select public.has_permission('<module>', '<action>'))`. Wrap `auth.uid()`, `auth.jwt()` and `current_setting()` the same way: `(select auth.uid())`. Inside the select, each runs once per query instead of once per row. CI's Supabase advisors step fails on a bare call. Revoke delete.
3. Add guard triggers for any rule that must never be broken.
4. Add a pgTAP test in `supabase/tests/database/` for who can read and write, and for each trigger.
5. Add its audit trigger (REC-4): after delete, or after every change if it affects pay or access. `audit_log.test.sql` fails without one.
6. `npm run db:types` to refresh `database.types.ts`.

## Open rules stay configurable

Payroll rules that aren't settled yet (late and undertime, PAY-13; which holidays are paid, PAY-17; the Pag-IBIG rate) are settings or switched-off lines, so settling them is a configuration change, not a rewrite.

