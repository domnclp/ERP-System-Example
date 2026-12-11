// Times the seven speed-check clicks against a running build, and how much
// JavaScript each signed-in page ships. Fails when a click's median is over
// 150 ms. Local Supabase only: it changes fake rows from scripts/scale-data.mjs
// and puts each one back afterwards. It never resets data.
//
//   npm run db:scale        (once)
//   Serve a production build on port 3000 (see documentation/SETUP.md).
//   npm run time:clicks -- http://localhost:3000
//
// Edge opens with its own profile in .speed-profile/. The first time, sign in
// there yourself as the Super Admin; later runs reuse that sign-in. The script
// never types a password or an authenticator code.

import { chromium } from "playwright-core";
import { decideLocalRequests } from "./decide-local-requests.mjs";
import { createClient } from "@supabase/supabase-js";

const base = process.argv[2] ?? "http://localhost:3000";
const RUNS = 3;
const BUDGET_MS = 150;

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) {
  console.error(`Refusing to run: ${url || "NEXT_PUBLIC_SUPABASE_URL is empty"} is not local Supabase.`);
  process.exit(1);
}
// Only for putting fake rows back between runs, never timed.
const db = createClient(url, process.env.SUPABASE_SECRET_KEY ?? "", { auth: { autoRefreshToken: false, persistSession: false } });

const EMPLOYEE = "00000000-0000-4000-e000-000000000001"; // AEP-2018-101, from scale-data.mjs
const ARCHIVE_EMPLOYEE = "00000000-0000-4000-e000-000000000040"; // Separated fixture with no attendance.
const FAKE = Array.from({ length: 120 }, (_, i) => `00000000-0000-4000-e000-${String(i + 1).padStart(12, "0")}`);
const HOLIDAY_DATE = "2027-03-03";

// The open cutoff covering today: the one scale-data.mjs fills.
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
const cutoffId = process.argv[3];
const openCutoffs = db.from("cutoffs").select("id, period_start, period_end").is("archived_at", null).eq("status", "open");
const { data: cutoff, error: cutoffError } = await (cutoffId
  ? openCutoffs.eq("id", cutoffId)
  : openCutoffs.lte("period_start", today).gte("period_end", today)).maybeSingle();
if (cutoffError) throw cutoffError;
if (!cutoff) {
  console.error(cutoffId ? "Choose an open cutoff." : `No open cutoff covers today (${today}). Create one and run npm run db:scale first.`);
  process.exit(1);
}

const rateDate = cutoff.period_start;
const context = await chromium.launchPersistentContext(".speed-profile", { channel: "msedge", headless: false, viewport: { width: 1280, height: 900 } });
const page = context.pages()[0] ?? (await context.newPage());
context.setDefaultTimeout(30_000);

await page.goto(`${base}/dashboard`);
if (!page.url().includes("/dashboard")) {
  console.log("Sign in as the Super Admin in the Edge window. Waiting up to 5 minutes…");
  await page.waitForURL("**/dashboard", { timeout: 5 * 60_000 });
}

// Each page is loaded with waitUntil "networkidle" before its click. Otherwise the
// click lands while Next.js prefetches the sidebar's links, queues behind those
// renders on the one local server, and times 100 ms too slow at random.
//
// From the click to the server's answer showing on screen. Playwright's
// "response finished" event doesn't always fire for a Server Action's
// streamed response, so the clock stops on what the admin sees.
async function timeClick(locator, shown) {
  const start = performance.now();
  await locator.click();
  const refused = page.getByRole("alert").filter({ hasText: /\S/ }).first();
  await shown.or(refused).first().waitFor();
  if (await refused.isVisible()) throw new Error(`the app said: ${await refused.innerText()}`);
  return performance.now() - start;
}
const confirmButton = (name) => page.getByRole("dialog").getByRole("button", { name, exact: true });
const status = (text) => page.getByRole("status").filter({ hasText: text }).first();
const must = async (what, p) => {
  const { error } = await p;
  if (error) throw new Error(`Couldn't put back ${what}: ${error.message}`);
};

