import { NextResponse, type NextRequest } from "next/server";
import { createServerClient } from "@supabase/ssr";
import type { Database } from "./database.types";
import { isLocalSupabaseUrl as isLocal, supabaseEnv } from "./env";

const SIGNED_OUT_PATHS = ["/login", "/auth/callback"];


// Remembered briefly so a page with many requests checks once, not per request.
let reachableCache: { ok: boolean; at: number } | null = null;
let lastWarnedAt = 0;

async function localSupabaseReachable(url: string, apikey: string) {
  const now = Date.now();
  if (reachableCache && now - reachableCache.at < 5_000) return reachableCache.ok;

  let ok = false;
  try {
    const res = await fetch(`${url}/auth/v1/health`, {
      headers: { apikey },
      signal: AbortSignal.timeout(1_500),
      cache: "no-store",
    });
    ok = res.ok;
  } catch {
    ok = false;
  }
  reachableCache = { ok, at: now };

  // One short line, at most every 30 seconds, instead of a stack trace per request.
  if (!ok && now - lastWarnedAt > 30_000) {
    lastWarnedAt = now;
    console.warn(
      `[supabase] Local Supabase isn't reachable at ${url}. Open Docker Desktop, then run: npx supabase start`,
    );
  }
  return ok;
}
const TWO_FACTOR_PATH = "/two-factor";
const HOME_PATH = "/dashboard";

// Refreshes the Supabase session on every request and routes people by how
// far they are through sign-in:
//   signed out              -> /login
//   Google done, no code yet -> /two-factor
//   fully signed in         -> the app
// This is a convenience gate; RLS is the real protection.
export async function updateSession(request: NextRequest) {
  const env = supabaseEnv();
  // Before Supabase is configured, let the draft screens load.
  if (!env) return NextResponse.next({ request });

  // Local development: when Docker or local Supabase is stopped, send people
  // to the sign-in page with a clear message instead of failing every request.
  if (isLocal(env.url) && !(await localSupabaseReachable(env.url, env.publishableKey))) {
    const onOfflineNotice =
      request.nextUrl.pathname === "/login" && request.nextUrl.searchParams.get("error") === "offline";
    if (onOfflineNotice) return NextResponse.next({ request });
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.search = "?error=offline";
    return NextResponse.redirect(url);
  }

  let response = NextResponse.next({ request });

  const supabase = createServerClient<Database>(env.url, env.publishableKey, {
    cookieOptions: { secure: !isLocal(env.url) },
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) {
          request.cookies.set(name, value);
        }
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) {
          response.cookies.set(name, value, options);
        }
        for (const [key, value] of Object.entries(headers ?? {})) {
          response.headers.set(key, value);
        }
      },
    },
  });

  const { data } = await supabase.auth.getClaims();
  const aal = data?.claims?.aal as string | undefined;
  const path = request.nextUrl.pathname;
  const on = (prefix: string) => path === prefix || path.startsWith(`${prefix}/`);

  const redirectTo = (pathname: string) => {
    const url = request.nextUrl.clone();
    url.pathname = pathname;
    url.search = "";
    const redirect = NextResponse.redirect(url);
    // Keep any refreshed session cookies.
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  };

  if (!data?.claims) {
    return SIGNED_OUT_PATHS.some(on) ? response : redirectTo("/login");
  }

  // The app sends a session with no usable admin account here (archived, or a
  // user the local db:reset recreated). Sign it out, or the rules below send it
  // straight back to the app and the two redirect each other forever.
  // Only when the account really is unusable: otherwise any link to this address
  // would sign a working admin out.
  if (on("/login") && request.nextUrl.searchParams.get("error") === "no-access") {
    const { data: account } = await supabase.rpc("my_account").maybeSingle();
    if (!account || account.archived) {
      await supabase.auth.signOut();
      return response;
    }
  }

  if (aal !== "aal2") {
    return on(TWO_FACTOR_PATH) || on("/auth/callback") ? response : redirectTo(TWO_FACTOR_PATH);
  }

  if (on("/login") || on(TWO_FACTOR_PATH) || path === "/") {
    return redirectTo(HOME_PATH);
  }

  return response;
}
