import { cookies } from "next/headers";
import { connection } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { isLocalSupabaseUrl, requireSupabaseEnv } from "./env";

// For Server Components, Server Actions and Route Handlers.
// Queries run as the signed-in user (from their session cookie), so RLS applies.
export async function createClient() {
  const { url, publishableKey } = requireSupabaseEnv();
  // Request time only: loading the session reads the clock (token expiry),
  // which Next.js refuses while prerendering, even after reading cookies.
  await connection();
  const cookieStore = await cookies();

  return createServerClient<Database>(url, publishableKey, {
    cookieOptions: { secure: !isLocalSupabaseUrl(url) },
    cookies: {
      getAll() {
        return cookieStore.getAll();
      },
      setAll(cookiesToSet) {
        try {
          for (const { name, value, options } of cookiesToSet) {
            cookieStore.set(name, value, options);
          }
        } catch {
          // Server Components can't set cookies; the proxy refreshes the session instead.
        }
      },
    },
  });
}