const clicks = [
  {
    name: "Archive an employee",
    async run() {
      await page.goto(`${base}/employees/${ARCHIVE_EMPLOYEE}`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Archive employee" }).click();
      return timeClick(confirmButton("Archive employee"), page.getByRole("button", { name: "Restore employee" }));
    },
  },
  {
    name: "Restore the employee",
    async run() {
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Restore employee" }).click();
      return timeClick(confirmButton("Restore employee"), page.getByRole("button", { name: "Archive employee" }));
    },
  },
  {
    name: "Add a rate",
    async run() {
      await page.goto(`${base}/employees/${EMPLOYEE}`, { waitUntil: "networkidle" });
      await page.getByLabel("Daily rate (₱)").fill("725");
      await page.locator("input[name=effectiveDate]").evaluate((el, iso) => (el.value = iso), rateDate);
      const ms = await timeClick(page.getByRole("button", { name: "Add rate" }), status("Rate added."));
      await must("the rate", db.from("employee_rates").update({ archived_at: new Date().toISOString() }).eq("employee_id", EMPLOYEE).eq("effective_date", rateDate).is("archived_at", null));
      return ms;
    },
  },
  {
    name: "Save one attendance day",
    async run() {
      await page.goto(`${base}/attendance/cutoffs/${cutoff.id}/employees/${EMPLOYEE}`, { waitUntil: "networkidle" });
      const select = page.locator("tbody select[id$='-status']:enabled").first();
      await select.selectOption((await select.inputValue()) === "present" ? "half_day" : "present");
      return timeClick(page.getByRole("button", { name: "Save", exact: true }), status("Saved"));
    },
  },
  {
    name: "Fill in present days",
    async run() {
      // Clear the last working day's present rows for the fake employees, so there's
      // something to fill. Only present rows: Fill puts exactly those back.
      const { data: last } = await db.from("attendance_days").select("work_date").in("employee_id", FAKE).is("archived_at", null).gte("work_date", cutoff.period_start).lte("work_date", cutoff.period_end).order("work_date", { ascending: false }).limit(1).single();
      await must("attendance", db.from("attendance_days").update({ archived_at: new Date().toISOString() }).in("employee_id", FAKE).eq("work_date", last.work_date).eq("status", "present").is("archived_at", null));
      await page.goto(`${base}/attendance/cutoffs/${cutoff.id}`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Fill in present days" }).click();
      return timeClick(confirmButton("Fill in present days"), status("Filled"));
    },
  },
  {
    name: "Send for review",
    async run() {
      decideLocalRequests([cutoff.id]);
      await page.goto(`${base}/payroll/cutoffs/${cutoff.id}`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Send for review" }).click();
      return timeClick(page.getByRole("dialog").getByRole("button", { name: /^Send .* for review$/ }), status("Sent for review"));
    },
  },
  {
    name: "Approve payroll",
    async run() {
      await page.reload({ waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Approve payroll" }).click();
      const ms = await timeClick(page.getByRole("dialog").getByRole("button", { name: /^Approve / }), status("Approved."));
      // Back to Open the way the app goes: Approved, then In review, then Open.
      await must("the cutoff", db.from("cutoffs").update({ status: "in_review", status_note: "Speed check" }).eq("id", cutoff.id));
      await must("the cutoff", db.from("cutoffs").update({ status: "open", status_note: "Speed check" }).eq("id", cutoff.id));
      return ms;
    },
  },
  {
    name: "Add a holiday",
    async run() {
      await page.goto(`${base}/payroll/holidays`, { waitUntil: "networkidle" });
      await page.getByRole("button", { name: "Add holiday" }).click();
      await page.getByLabel("Name").fill("Speed check");
      // The date is a calendar picker; set the value it submits instead of
      // paging months ahead. Nothing re-renders the form before the click.
      await page.locator("form input[name=date]").evaluate((el, iso) => (el.value = iso), HOLIDAY_DATE);
      const ms = await timeClick(page.locator("form").getByRole("button", { name: "Add holiday" }), status("Speed check added."));
      await must("the holiday", db.from("holidays").update({ archived_at: new Date().toISOString() }).eq("holiday_date", HOLIDAY_DATE).is("archived_at", null));
      return ms;
    },
  },
];

const times = new Map(clicks.map((c) => [c.name, []]));
let current = "";
try {
  for (let run = 0; run < RUNS; run++) {
    for (const c of clicks) {
      current = c.name;
      const ms = await c.run();
      times.get(c.name).push(ms);
      console.log(`Run ${run + 1}: ${c.name} ${Math.round(ms)} ms`);
    }
  }
} catch (e) {
  console.error(`Stopped at "${current}": ${e.message}`);
  console.error("A fake row may be left changed; the next run or npm run db:reset puts it right.");
  await context.close();
  process.exit(1);
}

// JavaScript a first visit downloads, compressed, with the browser cache off.
const cdp = await context.newCDPSession(page);
await cdp.send("Network.enable");
await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
// Bytes over the wire per script, from the browser itself; Playwright's sizes() can be -1.
const scriptIds = new Set();
let bytes = 0;
cdp.on("Network.responseReceived", (e) => e.type === "Script" && scriptIds.add(e.requestId));
cdp.on("Network.loadingFinished", (e) => scriptIds.has(e.requestId) && (bytes += e.encodedDataLength));
const pages = {
  Dashboard: "/dashboard",
  Employees: "/employees",
  Employee: `/employees/${EMPLOYEE}`,
  "Attendance cutoff": `/attendance/cutoffs/${cutoff.id}`,
  "Payroll cutoff": `/payroll/cutoffs/${cutoff.id}`,
};
const js = {};
for (const [name, path] of Object.entries(pages)) {
  bytes = 0;
  await page.goto(base + path, { waitUntil: "networkidle" });
  js[name] = Math.round(bytes / 1024);
}
await context.close();

const median = (xs) => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
let failed = 0;
console.log(`\n| Click | Median ms | Slowest ms | Under ${BUDGET_MS} ms |\n|---|---|---|---|`);
for (const [name, xs] of times) {
  const m = median(xs);
  if (m > BUDGET_MS) failed++;
  console.log(`| ${name} | ${Math.round(m)} | ${Math.round(Math.max(...xs))} | ${m > BUDGET_MS ? "no" : "yes"} |`);
}
console.log("\n| Page | JavaScript, compressed |\n|---|---|");
for (const [name, kb] of Object.entries(js)) console.log(`| ${name} | ${kb} KB |`);
console.log(failed ? `\n${failed} of ${times.size} clicks are over ${BUDGET_MS} ms.` : `\nEvery click is under ${BUDGET_MS} ms.`);
process.exit(failed ? 1 : 0);
