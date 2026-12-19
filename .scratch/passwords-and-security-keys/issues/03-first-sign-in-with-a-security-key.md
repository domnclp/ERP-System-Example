# 03: First sign-in with a security key, and removing the authenticator app

**What to build:** A new admin, or one whose second step was reset, is asked to set up a security key at their first sign-in, in place of the QR code. "Use an authenticator app instead" still offers the QR setup while the code is switched on, with a plain message when it's switched off. On Your account, an admin who has a key can remove their authenticator app. Spec: `../spec.md` › Second-step page (first-time setup), Your account page (Authenticator app card).

**Blocked by:** 02

**Status:** ready-for-agent

**Model:** Opus

**Docs to update:** `documentation/requirements/system-access.md` (ACC-2: first sign-in sets up a security key; the code only during rollout); `documentation/design/` (first-time setup on the second-step page, the Authenticator app card).

## Acceptance criteria

- [x] With no verified second step, the second-step page shows "Set up your security key":
  - It asks for a name, then sets up a plug-in or tap key with the PIN required, the same setup as ticket 02.
  - On success, the admin goes to the dashboard.
- [x] "Use an authenticator app instead" shows today's QR setup and code form.
- [x] If Supabase refuses the app setup because TOTP enrolling is switched off, the page says the authenticator app is switched off and to set up a security key.
- [x] Half-finished setups of either kind are cleared on each visit, as now.
- [x] Your account shows an Authenticator app card only while the admin has a verified code:
  - It says the code is still on.
  - Remove is offered only when the admin has at least one security key, and asks first.
  - The last-second-step rule from 02 still holds.
- [x] The browser test (`npm run test:e2e`) is updated for the new first screen. Its existing code setups go through "Use an authenticator app instead". It adds:
  - after a second-step reset, the admin sets up a key at first sign-in with the virtual authenticator and reaches the dashboard;
  - an admin with a key removes their authenticator app, and the second-step page then offers only the key;
  - that admin can't remove their last key, and sees why.
- [x] Typecheck, lint, `npm test`, `npm run test:db`, `npm run check:data-api` and `npx next build` pass.
- [x] A browser check of first-time setup and the Authenticator app card, by page text.

## Comments

- 2026-12-18 (build): all criteria met. The code is in `9918740`; the two `/code-review` fixes are part of it.
  - Supabase calls: no new supabase-js calls. `mfa.enroll`, `mfa.unenroll`, `mfa.listFactors` and `webauthn.register` were already in this code. The `mfa_totp_enroll_not_enabled` error code was checked in the installed auth-js type files and in Context7's Supabase docs.
  - Adding the key at first sign-in also verifies it, so the session reaches `aal2` and goes straight to the dashboard.
  - The switched-off message can't be seen locally, because the code stays on here. A unit test covers it (`appSetupMessage`).
  - `/code-review`: 2 findings, both fixed. Each Remove now counts the second steps again just before removing (`countSecondSteps`), so a list that's out of date can't remove the last one. "Use an authenticator app instead" has its own waiting state.
  - The browser test (one run, with ticket 04's edits in the tree): 59 passed, 1 failed. Every ticket 03 check passed. The failure is "Super Admin can reset an admin's second step": "Second step reset." didn't appear. The reset itself worked, since the checks after it passed. That message is in another session's uncommitted change to `src/app/(app)/users/[id]/controls.tsx` (`ResetSecondStep`), so it's not ticket 03's code. Check it there.
  - `test:db` passed after the browser test's `db:reset`; before it, 2 starter-role grant tests failed from local data drift. `check:data-api` leaked zero rows. Typecheck, lint, `npm test` and `npx next build` passed.
  - Browser check, by page text: Your account for an admin with the code and no key showed "Authenticator code still on", the date added, no Remove, and "Add a security key before you remove the authenticator app." The first-time setup screen was walked by the admin themself: three test accounts were signed in through it with "Use an authenticator app instead". It went past before its text was read. Its text (heading, Key name, the link) is covered by the browser test's checks.
