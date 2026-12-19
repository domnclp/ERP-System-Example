# A change to your sign-in setup needs a fresh tap

Status: Accepted · 2026-12-19 · builds on [0011](0011-google-or-password-then-security-key.md)

An admin who has a security key must tap one of their keys again before they add a key, remove a key or the authenticator app, or set a password. The database enforces it with triggers on Supabase Auth's own tables, and the database saves the password itself.

A stolen sign-in is the reason. A copied session cookie is a full sign-in (`aal2`) to Supabase Auth, and Auth asks for no new proof before these changes. The browser calls Auth directly with a public key, so a check in our pages or Server Actions stops nobody. With one stolen cookie, a thief could add their own key and stay in for good. The audit log (REC-4) only shows it afterwards.

## How it works

1. The browser asks Auth for a key challenge, as at sign-in.
2. Before Auth checks the key's answer, the browser calls `start_fresh_tap` to tie that challenge to one change, with a random secret that stays in the page's memory.
3. Auth checks the key and writes the answered challenge on the key's row. A trigger sees that and marks the fresh tap as tapped.
4. For a new key, `name_new_key` names the one key the tap is for. It needs the secret.
5. Guard triggers on `auth.mfa_factors` and `auth.users` refuse the change unless a tapped, unused fresh tap, at most five minutes old, names it. `set_own_password` saves a password and needs the secret.

An admin who still has only the authenticator code enters a fresh code instead. The steps are the same with one of Auth's code challenges: Auth marks it verified once the code checks out, and a trigger on `auth.mfa_challenges` sees that. Once the admin has a key, a code no longer counts. The server makes that challenge and counts the try (`checkFreshCode`, [0013](0013-passwords-and-codes-are-checked-through-the-server.md)); the page keeps the secret and gets the challenge's id back once the code is right.

A sign-in tap is tied to nothing, so it opens nothing. The thief and the admin share one session, so the rules can't depend on which session asks. They depend on what only the admin has: the key, and the secret in the page that made the tap.

## Considered Options

- **Supabase's verification hooks**: the MFA and password hooks are on the Team plan and above. We are on Pro. Rejected.
- **Allow a change for a few minutes after any key tap**: Auth doesn't say which tap was for a change, so every sign-in would open the window, and a thief holding the same session could use it. Rejected.
- **Trust the challenge's id as the proof**: Auth shows an answered challenge's id to the whole session, in the user's factor list. A thief could read it and use the admin's tap first. The secret closes this.
- **Keep saving the password through Auth, with a fresh tap named "password"**: Auth can't carry the secret, so a thief who asks at the right moment could save their own password on the admin's tap. Rejected for `set_own_password`.
- **Keep the sign-in cookie away from page scripts (`HttpOnly`)**: the browser client reads the cookie to talk to Auth, and security keys work only from the browser. It would mean moving every Auth call behind our own server. Not now.

## Consequences

- Adding a key takes two taps in a fixed order: a key the admin already has, then the new key. Auth clears half-added keys whenever a key is tapped, so the new key can only be started after the tap.
- The database writes `auth.users.encrypted_password` itself, as bcrypt at cost 10, which is how Auth hashes it. Supabase's leaked-password check never sees a password saved this way. The server checks for leaks and strength before it hands the password over (`savePassword`, [0013](0013-passwords-and-codes-are-checked-through-the-server.md)); the database enforces neither. What the database saves is the password already mixed with the server's secret.
- The database can't tell Auth acting for an admin from Auth acting for the secret key. The secret key's work on an account with a key goes through only when the account has no open sign-in. A second-step reset and a restore end every sign-in first (`clear_password_and_sessions`); keep that order. A password is the exception: Auth never saves one for an account that has a key, open sign-in or not. The Supabase dashboard's own "remove factor" and "reset password" are refused for a signed-in admin with a key.
- An account with a second step can't add an authenticator code.
- A fresh code is weaker than a fresh tap: a fake sign-in page can capture a code ([0011](0011-google-or-password-then-security-key.md)), and Auth accepts the same code again until it expires. It stops a thief who has only the cookie. It ends when the code is switched off (ACC-2).
- The secret key can't remove a code from an account with an open sign-in either. The test scripts sign the account out first.
- This stops a thief who has the cookie. It doesn't stop a script running inside the admin's own page while they tap: that script can change what the tap is for. The Content-Security-Policy is the defence there.
- The rules read how Auth 2.199 stores a tap (`mfa_factors.last_webauthn_challenge_data`). If a later Auth stores it differently, changes are refused and sign-in still works. Check adding a key after a Supabase Auth upgrade.
- Moving back means dropping the four guard triggers and the two that record a tap or a code and saving the password through Auth again.
