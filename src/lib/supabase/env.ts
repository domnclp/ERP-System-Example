// Public Supabase settings. Both are safe in the browser; RLS protects the data.
export function supabaseEnv() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !publishableKey) return null;
  return { url, publishableKey };
}

// The local Supabase from SETUP.md, never the cloud. Test-only tools check it.
export const isLocalSupabaseUrl = (url: string) => /^http:\/\/(127\.0\.0\.1|localhost):/.test(url);
export const usesLocalSupabase = () => isLocalSupabaseUrl(supabaseEnv()?.url ?? "");

export function requireSupabaseEnv() {
  const env = supabaseEnv();
  if (!env) {
    throw new Error(
      "Supabase isn't configured. Copy .env.example to .env.local and fill in the values (see documentation/SETUP.md).",
    );
  }
  return env;
}
