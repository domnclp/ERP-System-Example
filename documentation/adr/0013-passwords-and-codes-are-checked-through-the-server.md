# Passwords and authenticator codes are checked through the server

Status: Accepted · 2026-12-19

Supabase Auth limits wrong passwords and wrong authenticator codes by IP address only, so a guesser with many addresses is never slowed. Its two hooks that could count tries per account (Password Verification Attempt, MFA Verification Attempt) need the Team plan, and the project is on Pro. So the app's server counts each try for the account, and two changes make a guess sent straight to Supabase Auth useless:

- **Passwords.** The server mixes every password with a secret only it holds (`PASSWORD_SECRET`, HMAC-SHA256) before Auth stores or checks it. Auth never holds the password the admin types, so a guess sent straight to Auth can't match.
- **Codes.** Auth checks a code against a challenge. A trigger makes every challenge for an authenticator app start out expired, and Auth refuses an expired challenge before it looks at the code. The server counts the try, then makes its own challenge usable. It never shows which challenge that is.

Sign-in with a password, saving a password and checking a code are Server Actions. Saving goes on to the database's `set_own_password`, which takes the mixed password and the admin's fresh tap ([0012](0012-fresh-tap-for-sign-in-setup.md)); a fresh code on Your account is checked and counted the same way as a sign-in code (`checkFreshCode`). Google sign-in and security keys still go from the browser to Auth.

## Considered Options

- **The two Team-plan hooks**: built and working on `localhost`, but the cloud can't switch them on. A limit that only protects `localhost` was rejected, and that code was dropped.
- **The Custom Access Token hook (on Pro)**: it runs only after a right password or code, inside Auth's own transaction. It can't count wrong tries, and refusing there tells a guesser the try was right. Rejected.
- **Triggers on Auth's tables that count tries**: Auth writes nothing on a wrong password or a wrong code, so there is nothing to count. Rejected.
- **Counting in Server Actions without the two changes above**: anyone can skip the app and call Auth with the public key. Rejected.
- **CAPTCHA and Auth's rate limits**: both work per visitor or per IP address, not per account. They slow a guesser and don't stop one.
- **Switching the code off in the cloud before passwords go on**: still the plan (ticket 05), but the code is in use today after Google sign-in, and `localhost` keeps it.

## Consequences

- `PASSWORD_SECRET` is one more secret (`.env.local`, Vercel). Losing or changing it ends every password; admins sign in with Google and set a new one. Nobody is locked out, since a password is optional.
- Supabase's own leaked-password check sees only the mixed password, so it can't work. `savePassword` asks Have I Been Pwned itself, sending the first 5 characters of the password's SHA-1.
- The strength check runs on the server. Every password the system saves reaches Auth as 64 characters, so Auth's minimum length is set to 64 and refuses a password sent to it directly.
- The secret-key client runs in these Server Actions before the caller is fully signed in. It only calls `password_try`, `code_try` and `sign_in_try_right`. `checkFreshCode` uses it the same way for an admin who is fully signed in.
- Password and code checks reach Auth from the server's address, so Auth's limits by IP address count all admins together for those two calls. Auth wants a challenge and its code from one address; the server makes both calls.
- A trigger and a function change rows in one of Auth's own tables (`auth.mfa_challenges`). An Auth upgrade that changes how challenges expire would need this checked again; `sign_in_tries.test.sql` and `test:e2e` cover it.
- The trigger does nothing until the server has checked its first code (the sequence `code_checks_through_server`), so it can reach the cloud before the app that checks codes on the server. On a new database, a code sent straight to Auth is still checked until then. Rolling back to an app from before this change needs the sequence set back ([PRODUCTION.md](../PRODUCTION.md#roll-back)).
