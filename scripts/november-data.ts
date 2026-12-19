// Nov 1–15 approved and locked, Nov 16–30 Open, 120 FAKE employees, no requests
// waiting. Local Supabase only (SYS-9). Run right after a reset and after the
// seed's 14 employees are removed:
//
//   npm run db:reset
//   npm run db:november
//
// Runs under Vitest only to load the app's TypeScript with its "@" alias.

import { execFileSync } from "node:child_process";
import { decideLocalRequests } from "./decide-local-requests.mjs";
import { createClient } from "@supabase/supabase-js";
import { test, vi } from "vitest";
import { toSaved } from "@/lib/payslip";
import type { Database } from "@/lib/supabase/database.types";
import { loadCutoffPayroll } from "@/app/(app)/payroll/payslips";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw new Error(`Refusing to run: ${url || "NEXT_PUBLIC_SUPABASE_URL is empty"} is not local Supabase.`);
if (!secretKey) throw new Error("SUPABASE_SECRET_KEY is missing from .env.local.");
const db = createClient<Database>(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db }));

const ok = <T>(what: string, r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(`Couldn't ${what}: ${r.error.message}`);
  return r.data as NonNullable<T>;
};
const scale = (...args: string[]) => execFileSync("node", ["--env-file=.env.local", "scripts/scale-data.mjs", ...args], { stdio: "inherit" });
const digits = (n: number, len: number) => String(n * 7919 + 13).padStart(len, "0").slice(-len);

test("November: Nov 1–15 locked, Nov 16–30 open", async () => {
  const live = ok("check the database", await db.from("cutoffs").select("id").is("archived_at", null).limit(1));
  if (live.length) throw new Error("There are cutoffs already. Run npm run db:reset first (it wipes local data).");

  const add = async (start: string, end: string, payDay: string, half: "first" | "month_end") =>
    ok("add a cutoff", await db.from("cutoffs").insert({ period_start: start, period_end: end, pay_day: payDay, pay_month: "2026-11-01", half })
      .select("id, period_start, period_end, pay_month, half, status").single());
  const first = await add("2026-11-01", "2026-11-15", "2026-11-20", "first");
  const second = await add("2026-11-16", "2026-11-30", "2026-12-05", "month_end");

  // The employees (and Nov 1–15's attendance), then Nov 16–20's.
  scale(first.id);
  scale(second.id, "2026-11-20");

  // The absences create requests; decide them all, so none is waiting.
  decideLocalRequests([first.id, second.id]);

  // Government IDs, so no payslip is blocked at approval.
  const staff = ok("read employees", await db.from("employees").select("id, employee_no").is("archived_at", null));
  for (const e of staff) {
    const n = Number(e.employee_no.replace(/\D/g, ""));
    ok("add IDs", await db.from("employee_private").upsert({
      employee_id: e.id,
      sss_no: `34-${digits(n, 7)}-${digits(n, 1)}`, philhealth_no: `12-${digits(n, 9)}-${digits(n, 1)}`,
      pagibig_no: `1210-${digits(n, 4)}-${digits(n + 1, 4)}`, tin: `${digits(n, 3)}-${digits(n + 1, 3)}-${digits(n + 2, 3)}-000`,
    }));
  }

  // Approve and lock Nov 1–15, as approveCutoff does.
  ok("send for review", await db.from("cutoffs").update({ status: "in_review" }).eq("id", first.id));
  const payroll = await loadCutoffPayroll({ ...first, status: "in_review" }, { live: true });
  if (!payroll?.rows.length) throw new Error("No payslips for Nov 1–15.");
  if (payroll.summary.blocked.length) throw new Error(`Blocked: ${payroll.summary.blocked.map((e) => e.first_name).join(", ")}`);
  ok("save payslips", await db.from("payslips").insert(payroll.rows.map((r) => ({
    cutoff_id: first.id, employee_id: r.employee.id, lines: toSaved(r.payslip), gross: r.payslip.gross.toNumber(), net: r.payslip.net.toNumber(),
  }))));
  ok("approve", await db.from("cutoffs").update({ status: "approved" }).eq("id", first.id));
  ok("lock", await db.from("cutoffs").update({ status: "locked" }).eq("id", first.id));

  console.log(`Saved ${payroll.rows.length} payslips for Nov 1–15 (locked). Nov 16–30 is Open.`);
});
