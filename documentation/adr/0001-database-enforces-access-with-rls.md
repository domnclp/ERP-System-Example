# The database enforces who sees what (Supabase Row Level Security)

Status: Accepted · 2026-10-23

Payroll, government IDs and pay rates are the most sensitive data the company has, and one developer builds and reviews all the code alone. So every query runs as the signed-in admin, and Supabase Row Level Security policies in the database decide which rows they get. A forgotten permission check in the app therefore can't leak data. App-level checks exist only to hide buttons and menus.

## Considered Options

- **A master database key, with permission checks in TypeScript** (for example, using Drizzle): easier queries, but every page and action must remember its check, and one miss exposes payroll. Rejected.

## Consequences

- The all-access secret key is used only for the Super Admin's account actions that Supabase Auth requires it for (creating accounts, blocking sign-in on archive, resetting 2FA), each after checking through RLS that the caller is the Super Admin. When background jobs or the attendance terminal (ATT-2) are added, they'll use it too, on the server only. Never in the browser.
- Approving payroll is the second exception (2026-12-16, security week ticket 09). The approval saves amounts the server works out in TypeScript, and RLS can't check amounts. So only the server calls `approve_cutoff`, with the secret key, after the admin's own session passes Payroll Approve. The function checks Payroll Approve again for that admin and records them as the one who approved. Pay 13th month works the same way, through `pay_thirteenth_month`.
- Permissions also require the authenticator step: `has_permission` returns false until the session has passed the code (assurance level aal2), so a stolen Google sign-in alone reads nothing.
- Permission rules are written in SQL and must be kept in step with the roles and permissions model.
