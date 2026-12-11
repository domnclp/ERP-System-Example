// Clears an admin's authenticator from the command line, for when nobody can
// sign in to do it from the app: the only Super Admin lost their phone or
// removed the account from their authenticator app (ACC-9). They set up a new
// one at their next sign-in. Everyone else is reset from Admins > account.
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

const { data, error } = await admin.auth.admin.mfa.listFactors({ userId: account.user_id });
if (error) {
  console.error(`Couldn't read the authenticator: ${error.message}`);
  process.exit(1);
}
for (const factor of data.factors) {
  const { error } = await admin.auth.admin.mfa.deleteFactor({ userId: account.user_id, id: factor.id });
  if (error) {
    console.error(`Couldn't clear the authenticator: ${error.message}. Run this again.`);
    process.exit(1);
  }
}

console.log(`Cleared ${data.factors.length} authenticator(s) for ${email}. Sign in with Google and scan the new QR code.`);
