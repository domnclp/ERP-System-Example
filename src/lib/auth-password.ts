import { createHmac } from "node:crypto";

/** The password Supabase Auth stores and checks for an admin: the admin's password mixed with
 *  a secret only the server holds (PASSWORD_SECRET; ACC-2, ADR 0013). A guess sent straight to
 *  Auth is never mixed, so it can't match, and every try has to pass the server's count.
 *  Always 64 characters. scripts/auth-password.mjs does the same for the test accounts. */
export function authPassword(password: string, secret: string): string {
  return createHmac("sha256", secret).update(password).digest("hex");
}

/** PASSWORD_SECRET from the environment. Never falls back to a default: a known secret would
 *  let guesses skip the count. */
export function passwordSecret(): string {
  const secret = process.env.PASSWORD_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("PASSWORD_SECRET is missing or shorter than 32 characters. See documentation/SETUP.md.");
  }
  return secret;
}
