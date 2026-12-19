// Creates the local test accounts after `supabase db reset`.
// Local Supabase only: refuses to run against any other address.
//
//   npm run db:reset
//
// Each account gets a password for the local-only sign-in shortcut. The
// password is generated once and stored as DEV_LOGIN_PASSWORD in .env.local.

import { randomBytes } from "node:crypto";
import { appendFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { authPassword } from "./auth-password.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";

if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) {
  console.error(`Refusing to run: ${url || "NEXT_PUBLIC_SUPABASE_URL is empty"} is not local Supabase.`);
  process.exit(1);
}
if (!secretKey) {
  console.error("SUPABASE_SECRET_KEY is missing from .env.local.");
  process.exit(1);
}

let password = process.env.DEV_LOGIN_PASSWORD;
if (!password) {
  password = randomBytes(12).toString("base64url");
  appendFileSync(
    ".env.local",
    `\n# Local-only sign-in shortcut password for the test accounts (scripts/dev-accounts.mjs)\nDEV_LOGIN_PASSWORD=${password}\n`,
  );
  console.log("Generated DEV_LOGIN_PASSWORD and saved it to .env.local.");
}

// The secret the app mixes into every password before Supabase Auth sees it (ACC-2, ADR 0013).
if (!process.env.PASSWORD_SECRET) {
  process.env.PASSWORD_SECRET = randomBytes(32).toString("base64url");
  appendFileSync(
    ".env.local",
    `\n# The server's secret for passwords (ACC-2). Changing it ends every password set with it.\nPASSWORD_SECRET=${process.env.PASSWORD_SECRET}\n`,
  );
  console.log("Generated PASSWORD_SECRET and saved it to .env.local.");
}

const SUPER_ADMIN_ROLE = "00000000-0000-4000-a000-000000000001";
const ADMIN_ROLE = "00000000-0000-4000-a000-000000000002";
// A starter role with no permissions (ACC-7), for checking that nothing leaks.
const BIDDING_OFFICER_ROLE = "00000000-0000-4000-a000-000000000010";

const accounts = [
  {
    email: "super-admin-test@example.test",
    displayName: "Test Super Admin",
    roleId: SUPER_ADMIN_ROLE,
    employeeId: null,
  },
  {
    email: "admin-test@example.test",
    displayName: "Test Admin",
    roleId: ADMIN_ROLE,
    employeeId: null,
  },
  {
    email: "no-access-test@example.test",
    displayName: "Test No Access",
    roleId: BIDDING_OFFICER_ROLE,
    employeeId: null,
  },
];

const admin = createClient(url, secretKey, {
  auth: { autoRefreshToken: false, persistSession: false },
});

for (const account of accounts) {
  const { data, error } = await admin.auth.admin.createUser({
    email: account.email,
    password: authPassword(password),
    email_confirm: true,
  });
  if (error) {
    console.error(`Couldn't create ${account.email}: ${error.message}`);
    process.exit(1);
  }

  const { error: rowError } = await admin.from("admin_accounts").insert({
    user_id: data.user.id,
    email: account.email,
    display_name: account.displayName,
    role_id: account.roleId,
    employee_id: account.employeeId,
  });
  if (rowError) {
    console.error(`Couldn't add ${account.email} to admin_accounts: ${rowError.message}`);
    process.exit(1);
  }
  console.log(`Created ${account.email}`);
}
