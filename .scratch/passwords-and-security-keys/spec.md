# Spec: Passwords and security keys

**Status:** ready-for-agent

**From:** `.scratch/security-week/issues/11-passwords-and-passkeys.md` (grilled 2026-12-18) and [ADR 0011](../../documentation/adr/0011-google-or-password-then-security-key.md), which replaces ADR 0005.

**Tickets:** `issues/01` to `issues/05`. 01 and 02 can start now; 03 waits on 02; 04 on 01 and 02; 05 (yours: cloud and a real key) on 03, 04 and the domain move.

**Blocked by:** None. Security keys are tied to `example.com`, and the system has served at `app.example.com` since 2026-12-19.

**Docs to update:** `documentation/requirements/system-access.md` (ACC-2, ACC-9); `documentation/ARCHITECTURE.md` topic files (the new database function, the account page); `documentation/DESIGN.md` topic files (the account page, the second-step page); `documentation/SETUP.md` (security keys on `localhost`); `documentation/GO-LIVE.md` (cloud auth settings, switching the code off); `documentation/SECURITY.md` (threat model, the PIN limit). The glossary terms are already in `documentation/context/access.md`.

## Problem Statement

Every admin signs in with Google, then types a 6-digit authenticator code. A fake sign-in page can capture that code and replay it on the real site, and then it can read payroll. If Google sign-in breaks, whether from a Google outage or a problem with the admin's Google account, no admin can get in at all.

## Solution

An admin signs in with Google or with their own password, then taps their security key (a YubiKey) and types its PIN. The key answers only our own site, so a fake page gets nothing it can use. The password is optional. It gives a second way in when Google can't be used, and it never works without the key.

Admins add their security keys and password on a new **Your account** page. The Super Admin sees each admin's sign-in setup on the Admins page, and once every admin has a key (two for each Super Admin), switches the authenticator code off for the whole system. A lost key is handled by the spare key (Super Admins) or the second-step reset (everyone else).

## User Stories

### Signing in

1. As an admin, I want to sign in with my Google account as I do today, so that nothing changes for me if I never set a password.
2. As an admin, I want to sign in with my email and password, so that I can still get in when Google sign-in isn't working.
3. As an admin, I want a wrong email or password to show one plain message that doesn't say which part was wrong, so that nobody can use the form to find out which emails have accounts.
4. As an admin who forgot my password, I want the sign-in page to tell me to sign in with Google and set a new one on my account page, so that I know how to get back in without asking anyone.
5. As an archived admin, I want password sign-in refused with the same message Google sign-in gives, so that archiving still blocks every way in.
6. As an admin, after Google or my password, I want to be asked to tap my security key, so that a stolen password or Google account alone gets nobody in.
7. As an admin, I want my security key to ask for its PIN when I tap it, so that someone who finds my key can't use it without the PIN.
8. As an admin who still has the authenticator app, I want to choose the code instead of the key during the rollout, so that I can sign in on a day I left my key at home.
9. As an admin, I want a clear message when my key tap fails or I cancel it, with a way to try again, so that I'm not stuck on the page.
10. As an admin, I want "Use a different account" on the second-step page as today, so that I can start over.
11. As an admin, I want any page I open before finishing the second step to send me back to it, so that a half-finished sign-in never shows data.

### First sign-in

12. As a new admin, on my first sign-in, I want to be asked to set up my security key, so that I start with the strongest second step.
13. As a new admin, I want to name my key while I set it up (for example "Blue USB-C key"), so that I can tell my keys apart later.
14. As a new admin, I want an "Use an authenticator app instead" choice while the code is still switched on, so that I can still sign in if I don't have my key yet.
15. As a new admin, I want a plain message if the authenticator app has been switched off for the system, telling me to set up a security key, so that I'm not left at a dead end.
16. As an admin, I want only security keys offered when I set one up (not Windows Hello or my phone), so that I set up the kind of key the company gave me.

### Your account page

