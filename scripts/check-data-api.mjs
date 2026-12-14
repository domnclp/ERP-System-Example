// Outside-in check of the Data API (security week ticket 02, ADR 0001).
// Calls every table, view and RPC the API serves as three callers and counts the rows
// that come back: no session, admin-test without its authenticator code (aal1), and
// no-access-test with it (aal2, a role with no permissions). Rows of the caller's own
// account are allowed. Local Supabase only: refuses to run against any other address.
//
//   npm run db:reset          (creates the test accounts; the app needn't run)
//   npm run check:data-api
//
// Each RPC gets null for every argument, so it reaches its own access check. A plain
// value (a boolean, a date, a number) isn't counted: the function read in ticket 02 covers it.

import { createClient } from "@supabase/supabase-js";
import { totp } from "./totp.mjs";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const publishableKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
const password = process.env.DEV_LOGIN_PASSWORD ?? "";

if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) {
  console.error(`Refusing to run: ${url || "NEXT_PUBLIC_SUPABASE_URL is empty"} is not local Supabase.`);
  process.exit(1);
}
if (!publishableKey || !secretKey || !password) {
  console.error("NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, SUPABASE_SECRET_KEY or DEV_LOGIN_PASSWORD is missing from .env.local.");
  process.exit(1);
}

// Shared with every admin on purpose: the open cutoff's dates and holidays (ATT-1).
const SHARED_WITH_ADMINS = new Set(["current_cutoff_calendar"]);

const options = { auth: { autoRefreshToken: false, persistSession: false } };
const admin = createClient(url, secretKey, options);
const NO_ACCESS = "no-access-test@example.test";

// Every table, view and RPC the Data API serves. The OpenAPI root takes only the secret key.
const spec = await (await fetch(`${url}/rest/v1/`, { headers: { apikey: secretKey } })).json();
const tables = Object.keys(spec.paths).filter((p) => p !== "/" && !p.startsWith("/rpc/")).map((p) => p.slice(1));
const rpcs = Object.entries(spec.paths)
  .filter(([p]) => p.startsWith("/rpc/"))
  .map(([p, d]) => [p.slice(5), Object.keys(d.post?.parameters?.find((x) => x.in === "body")?.schema?.properties ?? {})]);
// Right after a reset the API can serve no tables for a few seconds; checking nothing isn't a pass.
if (!tables.length) {
  console.error("The Data API lists no tables yet. Wait a few seconds after db:reset and run it again.");
  process.exit(1);
}

async function signedIn(email) {
  const client = createClient(url, publishableKey, options);
  const { data, error } = await client.auth.signInWithPassword({ email, password });
  if (error) throw new Error(`Couldn't sign in as ${email}: ${error.message}. Run npm run db:reset first.`);
  return { client, uid: data.user.id };
}

// Factors the check enrolls are removed again, so a person signing in gets the QR setup.
async function removeFactors(uid) {
  const { data } = await admin.auth.admin.mfa.listFactors({ userId: uid });
  for (const factor of data?.factors ?? []) await admin.auth.admin.mfa.deleteFactor({ userId: uid, id: factor.id });
}

async function withCode(caller) {
  await removeFactors(caller.uid);
  const { client } = caller;
  const enrolled = await client.auth.mfa.enroll({ factorType: "totp" });
  if (enrolled.error) throw enrolled.error;
  const verified = await client.auth.mfa.challengeAndVerify({ factorId: enrolled.data.id, code: totp(enrolled.data.totp.secret) });
  if (verified.error) throw verified.error;
  return caller;
}

// The rows a caller shouldn't see: anything not of their own account. A summary row of
// only zeros and nulls (inventory_average_at's { balance: 0, average: null }) holds no data.
const empty = (v) => v === null || v === 0 || v === false || v === "" || (Array.isArray(v) && v.length === 0);
const leaked = (data, uid) =>
  Array.isArray(data)
    ? data.filter((row) => !(row && typeof row === "object" && ((uid && row.user_id === uid) || Object.values(row).every(empty))))
    : [];

async function check(label, { client, uid }) {
  const leaks = [];
  for (const table of tables) {
    const { data } = await client.from(table).select("*").limit(5);
    const rows = leaked(data, uid);
    if (rows.length) leaks.push(`table ${table}: ${rows.length}+ rows`);
  }
  for (const [fn, params] of rpcs) {
    const { data } = await client.rpc(fn, Object.fromEntries(params.map((p) => [p, null])));
    const rows = leaked(data, uid);
    if (rows.length && !(uid && SHARED_WITH_ADMINS.has(fn))) leaks.push(`rpc ${fn}: ${rows.length}+ rows`);
  }
  console.log(`${leaks.length ? "FAIL" : "PASS"}  ${label}: ${tables.length} tables and views, ${rpcs.length} RPCs, ${leaks.length} leaking`);
  for (const leak of leaks) console.log(`      ${leak}`);
  return leaks.length;
}

const noAccess = await withCode(await signedIn(NO_ACCESS));
let failures = 0;
try {
  failures += await check("no session", { client: createClient(url, publishableKey, options), uid: null });
  failures += await check("admin-test without its code (aal1)", await signedIn("admin-test@example.test"));
  failures += await check("no-access-test with its code (aal2)", noAccess);
} finally {
  await removeFactors(noAccess.uid);
}
console.log(failures ? `\n${failures} leak(s) found` : "\nZero rows leaked");
process.exit(failures ? 1 : 0);
