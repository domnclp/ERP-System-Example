// Checks Payroll's Menu against a running build: its groups and items in
// order, that each link opens its page, that the old Exports and All downloads
// addresses land on Reports & Exports, that Attendance has no Menu, that the day strip is on the
// Dashboard only, the totals donut, and the payslip peek
// on the register. Then it screenshots the totals cards, the peek, and the seven pages the Menu opens
// at 1440 and 390 px wide, light and dark.
// It only reads: no data changes, no reset.
//
//   Serve a production build on port 3000 (see documentation/SETUP.md).
//   npm run check:payroll-menu -- http://localhost:3000 before
//
// The last argument names the screenshot folder under
// .scratch/payroll-menu/screenshots/. Edge opens with the timing script's
// profile in .speed-profile/; sign in there yourself as the Super Admin the
// first time. The script never types a password or an authenticator code.
// Payroll needs a current cutoff, so Settings opens with that cutoff.

import { mkdir } from "node:fs/promises";
import { chromium } from "playwright-core";

const base = process.argv[2] ?? "http://localhost:3000";
const shots = `.scratch/payroll-menu/screenshots/${process.argv[3] ?? "latest"}`;

const MENU = ["Reports & Exports", "Holidays", "Deductions", "Settings"];
// Menu link → the page it opens, by its browser tab title.
const LINKS = {
  "Reports & Exports": ["/payroll/reports", "Reports & Exports"],
  Holidays: ["/payroll/holidays", "Holidays"],
  Settings: ["/payroll/settings", "Payroll settings"],
  Deductions: ["/payroll/deductions", "Deductions"],
};
const PAGES = [
  ["reports", "/payroll/reports"],
  ["13th-month", "/payroll/reports/thirteenth-month"],
  ["remittances", "/payroll/reports/remittances"],
  ["bir-2316", "/payroll/reports/certificates"],
  ["holidays", "/payroll/holidays"],
  ["settings", "/payroll/settings"],
  ["deductions", "/payroll/deductions"],
];

const context = await chromium.launchPersistentContext(".speed-profile", { channel: "msedge", headless: false, viewport: { width: 1440, height: 900 } });
const page = context.pages()[0] ?? (await context.newPage());
context.setDefaultTimeout(30_000);

await page.goto(`${base}/dashboard`);
if (!page.url().includes("/dashboard")) {
  console.log("Sign in as the Super Admin in the Edge window. Waiting up to 5 minutes…");
  await page.waitForURL("**/dashboard", { timeout: 5 * 60_000 });
}

const failures = [];
const check = (ok, what) => {
  console.log(`${ok ? "ok  " : "FAIL"} ${what}`);
  if (!ok) failures.push(what);
};
// The page's own Menu, not the sidebar's Menu button on phones.
const menuButton = () => page.locator("main").getByRole("button", { name: "Menu", exact: true });
async function openMenu() {
  await page.goto(`${base}/payroll`, { waitUntil: "networkidle" });
  if (!(await menuButton().count())) return null;
  await menuButton().click();
  return page.locator(`[id="${await menuButton().getAttribute("aria-controls")}"]`);
}

const menu = await openMenu();
check(Boolean(menu), "Payroll's header has a Menu button");
if (menu) {
  const items = (await menu.locator(":scope > *").allInnerTexts()).map((t) => t.trim()).filter(Boolean);
  check(MENU.every((m, i) => items[i] === m), `Menu reads ${MENU.join(", ")} … (got ${items.join(", ")})`);
}

for (const [label, [path, title]] of Object.entries(LINKS)) {
  const m = await openMenu();
  const link = m?.getByRole("link", { name: label, exact: true });
  if (!m || !(await link.count())) {
    check(false, `Menu has a ${label} link`);
    continue;
  }
  await link.click();
  // The tab title streams in after the address changes.
  await page.waitForFunction((t) => document.title.startsWith(`${t} ·`), title, { timeout: 10_000 }).catch(() => {});
  const tab = await page.title();
  check(page.url().endsWith(path) && tab.startsWith(`${title} ·`), `${label} opens ${path}, "${title}" (got ${new URL(page.url()).pathname}, "${tab}")`);
}

