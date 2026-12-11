import "server-only";
import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
import { requireSupabaseEnv } from "./env";

// Bypasses RLS. Only for Super Admin actions that Supabase Auth requires it
// for (creating accounts, blocking sign-in, resetting 2FA), always after the
// caller has been checked with `requireSuperAdmin()`. Never import from a
// Client Component.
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
