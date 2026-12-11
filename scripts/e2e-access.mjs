// End-to-end check of sign-in, the Users screen, and what each role can do.
// Drives the installed Microsoft Edge against a running app and local Supabase.
//
//   npm run db:reset        (fresh test accounts, no 2FA set up yet)
//   Serve a production build on port 3000 (see documentation/SETUP.md).
//   node --env-file=.env.local scripts/e2e-access.mjs http://localhost:3000
//
// Uses the local-only password shortcut, then computes authenticator codes
// from the secret shown during setup, just like a phone app would.

import { createHmac } from "node:crypto";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const password = process.env.DEV_LOGIN_PASSWORD;
if (!password) throw new Error("DEV_LOGIN_PASSWORD missing; run with --env-file=.env.local");

const SUPER = "admin@example.com";
const ADMIN = "admin-test@example.test";
const secrets = {};
let failures = 0;

// Waits for an element instead of checking once (streamed content arrives late).
const appears = (locator, timeout = 10000) => locator.waitFor({ timeout }).then(() => true, () => false);
const rowsLoaded = (page) => page.locator("tbody tr").nth(9).waitFor().then(() => page.locator("tbody tr").count());

function check(ok, label) {
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}`);
  if (!ok) failures += 1;
}

function totp(secret) {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
  const bits = [...secret.replace(/=+$/, "").toUpperCase()]
    .map((c) => alphabet.indexOf(c).toString(2).padStart(5, "0"))
    .join("");
  const key = Buffer.from(bits.match(/.{8}/g).map((b) => parseInt(b, 2)));
  const counter = Buffer.alloc(8);
  counter.writeUInt32BE(Math.floor(Date.now() / 30000), 4);
  const h = createHmac("sha1", key).update(counter).digest();
  const o = h[19] & 15;
  return String((h.readUInt32BE(o) & 0x7fffffff) % 1e6).padStart(6, "0");
}

async function signIn(page, email) {
  await page.goto(`${base}/login`);
  await page.locator("summary", { hasText: "Local test sign-in" }).click();
  await page.selectOption("#dev-email", email);
  await page.fill("#dev-password", password);
  await page.getByRole("button", { name: "Sign in locally" }).click();
  await page.waitForURL("**/two-factor");
  // The code box appears only once the page knows whether this is setup or verify.
  await page.locator("#code").waitFor();

  if (await page.getByRole("heading", { name: "Set up your authenticator app" }).isVisible()) {
    secrets[email] = (await page.locator("code").innerText()).trim();
    check(await page.getByAltText(/QR code/).isVisible(), `${email}: QR code shown on first sign-in`);
  }
  await page.fill("#code", "000000");
  await page.getByRole("button", { name: /Finish setup|Verify and continue/ }).click();
  check(
    await page
      .getByText("That code didn't work")
      .waitFor({ timeout: 10000 })
      .then(() => true, () => false),
    `${email}: wrong code refused`,
  );
  await page.fill("#code", totp(secrets[email]));
  await page.getByRole("button", { name: /Finish setup|Verify and continue/ }).click();
  await page.waitForURL("**/employees");
}

const browser = await chromium.launch({ channel: "msedge", headless: true });
try {
  // Signed out: everything sends you to sign-in.
  {
    const page = await browser.newPage();
    await page.goto(`${base}/users`);
    check(page.url().endsWith("/login"), "signed-out visitor is sent to /login");
    await page.close();
  }

  // Super Admin
  const superPage = await (await browser.newContext()).newPage();
  await signIn(superPage, SUPER);
  check((await rowsLoaded(superPage)) === 10, "Super Admin sees 10 employees");
  check(await appears(superPage.getByRole("link", { name: "Admins" })), "Super Admin has the Admins tab");

  await superPage.getByRole("link", { name: "Admins" }).click();
  await superPage.getByRole("heading", { name: "Admins" }).waitFor();
  const accounts = superPage.locator("main tbody tr");
  check((await accounts.filter({ hasText: SUPER }).innerText()).includes("Active"), "Super Admin shows as Active");
  check(!(await superPage.locator("#email").isVisible()), "the add-account form isn't shown until asked for");

  // Adding an account: validation keeps what was typed.
  const openAddAccount = async () => {
    await superPage.goto(`${base}/users`);
    await superPage.getByRole("link", { name: "Add account" }).click();
    await superPage.waitForURL("**/users/new");
    await superPage.locator("#email").waitFor();
  };
  await openAddAccount();
  await superPage.fill("#email", "owner.test@example.test");
  await superPage.fill("#displayName", "Owner (test)");
  await superPage.selectOption("#roleId", { label: "Admin" });
  await superPage.getByRole("button", { name: "Add account" }).click();
  await superPage.getByText("Choose their employee record, or tick").waitFor();
  check(
    (await superPage.inputValue("#email")) === "owner.test@example.test" &&
      (await superPage.locator("#roleId option:checked").innerText()) === "Admin",
    "a form error keeps the typed email and role",
  );
  check(!superPage.url().includes("?"), "nothing typed ends up in the page address");

  await superPage.getByLabel("Not on the employee list").check();
  await superPage.getByRole("button", { name: "Add account" }).click();
  await superPage.waitForURL("**/users/*?note=added");
  check(await appears(superPage.getByText("Account added.")), "adding an account opens the new admin's page");
  check(await appears(superPage.getByText("Not on the employee list")), "Owner account added without an employee link");

  // Duplicate email
  await openAddAccount();
  await superPage.fill("#email", "owner.test@example.test");
  await superPage.fill("#displayName", "Owner again");
  await superPage.selectOption("#roleId", { label: "Admin" });
  await superPage.getByLabel("Not on the employee list").check();
  await superPage.getByRole("button", { name: "Add account" }).click();
  check(
    await appears(superPage.getByText("An account with that email already exists.")),
    "a duplicate email is refused",
  );

  // Archive the Owner test account from its admin page.
  const archiveOwner = async () => {
    await superPage.goto(`${base}/users`);
    await accounts.filter({ hasText: "owner.test" }).getByRole("link").click();
    await superPage.getByRole("button", { name: "Archive account" }).waitFor();
    superPage.once("dialog", (d) => d.accept());
    await superPage.getByRole("button", { name: "Archive account" }).click();
    await superPage.waitForURL(`${base}/users`);
    await accounts.filter({ hasText: "owner.test" }).waitFor({ state: "detached" });
  };
  await archiveOwner();
  check((await accounts.filter({ hasText: "owner.test" }).count()) === 0, "archived account leaves the list");

  // Archived accounts live on their own page, with one-click Restore.
  await superPage.getByRole("link", { name: /Archived/ }).click();
  await superPage.waitForURL("**/users/archived");
  const archivedRow = superPage.locator("main tbody tr", { hasText: "owner.test" });
  check(await appears(archivedRow), "the archived account is listed on the Archived accounts page");
  superPage.once("dialog", (d) => d.accept());
  await archivedRow.getByRole("button", { name: "Restore" }).click();
  await archivedRow.waitFor({ state: "detached" });
  await superPage.goto(`${base}/users`);
  await accounts.first().waitFor();
  check(
    (await accounts.filter({ hasText: "owner.test" }).count()) === 1,
    "one-click Restore puts the account back on Admins",
  );

  // Archive it again to test restoring by re-adding the email.
  await archiveOwner();

  // Re-adding an archived email restores the account instead of refusing it.
  await openAddAccount();
  await superPage.fill("#email", "owner.test@example.test");
  await superPage.fill("#displayName", "Owner (restored)");
  await superPage.selectOption("#roleId", { label: "Admin" });
  await superPage.getByLabel("Not on the employee list").check();
  await superPage.getByRole("button", { name: "Add account" }).click();
  await superPage.waitForURL("**/users/*?note=restored");
  check(
    await appears(superPage.getByRole("heading", { name: "Owner (restored)" })),
    "re-adding an archived email restores the account with its new name",
  );

  // Role permissions: give the Admin role "Approve payroll", then take it away.
  await superPage.goto(`${base}/users/roles`);
  const adminRole = superPage.locator("section", { has: superPage.getByRole("heading", { name: "Admin", exact: true }) });
  check(!(await superPage.getByLabel("Admin: Approve Payroll", { exact: true }).isVisible()), "role tick boxes stay hidden until Edit permissions");
  await adminRole.getByRole("button", { name: "Edit permissions" }).click();
  const approve = superPage.getByLabel("Admin: Approve Payroll", { exact: true });
  await approve.check();
  await superPage.waitForTimeout(1500);
  await superPage.reload();
  await adminRole.getByRole("button", { name: "Edit permissions" }).click();
  check(await superPage.getByLabel("Admin: Approve Payroll", { exact: true }).isChecked(), "permission change is saved");
  await superPage.getByLabel("Admin: Approve Payroll", { exact: true }).uncheck();
  await superPage.waitForTimeout(1500);
  await superPage.reload();
  await adminRole.getByRole("button", { name: "Edit permissions" }).click();
  check(!(await superPage.getByLabel("Admin: Approve Payroll", { exact: true }).isChecked()), "permission removal is saved");
  check((await superPage.getByLabel("Super Admin: Export Payroll").count()) === 0, "the Super Admin role has no tick boxes");

  // Admin
  const adminPage = await (await browser.newContext()).newPage();
  await signIn(adminPage, ADMIN);
  check((await rowsLoaded(adminPage)) === 10, "Admin sees 10 employees");
  await appears(adminPage.getByRole("link", { name: "Employees" }));
  check(!(await adminPage.getByRole("link", { name: "Admins" }).isVisible()), "Admin has no Admins tab");
  await adminPage.goto(`${base}/users`);
  check(
    await appears(adminPage.getByText("You don't have access to Users")),
    "Admin opening /users directly is refused",
  );

  // Sign out, then sign straight back in from the same tab: the code step
  // must appear, not a stale setup screen with a new QR code.
  await adminPage.getByRole("button", { name: "Sign out" }).click();
  await adminPage.getByRole("button", { name: "Click again to sign out" }).click();
  await adminPage.waitForURL("**/login");
  check(
    !(await adminPage.locator("details").evaluate((d) => d.open)),
    "sign-out loads a fresh sign-in page (nothing kept from before)",
  );
  await adminPage.locator("summary", { hasText: "Local test sign-in" }).click();
  await adminPage.selectOption("#dev-email", ADMIN);
  await adminPage.fill("#dev-password", password);
  await adminPage.getByRole("button", { name: "Sign in locally" }).click();
  await adminPage.waitForURL("**/two-factor");
  await adminPage.locator("#code").waitFor();
  check(
    (await adminPage.locator("#two-factor-title").innerText()) === "Enter your authenticator code",
    "signing in again asks for the code, not a new QR setup",
  );
  await adminPage.fill("#code", totp(secrets[ADMIN]));
  await adminPage.getByRole("button", { name: "Verify and continue" }).click();
  await adminPage.waitForURL("**/employees");
  await adminPage.getByRole("button", { name: "Sign out" }).click();
  await adminPage.getByRole("button", { name: "Click again to sign out" }).click();
  await adminPage.waitForURL("**/login");
  await adminPage.goto(`${base}/employees`);
  check(adminPage.url().endsWith("/login"), "after sign-out, pages send you to /login");

  // Reset 2FA: the Admin has to set up the authenticator app again.
  await superPage.goto(`${base}/users`);
  await accounts.filter({ hasText: ADMIN }).getByRole("link").click();
  await superPage.getByRole("button", { name: "Reset 2FA" }).waitFor();
  superPage.once("dialog", (d) => d.accept());
  await superPage.getByRole("button", { name: "Reset 2FA" }).click();
  check(await appears(superPage.getByText("2FA reset.")), "Super Admin can reset an admin's 2FA");
  delete secrets[ADMIN];
  const again = await (await browser.newContext()).newPage();
  await signIn(again, ADMIN);
  check(Boolean(secrets[ADMIN]), "after a reset, the admin sets up a new authenticator");
} finally {
  await browser.close();
  await removeTestAuthenticators();
}

// The test enrolls authenticators whose secrets only it knows. Remove them so
// a person signing in to these local accounts gets the QR setup, not a code
// prompt they can never answer.
async function removeTestAuthenticators() {
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false },
  });
  const { data } = await admin.auth.admin.listUsers();
  for (const user of data.users.filter((u) => [SUPER, ADMIN].includes(u.email))) {
    const { data: factors } = await admin.auth.admin.mfa.listFactors({ userId: user.id });
    for (const factor of factors?.factors ?? []) {
      await admin.auth.admin.mfa.deleteFactor({ userId: user.id, id: factor.id });
    }
  }
  console.log("Removed the test authenticators from the local accounts.");
}

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