for (const from of ["/payroll/exports", "/payroll/downloads"]) {
  const old = await page.request.get(`${base}${from}`, { maxRedirects: 0 });
  check(old.status() === 308 && old.headers().location === "/payroll/reports", `${from} redirects permanently to /payroll/reports (got ${old.status()} ${old.headers().location ?? ""})`);
}

await page.goto(`${base}/attendance`, { waitUntil: "networkidle" });
check((await menuButton().count()) === 0, "Attendance has no Menu");

// The day strip is on the Dashboard only (DES-10).
const strip = () => page.locator("main section[aria-label='Days in this cutoff']:visible");
check((await strip().count()) === 0, "Attendance has no day strip");
await page.goto(`${base}/payroll`, { waitUntil: "networkidle" });
check((await strip().count()) === 0, "Payroll has no day strip");
await page.goto(`${base}/dashboard`, { waitUntil: "networkidle" });
await strip().waitFor({ timeout: 10_000 }).catch(() => {});
// Payroll needs a current cutoff (above), so the Dashboard must show its strip.
check((await strip().count()) === 1, "The Dashboard shows the current cutoff's day strip");

// The deductions donut (DES-12): pointing at a slice puts its amount in the
// middle, and Escape clears it. The fake cutoff has deductions, so it must show.
await mkdir(shots, { recursive: true });
await page.goto(`${base}/payroll`, { waitUntil: "networkidle" });
const donut = page.locator("main [role=group][aria-label='Deductions by kind']:visible");
check((await donut.count()) === 1, "The cutoff's totals show the deductions donut");
if ((await donut.count()) === 1) {
  const middle = donut.locator("xpath=following-sibling::div[1]");
  const total = await middle.innerText();
  // The first slice starts at the top; point halfway along it, mid-ring (the
  // middle of its bounding box can fall in the hole).
  const slice = donut.locator("[data-part]").first();
  const [, amount, percent] = (await slice.getAttribute("aria-label")).split(", ");
  const box = await donut.boundingBox();
  const turn = (parseFloat(percent) / 200) * 2 * Math.PI;
  const r = (65 / 176) * box.width;
  await page.mouse.move(box.x + box.width / 2 + r * Math.sin(turn), box.y + box.height / 2 - r * Math.cos(turn));
  await page.waitForTimeout(300);
  check((await middle.innerText()).startsWith(amount) && total.includes("total deductions"), `Pointing at a slice shows its amount in the donut's middle (${amount})`);
  await page.screenshot({ path: `${shots}/totals-cards-donut.png`, clip: await page.locator("section[aria-label=Totals]:visible").boundingBox() });
  await page.keyboard.press("Escape");
  await page.mouse.move(0, 0);
  await page.waitForTimeout(300);
  check((await middle.innerText()) === total, "Escape and leaving the donut bring back the total");
}

// The payslip peek (DES-11): a click opens it beside the register, ↓ moves it,
// Back closes it, "[" keeps it on the previous cutoff, and a phone gets the
// full payslip page.
// The visible one: Next keeps the cutoff page left behind in the DOM, hidden.
const peek = page.getByRole("complementary", { name: /^Payslip:/ });
const rowIds = () => page.locator("#register:visible tr[data-row]").evaluateAll((rows) => rows.map((r) => r.dataset.row));
const payslipParam = () => new URL(page.url()).searchParams.get("payslip");
async function openPeek() {
  await page.goto(`${base}/payroll`, { waitUntil: "networkidle" });
  await page.locator("#register:visible tr[data-row] a").first().click();
  await peek.waitFor({ timeout: 5_000 }).catch(() => {});
}

