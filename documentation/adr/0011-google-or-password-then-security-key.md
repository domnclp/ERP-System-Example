# Admins sign in with Google or a password, then a security key

Status: Accepted · 2026-12-18 · replaces [0005](0005-google-sign-in-plus-authenticator-code.md)

Every admin signs in with their Google account or their own password, then taps a security key (a YubiKey) and types its PIN. The key answers only our own site, so a fake sign-in page can't use it. A fake page can capture the 6-digit authenticator code, and that was the weak point of ADR 0005. The password is optional. It lets an admin in when Google can't, and it is never enough on its own. Once every admin has a security key, the authenticator code is switched off.

## Considered Options

- **Keep Google plus the authenticator code (ADR 0005)**: no keys to buy, but a fake sign-in page can capture the code and replay it. Rejected.
- **Passkey sign-in as the first step**: Supabase counts it as only half a sign-in (`aal1`), so the database still needs a second step after it. It adds nothing a key in the second step doesn't. Rejected.
- **Google and a password and a key and the code on every sign-in**: Supabase signs in with Google or a password, not both, so this needs custom code. It also removes the way in when Google is down. The code adds nothing next to a key. Rejected.
- **Password reset by email**: needs an email sender (Resend was the pick), DNS records and a reset page. Not now: an admin who forgets their password signs in with Google and sets a new one.

## Consequences

- Every admin still needs a Google account, for the first sign-in and for a forgotten password. ADR 0004 doesn't change.
- Each admin needs a security key, and each Super Admin needs two. Keys are tied to `example.com`, so the system moves to that domain first. Moving off that domain later means every admin adds their keys again.
- A password is at least 15 characters and must rate strong on the strength meter. Leaked passwords are refused. The server checks both ([ADR 0013](0013-passwords-and-codes-are-checked-through-the-server.md)).
- The browser asks for the key's PIN, but Supabase doesn't check the PIN on its server.
- A lost key means the spare key (Super Admins) or a second-step reset by the Super Admin. The reset clears keys, the code and the password, and ends the admin's open sign-ins (changed 2026-12-19). Until the new second step is set up, one sign-in step is enough to add a key, and a fake sign-in page can capture a password, so only Google may be that step. The cost: an admin who has lost their key can't get back in while Google is down. Recovery codes wait until Supabase makes them available.
- RLS and `has_permission` don't change: a key gives a full sign-in (`aal2`), as the code does.
