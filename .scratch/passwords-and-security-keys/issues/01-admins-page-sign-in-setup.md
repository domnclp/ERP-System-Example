# 01: Admins page: sign-in setup line and the second-step reset

**What to build:** The Super Admin sees, under each admin on the Admins page and on the admin's own page, one line with their sign-in setup: whether a password is set, how many security keys they have, and whether their authenticator code is still on. The status labels and the reset use the glossary's second-step words. The page makes one database call for all admins in place of two Auth calls per admin. Spec: `../spec.md` › Database: sign-in setup function, Second-step reset.

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Model:** Opus

**Docs to update:** `documentation/requirements/system-access.md` (ACC-9: the second-step reset, clears keys and the code, keeps the password); `documentation/architecture/` topic file for database access (the new function and why it reads the Auth tables); `documentation/design/settings.md` or the Admins page's design file (the setup line).

## Acceptance criteria

- [x] A new migration adds `sign_in_setup()`. It's read-only and security-definer, with an empty search path. For each account it returns:
  - whether a password is set;
  - the number of verified security keys (WebAuthn factors);
  - whether a verified authenticator code (TOTP factor) exists;
  - the last sign-in time;
  - whether sign-in is blocked.
- [x] Who gets rows: the Super Admin at `aal2` gets every account; any other admin at `aal2` gets only their own row; `aal1` and anonymous callers get nothing. Execute is revoked from `anon`.
- [x] pgTAP covers it, with seeded Auth rows:
  - who gets which rows;
  - unverified factors are not counted;
  - an account with no password reads as no password.
- [x] `npm run db:types` is run.
- [x] The Admins list and one admin's page load sign-in status from this function only. The per-account Auth admin calls are gone.
- [x] A pure helper in `src/lib`, with Vitest tests, turns one row into the status label and the setup line.
  - Labels: "Sign-in blocked", "Hasn't signed in yet", "Needs second-step setup", "Active".
  - Line example: "Password set · 2 security keys · Authenticator code still on".
  - "1 security key" is singular. With no password it says "No password".
  - The tests cover each combination.
- [x] The reset says "second step" everywhere: the button reads "Reset second step"; its confirmation says it clears their security keys and authenticator code and keeps their password; the success and error messages; the audit log's words for the entry; and the last-resort reset script's output. The audit action name stays `two_factor_reset`.
- [x] Typecheck, lint, `npm test`, `npm run test:db`, `npm run check:data-api` and `npx next build` pass.
- [x] Browser check of the Admins page and one admin's page as the Super Admin, by page text.

## Comments
