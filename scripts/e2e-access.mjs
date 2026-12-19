// End-to-end check of sign-in, the Users screen, and what each role can do.
// Drives the installed Microsoft Edge against a running app and local Supabase.
//
//   npm run db:reset        (fresh test accounts, no second step set up yet)
//   Serve a production build on port 3000 (see documentation/SETUP.md).
//   node --env-file=.env.local scripts/e2e-access.mjs http://localhost:3000
//
// Uses the local-only password shortcut, and the password form for the Admin's own
// password (ACC-2). First sign-in asks for a security key;
// the accounts choose "Use an authenticator app instead", and the test computes
// codes from the secret shown during setup, just like a phone app would. Security
// keys use the browser's virtual authenticator (WebAuthn test domain).

import { randomBytes } from "node:crypto";
import { chromium } from "playwright-core";
import { authPassword } from "./auth-password.mjs";
import { totp } from "./totp.mjs";

const base = process.argv[2] ?? "http://localhost:3000";
const password = process.env.DEV_LOGIN_PASSWORD;
if (!password) throw new Error("DEV_LOGIN_PASSWORD missing; run with --env-file=.env.local");

// The Admin's own password, set on Your account (ACC-2): random, so it rates strong.
const ownPassword = randomBytes(12).toString("base64url");

const SUPER = "super-admin-test@example.test";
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

// The first step only: signed in at aal1, waiting for the second step.
async function passwordStep(page, email) {
  await page.goto(`${base}/login`);
  await page.locator("summary", { hasText: "Local test sign-in" }).click();
  await page.selectOption("#dev-email", email);
  await page.fill("#dev-password", password);
  await page.getByRole("button", { name: "Sign in locally" }).click();
  await secondStepShown(page);
}

// The same first step with the admin's own password, from the sign-in page's password form (ACC-2).
async function ownPasswordStep(page, email, pw) {
  await page.goto(`${base}/login`);
  await openPasswordForm(page);
  await page.fill("#sign-in-email", email);
  await page.fill("#sign-in-password", pw);
  await page.getByRole("button", { name: "Sign in with password" }).click();
  await secondStepShown(page);
}

// The password form sits folded behind a text link so Google stays first.
async function openPasswordForm(page) {
  await page.getByRole("button", { name: "Use your email and password instead" }).click();
}

async function secondStepShown(page) {
  await page.waitForURL("**/two-factor");
  // The code box, the key button or the key setup appears only once the page knows the admin's second steps.
  await page
    .locator("#code")
    .or(page.getByRole("button", { name: "Use your security key", exact: true }))
    .or(page.locator("#key-name"))
    .waitFor();
}

async function signOut(page) {
  await page.getByRole("button", { name: "Sign out" }).click();
  await page.getByRole("button", { name: "Click again to sign out" }).click();
  await page.waitForURL("**/login");
}

// A virtual security key in this page's browser that plugs in by USB, has a PIN and
// gets it right. Returns a switch for whether the PIN is entered.
async function addVirtualKey(page) {
  const cdp = await page.context().newCDPSession(page);
  await cdp.send("WebAuthn.enable");
  const { authenticatorId } = await cdp.send("WebAuthn.addVirtualAuthenticator", {
    options: { protocol: "ctap2", transport: "usb", hasUserVerification: true, isUserVerified: true, automaticPresenceSimulation: true },
  });
  return (isUserVerified) => cdp.send("WebAuthn.setUserVerified", { authenticatorId, isUserVerified });
}

// The sign-in cookie holds Supabase's tokens: "base64-" + base64url JSON,
// split into .0, .1 … cookies when it's long (@supabase/ssr).
async function cookieSession(page) {
  const parts = (await page.context().cookies())
    .filter((c) => /^sb-.+-auth-token(\.\d+)?$/.test(c.name))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
  const value = parts.map((c) => c.value).join("").replace(/^base64-/, "");
  return JSON.parse(Buffer.from(value, "base64url").toString());
}

const authCookies = async (page) => (await page.context().cookies()).filter((c) => c.name.startsWith("sb-"));