17. As an admin, I want a Your account page I can open from the sidebar, so that I can manage my own sign-in in one place.
18. As an admin, I want to see each of my security keys with its name and the date I added it, so that I know which keys can sign in as me.
19. As an admin, I want to add another security key, so that I have a spare if I lose one.
20. As an admin, I want to remove a security key I lost or no longer use, so that it can't be used to sign in as me.
21. As an admin, I want to be stopped from removing my last second step, with a message saying why, so that I can't lock myself out or leave my account open to anyone with my Google sign-in.
22. As an admin who has a security key, I want to remove my authenticator app, so that a fake page can no longer ask me for a code that works.
23. As an admin, I want to see whether my authenticator app is still on, so that I know whether I've finished moving to a security key.
24. As an admin, I want to set a password, so that I have a way in when Google can't be used.
25. As an admin, I want to change my password, so that I can replace one I think someone saw.
26. As an admin, I want a strength meter that rates my password weak, fair, good or strong as I type, so that I can see how hard it is to guess before I save it.
27. As an admin, I want Save to work only for a password of at least 15 characters that rates strong, with the reason shown when it doesn't, so that I can't save an easy one by mistake.
28. As an admin, I want a hint that three or four random words make a strong password, so that I can make one I remember.
29. As an admin, I want to show and hide the password I'm typing, so that I can check it before saving.
30. As an admin, I want my password manager to offer to save the new password with my email, so that I don't have to remember it.
31. As an admin, I want a password found in known leaks refused once the system is on Supabase Pro, with a message saying so, so that I don't reuse one attackers already have.
32. As an admin, I want each change on this page to confirm what happened in plain words, so that I know it worked.

### Admins page (Super Admin)

33. As the Super Admin, I want one line under each admin showing whether a password is set, how many security keys they have, and whether their authenticator code is still on, so that I can see who's ready before I switch the code off.
34. As the Super Admin, I want each admin's status in the second-step words ("Needs second-step setup" in place of "Needs authenticator setup"), so that the page matches the glossary.
35. As the Super Admin, I want the button to say "Reset second step", and the result to say it cleared their security keys and authenticator code but kept their password, so that I know exactly what the reset does.
36. As the Super Admin, I want the second-step reset still recorded in the audit log, so that every reset has a record.
37. As the Super Admin, I want the Admins page to keep loading fast with 10 to 20 admins, so that the new line doesn't slow it down.
38. As an admin who isn't the Super Admin, I want the sign-in setup of other admins hidden from me, so that I can't see who has weak sign-in.

### After a lost key

39. As an admin who lost my only key, I want the Super Admin to reset my second step, and then to set up a new key at my next sign-in, so that I can get back in.
40. As a Super Admin who lost one key, I want to sign in with my spare and remove the lost one, so that I don't need anyone's help.
41. As an admin whose second step was reset, I want my password to keep working, so that I don't have to set it again.

### Rollout (Super Admin)

42. As the Super Admin, I want written steps in the go-live guide for turning on security keys and passwords in the cloud, and later for switching the code off, so that I change the right settings in the right order.
43. As the Super Admin, I want the code switch-off to be a single Auth setting I change once every admin is ready, so that there's no code release on that day.

## Implementation Decisions

### Auth settings

- Security keys are Supabase's WebAuthn MFA factor: enrolling and verifying are switched on. Supabase's passkey sign-in (`[auth.passkey]`) stays off. It gives only `aal1`, so it adds nothing here.
- The relying party is tied to the domain:
  - Locally: id `localhost`, origin `http://localhost:3000`.
  - In the cloud: id `example.com`, origin `https://app.example.com`.
  - The display name is "Example ERP", matching the name the authenticator app shows today.
- Password rules: at least 15 characters, no character-class rules.
  - Locally, `minimum_password_length` changes from 6 to 15. The local test accounts' `DEV_LOGIN_PASSWORD` must be 15 or more characters; say so in `SETUP.md` and `.env.example`.
- In the cloud, the email provider is switched on for password sign-in, with sign-ups still off and email confirmations off. No email sender: there's no email reset.
  - Set these in the dashboard and confirm with `npx supabase config diff`. Never a plain `config push`; the local `config.toml` holds local-only values.
- Leaked-password protection is switched on in the cloud dashboard once the project is on Pro (ticket 00).
- Locally, the authenticator code stays on for good. The test scripts and the local test accounts depend on it.
- In the cloud, the code is switched off (TOTP enroll and verify off) as a later manual step. `GO-LIVE.md` gets that step, done once the Admins page shows every admin with a key, each Super Admin with two, and no "code still on".

