// The password Supabase Auth stores for an account: the typed password mixed with
// PASSWORD_SECRET (ACC-2, ADR 0013). The same as authPassword in src/lib/auth-password.ts,
// for the scripts that set or type a test account's password without the app.

import { createHmac } from "node:crypto";

export function authPassword(password) {
  const secret = process.env.PASSWORD_SECRET ?? "";
  if (secret.length < 32) throw new Error("PASSWORD_SECRET is missing from .env.local. Run npm run db:reset.");
  return createHmac("sha256", secret).update(password).digest("hex");
}
