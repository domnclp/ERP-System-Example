import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { requireSupabaseEnv } from "./env";

// Bypasses RLS. Only for Super Admin actions that Supabase Auth requires it
// for (creating accounts, blocking sign-in, resetting a second step), always after the
// caller has been checked with `requireSuperAdmin()`. Three exceptions: the face
// terminal's push, saving payroll amounts after the admin's session shows
// Payroll Approve (approveCutoff, payThirteenthMonth), and counting sign-in tries
// (sign-in-actions.ts, ADR 0013). Never import from a Client Component.
export function createAdminClient() {
  const { url } = requireSupabaseEnv();
  const secretKey = process.env.SUPABASE_SECRET_KEY;
  if (!secretKey) {
    throw new Error("SUPABASE_SECRET_KEY is missing. See documentation/SETUP.md.");
  }
  return createClient<Database>(url, secretKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
