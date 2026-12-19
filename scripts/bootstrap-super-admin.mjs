// Creates the first Super Admin account in a new (cloud) project, so someone
// can sign in and add everyone else from the app (adr/0004: invite-only).
// Refuses to run when an active Super Admin already exists.
//
//   node --env-file=.env.cloud scripts/bootstrap-super-admin.mjs you@gmail.com "Your Name"
//
// .env.cloud (git-ignored) holds the cloud project's NEXT_PUBLIC_SUPABASE_URL
// and SUPABASE_SECRET_KEY. The account has no password: the person signs in
// with Google, then sets up their security key (adr/0011).

import { createClient } from "@supabase/supabase-js";

const SUPER_ADMIN_ROLE = "00000000-0000-4000-a000-000000000001";
const [email, ...nameParts] = process.argv.slice(2);
const displayName = nameParts.join(" ").trim();
const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";

if (!email || !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(email) || !displayName) {
  console.error('Usage: node --env-file=.env.cloud scripts/bootstrap-super-admin.mjs you@gmail.com "Your Name"');
  process.exit(1);
}
if (!url || !secretKey) {
  console.error("NEXT_PUBLIC_SUPABASE_URL and SUPABASE_SECRET_KEY must be set (use --env-file=.env.cloud).");
  process.exit(1);
}

const admin = createClient(url, secretKey, { auth: { persistSession: false } });

const { data: role, error: roleError } = await admin.from("roles").select("id").eq("id", SUPER_ADMIN_ROLE).maybeSingle();
if (roleError || !role) {
  console.error("The Super Admin role isn't there. Push the migrations first: npx supabase db push");
  process.exit(1);
}

const { count } = await admin
  .from("admin_accounts")
  .select("user_id", { count: "exact", head: true })
  .eq("role_id", SUPER_ADMIN_ROLE)
  .is("archived_at", null);
if (count) {
  console.error("A Super Admin already exists. Add other accounts from the app (Admins > Add account).");
  process.exit(1);
}

const lower = email.toLowerCase();
const { data: created, error } = await admin.auth.admin.createUser({ email: lower, email_confirm: true });
if (error || !created.user) {
  console.error(`Couldn't create the sign-in account: ${error?.message ?? "unknown error"}`);
  process.exit(1);
}

// Auth gave the account a random password. Clear it, so it reads "No password" (ACC-2).
const { error: passwordError } = await admin.rpc("clear_generated_password", { p_user_id: created.user.id });
if (passwordError) {
  const { error: undoError } = await admin.auth.admin.deleteUser(created.user.id);
  console.error(`Couldn't create the account: ${passwordError.message}`);
  if (undoError) console.error(`Its sign-in was left behind. In Supabase, open Authentication > Users and delete ${lower}, then run this again.`);
  process.exit(1);
}

const { error: accountError } = await admin.from("admin_accounts").insert({
  user_id: created.user.id,
  email: lower,
  display_name: displayName,
  role_id: SUPER_ADMIN_ROLE,
});
if (accountError) {
  await admin.auth.admin.deleteUser(created.user.id);
  console.error(`Couldn't create the account: ${accountError.message}`);
  process.exit(1);
}

console.log(`${lower} is the Super Admin. Sign in with Google at the site, then set up a security key (or an authenticator app while the code is on).`);