await page.setViewportSize({ width: 1440, height: 900 });
await openPeek();
const [first, second] = await rowIds();
check((await peek.isVisible()) && payslipParam() === first && new URL(page.url()).pathname === "/payroll", "A click on a name opens the payslip peek, with ?payslip= in the address");
const name = await peek.locator("h2").innerText();
check(
  (await peek.getByRole("heading", { name: "Adjustments / others", exact: true }).count()) === 1 &&
    !(await peek.locator("h2").locator("xpath=..").innerText()).includes("Net pay"),
  "The peek's header has only the name, and the payslip shows Adjustments / others",
);
for (const scheme of ["light", "dark"]) {
  await page.evaluate((s) => (document.documentElement.dataset.theme = s), scheme);
  await page.waitForTimeout(700);
  await page.screenshot({ path: `${shots}/payslip-peek-1440-${scheme}.png`, fullPage: true });
}
await page.evaluate(() => delete document.documentElement.dataset.theme);
if (second) {
  await page.keyboard.press("ArrowDown");
  await page.waitForFunction((id) => new URL(location.href).searchParams.get("payslip") === id, second, { timeout: 5_000 }).catch(() => {});
  check(payslipParam() === second && (await page.locator(`#register:visible tr[data-row="${second}"]`).getAttribute("aria-current")) === "true", "↓ moves the peek and the highlight to the next row");
}
await page.goBack();
await page.waitForFunction(() => !new URL(location.href).searchParams.has("payslip"), null, { timeout: 5_000 }).catch(() => {});
// The peek slides out before it leaves the page.
await peek.waitFor({ state: "hidden", timeout: 2_000 }).catch(() => {});
check(!payslipParam() && new URL(page.url()).pathname === "/payroll" && !(await peek.isVisible()), "Back closes the peek and stays on the cutoff");

await openPeek();
// "[" to the previous cutoff, or "]" when this is the first one.
const key = (await page.getByRole("button", { name: "Previous cutoff" }).isEnabled())
  ? "["
  : (await page.getByRole("button", { name: "Next cutoff" }).isEnabled())
    ? "]"
    : null;
if (key) {
  await page.locator("h1").click(); // Away from the peek's buttons, so the key reaches the page.
  await page.keyboard.press(key);
  await page.waitForURL("**/payroll/cutoffs/**", { timeout: 10_000 }).catch(() => {});
  // The register streams in after the page loads.
  await page.locator("#register:visible").waitFor({ timeout: 15_000 }).catch(() => {});
  await peek.waitFor({ timeout: 5_000 }).catch(() => {});
  const kept = payslipParam() === first && (await peek.isVisible()) && (await peek.locator("h2").innerText()) === name;
  // The fake data has every employee on every cutoff, so the peek must follow.
  check(kept, `"${key}" keeps the peek on ${name.replace(/^Payslip:\s*/, "")} (got ?payslip=${payslipParam() ?? "none"})`);
} else console.log("skip Changing cutoff: there's only one cutoff");

await page.setViewportSize({ width: 390, height: 900 });
await page.goto(`${base}/payroll`, { waitUntil: "networkidle" });
await page.locator("#register:visible tr[data-row] a").first().click();
await page.waitForURL("**/payslips/**", { timeout: 10_000 }).catch(() => {});
check(page.url().includes(`/payslips/${first}`), "At 390px a click opens the full payslip page");
await page.goto(`${base}/payroll?payslip=${first}`, { waitUntil: "networkidle" });
await page.locator("#register:visible").waitFor({ timeout: 15_000 }).catch(() => {});
await page.keyboard.press("ArrowDown");
await page.waitForTimeout(500);
check(!(await peek.isVisible()) && payslipParam() === first, "At 390px a shared peek link shows no peek, and ↓ leaves the address alone");

// The admin's saved theme is applied once the page loads, so the theme is set
// on the page after that. Nothing is saved to the account.
for (const scheme of ["light", "dark"]) {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 900 });
    for (const [name, path] of PAGES) {
      await page.goto(`${base}${path}`, { waitUntil: "networkidle" });
      await page.evaluate((s) => (document.documentElement.dataset.theme = s), scheme);
      // Colours fade between themes; wait, or dark shots catch them half-way.
      await page.waitForTimeout(700);
      await page.screenshot({ path: `${shots}/${name}-${width}-${scheme}.png`, fullPage: true });
    }
  }
}
console.log(`Saved ${PAGES.length * 4} screenshots to ${shots}/`);

await context.close();
if (failures.length) {
  console.error(`\n${failures.length} check(s) failed.`);
  process.exit(1);
}
console.log("\nAll checks passed.");