### Sign-in page

- An email and password form is added below "Sign in with Google". It uses Supabase's password sign-in, then goes to the second-step page with a full page load, as the local test sign-in does now.
- One message covers a wrong email, a wrong password and an account with no password. It tells the admin to sign in with Google and set a password on their account page.
- A blocked (archived) account gets the existing no-access message.
- The introduction line changes from "You'll enter a code from your authenticator app next" to the second step.
- The local test sign-in stays as it is: local only, test accounts only.

### Second-step page

- The address stays `/two-factor`. The firewall's rate limit (ACC-14) names it, and the page guard in the proxy routes every `aal1` session to it. The page title becomes "Second step".
- When the admin has a verified security key, the page offers "Use your security key" first. Tapping it runs Supabase's WebAuthn MFA challenge and verify.
  - The browser is asked to require user verification, so the key asks for its PIN.
  - Supabase's server doesn't check the PIN flag. Mark this with a `// shortcut:` comment that names the limit and says to remove the override if Supabase starts enforcing it. `SECURITY.md` notes the limit.
- When the admin also has a verified authenticator code, a "Use your authenticator code instead" choice shows the existing code form.
- When the admin has no verified second step, the page is first-time setup:
  - It sets up a security key first, asking for a name, and requires a key that plugs in or taps (cross-platform), so Windows Hello and phones aren't offered.
  - "Use an authenticator app instead" shows today's QR setup.
  - If Supabase refuses that because TOTP enrolling is off, the page says the authenticator app is switched off and to set up a security key.
- Half-finished setups (unverified factors) are cleared on each visit, as now, for both kinds.
- A successful second step goes to the dashboard with a full page load, as now.

### Your account page

- A new page in the app, "Your account", for the signed-in admin only. It's reached from the sidebar next to Sign out, and it follows the existing settings page design (`design/settings.md`).
- All its changes go straight to Supabase Auth from the browser with the admin's own session. Supabase itself requires `aal2` to add or remove a factor or change a password once a factor is verified. So no Server Action and no secret-key client are needed, and RLS doesn't change.
- **Security keys card:**
  - Lists the admin's verified WebAuthn factors with name and date added.
  - Add runs the same setup as first sign-in (name, cross-platform key, PIN).
  - Remove asks for confirmation first.
  - Removing the last verified second step (key or code) is blocked in the page with a message. A session thief could skip that check, but the same thief could already add their own key, so this check guards against mistakes only.
- **Authenticator app card:** shown only while the admin has a verified TOTP factor. It says the code is still on, with Remove allowed when at least one security key exists.
- **Password card:**
  - "Set a password" or "Change password", depending on whether one is set. The page reads whether one is set from the same database function as the Admins page (below), limited to the caller's own account.
  - One new-password field with show and hide, `autocomplete="new-password"`, and the email in a hidden username field for password managers.
  - The strength meter is described below.
  - Errors from Supabase (too short, leaked) are translated into plain messages.
- Every change shows a plain confirmation and refreshes the page's data.

### Password strength rule

- A pure helper in `src/lib` takes a password, plus the admin's name and email as extra words to penalize, and returns:
  - a rating: weak, fair, good or strong;
  - whether it can be saved: 15 or more characters, and strong;
  - a short plain reason when it can't.
- It uses zxcvbn-ts, a new dependency. Its English dictionaries load only on the Your account page, so other pages don't pay for them.
- The strong rating is only checked in the browser. Supabase enforces the 15 characters on its server. An admin who skips the browser check can weaken only their own password; note it with a `// shortcut:` comment.
- Look up zxcvbn-ts's current API with Context7 before writing it.

### Database: sign-in setup function

- A new migration adds one read-only, security-definer function, `sign_in_setup()`. For each account it returns:
  - whether a password is set (`auth.users.encrypted_password` is not empty);
  - the number of verified WebAuthn factors;
  - whether a verified TOTP factor exists;
  - the last sign-in time;
  - whether sign-in is blocked.