async function signIn(page, email) {
  await passwordStep(page, email);

  // Read the title text: right after db:reset, isVisible() on the setup heading sometimes missed it.
  const title = await page.locator("#two-factor-title").innerText();
  if (!secrets[email]) check(title === "Set up your security key", `${email}: first sign-in asks to set up a security key`);
  if (title === "Set up your security key") {
    await page.getByRole("button", { name: "Use an authenticator app instead" }).click();
    await page.locator("#code").waitFor();
    secrets[email] = (await page.locator("code").innerText()).trim();
    check(await appears(page.getByAltText(/QR code/)), `${email}: "Use an authenticator app instead" shows the QR code`);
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
  await page.waitForURL("**/dashboard");
  await page.goto(`${base}/employees`);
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
  check((await rowsLoaded(superPage)) >= 10, "Super Admin sees the employees");
  check(await appears(superPage.getByRole("link", { name: "Admins" })), "Super Admin has the Admins tab");

  await superPage.getByRole("link", { name: "Admins" }).click();
  await superPage.getByRole("heading", { name: "Admins", exact: true }).waitFor();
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
  check(await appears(superPage.getByText("Not on the employee list").first()), "Owner account added without an employee link");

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
    await superPage.getByRole("button", { name: "Archive account" }).click();
    await superPage.getByRole("dialog").getByRole("button", { name: "Archive account" }).click();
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
  await archivedRow.getByRole("button", { name: "Restore" }).click();
  await superPage.getByRole("dialog").getByRole("button", { name: "Restore account" }).click();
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
  // Pick the Admin role from the list; the address keeps it picked across a reload.
  const pickAdminRole = () =>
    superPage.getByRole("list", { name: "Roles" }).getByRole("button")
      .filter({ has: superPage.getByText("Admin", { exact: true }) }).click();
  await pickAdminRole();
  const approve = superPage.getByLabel("Admin: Approve Payroll", { exact: true });
  await approve.check();
  await superPage.waitForTimeout(1500);
  await superPage.reload();
  check(await superPage.getByLabel("Admin: Approve Payroll", { exact: true }).isChecked(), "permission change is saved");
  await superPage.getByLabel("Admin: Approve Payroll", { exact: true }).uncheck();
  await superPage.waitForTimeout(1500);
  await superPage.reload();
  check(!(await superPage.getByLabel("Admin: Approve Payroll", { exact: true }).isChecked()), "permission removal is saved");
  check((await superPage.getByLabel("Super Admin: Export Payroll").count()) === 0, "the Super Admin role has no tick boxes");

  // Admin
  const adminPage = await (await browser.newContext()).newPage();
  await signIn(adminPage, ADMIN);
  check((await rowsLoaded(adminPage)) >= 10, "Admin sees the employees");
  await appears(adminPage.getByRole("link", { name: "Employees" }));
  check(!(await adminPage.getByRole("link", { name: "Admins" }).isVisible()), "Admin has no Admins tab");
  await adminPage.goto(`${base}/users`);
  check(
    await appears(adminPage.getByText("You don't have access to Users")),
    "Admin opening /users directly is refused",
  );

  // Before the authenticator code (aal1), no page opens. check:data-api covers the data API at aal1.
  {
    const page = await (await browser.newContext()).newPage();
    await passwordStep(page, ADMIN);
    for (const path of ["/employees", "/payroll", "/users"]) {
      await page.goto(`${base}${path}`);
      check(page.url().endsWith("/two-factor"), `before the code, ${path} sends you to /two-factor`);
    }
    await page.context().close();
  }

  // A removed permission applies on the admin's next page, without signing in again.
  // Payroll View, because Employees can also be read with Payroll or Attendance View.
  await superPage.goto(`${base}/users/roles`);
  await pickAdminRole();
  const viewPayroll = superPage.getByLabel("Admin: View Payroll", { exact: true });
  const payrollRefused = adminPage.getByText("You don't have access to Payroll");
  await viewPayroll.uncheck();
  await superPage.waitForTimeout(1500);
  await adminPage.goto(`${base}/payroll`);
  check(await appears(payrollRefused), "a removed permission applies without signing in again");
  await viewPayroll.check();
  await superPage.waitForTimeout(1500);
  await adminPage.goto(`${base}/payroll`);
  await adminPage.waitForLoadState("networkidle");
  check((await payrollRefused.count()) === 0, "a given-back permission applies without signing in again");

  // Sign out, then sign straight back in from the same tab: the code step
  // must appear, not a stale setup screen with a new QR code.
  await adminPage.getByRole("button", { name: "Sign out" }).click();
  await adminPage.getByRole("button", { name: "Click again to sign out" }).click();
  await adminPage.waitForURL("**/login");
  check((await authCookies(adminPage)).length === 0, "sign-out clears the sign-in cookies");
  check(
    !(await adminPage.locator("details").evaluate((d) => d.open)),
    "sign-out loads a fresh sign-in page (nothing kept from before)",
  );
  await passwordStep(adminPage, ADMIN);
  check(
    (await adminPage.locator("#two-factor-title").innerText()) === "Enter your authenticator code",
    "signing in again asks for the code, not a new QR setup",
  );
  await adminPage.fill("#code", totp(secrets[ADMIN]));
  await adminPage.getByRole("button", { name: "Verify and continue" }).click();
  await adminPage.waitForURL("**/dashboard");
  await adminPage.getByRole("button", { name: "Sign out" }).click();
  await adminPage.getByRole("button", { name: "Click again to sign out" }).click();
  await adminPage.waitForURL("**/login");
  await adminPage.goto(`${base}/employees`);
  check(adminPage.url().endsWith("/login"), "after sign-out, pages send you to /login");

  // Security keys (ACC-2): add one on Your account, sign in with it, then remove it.
  // Then add another, remove the authenticator app, and sign in with the key alone.
  // This page stays signed in for the second-step reset below.
  const old = await (await browser.newContext()).newPage();
  {
    const page = old;
    const pinEntered = await addVirtualKey(page);
    await signIn(page, ADMIN);
    await page.getByRole("link", { name: "Your account" }).click();
    await page.waitForURL("**/account");
    check(await appears(page.getByText("You have no security keys yet.")), "Your account opens from the sidebar with no keys");
    await page.getByRole("button", { name: "Add security key" }).click();
    await page.getByLabel("Key name").fill("Test key");
    // No key yet, so a fresh code confirms it (ADR 0012).
    await page.getByLabel("Authenticator code").fill(totp(secrets[ADMIN]));
    await page.getByRole("button", { name: "Continue" }).click();
    check(await appears(page.getByText("Added Test key.")), "an admin can add a security key");
    check(await appears(page.getByRole("list", { name: "Your security keys" }).getByText("Test key")), "the added key is listed");

    await signOut(page);
    await passwordStep(page, ADMIN);
    check(
      (await page.locator("#two-factor-title").innerText()) === "Use your security key",
      "with a key, the second-step page offers the key first",
    );
    check(
      await page.getByRole("button", { name: "Use your authenticator code instead" }).isVisible(),
      "the authenticator code is offered as the other choice",
    );
    // No PIN: the key refuses, and the page lets the admin try again.
    await pinEntered(false);
    await page.getByRole("button", { name: "Use your security key", exact: true }).click();
    check(await appears(page.getByText("Your key wasn't used.")), "a key used without its PIN is refused with a message");
    await pinEntered(true);
    await page.getByRole("button", { name: "Use your security key", exact: true }).click();
    check(await page.waitForURL("**/dashboard").then(() => true, () => false), "signing in with the security key reaches the dashboard");

    await page.goto(`${base}/account`);
    await page.getByRole("button", { name: "Remove Test key" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove key" }).click();
    check(await appears(page.getByText("Removed Test key.")), "an admin can remove a key while the code remains");
    await signOut(page);
    await passwordStep(page, ADMIN);
    check(
      (await page.locator("#two-factor-title").innerText()) === "Enter your authenticator code" &&
        !(await page.getByRole("button", { name: /Use your security key/ }).isVisible()),
      "after removing the key, the second-step page offers only the code",
    );
    await page.fill("#code", totp(secrets[ADMIN]));
    await page.getByRole("button", { name: "Verify and continue" }).click();
    await page.waitForURL("**/dashboard");

    // The authenticator app can be removed only once the admin has a key.
    await page.goto(`${base}/account`);
    check(
      (await appears(page.getByText("Authenticator code still on"))) &&
        !(await page.getByRole("button", { name: "Remove authenticator app" }).isVisible()),
      "Your account shows the code still on, with no Remove while there's no key",
    );
    await page.getByRole("button", { name: "Add security key" }).click();
    await page.getByLabel("Key name").fill("Second key");
    await page.getByLabel("Authenticator code").fill(totp(secrets[ADMIN]));
    await page.getByRole("button", { name: "Continue" }).click();
    await page.getByText("Added Second key.").waitFor();
    await page.getByRole("button", { name: "Remove authenticator app" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Remove app" }).click();
    check(await appears(page.getByText("Removed your authenticator app.")), "an admin with a key can remove their authenticator app");
    await page.getByText("Authenticator code still on").waitFor({ state: "detached" });
    await page.getByRole("button", { name: "Remove Second key" }).click();
    check(
      await appears(page.getByText("You can't remove your last second step.")),
      "the last key can't be removed, and the page says why",
    );
    await signOut(page);
    await passwordStep(page, ADMIN);
    check(
      (await page.locator("#two-factor-title").innerText()) === "Use your security key" &&
        !(await page.getByRole("button", { name: "Use your authenticator code instead" }).isVisible()),
      "after removing the app, the second-step page offers only the key",
    );
    await page.getByRole("button", { name: "Use your security key", exact: true }).click();
    await page.waitForURL("**/dashboard");

    // Passwords (ACC-2): a weak one leaves Save off, a strong one saves, then it signs in with the key.
    await page.goto(`${base}/account`);
    // The test accounts already have DEV_LOGIN_PASSWORD, so the card offers a change.
    check(await appears(page.getByText("Password set", { exact: true })), "Your account shows the password is set");
    await page.getByRole("button", { name: "Change password" }).click();
    await page.getByLabel("New password").fill("password1234567");
    check(
      (await appears(page.getByText("Weak", { exact: true }))) &&
        (await page.getByRole("button", { name: "Save password" }).isDisabled()),
      "a weak password of 15 characters leaves Save off",
    );
    await page.getByLabel("New password").fill(ownPassword);
    await page.getByText("Strong", { exact: true }).waitFor();
    await page.getByRole("button", { name: "Save password" }).click();
    check(await appears(page.getByText("Password saved.")), "a strong password saves");
    await signOut(page);
    await openPasswordForm(page);
    await page.fill("#sign-in-email", ADMIN);
    await page.fill("#sign-in-password", password);
    await page.getByRole("button", { name: "Sign in with password" }).click();
    check(
      await appears(page.getByText("That email and password don't match. Sign in with Google, then set a password on Your account.")),
      "the old password is refused with the one message",
    );
    await ownPasswordStep(page, ADMIN, ownPassword);
    await page.getByRole("button", { name: "Use your security key", exact: true }).click();
    check(await page.waitForURL("**/dashboard").then(() => true, () => false), "the password, then the key, reaches the dashboard");
  }

  // Reset the second step: the Admin sets up a security key again at the next sign-in.
  await superPage.goto(`${base}/users`);
  await accounts.filter({ has: superPage.getByText(ADMIN, { exact: true }) }).getByRole("link").click();
  await superPage.getByRole("button", { name: "Reset second step" }).waitFor();
  await superPage.getByRole("button", { name: "Reset second step" }).click();
  await superPage.getByRole("dialog").getByRole("button", { name: "Reset second step" }).click();
  check(await appears(superPage.getByText("Second step reset.")), "Super Admin can reset an admin's second step");
  // Access tokens stay valid until they expire (15 minutes), but the reset ends the sign-in
  // itself (ACC-9): its next refresh is refused.
  {
    const { createClient } = await import("@supabase/supabase-js");
    const auth = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
      auth: { persistSession: false },
    }).auth;
    const { data } = await auth.refreshSession({ refresh_token: (await cookieSession(old)).refresh_token });
    check(!data.session, "after a reset, an old sign-in can't renew");
    await old.context().close();
  }
  const again = await (await browser.newContext()).newPage();
  await addVirtualKey(again);
  await again.goto(`${base}/login`);
  await openPasswordForm(again);
  await again.fill("#sign-in-email", ADMIN);
  await again.fill("#sign-in-password", ownPassword);
  await again.getByRole("button", { name: "Sign in with password" }).click();
  check(
    await appears(again.getByText("That email and password don't match. Sign in with Google, then set a password on Your account.")),
    "after a reset, the admin's password no longer signs in",
  );
  // Locally the test password stands in for Google.
  await restoreTestPassword();
  await passwordStep(again, ADMIN);
  check(
    (await again.locator("#two-factor-title").innerText()) === "Set up your security key",
    "after a reset, the next sign-in asks to set up a security key",
  );
  await again.getByLabel("Key name").fill("New key");
  await again.getByRole("button", { name: "Set up security key" }).click();
  check(
    await again.waitForURL("**/dashboard").then(() => true, () => false),
    "after a reset, the admin sets up a key and reaches the dashboard",
  );

  // Archive the signed-in Admin: their next page goes to sign-in. Then restore them for later runs.
  await superPage.goto(`${base}/users`);
  await accounts.filter({ has: superPage.getByText(ADMIN, { exact: true }) }).getByRole("link").click();
  await superPage.getByRole("button", { name: "Archive account" }).waitFor();
  await superPage.getByRole("button", { name: "Archive account" }).click();
  await superPage.getByRole("dialog").getByRole("button", { name: "Archive account" }).click();
  await superPage.waitForURL(`${base}/users`);
  await again.goto(`${base}/employees`);
  check(
    await again.waitForURL("**/login?error=no-access").then(() => true, () => false),
    "an archived admin loses access on their next page",
  );
  await superPage.goto(`${base}/users/archived`);
  await superPage.locator("main tbody tr", { has: superPage.getByText(ADMIN, { exact: true }) }).getByRole("button", { name: "Restore" }).click();
  await superPage.getByRole("dialog").getByRole("button", { name: "Restore account" }).click();
  await superPage.locator("main tbody tr", { has: superPage.getByText(ADMIN, { exact: true }) }).waitFor({ state: "detached" });
} finally {
  await browser.close();
  await removeTestAuthenticators();
  await restoreTestPassword([SUPER, ADMIN]);
}

// The test enrolls authenticators whose secrets only it knows. Remove them so
// a person signing in to these local accounts gets the QR setup, not a code
// prompt they can never answer. Their open sign-ins end first: a key can't be removed
// without a fresh tap while its account is signed in (ADR 0012). That clears the password too.
async function removeTestAuthenticators() {
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false },
  });
  const { data } = await admin.auth.admin.listUsers();
  for (const user of data.users.filter((u) => [SUPER, ADMIN].includes(u.email))) {
    await admin.rpc("clear_password_and_sessions", { p_user_id: user.id });
    const { data: factors } = await admin.auth.admin.mfa.listFactors({ userId: user.id });
    for (const factor of factors?.factors ?? []) {
      await admin.auth.admin.mfa.deleteFactor({ userId: user.id, id: factor.id });
    }
  }
  console.log("Removed the test authenticators from the local accounts.");
}

// The test gave the Admin their own password, and the clean-up clears passwords. Put back
// DEV_LOGIN_PASSWORD, so the local sign-in shortcut keeps working.
async function restoreTestPassword(emails = [ADMIN]) {
  const { createClient } = await import("@supabase/supabase-js");
  const admin = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SECRET_KEY, {
    auth: { persistSession: false },
  });
  const { data } = await admin.auth.admin.listUsers();
  for (const user of data.users.filter((u) => emails.includes(u.email))) {
    await admin.auth.admin.updateUserById(user.id, { password: authPassword(password) });
  }
  console.log(`Put back the test password for ${emails.join(" and ")}.`);
}

console.log(failures ? `\n${failures} check(s) failed` : "\nAll checks passed");
process.exit(failures ? 1 : 0);
