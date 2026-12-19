# 04: Passwords

**What to build:** An admin sets or changes a password on Your account. A strength meter rates it weak, fair, good or strong as they type, and only a strong password of 15 or more characters saves. Then they can sign in on the sign-in page with their email and password instead of Google, followed by the second step as always. A forgotten password is replaced after signing in with Google. Spec: `../spec.md` › Auth settings (password rules), Sign-in page, Your account page (Password card), Password strength rule.

**Blocked by:** 01 (whether a password is set comes from `sign_in_setup()`), 02 (the Your account page)

**Status:** ready-for-agent

**Model:** Opus

**Docs to update:** `documentation/requirements/system-access.md` (ACC-2: Google or a password; the password rules; a forgotten password); `documentation/design/` (the password form on sign-in, the Password card and meter); `documentation/SETUP.md` and `.env.example` (`DEV_LOGIN_PASSWORD` must be 15 or more characters); `documentation/SECURITY.md` (passwords in the threat model; the strong rating is checked in the browser only).

## Acceptance criteria

- [x] Local Auth: the minimum password length goes from 6 to 15, with no character-class rules. The local test accounts' password still works. Update `.env.local`'s value if it's shorter, and tell the user, without printing it.
- [x] A pure helper in `src/lib`, with Vitest tests, takes a password and the admin's name and email. It returns the rating (weak, fair, good or strong), whether it can be saved (15 or more characters and strong), and a plain reason when it can't.
  - It uses zxcvbn-ts. Fetch its current API with Context7 first.
  - Its dictionaries load only on the Your account page.
  - The tests: 14 characters refused; 15 that rate strong accepted; a long repeated or common phrase refused; one built from the admin's own name or email refused.
- [x] The "strong" check carries a `// shortcut:` comment: it's checked in the browser only, and Supabase enforces just the length.
- [x] Password card on Your account:
  - "Set a password" or "Change password", depending on `sign_in_setup()`'s own row.
  - One new-password field with show and hide, `autocomplete="new-password"`, and the email in a hidden username field.
  - The meter, a hint that three or four random words make a strong password, and Save enabled only when the helper allows it.
  - Supabase errors (too short, leaked) become plain messages, and a success says so.
- [x] Sign-in page:
  - An email and password form below "Sign in with Google", going to the second-step page with a full page load.
  - One message for a wrong email, a wrong password or no password set, telling the admin to sign in with Google and set a password on Your account.
  - A blocked account gets the existing no-access message.
  - The introduction line talks about the second step, not the authenticator app.
  - The local test sign-in stays as it is.
- [x] The browser test (`npm run test:e2e`):
  - a weak password leaves Save off, and a strong one saves;
  - sign out, sign in with the password, tap the virtual key, and reach the dashboard;
  - after a second-step reset, the password still signs in and leads to first-time setup;
  - a wrong password shows the one message.
- [x] `npm run check:data-api` still passes: a password with no second step reads no rows.
- [x] Typecheck, lint, `npm test`, `npm run test:db` and `npx next build` pass.
- [x] A browser check of the sign-in page and the Password card. Check by page text, and take one screenshot of the meter.

## Comments

### 2026-12-18, build session (step 5)

Built: `src/lib/password.ts` with `password.test.ts` (15 tests), the Password card in `src/app/(app)/account/` (`loadHasPassword` reads the own row of `sign_in_setup()`), the password form on `/login` (`sign-in-form.tsx`), browser-test steps in `scripts/e2e-access.mjs`, and docs (ACC-2, `design/shell.md`, `design/settings.md`, `SETUP.md`, `.env.example`, `SECURITY.md`).

- Context7 was reachable. zxcvbn-ts is 4.x: `new ZxcvbnFactory({ translations, graphs, dictionary })`, then `check(password, userInputs)`. `@zxcvbn-ts/core` 4.3.0, `language-common` 4.2.0, `language-en` 4.1.2. The packages are imported with `import()` inside `loadPasswordChecker()`, and the card calls it only once the form opens.
- Ratings: zxcvbn score 0–1 weak, 2 fair, 3 good, 4 strong. zxcvbn's own warning is the reason, except its personal-data warning, which reads "Don't use your name or email. Choose random words."
- `minimum_password_length = 15` in `supabase/config.toml`; local Supabase restarted with data kept. `DEV_LOGIN_PASSWORD` in `.env.local` is 16 characters and `dev-accounts.mjs` generates 16, so nothing changed there. CI uses the same generator.
- Checked against local Auth: a blocked (banned) account gets `user_banned` from a password sign-in, even with a wrong password, so it gets the no-access message.
- Until ticket 05 switches password sign-in on in the cloud, Supabase answers `email_provider_disabled`; the sign-in page then says password sign-in isn't switched on yet. An admin can still set a password on Your account there before then. It does nothing until ticket 05.
- The browser test changes the Admin test account's password to a random strong one, then puts `DEV_LOGIN_PASSWORD` back at the end.
- `/code-review` (high): fixed the cloud message above, the reauthentication message, the wait cursor on a disabled Save, the doubled length line, the order of the test's clean-up, and re-running zxcvbn on every render. A refusal still shows under the card, like the Security keys card, not as a `FieldError`.
- Checks: typecheck, lint, `npm test` (1137 passed before the review fixes; the password tests 15 after), `check:data-api` pass. Before a reset, `npm run test:db` had 4 failures that came from the local data (`access` 6, `previous_employer_pay` 5–6, `withholding` 9). After the db:reset in the browser test run below, `test:db` and `check:data-api` pass.
- Browser test: ticket 03's session ran `npm run test:e2e` once for both tickets at 11:13, with the user's OK. That was before this ticket's review fixes. Every ticket 04 check passed: the password is set, a weak password leaves Save off, a strong one saves, the old password is refused with the one message, the password then the key reaches the dashboard, and after a reset the password still signs in and leads to key setup. The run's one failure, "Super Admin can reset an admin's second step", is in `src/app/(app)/users/[id]/controls.tsx`, which the "Sign-in setup improvements" session changed, not this ticket.
- `npx next build` passes with the review fixes in. The build is served on port 3000.
- Browser check, by page text, on that build (1440×900):
  - Sign-in page: the password form sits below "Sign in with Google", and the introduction mentions the second step. A wrong password for the Admin test account showed the one message.
  - Your account (Super Admin test account): "Password set" with "Change password".
  - `password1234567` rated Weak, showed "This is similar to a commonly used password.", and left Save off.
  - Four random words rated Strong and turned Save on.
  - The new-password field has `autocomplete="new-password"`, and the hidden username holds the email.
  - One screenshot of the meter at Strong. Cancelled without saving.

