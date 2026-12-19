import { createBrowserClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { isLocalSupabaseUrl, requireSupabaseEnv } from "./env";

// For Client Components. Queries run as the signed-in user, so RLS applies.
export function createClient() {
  const { url, publishableKey } = requireSupabaseEnv();
  // Secure on the cloud; local Supabase serves the app over http.
  return createBrowserClient<Database>(url, publishableKey, { cookieOptions: { secure: !isLocalSupabaseUrl(url) } });
}
