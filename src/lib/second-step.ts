// The second step after Google: a security key or an authenticator code (ACC-2, ADR 0011).

/** Removing the last verified second step is refused (ACC-2): it would lock the admin out, or leave
 *  Google alone as the way in. The browser checks this, so it guards against mistakes only; a
 *  removal needs a fresh tap either way (ADR 0012). */
export function removalRefusal(verifiedSecondSteps: number): string | null {
  return verifiedSecondSteps > 1
    ? null
    : "You can't remove your last second step. Add another security key first, so you can still sign in.";
}

/** Adding a security key needs a name, so the admin can tell their keys apart (ACC-2). */
export function keyNameRefusal(name: string): string | null {
  return name.trim() ? null : "Enter a name for the key, for example Blue USB-C key.";
}

/** The site a security key is tied to (ADR 0011): the business domain, not `app.`, so a key keeps
 *  working on any subdomain of it. Locally it stays `localhost`. */
export const keySite = (hostname: string) => hostname.replace(/^app\./, "");

/** Shown before the browser's prompt when adding a security key. */
export const KEY_PROMPT_HINT =
  "Next, insert your key or hold it to the reader, then enter its PIN. If Windows asks where to save it, choose Security key.";

/** Shown before the browser's prompts when an admin who has a key adds another (ADR 0012). */
export const ADD_KEY_HINT =
  "You'll use two keys. First tap a key you already have and enter its PIN. Then insert the new key and enter its PIN. If Windows asks where to save it, choose Security key.";

/** An error from Supabase Auth, from the database, or from the browser's security key prompt. */
export type KeyError = { code?: string | null; name?: string; message?: string } | null | undefined;

// The database's own refusals (start_fresh_tap, name_new_key, set_own_password) are sentences
// for the admin. Supabase Auth reports a change the database refused as an unexpected failure.
const fromDatabase = (error: KeyError) => (error?.code === "42501" || error?.code === "23514" ? error.message : undefined);
const refusedByDatabase = (error: KeyError) => error?.code === "unexpected_failure";

// The browser's own errors (cancelled, timed out, wrong key) come back as WebAuthnError with an
// ERROR_ code; Supabase Auth's come back with snake_case codes.
const fromBrowser = (error: KeyError) => error?.name?.startsWith("WebAuthn") || error?.code?.startsWith("ERROR_");
// supabase-js says so in an AuthUnknownError when the browser can't use security keys at all.
const unsupported = (error: KeyError) => Boolean(error?.message?.includes("does not support WebAuthn"));
const NO_KEYS = "This browser can't use security keys. Use an up-to-date Edge, Chrome or Firefox.";

/** What to tell the admin when adding a security key fails. */
export function addKeyMessage(error: KeyError): string {
  if (error?.code === "mfa_factor_name_conflict") return "You already have a key with that name. Choose another name.";
  if (error?.code === "ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED") return "That key is already on your account. Use a different key.";
  if (error?.code === "mfa_webauthn_enroll_not_enabled") return "Security keys are switched off for this system. Ask the Super Admin.";
  if (unsupported(error)) return NO_KEYS;
  if (fromBrowser(error)) return "The key wasn't added. Try again, and touch your key and enter its PIN when asked.";
  if (error?.code === "mfa_verification_failed" || error?.code === "mfa_verification_rejected") {
    return "That key didn't work. Try again, and tap a key that's already on your account first.";
  }
  return fromDatabase(error) ?? "Couldn't add the key. Check your connection and try again.";
}

/** A wrong or mistyped authenticator code at a fresh code (ADR 0012). */
export const CODE_REFUSAL = "That code didn't work. Codes change every 30 seconds; enter the current one.";

/** Null when `code` looks like an authenticator code; otherwise what to tell the admin. */
export function codeRefusal(code: string): string | null {
  return /^\d{6}$/.test(code) ? null : "Enter the 6-digit code from your authenticator app.";
}

/** What to tell the admin when a fresh tap fails (ADR 0012). `what` finishes "Couldn't …",
 *  for example "remove the key". */
export function freshTapMessage(error: KeyError, what: string): string {
  if (unsupported(error)) return NO_KEYS;
  if (fromBrowser(error)) return "Your key wasn't used. Try again, then touch a key that's already on your account and enter its PIN.";
  if (error?.code === "mfa_verification_failed" || error?.code === "mfa_verification_rejected") {
    return "That key didn't work. Try again with a key that's already on your account.";
  }
  if (refusedByDatabase(error)) return `Couldn't ${what}. Try again, and tap your key when asked.`;
  return fromDatabase(error) ?? `Couldn't ${what}. Check your connection and try again.`;
}

/** What to tell the admin when signing in with a security key fails. */
export function keySignInMessage(error: KeyError): string {
  if (error?.code === "mfa_webauthn_verify_not_enabled") return "Security keys are switched off for this system. Use your authenticator code, or ask the Super Admin.";
  if (unsupported(error)) return `${NO_KEYS} Or use your authenticator code.`;
  if (fromBrowser(error)) return "Your key wasn't used. Choose Use your security key to try again, then touch your key and enter its PIN.";
  if (error?.code === "mfa_verification_failed" || error?.code === "mfa_verification_rejected") {
    return "That key didn't work. Try again with a key you've added to this account.";
  }
  return "Couldn't check your key. Check your connection and try again.";
}

/** What to tell the admin when the authenticator app setup can't start. In the cloud the code is
 *  switched off once every admin has a key (ACC-2), and then Supabase refuses the setup. */
export function appSetupMessage(error: KeyError): string {
  if (error?.code === "mfa_totp_enroll_not_enabled") return "The authenticator app is switched off for this system. Set up a security key.";
  return "Couldn't start the authenticator setup. Try again.";
}

const minutes = (n: number) => `${n} ${n === 1 ? "minute" : "minutes"}`;

/** What to tell the admin while the account's authenticator code waits after wrong codes (ACC-2).
 *  A security key still works during the wait. */
export function codeWaitMessage(wait: number, hasKey: boolean): string {
  return `Too many wrong codes. Wait ${minutes(wait)}, then try again${hasKey ? ", or use your security key" : ""}.`;
}
