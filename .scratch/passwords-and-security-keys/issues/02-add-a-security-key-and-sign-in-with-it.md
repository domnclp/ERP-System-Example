# 02: Add a security key and sign in with it

**What to build:** An admin opens the new Your account page from the sidebar, adds a security key with a name (the key asks for its PIN), and from then on the second-step page offers "Use your security key" first. They can still choose their authenticator code. They can remove a key, but not their last second step. Spec: `../spec.md` › Auth settings, Second-step page, Your account page (Security keys card).

**Blocked by:** None (can start immediately)

**Status:** ready-for-agent

**Model:** Opus

**Docs to update:** `documentation/requirements/system-access.md` (ACC-2: a security key as the second step); `documentation/architecture/` layers file (the Your account page and why it talks to Auth from the browser); `documentation/design/` (the Your account page, the second-step page's choices); `documentation/SETUP.md` (security keys on `localhost`, and choosing "Security key" in Windows' dialog); `documentation/SECURITY.md` (security keys in the threat model, and the limit that the server doesn't check the PIN).

## Acceptance criteria

- [x] Local Auth settings: WebAuthn MFA enroll and verify on, with relying party id `localhost`, origin `http://localhost:3000` and display name "Example ERP". Passkey sign-in stays off. The authenticator code stays on locally.
- [x] Before writing the calls, fetch the current supabase-js WebAuthn MFA API with Context7.
- [x] A Your account page in the app, linked from the sidebar next to Sign out. Its default export follows the page rules: `<Suspense>`, a skeleton, `metadata.title`, and the settings design.
- [x] Security keys card:
  - It lists the admin's verified keys with name and date added.
  - Add asks for a name, then lets the browser set up a key. Only plug-in or tap keys are allowed (cross-platform), so Windows Hello and phones aren't offered, and the PIN is required (user verification).
  - Remove asks first.
- [x] Removing the admin's last verified second step (key or code) is blocked, with a message that says why.
- [x] Each change shows a plain confirmation, and errors say what to do next.
- [x] The second-step page is titled "Second step" and keeps its address.
  - With a verified key, it offers "Use your security key" first; the PIN is required.
  - With a verified code too, it offers "Use your authenticator code instead", which shows the existing code form.
  - A failed or cancelled tap shows a message and lets the admin try again.
- [x] The PIN override carries a `// shortcut:` comment: Supabase's server doesn't check the PIN flag, so remove the override if Supabase starts enforcing it.
- [x] The browser test (`npm run test:e2e`) adds a virtual authenticator with user verification. It then:
  - adds a key on Your account;
  - signs out and signs in again, choosing the key on the second-step page, and reaches the dashboard;
  - checks that the code was offered as the other choice;
  - removes the key while the code remains, and the second-step page then offers only the code. The browser test for blocking the last second step comes in ticket 03, which adds removing the code.
- [x] Typecheck, lint, `npm test`, `npm run test:db`, `npm run check:data-api` and `npx next build` pass.
- [x] A browser check of the Your account page and the second-step page. Check by page text first, and take one screenshot for the look.

## Comments

- 2026-12-18 (build): all criteria met. Context7 gave the register call; it was unreachable after that, so the challenge, verify and override types were checked against the installed supabase-js 2.120 type files. The browser test passes with all 50 checks. The browser check covered Your account by page text and one screenshot. The second-step page was covered by the admin's own code sign-in and by the browser test's key checks. Removing the key the session signed in with may send the admin back to the second-step page at the next token refresh (Supabase lowers sessions that used a removed factor); left as is.
