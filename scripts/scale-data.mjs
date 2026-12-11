// Adds about 120 fake employees and a full cutoff of their attendance, so the
// app can be measured at real size. Local Supabase only; every name is made up
// (SYS-9). Adds to the current data without a reset, and a second run adds
// nothing.
//
//   npm run db:scale [cutoff id] [last day to fill, YYYY-MM-DD]

import { createClient } from "@supabase/supabase-js";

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
const db = createClient(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });

const COUNT = 120;
const FIRST = ["Mark", "John", "Rey", "Jun", "Carlo", "Noel", "Ramon", "Jerome", "Grace", "Joy", "Cristina", "Lorna", "Rowena", "Nestor", "Ariel", "Mylene"];
const LAST = ["Dela Cruz", "Reyes", "Mendoza", "Aquino", "Villanueva", "Pascual", "Domingo", "Gonzales", "Torres", "Ramirez", "Aguilar", "Manalo", "Ocampo", "Santiago", "Bernardo"];
const MIDDLE = ["Abad", "Bautista", "Cortez", "Dizon", "Estrada", "Francisco"];
// Mostly laborers and drivers, as in the real company. Department and job
// designation ids come from the job_designations migration.
const dept = (d) => `00000000-0000-4000-b000-00000000000${d}`;
const job = (d, k) => [dept(d), `00000000-0000-4000-b100-0000000000${d}${k}`];
const JOBS = [
  job(5, 4), // Operations: Laborer
  job(5, 3), // Operations: Helper
  job(1, 3), // Logistics: Driver
  job(5, 3), // Operations: Helper
  job(8, 3), // Production: Project Coordinator
  job(3, 3), // Sales: Document Processor
  job(5, 4), // Operations: Laborer
  job(2, 2), // Finance and Accounting: Finance Assistant
];
const DRIVER = job(1, 3)[1];

const pad = (n, w) => String(n).padStart(w, "0");
const employees = Array.from({ length: COUNT }, (_, i) => {
  const n = i + 1;
  const [department_id, job_designation_id] = JOBS[i % JOBS.length];
  return {
    id: `00000000-0000-4000-e000-${pad(n, 12)}`,
    employee_no: `AEP-20${pad(18 + (i % 8), 2)}-${100 + n}`,
    first_name: FIRST[i % FIRST.length],
    middle_name: MIDDLE[i % MIDDLE.length],
    last_name: LAST[Math.floor(i / FIRST.length) % LAST.length],
    department_id,
    job_designation_id,
    hire_date: `20${pad(18 + (i % 8), 2)}-${pad((i % 12) + 1, 2)}-01`,
    status: i % 40 === 39 ? "separated" : i % 30 === 29 ? "on_leave" : "active",
    // A separated employee needs a last day of work and a reason (REC-5).
    separated_on: i % 40 === 39 ? "2026-06-30" : null,
    separation_reason: i % 40 === 39 ? "resigned" : null,
    employment_type: i % 15 === 14 ? "project_based" : "regular",
  };
});
// Everyone has a rate of their own (PAY-2), from ₱650 to ₱750.
const rates = employees.map((e, i) => ({ id: `00000000-0000-4000-f000-${pad(i + 1, 12)}`, employee_id: e.id, daily_rate: 650 + (i % 5) * 25, effective_date: "2026-01-01" }));

const check = (what, { error }) => {
  if (error) {
    console.error(`Couldn't add ${what}: ${error.message}`);
    process.exit(1);
  }
};
// Attendance for the open cutoff: every working day, mostly present.
const today = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Manila" }).format(new Date());
const [, , cutoffId, lastDay] = process.argv;
const openCutoffs = db.from("cutoffs").select("id, period_start, period_end").is("archived_at", null).eq("status", "open");
const { data: cutoff, error: cutoffError } = await (cutoffId
  ? openCutoffs.eq("id", cutoffId)
  : openCutoffs.lte("period_start", today).gte("period_end", today)).maybeSingle();
check("the cutoff lookup", { error: cutoffError });
if (!cutoff) {
  console.error(cutoffId ? "Choose an open cutoff." : `No open cutoff covers today (${today}). Create one on Payroll, then run this again.`);
  process.exit(1);
}

check("employees", await db.from("employees").upsert(employees, { onConflict: "id", ignoreDuplicates: true }));
check("archived benchmark employees", await db.from("employees").update({ archived_at: null })
  .in("id", employees.map((employee) => employee.id)).not("archived_at", "is", null));
check("rates", await db.from("employee_rates").upsert(rates, { onConflict: "id", ignoreDuplicates: true }));

const [{ data: settings }, { data: holidays }] = await Promise.all([
  db.from("payroll_settings").select("rest_days, work_start, morning_end, afternoon_start, work_end").single(),
  db.from("holidays").select("holiday_date").is("archived_at", null).gte("holiday_date", cutoff.period_start).lte("holiday_date", cutoff.period_end),
]);
const off = new Set((holidays ?? []).map((h) => h.holiday_date));
const workDays = [];
for (let d = new Date(`${cutoff.period_start}T00:00:00Z`); d <= new Date(`${cutoff.period_end}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + 1)) {
  const iso = d.toISOString().slice(0, 10);
  if (!settings.rest_days.includes(d.getUTCDay()) && !off.has(iso) && (!lastDay || iso <= lastDay)) workDays.push(iso);
}

const taken = new Set();
for (let from = 0; ; from += 1000) {
  const { data, error } = await db
    .from("attendance_days")
    .select("employee_id, work_date")
    .is("archived_at", null)
    .gte("work_date", cutoff.period_start)
    .lte("work_date", cutoff.period_end)
    .order("id")
    .range(from, from + 999);
  check("attendance", { error });
  for (const r of data) taken.add(`${r.employee_id}|${r.work_date}`);
  if (data.length < 1000) break;
}

const rows = [];
employees.forEach((e, i) => {
  if (e.status === "separated") return;
  workDays.forEach((date, j) => {
    if (taken.has(`${e.id}|${date}`)) return;
    const k = (i * 7 + j * 3) % 50;
    const status = e.status === "on_leave" || k === 0 ? "absent" : k === 1 ? "half_day" : "present";
    const late = k === 3 ? "07:55" : settings.work_start;
    // A driver's day is a field day: one time in and one time out (ATT-6).
    const field = e.job_designation_id === DRIVER;
    rows.push({
      employee_id: e.id,
      work_date: date,
      status,
      // Both sessions on a present day, the morning only on a half day.
      morning_in: status === "absent" ? null : status === "present" ? late : settings.work_start,
      morning_out: status === "absent" || field ? null : settings.morning_end,
      afternoon_in: status === "present" && !field ? settings.afternoon_start : null,
      afternoon_out: status === "present" ? settings.work_end : field && status === "half_day" ? settings.morning_end : null,
      source: "manual",
    });
  });
});
for (let i = 0; i < rows.length; i += 500) check("attendance", await db.from("attendance_days").insert(rows.slice(i, i + 500)));

const { count } = await db.from("employees").select("id", { count: "exact", head: true }).is("archived_at", null);
console.log(`Employees: ${count}. Added ${rows.length} attendance days to ${cutoff.period_start} – ${cutoff.period_end} (${workDays.length} working days).`);
