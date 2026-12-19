// The second-step reset from the command line, for when nobody can sign in to
// do it from the app: the only Super Admin lost their security keys or phone
// (ACC-9). It clears their security keys, authenticator code and password and
// ends their open sign-ins, as the app's reset does. They sign in with Google and
// set up a new second step. Everyone else is reset from Admins > account.
//
//   node --env-file=.env.cloud scripts/reset-authenticator.mjs you@gmail.com
//   node --env-file=.env.local scripts/reset-authenticator.mjs you@gmail.com   (local)

import { createClient } from "@supabase/supabase-js";

const email = (process.argv[2] ?? "").trim().toLowerCase();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";

if (!email) {
  console.error("Usage: node --env-file=.env.cloud scripts/reset-authenticator.mjs you@gmail.com");
  process.exit(1);
}
if (!url || !secretKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set (use --env-file).");
  process.exit(1);
}

const admin = createClient(url, secretKey, { auth: { persistSession: false } });

const { data: account, error: accountError } = await admin
  .from("admin_accounts")
  .select("user_id")
  .eq("email", email)
  .maybeSingle();
if (accountError || !account) {
  console.error(`No account for ${email} at ${url}.`);
  process.exit(1);
}

// First, so a failure below leaves the account still asking for its second step.
const cleared = await admin.rpc("clear_password_and_sessions", { p_user_id: account.user_id });
if (cleared.error) {
  console.error(`Couldn't clear the password and open sign-ins: ${cleared.error.message}. Nothing was reset.`);
  process.exit(1);
}

const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: account.user_id });
if (error) {
  console.error(`Couldn't read the second step: ${error.message}`);
  process.exit(1);
}
for (const factor of data.factors) {
  const { error } = await admin.auth.admin.mfa.deleteFactor({ userId: account.user_id, id: factor.id });
  if (error) {
    console.error(`Couldn't reset the second step: ${error.message}. Run this again.`);
    process.exit(1);
  }
}

console.log(`Second step reset for ${email}: cleared ${data.factors.length} security key(s) and authenticator code(s), the password and every open sign-in. Sign in with Google and set up a new second step.`);
