# Admins sign in with Google, then an authenticator code

Status: Replaced by [0011](0011-google-or-password-then-security-key.md) · 2026-12-18 (accepted 2026-10-23)

Every admin signs in with their Google account (Google asks for their Google password, and Google's own 2-step verification if they have it on), and then the system asks for a 6-digit code from an authenticator app such as Google Authenticator. The system stores no passwords of its own, so there are none to leak, reset, or enforce rules on. The authenticator code still protects payroll if someone gets into an admin's Gmail.

## Considered Options

- **Email and password stored by the system, plus the code**: works without Google, but adds passwords to protect and reset flows to build. Rejected.
- **Google only, relying on Google's 2-step verification**: simpler for admins, but the system can't check that each admin turned it on. Rejected.

## Consequences

- Every admin needs a Google account (Gmail or Google Workspace).
- The Super Admin creates the account by email first; the person's Google sign-in is then linked to it. Anyone whose Google email isn't on the list is refused.
- A Google Cloud OAuth client must exist for local development and for the cloud project.
