import { NextResponse, type NextRequest } from "next/server";
import { createClient } from "@/lib/supabase/server";

// Google sends people back here after they sign in. Swap the one-time code
// for a session, then continue to the authenticator step.
export async function GET(request: NextRequest) {
  const code = request.nextUrl.searchParams.get("code");
  const login = new URL("/login", request.url);

  if (!code) {
    // Google or Supabase didn't finish, e.g. a network failure or an email that isn't invited.
    login.searchParams.set("error", "sign-in-failed");
    return NextResponse.redirect(login);
  }

  const supabase = await createClient();
  const { error } = await supabase.auth.exchangeCodeForSession(code);
  if (error) {
    login.searchParams.set("error", "sign-in-failed");
    return NextResponse.redirect(login);
  }

  return NextResponse.redirect(new URL("/two-factor", request.url));
}