- It returns rows only when the caller is the Super Admin. For any other caller it returns only their own row, which the Your account page uses. Unsigned callers get nothing, and execute is revoked from `anon`.
- The Admins page replaces its per-account calls to Auth's admin API (two calls per admin) with this one call. Auth's API can't say whether a password is set, which is why this reads the Auth tables.
- The status labels and the new setup line come from a pure helper in `src/lib`, which replaces the current label function. Example line: "Password set · 2 security keys · Authenticator code still on".
- Run `npm run db:types` after the migration.

### Second-step reset

- Behavior is unchanged: it deletes every factor and records `two_factor_reset` in the audit log.
- Copy changes everywhere it shows to "second step": the button, the confirmation, the results, the audit log's words for the entry, and the last-resort reset script's output. The internal action names can stay.
- The archived-account restore already clears every factor and needs no change.

## Testing Decisions

A good test checks what an admin or the Super Admin can see and do, through the highest seam that can reach it. It doesn't check which Supabase calls were made or how a component holds its state.

- **Browser test (`npm run test:e2e`, the existing access check in Edge):** the main test. It adds a virtual authenticator through the browser's WebAuthn test domain (user verification on). Then:
  - It signs in a test account, adds a security key on Your account, and sets a strong password. A weak one is shown first and Save stays off.
  - It signs out, signs in with the password, taps the virtual key, and reaches the dashboard.
  - It checks that the second-step page offered the key first and the code as the other choice.
  - It removes the authenticator app.
  - It checks that the last key can't be removed.
  - After the Super Admin's second-step reset, signing in with the password leads to first-time setup, and the password still works.
  - Prior art: the existing sign-in, code and reset checks in the same script.
- **Database test (pgTAP):** `sign_in_setup()` with seeded Auth rows.
  - The Super Admin gets every account's password, key and code status, correctly counted (unverified factors not counted).
  - An admin who isn't the Super Admin gets only their own row.
  - `aal1` and anonymous callers get nothing.
  - Prior art: the access tests under `supabase/tests/database/` that use `act_as`.
- **Unit tests (Vitest), beside each new `src/lib` helper:**
  - The password rule: 14 characters is refused, 15 that rate strong is accepted, a long repeated or common phrase is refused, a password built from the admin's own name or email is refused.
  - The setup line and status labels for each combination: no password, one or two keys, code on or off, blocked, never signed in.
  - Prior art: `src/lib/*.test.ts`.
- **Unchanged checks that must still pass:** `npm run check:data-api` already signs in with a password and no second step and expects no rows; that covers "a password alone reads nothing". `npm run test:db` as a whole.
- **Manual check before the cloud switch:** a real YubiKey (USB-A and USB-C) on `localhost`, and later on `app.example.com`: add, sign in with PIN, remove. A virtual authenticator doesn't prove the real key's PIN prompt.

## Out of Scope

- **Recovery codes.** Supabase marks them experimental and not yet available to projects: supabase-js hides them behind a flag, and the CLI config has no setting for them. A lost key is covered by the spare key (Super Admins) and the second-step reset. Follow-up: `.scratch/security-week/issues/14-recovery-codes.md`.
- Password reset by email, and any email sender. A forgotten password is replaced after signing in with Google.
- Passkey sign-in as the first step.
- Removing a password once set. Changing it is enough for now.
- Audit log entries for an admin's own key, code or password changes. They happen in Supabase Auth from the browser, so a client-sent entry could be skipped by the very person it's meant to catch. Supabase Auth keeps its own log of factor and sign-in events.
- Requiring a key PIN on the server. Supabase has no setting for it.
- A Help page about signing in. None exists today; the screens explain each step.
- The domain move (done 2026-12-19).

## Further Notes

- Local Auth is v2.199.0 and the Supabase CLI is 3.6.0; supabase-js is 2.120.0. WebAuthn MFA, its challenge overrides and the `aal2` requirement for factor and password changes are all in these versions. Use Context7 for the exact supabase-js WebAuthn MFA calls before writing them.
- `max_enrolled_factors` is 10, enough for a code plus several keys.
- Keys made on `localhost` don't work in the cloud and the reverse. Each admin adds their keys again in the cloud.
- On Windows the browser's own dialog appears for the key, then the key's PIN prompt. `SETUP.md` should say to choose "Security key" if Windows offers other options.
