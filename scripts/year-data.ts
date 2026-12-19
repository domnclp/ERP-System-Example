// A full year of FAKE payroll for testing the reports: 100 employees with every
// detail filled in, every half-month cutoff from January to Dec 16–31, attendance with overtime, late,
// undertime, leave, holiday and rest-day work, cash advances and adjustments.
// Dec 16–31 is Open with plain present days, so it has no requests waiting.
// Every cutoff before it (Jan 1 to Dec 15) is approved and locked with payslips the app itself computes
// (loadCutoffPayroll and toSaved, as approveCutoff does), so the reports read
// real saved payslips. January to November are remitted and filed. Local Supabase only; every name and number is made up
// (SYS-9). Run it right after a reset:
//
//   npm run db:reset
//   npm run db:year
//
// It runs under Vitest only to load the app's TypeScript with its "@" alias.

import { decideLocalRequests } from "./decide-local-requests.mjs";
import { createClient } from "@supabase/supabase-js";
import Decimal from "decimal.js";
import { randomUUID } from "node:crypto";
import { expect, test, vi } from "vitest";
import { MAX_PAY_INTERVAL_DAYS, addDays } from "@/lib/cutoffs";
import { todayInManila } from "@/lib/dates";
import { unitPrice } from "@/lib/inventory";
import { peso } from "@/lib/money";
import { selectAll } from "@/lib/select-all";
import { toSaved } from "@/lib/payslip";
import type { Database } from "@/lib/supabase/database.types";
import { loadCutoffPayroll, loadSavedPayslips } from "@/app/(app)/payroll/payslips";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL ?? "";
const secretKey = process.env.SUPABASE_SECRET_KEY ?? "";
if (!/^http:\/\/(127\.0\.0\.1|localhost):/.test(url)) throw new Error(`Refusing to run: ${url || "NEXT_PUBLIC_SUPABASE_URL is empty"} is not local Supabase.`);
if (!secretKey) throw new Error("SUPABASE_SECRET_KEY is missing from .env.local.");
const db = createClient<Database>(url, secretKey, { auth: { autoRefreshToken: false, persistSession: false } });

// The app's loaders read through the secret-key client instead of a session.
vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: async () => db }));

const YEAR_START = "2026-01-01";
const OPEN_START = "2026-12-16";
// Filled up to yesterday, so no day of the open cutoff is empty and waiting as an absence (ATT-6).
// shortcut: stops at Dec 31; move the open cutoff when the default data should be in a later one.
const YESTERDAY = addDays(todayInManila(), -1);
const LAST_ENTERED = YESTERDAY < "2026-12-31" ? YESTERDAY : "2026-12-31";
const COUNT = 100;

const ok = <T>(what: string, r: { data: T; error: { message: string } | null }) => {
  if (r.error) throw new Error(`Couldn't ${what}: ${r.error.message}`);
  return r.data as NonNullable<T>;
};

// Same input, same "random" number, so every run builds the same year.
function roll(key: string) {
  let h = 2166136261;
  for (let i = 0; i < key.length; i++) h = Math.imul(h ^ key.charCodeAt(i), 16777619);
  return (h >>> 0) % 1000;
}
const digits = (key: string, n: number) => Array.from({ length: n }, (_, i) => roll(`${key}${i}`) % 10).join("");

const dept = (n: number) => `00000000-0000-4000-b000-00000000000${n}`;
const emp = (n: number) => `00000000-0000-4000-d000-${String(n).padStart(12, "0")}`;
type Person = {
  n: number; first: string; middle: string; last: string; dept: number; job: string;
  type: "regular" | "contractual" | "project_based"; hire: string; rates: [string, number][];
  sex?: "female" | "male"; status?: "active" | "separated"; lastDay?: string; driver?: boolean; missing?: ("sss_no" | "philhealth_no" | "pagibig_no" | "tin")[];
};
// 15 handwritten people for the special cases, then generated ones up to 100. Rates:
// 75 on the ₱645 minimum (Wage Order IV-A-23), 15 from ₱650 to ₱950 and 10 from
// ₱1,000 to ₱2,000. 10 are contractual or project-based. The seed people
// (AEP-2018-001 to AEP-2023-002) are changed; the rest are added.
const PEOPLE: Person[] = [
  { n: 1, first: "Maria", middle: "Reyes", last: "Santos", dept: 2, job: "Finance Assistant", type: "regular", hire: "2021-03-15", rates: [["2026-01-01", 1100]] },
  { n: 2, first: "Jose", middle: "Cruz", last: "Bautista", dept: 2, job: "Finance Head", type: "regular", hire: "2020-07-01", rates: [["2026-01-01", 1600]] },
  { n: 3, first: "Ana", middle: "Lim", last: "Garcia", dept: 3, job: "Document Processor", type: "regular", hire: "2023-01-09", rates: [["2026-01-01", 900]] },
  { n: 7, first: "Liza", middle: "Ramos", last: "Castillo", dept: 5, job: "Operations Manager", type: "regular", hire: "2023-06-26", rates: [["2026-01-01", 1900]] },
  { n: 9, first: "Edgar", middle: "Salazar", last: "Rivera", dept: 5, job: "Laborer", type: "regular", hire: "2021-08-30", rates: [["2026-01-01", 645]] },
  { n: 12, first: "Arnel", middle: "Valdez", last: "Soriano", dept: 5, job: "Helper", type: "regular", hire: "2020-04-27", rates: [["2026-01-01", 645]], status: "separated", lastDay: "2026-06-30" },
  { n: 14, first: "Ricardo", middle: "Mercado", last: "Tolentino", dept: 1, job: "Driver", type: "regular", hire: "2018-06-18", rates: [["2026-01-01", 750]], driver: true },
  { n: 15, first: "Danilo", middle: "Fernandez", last: "Lopez", dept: 1, job: "Driver", type: "regular", hire: "2021-02-01", rates: [["2026-01-01", 645]], driver: true },
  { n: 20, first: "Carlo", middle: "Abad", last: "Mendoza", dept: 5, job: "Laborer", type: "regular", hire: "2026-07-01", rates: [["2026-07-01", 645]] },
  { n: 21, first: "Grace", middle: "Dizon", last: "Villanueva", dept: 3, job: "Bidding Officer", type: "regular", hire: "2024-03-04", rates: [["2026-01-01", 1150], ["2026-07-01", 1250]] },
  { n: 18, first: "Joel", middle: "Morales", last: "Hernandez", dept: 5, job: "Helper", type: "contractual", hire: "2022-07-25", rates: [["2026-01-01", 645]] },
  { n: 22, first: "Mylene", middle: "Cortez", last: "Pascual", dept: 2, job: "Finance Assistant", type: "contractual", hire: "2025-11-03", rates: [["2026-01-01", 645]] },
  { n: 23, first: "Nestor", middle: "Estrada", last: "Domingo", dept: 5, job: "Helper", type: "contractual", hire: "2025-09-01", rates: [["2026-01-01", 660]] },
  { n: 8, first: "Paolo", middle: "Navarro", last: "Flores", dept: 5, job: "Laborer", type: "project_based", hire: "2022-02-14", rates: [["2026-01-01", 645]] },
  { n: 24, first: "Joy", middle: "Francisco", last: "Ocampo", dept: 3, job: "Document Processor", type: "project_based", hire: "2025-06-02", rates: [["2026-01-01", 650]] },
];
const FEMALE = new Set([1, 3, 7, 21, 22, 24]);
// A first or last name is used by one employee only. Middle names stay out of the surname list.
const MEN = [
  "Mark", "Ramon", "Jerome", "Ariel", "Benjie", "Rodel", "Allan", "Dennis", "Noel", "Rey", "Jun", "John",
  "Vicente", "Emmanuel", "Rogelio", "Alfredo", "Christian", "Joshua", "Kenneth", "Renato", "Wilfredo", "Marlon", "Jayson", "Efren",
  "Rolando", "Gilbert", "Ronald", "Francis", "Patrick", "Aldrin", "Bryan", "Cesar", "Dante", "Eduardo", "Felix", "Gerardo",
  "Hector", "Isidro", "Julius", "Kevin", "Leonardo", "Manuel", "Neil", "Oscar", "Pedro", "Quirino", "Raymond", "Samuel",
  "Teodoro", "Ulysses", "Victor", "Warren", "Xavier", "Zaldy", "Adrian", "Bernard", "Crisanto", "Elmer", "Erwin", "Fernando",
  "Gregorio", "Herminio", "Isagani", "Joven", "Lamberto", "Melchor", "Nicanor", "Orlando", "Priscilo", "Reynaldo", "Salvador", "Timoteo",
  "Virgilio",
];
const WOMEN = [
  "Cristina", "Lorna", "Rowena", "Jocelyn", "Marites", "Rosalie", "Divina", "Aileen", "Maribel", "Cherry", "Elena", "Josefina",
  "Angelica", "Bernadette", "Camille", "Daisy", "Evelyn", "Florence", "Gemma", "Hazel", "Imelda", "Janine", "Katrina", "Leonora",
  "Melanie", "Nenita", "Ophelia", "Precious", "Queenie", "Rhea", "Sheryl", "Teresita", "Vanessa", "Wilma", "Yolanda", "Zenaida",
  "Abigail", "Beatriz", "Corazon", "Dolores", "Erlinda", "Fatima", "Glenda", "Herminia", "Irene", "Jasmine", "Kristine", "Luzviminda",
  "Milagros", "Norma",
];
const SURNAMES = [
  "Dela Cruz", "Reyes", "Aquino", "Gonzales", "Torres", "Ramirez", "Aguilar", "Manalo", "Santiago", "Bernardo", "Javier", "Cabrera",
  "Legaspi", "Abella", "Alcantara", "Alvarez", "Andrada", "Aguinaldo", "Arevalo", "Asuncion", "Austria", "Balagtas", "Baluyot", "Banaag",
  "Basilio", "Belmonte", "Benitez", "Buenaventura", "Bustamante", "Cadiz", "Calderon", "Camacho", "Capistrano", "Carandang", "Castañeda", "Catapang",
  "Concepcion", "Cordero", "Corpuz", "Crisostomo", "Cuevas", "Dacanay", "Dalisay", "Datu", "De Guzman", "De Leon", "Del Rosario", "Dimaculangan",
  "Dumalagan", "Enriquez", "Escobar", "Espinosa", "Evangelista", "Fajardo", "Feliciano", "Galang", "Gallardo", "Gatchalian", "Guerrero", "Gutierrez",
  "Hilario", "Ibarra", "Ignacio", "Jimenez", "Lacson", "Lagman", "Lazaro", "Liwanag", "Lozano", "Macaraeg", "Magbanua", "Magsino",
  "Malonzo", "Manansala", "Marasigan", "Medina", "Miranda", "Montemayor", "Natividad", "Nepomuceno", "Ordoñez", "Pacheco", "Padilla", "Paguio",
  "Panganiban", "Pineda", "Quiambao", "Quinto", "Roxas", "Rubio", "Salonga", "Samonte", "Sarmiento", "Sevilla", "Sison", "Sumulong",
  "Tagle", "Tañada", "Umali", "Valencia", "Velasco", "Vergara", "Yambao", "Zamora", "Zulueta",
];
const MIDDLES = [
  "Abad", "Dizon", "Estrada", "Francisco", "Gatdula", "Ilagan", "Alonzo", "Barrion", "Cayabyab", "Delos Santos", "Esguerra", "Fabian",
  "Gomez", "Herrera", "Inocencio", "Jacinto", "Lapuz", "Macalinao", "Nolasco", "Obligacion", "Palma", "Quizon", "Rosales", "Sandoval",
  "Tiongson", "Urbano", "Villareal", "Ycaza", "Zabala", "Mariano",
];
const JOBS = {
  high: [["Finance Head", 2], ["Sales Manager", 3], ["Procurement Head", 8], ["Operations Assistant Manager", 5], ["Inventory Manager", 6], ["Logistics Head", 1]],
  mid: [["Finance Assistant", 2], ["Bidding Officer", 3], ["Project Coordinator", 8], ["Welder", 4], ["Fabricator", 4], ["Liaison Officer", 1]],
  base: [["Laborer", 5], ["Laborer", 5], ["Helper", 5], ["Helper", 5], ["Driver", 1], ["Mason", 9]],
} as const;
{
  const taken = new Set(PEOPLE.map((p) => p.n));
  const free = Array.from({ length: COUNT }, (_, i) => i + 1).filter((n) => !taken.has(n));
  const by = (tag: string, list = free) => [...list].sort((a, b) => roll(`${tag}${a}`) - roll(`${tag}${b}`) || a - b);
  const ranked = by("rate");
  const high = new Set(ranked.slice(0, 6)), mid = new Set(ranked.slice(6, 17)); // 10 and 15 in all with the handwritten
  const base = by("type", free.filter((n) => !high.has(n) && !mid.has(n)));
  const type = new Map<number, Person["type"]>([...base.slice(0, 3).map((n) => [n, "contractual"] as const), ...base.slice(3, 5).map((n) => [n, "project_based"] as const)]);
  const leavers = new Map(base.slice(5, 8).map((n, i) => [n, ["2026-04-30", "2026-06-30", "2026-08-31"][i]]));
  let men = 0, women = 0, surnames = 0;
  for (const n of free) {
    const tier = high.has(n) ? "high" : mid.has(n) ? "mid" : "base";
    const [job, d] = JOBS[tier][roll(`job${n}`) % 6];
    const sex = roll(`sex${n}`) < (d === 2 ? 600 : 250) ? "female" : "male";
    const rate = tier === "high" ? 1000 + 100 * (roll(`rate${n}`) % 11) : tier === "mid" ? 650 + 50 * (roll(`rate${n}`) % 7) : 645;
    const joinedThisYear = !leavers.has(n) && roll(`new${n}`) < 80;
    const year = joinedThisYear ? 2026 : 2018 + (roll(`year${n}`) % 7);
    const month = joinedThisYear ? 2 + (roll(`month${n}`) % 8) : 1 + (roll(`month${n}`) % 12);
    const hire = `${year}-${String(month).padStart(2, "0")}-${String(1 + (roll(`day${n}`) % 28)).padStart(2, "0")}`;
    PEOPLE.push({
      n, first: sex === "female" ? WOMEN[women++] : MEN[men++], middle: MIDDLES[roll(`mid${n}`) % MIDDLES.length], last: SURNAMES[surnames++],
      dept: d, job, type: type.get(n) ?? "regular", hire, rates: [[hire > YEAR_START ? hire : YEAR_START, rate]], sex,
      driver: job === "Driver", ...(leavers.has(n) ? { status: "separated" as const, lastDay: leavers.get(n) } : {}),
    });
  }
  PEOPLE.sort((a, b) => a.n - b.n);
}
for (const key of ["first", "last"] as const) {
  const names = PEOPLE.map((p) => p[key]);
  if (names.some((name) => !name) || new Set(names).size !== names.length) throw new Error(`The ${key} name list is too short or repeats a name.`);
}
const SEEDED = new Set([1, 2, 3, 7, 8, 9, 12, 14, 15, 18]);

const idsFor = (p: Person) => {
  const k = `id${p.n}`;
  const all: Record<"sss_no" | "philhealth_no" | "pagibig_no" | "tin", string | null> = {
    sss_no: `34-${digits(`${k}s`, 7)}-${digits(`${k}S`, 1)}`,
    philhealth_no: `12-${digits(`${k}p`, 9)}-${digits(`${k}P`, 1)}`,
    pagibig_no: `1210-${digits(`${k}g`, 4)}-${digits(`${k}G`, 4)}`,
    tin: `${digits(`${k}t`, 3)}-${digits(`${k}u`, 3)}-${digits(`${k}v`, 3)}-000`,
  };
  for (const m of p.missing ?? []) all[m] = null;
  return all;
};

// Cash advances (bale, in days of pay) and adjustments / others, by the cutoff
// they're paid or deducted in (its first day).
const BALE: [number, string, number, string][] = [
  [9, "2026-03-01", 1, "Bale for a family emergency"],
  [15, "2026-06-16", 2, "Bale for school enrollment"],
  [18, "2026-09-01", 1, "Bale"],
  [14, "2026-10-16", 1.5, "Bale for house repairs"],
  [20, "2026-11-01", 0.5, "Bale"],
];
const ADJUSTMENTS: { n: number; on: string; amount: number; reason: string; taxable: boolean; corrects?: string }[] = [
  { n: 3, on: "2026-03-16", amount: -500, reason: "Uniform", taxable: false },
  { n: 14, on: "2026-05-16", amount: 1500, reason: "Driver's extra: Batangas delivery trip", taxable: true },
  { n: 2, on: "2026-07-01", amount: 2000, reason: "Back pay for unpaid overtime", taxable: true, corrects: "2026-06-16" },
  { n: 15, on: "2026-08-16", amount: 1200, reason: "Driver's extra: Quezon delivery trip", taxable: false },
  { n: 7, on: "2026-10-16", amount: 3000, reason: "Performance incentive", taxable: true },
  { n: 21, on: "2026-11-01", amount: 800, reason: "Meal allowance for the trade fair", taxable: false },
];

const dayOfWeek = (d: string) => new Date(`${d}T00:00:00Z`).getUTCDay();
const lastOfMonth = (m: number) => new Date(Date.UTC(2026, m, 0)).toISOString().slice(0, 10);

test("fills 2026 with fake payroll", async () => {
  const live = ok("check the database", await db.from("cutoffs").select("id").is("archived_at", null).limit(1));
  if (live.length) throw new Error("There are cutoffs already. Run npm run db:reset first (it wipes local data).");

  // Employees, their IDs and rates. Departments and designations come from the job_designations migration.
  const designations = ok("read job designations", await db.from("job_designations").select("id, department_id, name, field_staff").is("archived_at", null));
  const designation = (p: Person) => {
    const found = designations.find((j) => j.department_id === dept(p.dept) && j.name === p.job);
    if (!found) throw new Error(`No job designation ${p.job} in department ${p.dept}.`);
    return found;
  };
  for (const p of PEOPLE) {
    const row = {
      first_name: p.first, middle_name: p.middle, last_name: p.last, department_id: dept(p.dept), job_designation_id: designation(p).id,
      hire_date: p.hire, status: p.status ?? "active", employment_type: p.type,
      separated_on: p.status === "separated" ? p.lastDay ?? null : null, separation_reason: p.status === "separated" ? ("resigned" as const) : null,
    };
    if (SEEDED.has(p.n)) ok(`update ${p.first}`, await db.from("employees").update(row).eq("id", emp(p.n)));
    else ok(`add ${p.first}`, await db.from("employees").insert({ id: emp(p.n), ...row }));
    ok(`add IDs for ${p.first}`, await db.from("employee_private").upsert({ employee_id: emp(p.n), ...idsFor(p) }));
  }
  // Birthday, address, contact number, sex and civil status for everyone.
  const STREETS = ["Sumulong Highway", "M. L. Quezon Street", "Ortigas Avenue Extension", "Marcos Highway", "Olalia Road", "Circumferential Road"];
  const BARANGAYS = ["San Roque", "Dela Paz", "Mayamot", "San Isidro", "Cupang", "Mambugan", "Santa Cruz"];
  const sexOf = (p: Person) => p.sex ?? (FEMALE.has(p.n) ? "female" : "male");
  for (const p of PEOPLE) {
    const hireYear = Number(p.hire.slice(0, 4));
    const born = Math.min(1968 + (roll(`born${p.n}`) % 36), hireYear - 19);
    const mm = String(1 + (roll(`bm${p.n}`) % 12)).padStart(2, "0"), dd = String(1 + (roll(`bd${p.n}`) % 28)).padStart(2, "0");
    ok(`add contact number for ${p.first}`, await db.from("employees").update({
      contact_number: `+63 9${digits(`ph${p.n}`, 2)} ${digits(`pH${p.n}`, 3)} ${digits(`Ph${p.n}`, 4)}`,
    }).eq("id", emp(p.n)));
    ok(`add details for ${p.first}`, await db.from("employee_private").upsert({
      employee_id: emp(p.n), birth_date: `${born}-${mm}-${dd}`,
      home_address: `${1 + (roll(`hn${p.n}`) % 300)} ${STREETS[roll(`st${p.n}`) % 6]}, Brgy. ${BARANGAYS[roll(`bg${p.n}`) % 7]}, Sample City`, zip_code: "1000",
    }));
    const sex = sexOf(p), r = roll(`civil${p.n}`);
    const solo = sex === "female" && r < 60;
    ok(`add personal details for ${p.first}`, await db.from("employee_personal_details").upsert({
      employee_id: emp(p.n), sex, solo_parent: solo, civil_status: solo ? null : r < 400 ? "single" : r < 940 ? "married" : "widowed",
      solo_parent_id_no: solo ? `SP-2026-${digits(`sp${p.n}`, 6)}` : null, solo_parent_id_expires: solo ? "2027-06-30" : null,
    }));
  }
  ok("set aside the seed rates", await db.from("employee_rates").update({ archived_at: new Date().toISOString() }).is("archived_at", null));
  ok("add rates", await db.from("employee_rates").insert(PEOPLE.flatMap((p) => p.rates.map(([on, rate]) => ({ employee_id: emp(p.n), daily_rate: rate, effective_date: on })))));

  const holidays = new Map(
    ok("read holidays", await db.from("holidays").select("holiday_date, kind").is("archived_at", null).gte("holiday_date", YEAR_START).lte("holiday_date", "2026-12-31"))
      .filter((h) => h.kind !== "special_working")
      .map((h) => [h.holiday_date, h.kind]),
  );
  const restDays = ok("read settings", await db.from("payroll_settings").select("rest_days").single()).rest_days;
  const working = (d: string) => !restDays.includes(dayOfWeek(d)) && !holidays.has(d);

  // Cutoffs: every half-month from January to Dec 16–31, the last one.
  const periods: { start: string; end: string }[] = [];
  for (let m = 1; m <= 12; m++) {
    const mm = String(m).padStart(2, "0");
    periods.push({ start: `2026-${mm}-01`, end: `2026-${mm}-15` });
    periods.push({ start: `2026-${mm}-16`, end: lastOfMonth(m) });
  }
  const cutoffs: Pick<Database["public"]["Tables"]["cutoffs"]["Row"], "id" | "period_start" | "period_end" | "pay_month" | "half" | "status">[] = [];
  // Paid 5 days after the period end, on the working day before when that's a
  // rest day or holiday (Pay day), and never more than 16 days after the last
  // pay day (PAY-18). Holy Week 2026 needs the second rule: Mar 16–31 is paid Apr 1.
  let lastPayDay: string | null = null;
  for (const p of periods) {
    let payDay = addDays(p.end, 5);
    if (lastPayDay && payDay > addDays(lastPayDay, MAX_PAY_INTERVAL_DAYS)) payDay = addDays(lastPayDay, MAX_PAY_INTERVAL_DAYS);
    while (!working(payDay)) payDay = addDays(payDay, -1);
    lastPayDay = payDay;
    cutoffs.push(ok("add a cutoff", await db.from("cutoffs").insert({ period_start: p.start, period_end: p.end, pay_day: payDay, pay_month: `${p.start.slice(0, 8)}01`, half: p.start.endsWith("-01") ? "first" : "month_end" })
      .select("id, period_start, period_end, pay_month, half, status").single()));
  }
  const cutoffOn = (start: string) => cutoffs.find((c) => c.period_start === start)!.id;

  // Attendance, with overtime taken from time out.
  const days: Database["public"]["Tables"]["attendance_days"]["Insert"][] = [];
  for (const p of PEOPLE) {
    const id = emp(p.n);
    let annual = 0, sick = 0;
    const leaveCap = p.hire > YEAR_START ? 2 : 4;
    const field = designation(p).field_staff;
    for (let d = p.hire > YEAR_START ? p.hire : YEAR_START; d <= (p.lastDay ?? LAST_ENTERED); d = addDays(d, 1)) {
      const r = roll(`${p.n}${d}`);
      // A field day has one time in and one time out (ATT-6), and overtime after 8 hours.
      const present = (time_in = "07:30", time_out = field ? `${String(Number(time_in.slice(0, 2)) + 8).padStart(2, "0")}${time_in.slice(2)}` : "17:00") => days.push({ employee_id: id, work_date: d, status: "present", morning_in: time_in, morning_out: field ? null : "12:00", afternoon_in: field ? null : "13:00", afternoon_out: time_out, source: "manual" });
      // The open cutoff has no requests: everyone is present, on time, on working days.
      if (d >= OPEN_START) {
        if (working(d)) present();
        continue;
      }
      const kind = holidays.get(d);
      if (kind) {
        // Drivers and Edgar work some holidays for the premium; the rest are
        // left empty (a regular holiday pays on its own) or marked Holiday.
        if ((p.driver || p.n === 9) && (kind === "regular" ? r < 600 : r < 400)) present();
        else if (kind === "regular" && (p.n === 1 || p.n === 2)) days.push({ employee_id: id, work_date: d, status: "holiday", source: "manual" });
        continue;
      }
      if (restDays.includes(dayOfWeek(d))) {
        if ((p.driver || p.n === 9) && r < 120) present(); // rest-day work
        continue;
      }
      if (p.type === "project_based" && ![1, 3, 5].includes(dayOfWeek(d))) { days.push({ employee_id: id, work_date: d, status: "absent", source: "manual" }); continue; } // an empty working day waits as a request
      if (p.type === "regular" && r < 12 && annual < leaveCap) { annual++; days.push({ employee_id: id, work_date: d, status: "leave", source: "manual" }); continue; }
      if (p.type === "regular" && r >= 12 && r < 20 && sick < leaveCap) { sick++; days.push({ employee_id: id, work_date: d, status: "sick_leave", source: "manual" }); continue; }
      if (r >= 20 && r < 35) { days.push({ employee_id: id, work_date: d, status: "absent", source: "manual" }); continue; }
      if (r >= 35 && r < 45) { days.push({ employee_id: id, work_date: d, status: "half_day", morning_in: "07:30", ...(field ? { afternoon_out: "11:30" } : { morning_out: "12:00" }), source: "manual" }); continue; }
      if (r >= 45 && r < 100) { present(`08:${String(16 + (r % 40)).padStart(2, "0")}`); continue; }
      if (r >= 100 && r < 130) {
        present("08:00", ["16:00", "15:45", "16:30", "15:30"][r % 4]);
        continue;
      }
      if (r >= 130 && r < (p.driver ? 300 : 180)) {
        const night = r % 4 === 0; // till 11 PM: an hour of night differential
        present("08:00", night ? "23:00" : "19:00");
        continue;
      }
      present();
    }
  }
  for (let i = 0; i < days.length; i += 500) {
    ok("add attendance", await db.from("attendance_days").insert(days.slice(i, i + 500)));
  }
  ok("add cash advances", await db.from("cash_advances").insert(BALE.map(([n, on, d, note]) => ({ employee_id: emp(n), cutoff_id: cutoffOn(on), days: d, note }))));
  decideLocalRequests(cutoffs.slice(0, -1).map((cutoff) => cutoff.id));
  ok("add adjustments", await db.from("adjustments").insert(ADJUSTMENTS.map((a) => ({
    employee_id: emp(a.n), cutoff_id: cutoffOn(a.on), amount: a.amount, reason: a.reason, taxable: a.taxable,
    corrects_cutoff_id: a.corrects ? cutoffOn(a.corrects) : null,
  }))));

  // Approve every past cutoff in order, as approveCutoff does: the payslips
  // the app computes, then the status. The last one stays Open.
  for (const c of cutoffs.slice(0, -1)) {
    ok("send for review", await db.from("cutoffs").update({ status: "in_review" }).eq("id", c.id));
    const payroll = await loadCutoffPayroll({ ...c, status: "in_review" }, { live: true });
    if (!payroll?.rows.length) throw new Error(`No payslips for ${c.period_start}.`);
    if (payroll.summary.blocked.length) throw new Error(`Blocked on ${c.period_start}: ${payroll.summary.blocked.map((e) => e.first_name).join(", ")}`);
    ok("save payslips", await db.from("payslips").insert(payroll.rows.map((r) => ({
      cutoff_id: c.id, employee_id: r.employee.id, lines: toSaved(r.payslip), gross: r.payslip.gross.toNumber(), net: r.payslip.net.toNumber(),
    }))));
    ok("approve", await db.from("cutoffs").update({ status: "approved" }).eq("id", c.id));
    ok("lock", await db.from("cutoffs").update({ status: "locked" }).eq("id", c.id));
  }

  // Every month with both cutoffs locked is remitted and filed (PAY-21), paid on the 8th of the
  // next month, before every due date, and never after today.
  const AGENCIES = ["sss", "philhealth", "pagibig", "bir"] as const;
  const paidMonths = cutoffs.slice(0, -1).filter((c) => c.half === "month_end").map((c) => c.pay_month);
  ok("record remittances", await db.from("remittances").insert(paidMonths.flatMap((month) => AGENCIES.map((agency) => {
    const eighth = addDays(lastOfMonth(Number(month.slice(5, 7))), 8);
    return { agency, month, paid_on: eighth < todayInManila() ? eighth : todayInManila(), reference_no: `${agency.toUpperCase()}-${month.slice(0, 7)}-${digits(agency + month, 6)}` };
  }))));

  // What the reports will read: contributions every month, ₱0 tax for minimum
  // wage earners, and tax for the higher earners.
  const year = await loadSavedPayslips(YEAR_START, "2026-12-31");
  const months = new Set(year.filter((r) => r.payslip.sss.greaterThan(0)).map((r) => cutoffs.find((c) => c.id === r.cutoffId)!.pay_month));
  expect(months.size).toBe(12); // December from its first cutoff (PAY-4)
  const waiting = ok("count waiting requests", await db.rpc("waiting_requests", { p_cutoff_id: cutoffs.at(-1)!.id }));
  expect(waiting).toEqual([]);
  const mwe = year.filter((r) => r.payslip.minimumWageEarner);
  expect(mwe.length).toBeGreaterThan(0);
  expect(mwe.every((r) => r.payslip.withholdingTax.isZero())).toBe(true);
  expect(year.some((r) => r.employee.id === emp(7) && r.payslip.withholdingTax.greaterThan(0))).toBe(true);
  console.log(`Saved ${year.length} payslips over ${cutoffs.length - 1} cutoffs; ${days.length} attendance days. ${periods.at(-1)!.start} is Open.`);
});

// INV-17: fake inventory history, Sep 1 to Dec 3 (never after today), recorded by the
// admin test account. Rows go in date order, so the balance guard checks every insert (INV-6).
const SUPPLIERS = [
  { name: "Bagong Liwanag Trading", address: "12 Sumulong Highway, Brgy. Mambugan, Sample City", phone: "0917 555 0142", contact_person: "Rosario Dimaano" },
  { name: "Masagana Hardware Supply", address: "88 Ortigas Avenue Extension, Brgy. San Isidro, Sample Town", phone: "02 8555 0198", contact_person: null },
  { name: "Tanglaw Plastics Center", address: "5 Marcos Highway, Brgy. Mayamot, Sample City", phone: null, contact_person: null },
  { name: "Kislap Print Supply", address: "230 M. L. Quezon Street, Brgy. San Roque, Sample City", phone: "0918 555 0331", contact_person: "Benjamin Tuazon" },
  { name: "Sinag Packaging Trading", address: "41 Felix Avenue, Brgy. Santo Domingo, Sample Town", phone: null, contact_person: null },
  { name: "Matibay Bolts and Fasteners", address: "17 Circumferential Road, Brgy. Dela Paz, Sample City", phone: "0920 555 0476", contact_person: "Lourdes Pangilinan" },
];
// Price for one unit and quantity on one receipt, by category. Every receipt brings 40 or more,
// and a release takes at most a quarter of the stock, so only the planned last release reaches 0.
const STOCK: Record<string, { price: [number, number]; qty: [number, number] }> = {
  "Office Supplies": { price: [15, 280], qty: [40, 120] },
  Modular: { price: [350, 2400], qty: [40, 80] },
  Plastic: { price: [4, 380], qty: [100, 400] },
  Seaming: { price: [25, 2800], qty: [40, 90] },
  Printing: { price: [12, 1150], qty: [40, 150] },
  Tarp: { price: [18, 55], qty: [150, 500] },
  Bolts: { price: [3, 28], qty: [100, 500] },
  Acrylic: { price: [450, 3200], qty: [40, 70] },
  Box: { price: [22, 95], qty: [50, 200] },
};
const RECEIVERS = [7, 3, 2];
const RIDERS = [14, 15];
const OUTSIDE = ["Ramil Dacumos", "Tonyo Bernal", "Jun Sabado"];
const PROOFS = [["Sales invoice", "SI"], ["Official receipt", "OR"], ["Other receipt", "DR"]] as const;
const TAKERS = { Materials: [9, 8, 20, 18, 23], Office: [1, 21, 22] };
// A 1×1 PNG, the placeholder for every proof and slip photo.
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8DwHwAFBQIAX8jx0gAAAABJRU5ErkJggg==", "base64");

const INVENTORY_END = todayInManila() < "2026-12-03" ? todayInManila() : "2026-12-03";

test("fills inventory with fake history", async () => {
  const moved = ok("check inventory", await db.from("inventory_movements").select("id").limit(1));
  if (moved.length) throw new Error("There are inventory movements already. Run npm run db:reset first (it wipes local data).");
  const recorder = ok("find the admin test account", await db.from("admin_accounts").select("user_id").eq("email", "admin-test@example.test").single()).user_id;
  const suppliers = ok("add suppliers", await db.from("inventory_suppliers").insert(SUPPLIERS).select("id"));
  const items = ok("read items", await db.from("inventory_items").select("id, name, size, inventory_categories(name, stockroom)").is("archived_at", null))
    .map((i) => ({ id: i.id, key: `${i.name} ${i.size ?? ""}`, category: i.inventory_categories!.name, stockroom: i.inventory_categories!.stockroom }))
    .sort((a, b) => roll(`order${a.key}`) - roll(`order${b.key}`) || a.key.localeCompare(b.key));

  const DAYS: string[] = [];
  for (let d = "2026-09-01"; d <= INVENTORY_END; d = addDays(d, 1)) if (dayOfWeek(d) !== 0) DAYS.push(d);
  // n different indices from [from, to), the same on every run.
  const pick = (key: string, n: number, from: number, to: number) => {
    const got = new Set<number>();
    for (let i = 0; got.size < Math.min(n, to - from); i++) got.add(from + (roll(`${key}${i}`) % (to - from)));
    return [...got];
  };

  // Each item's receipts and releases, then grouped into movements: one receipt per day and
  // supplier, one release per day and stockroom.
  type Line = { item: string; quantity: number; lineTotal?: string };
  type Planned = { key: string; date: string; receipt: boolean; supplier: number; stockroom: "Office" | "Materials"; lines: Line[] };
  const planned = new Map<string, Planned>();
  const add = (date: string, receipt: boolean, supplier: number, stockroom: Planned["stockroom"], line: Line) => {
    const key = receipt ? `${date}|${supplier}` : `${date}|${stockroom}`;
    if (!planned.has(key)) planned.set(key, { key, date, receipt, supplier, stockroom, lines: [] });
    planned.get(key)!.lines.push(line);
  };
  // The first 3 items have no movements; the next 3 end at 0 with a last release that counts in their 3–8.
  for (const [k, item] of items.slice(3).entries()) {
    const { price, qty } = STOCK[item.category];
    const base = price[0] + ((price[1] - price[0]) * roll(`price${item.key}`)) / 1000;
    const pair = [roll(`sa${item.key}`) % 6];
    pair.push((pair[0] + 1 + (roll(`sb${item.key}`) % 5)) % 6);
    const first = roll(`first${item.key}`) % 10;
    const last = k < 3 ? DAYS.length - 1 : DAYS.length;
    const events = [
      ...[first, ...pick(`r${item.key}`, 1 + (roll(`nr${item.key}`) % 3), first + 1, DAYS.length)].map((i, j) => ({ i, receipt: j })),
      ...pick(`l${item.key}`, (k < 3 ? 2 : 3) + (roll(`nl${item.key}`) % 6), first, last).map((i) => ({ i, receipt: -1 })),
    ].sort((a, b) => a.i - b.i || b.receipt - a.receipt);
    let balance = 0;
    for (const e of events) {
      const date = DAYS[e.i];
      if (e.receipt >= 0) {
        const supplier = pair[e.receipt % 2];
        const quantity = qty[0] + (roll(`q${item.key}${date}`) % (qty[1] - qty[0] + 1));
        const each = peso(base).times(90 + (roll(`p${item.key}${supplier}`) % 25)).div(100);
        add(date, true, supplier, item.stockroom, { item: item.id, quantity, lineTotal: peso(each.times(quantity)).toFixed(2) });
        balance += quantity;
      } else {
        const quantity = 1 + (roll(`o${item.key}${date}`) % Math.max(1, Math.floor(balance / 4)));
        add(date, false, 0, item.stockroom, { item: item.id, quantity });
        balance -= quantity;
      }
    }
    if (k < 3) add(DAYS.at(-1)!, false, 0, item.stockroom, { item: item.id, quantity: balance });
  }

  // Same day: receipts first, so a release never takes stock that hasn't come in.
  const movements = [...planned.values()].sort((a, b) => a.date.localeCompare(b.date) || Number(b.receipt) - Number(a.receipt));
  const photos: string[] = [];
  for (const m of movements) {
    const id = randomUUID();
    let photo: string | null = null;
    if (m.receipt || roll(`slip${m.key}`) < 350) {
      photo = `movements/${recorder}/${randomUUID()}.png`;
      ok("upload a photo", await db.storage.from("inventory").upload(photo, PNG, { contentType: "image/png" }));
      photos.push(photo);
    }
    const r = roll(`who${m.key}`);
    if (m.receipt) {
      const [proofKind, prefix] = PROOFS[r % 3];
      const rider = r < 450;
      ok("add a receipt", await db.from("inventory_movements").insert({
        id, kind: "Receipt", moved_on: m.date, recorded_by: recorder, employee_id: emp(RECEIVERS[r % 3]), supplier_id: suppliers[m.supplier].id,
        proof_kind: proofKind, proof_number: `${prefix}-${digits(`proof${m.key}`, 6)}`, photo_path: photo,
        delivered_by: rider ? emp(RIDERS[r % 2]) : null, delivered_by_name: rider ? null : OUTSIDE[r % 3],
      }));
    } else {
      const { date, stockroom } = m;
      ok("add a release", await db.from("inventory_movements").insert({
        id, kind: "Release", moved_on: date, stockroom, recorded_by: recorder, employee_id: emp(TAKERS[stockroom][r % TAKERS[stockroom].length]),
        job_order_number: stockroom === "Materials" ? `JO-2026-${digits(`jo${m.key}`, 4)}` : null, photo_path: photo,
      }));
    }
    ok("add movement lines", await db.from("inventory_movement_lines").insert(m.lines.map((l) => ({
      id: randomUUID(), movement_id: id, item_id: l.item, quantity: l.quantity, line_total: l.lineTotal ? Number(l.lineTotal) : null,
    }))));
  }

  // What the Inventory screen will read.
  const stored = new Set(ok("list photos", await db.storage.from("inventory").list(`movements/${recorder}`, { limit: 1000 })).map((f) => `movements/${recorder}/${f.name}`));
  expect(photos.filter((p) => !stored.has(p))).toEqual([]);
  const balances = ok("read balances", await db.from("inventory_balances").select("item_id, balance"));
  expect(balances.filter((b) => Number(b.balance) < 0)).toEqual([]);
  const lines = ok("read lines", await db.from("inventory_movement_lines").select("item_id, quantity, line_total, inventory_movements!inner(kind, supplier_id)"));
  const used = new Set(lines.map((l) => l.item_id));
  expect(items.filter((i) => !used.has(i.id)).length).toBe(3);
  expect(balances.some((b) => used.has(b.item_id) && Number(b.balance) === 0)).toBe(true);
  const prices = new Map<string, Set<string>>();
  for (const l of lines.filter((l) => l.inventory_movements.kind === "Receipt")) {
    const each = peso(new Decimal(l.line_total!).div(l.quantity)).toFixed(2);
    prices.set(l.item_id, (prices.get(l.item_id) ?? new Set()).add(`${l.inventory_movements.supplier_id}|${each}`));
  }
  expect([...prices.values()].some((s) => new Set([...s].map((x) => x.split("|")[0])).size > 1 && new Set([...s].map((x) => x.split("|")[1])).size > 1)).toBe(true);
  console.log(`Saved ${movements.filter((m) => m.receipt).length} receipts and ${movements.filter((m) => !m.receipt).length} releases for ${used.size} items; ${photos.length} photos.`);
});

// INV-7, INV-17: 3 returns to supplier (the first replaced for free at its receipt's unit price),
// 3 returns from job (the last from an Office release) and 3 write-offs, each on its own item.
// Each is dated on a day its item already moved, so none is after the history's last day, and each
// takes at most a fifth of the item's lowest balance from that day on, so none goes below 0.
test("fills inventory with fake returns and write-offs", async () => {
  const back = ok("check returns", await db.from("inventory_movements").select("id").in("kind", ["Return to supplier", "Return from job", "Write-off"]).limit(1));
  if (back.length) throw new Error("There are returns or write-offs already. Run npm run db:reset first (it wipes local data).");
  const recorder = ok("find the admin test account", await db.from("admin_accounts").select("user_id").eq("email", "admin-test@example.test").single()).user_id;
  const rows = ok("read lines", await selectAll((from, to) => db.from("inventory_movement_lines")
    .select("id, item_id, quantity, line_total, inventory_items!inner(name, size, inventory_categories!inner(stockroom)), inventory_movements!inner(id, kind, moved_on, recorded_at, stockroom, supplier_id, employee_id)")
    .order("id").range(from, to)));
  const OUT = new Set(["Release", "Return to supplier", "Write-off"]);
  const lines = rows.map((l) => ({
    item: l.item_id, key: `${l.inventory_items.name} ${l.inventory_items.size ?? ""}`, itemStockroom: l.inventory_items.inventory_categories.stockroom,
    movement: l.inventory_movements, quantity: Number(l.quantity), lineTotal: l.line_total === null ? null : String(l.line_total),
    signed: OUT.has(l.inventory_movements.kind) ? -Number(l.quantity) : Number(l.quantity), run: 0,
  })).sort((a, b) => a.movement.moved_on.localeCompare(b.movement.moved_on) || a.movement.recorded_at.localeCompare(b.movement.recorded_at) || b.signed - a.signed);
  const byItem = Map.groupBy(lines, (l) => l.item);
  for (const card of byItem.values()) card.reduce((run, l) => (l.run = run + l.signed), 0);
  const lowestFrom = (item: string, date: string) => Math.min(...byItem.get(item)!.filter((l) => l.movement.moved_on >= date).map((l) => l.run));
  const nextDate = (l: (typeof lines)[number]) => byItem.get(l.item)!.find((x) => x.movement.moved_on > l.movement.moved_on)?.movement.moved_on ?? l.movement.moved_on;

  // One line per item, in the same order on every run.
  const taken = new Set<string>();
  const choose = (n: number, fits: (l: (typeof lines)[number]) => boolean) => {
    const got: typeof lines = [];
    for (const l of lines.filter(fits).sort((a, b) => roll(`back${a.key}${a.movement.moved_on}`) - roll(`back${b.key}${b.movement.moved_on}`)
      || a.key.localeCompare(b.key) || a.movement.moved_on.localeCompare(b.movement.moved_on))) {
      if (got.length < n && !taken.has(l.item)) {
        got.push(l);
        taken.add(l.item);
      }
    }
    expect(got.length).toBe(n);
    return got;
  };
  const photo = async () => {
    const path = `movements/${recorder}/${randomUUID()}.png`;
    ok("upload a photo", await db.storage.from("inventory").upload(path, PNG, { contentType: "image/png" }));
    return path;
  };
  const insert = async (movement: Omit<Database["public"]["Tables"]["inventory_movements"]["Insert"], "recorded_by">, item: string, quantity: number, lineTotal?: string) => {
    ok("add a return or write-off", await db.from("inventory_movements").insert({ ...movement, recorded_by: recorder }));
    ok("add its line", await db.from("inventory_movement_lines").insert({
      id: randomUUID(), movement_id: movement.id, item_id: item, quantity, line_total: lineTotal ? Number(lineTotal) : null,
    }));
  };

  const toSupplier = choose(3, (l) => l.movement.kind === "Receipt" && l.quantity >= 2 && lowestFrom(l.item, nextDate(l)) >= 5);
  for (const [k, l] of toSupplier.entries()) {
    const date = nextDate(l);
    const quantity = Math.min(Math.floor(l.quantity / 2), Math.floor(lowestFrom(l.item, date) / 5));
    await insert({
      id: randomUUID(), kind: "Return to supplier", moved_on: date, linked_id: l.movement.id,
      reason: ["Torn on delivery", null, "Wrong size delivered"][k], photo_path: k === 0 ? await photo() : null,
    }, l.item, quantity);
    if (k > 0) continue;
    // INV-7: the free replacement is a receipt at the original unit price, proved by the document that came with it.
    await insert({
      id: randomUUID(), kind: "Receipt", moved_on: date, employee_id: l.movement.employee_id, supplier_id: l.movement.supplier_id,
      proof_kind: "Other receipt", proof_number: `DR-${digits(`swap${l.key}`, 6)}`, photo_path: await photo(), delivered_by_name: OUTSIDE[0],
    }, l.item, quantity, peso(new Decimal(unitPrice(l.lineTotal!, String(l.quantity))).times(quantity)).toFixed(2));
  }

  const fromJob = [
    ...choose(2, (l) => l.movement.kind === "Release" && l.movement.stockroom === "Materials" && l.quantity >= 3),
    ...choose(1, (l) => l.movement.kind === "Release" && l.movement.stockroom === "Office" && l.quantity >= 3),
  ];
  for (const [k, l] of fromJob.entries()) {
    await insert({
      id: randomUUID(), kind: "Return from job", moved_on: nextDate(l), stockroom: l.movement.stockroom, linked_id: l.movement.id,
      reason: k === 0 ? "Left over after the install" : null,
    }, l.item, Math.floor(l.quantity / 3));
  }

  const writeOffs = choose(3, (l) => lowestFrom(l.item, l.movement.moved_on) >= 5);
  for (const [k, l] of writeOffs.entries()) {
    await insert({
      id: randomUUID(), kind: "Write-off", moved_on: l.movement.moved_on, stockroom: l.itemStockroom,
      reason: ["Cracked in the stockroom", "Boxes got wet from a roof leak", "Bent while stacking"][k], photo_path: await photo(),
    }, l.item, Math.max(1, Math.floor(lowestFrom(l.item, l.movement.moved_on) / 10)));
  }

  const balances = ok("read balances", await db.from("inventory_balances").select("item_id, balance"));
  expect(balances.filter((b) => Number(b.balance) < 0)).toEqual([]);
  console.log(`Saved ${toSupplier.length} returns to supplier (1 replaced), ${fromJob.length} returns from job and ${writeOffs.length} write-offs.`);
});

// INV-17, INV-20: a saved Year-end list for Dec 31, 2025, so the Year-end page and its downloads have one to show and
// the averages start from it. Its 8 items come in on one receipt on Dec 15, 2025, 10 each at their newest receipt's unit
// price and one unpriced (no unit cost), so the list matches the stock. It isn't saved through the app: there's no 2025
// Year-end count. It runs before the reorder levels and counts, so they see this stock.
test("fills a saved Year-end list for 2025", async () => {
  const saved = ok("check year-end lists", await db.from("inventory_year_end_lists").select("id").limit(1));
  if (saved.length) throw new Error("There is a Year-end list already. Run npm run db:reset first (it wipes local data).");
  const recorder = ok("find the admin test account", await db.from("admin_accounts").select("user_id").eq("email", "admin-test@example.test").single()).user_id;
  const lines = ok("read receipt lines", await selectAll((from, to) => db.from("inventory_movement_lines")
    .select("item_id, quantity, line_total, inventory_items!inner(name, size, unit, inventory_categories!inner(stockroom)), inventory_movements!inner(kind)")
    .eq("inventory_movements.kind", "Receipt").not("line_total", "is", null).order("id").range(from, to)));
  const items = [...new Map(lines.map((l) => [l.item_id, l])).values()]
    .sort((a, b) => roll(`list${a.item_id}`) - roll(`list${b.item_id}`) || a.item_id.localeCompare(b.item_id)).slice(0, 8)
    .map((l, k) => ({ ...l, cost: k === 7 ? null : unitPrice(String(l.line_total), String(l.quantity)) }));
  expect(items.length).toBe(8);

  const receipt = randomUUID();
  const photo = `movements/${recorder}/${randomUUID()}.png`;
  ok("upload a photo", await db.storage.from("inventory").upload(photo, PNG, { contentType: "image/png" }));
  const supplier = ok("find a supplier", await db.from("inventory_suppliers").select("id").order("name").limit(1).single()).id;
  ok("add the 2025 receipt", await db.from("inventory_movements").insert({
    id: receipt, kind: "Receipt", moved_on: "2025-12-15", recorded_by: recorder, employee_id: emp(RECEIVERS[0]), supplier_id: supplier,
    proof_kind: "Sales invoice", proof_number: "SI-251215", photo_path: photo, delivered_by_name: OUTSIDE[0],
  }));
  ok("add its lines", await db.from("inventory_movement_lines").insert(items.map((l) => ({
    id: randomUUID(), movement_id: receipt, item_id: l.item_id, quantity: 10, line_total: l.cost === null ? null : peso(new Decimal(l.cost).times(10)).toNumber(),
  }))));

  const id = randomUUID();
  ok("add the list", await db.from("inventory_year_end_lists").insert({ id, year: 2025, saved_by: recorder, saved_at: "2026-01-08T10:00:00+08:00" }));
  ok("add its lines", await db.from("inventory_year_end_list_lines").insert(items.map((l) => ({
    list_id: id, item_id: l.item_id, stockroom: l.inventory_items.inventory_categories.stockroom,
    item: [l.inventory_items.name, l.inventory_items.size].filter(Boolean).join(" "), unit: l.inventory_items.unit,
    quantity: 10, unit_cost: l.cost === null ? null : Number(l.cost), total_cost: l.cost === null ? 0 : peso(new Decimal(l.cost).times(10)).toNumber(),
  }))));
  console.log("Saved a 2025 receipt and the Year-end list for 2025 with 8 lines.");
});

// INV-14, INV-17: reorder levels on a third of the items, set as trusted code. Of every 6 items in
// name order, one is at or below its level (Low stock), two are well above it and three have none.
// Items at 0 show Out of stock either way.
test("sets reorder levels", async () => {
  const items = ok("read items", await db.from("inventory_items").select("id, name, size").is("archived_at", null))
    .sort((a, b) => `${a.name} ${a.size ?? ""}`.localeCompare(`${b.name} ${b.size ?? ""}`, "en"));
  const balances = new Map(ok("read balances", await db.from("inventory_balances").select("item_id, balance")).map((b) => [b.item_id, Number(b.balance)]));
  let low = 0;
  for (const [i, item] of items.entries()) {
    const balance = balances.get(item.id) ?? 0;
    if (i % 6 > 2 || balance <= 0) continue;
    const level = i % 6 === 0 ? Math.ceil(balance * 1.2) : Math.floor(balance / 2);
    ok("set a reorder level", await db.from("inventory_items").update({ reorder_level: level }).eq("id", item.id).select("id"));
    if (balance <= level) low++;
  }
  expect(low).toBeGreaterThan(0);
  expect(items.filter((i) => (balances.get(i.id) ?? 0) <= 0).length).toBeGreaterThanOrEqual(3);
  console.log(`Set reorder levels; ${low} items are low on stock.`);
});

// INV-10, INV-11, INV-17: fake counts on the last day of the history, 8 that matched, 4 small
// differences that were adjusted and 2 big ones waiting for approval, an hour apart.
// The 3 items with no movements stay uncounted, for opening balances.
test("fills inventory with fake counts", async () => {
  const counted = ok("check counts", await db.from("inventory_counts").select("id").limit(1));
  if (counted.length) throw new Error("There are counts already. Run npm run db:reset first (it wipes local data).");
  const recorder = ok("find the admin test account", await db.from("admin_accounts").select("user_id").eq("email", "admin-test@example.test").single()).user_id;
  const items = ok("read items", await db.from("inventory_items").select("id, name, size, inventory_categories(stockroom)").is("archived_at", null));
  const balances = new Map(ok("read balances", await db.from("inventory_balances").select("item_id, balance")).map((b) => [b.item_id, Number(b.balance)]));
  const stocked = items.map((i) => ({ id: i.id, key: `${i.name} ${i.size ?? ""}`, stockroom: i.inventory_categories!.stockroom, balance: balances.get(i.id) ?? 0 }))
    .filter((i) => i.balance > 0)
    .sort((a, b) => roll(`count${a.key}`) - roll(`count${b.key}`) || a.key.localeCompare(b.key));
  // 2 off is within 2% from an available stock of 100.
  const adjusted = stocked.filter((i) => i.balance >= 100).slice(0, 4);
  const matched = stocked.filter((i) => !adjusted.includes(i)).slice(0, 8);
  const waiting = stocked.filter((i) => !adjusted.includes(i) && !matched.includes(i) && i.balance >= 10).slice(0, 2);
  expect([adjusted.length, matched.length, waiting.length]).toEqual([4, 8, 2]);
  // 5 PM on that day, or now if that is still ahead.
  const countedAt = new Date(Math.min(Date.parse(`${INVENTORY_END}T17:00:00+08:00`), Date.now())).toISOString();

  for (const [k, item] of [...adjusted, ...matched].entries()) {
    const difference = k < adjusted.length ? [-2, -1, 1, -1][k] : 0;
    let movement: string | null = null;
    if (difference) {
      movement = randomUUID();
      ok("add an adjustment", await db.from("inventory_movements").insert({
        id: movement, kind: "Adjustment", stockroom: item.stockroom, moved_on: INVENTORY_END, recorded_by: recorder, reason: "Count difference",
      }));
      ok("add the adjustment line", await db.from("inventory_movement_lines").insert({ id: randomUUID(), movement_id: movement, item_id: item.id, quantity: difference }));
    }
    ok("add a count", await db.from("inventory_counts").insert({
      id: randomUUID(), item_id: item.id, counted: new Decimal(item.balance).plus(difference).toNumber(), balance: item.balance,
      counted_by: recorder, counted_at: countedAt, state: "applied", movement_id: movement,
    }));
  }
  // 20% short and 15% over, far past the 2% that is adjusted at once.
  for (const [k, item] of waiting.entries()) {
    ok("add a waiting count", await db.from("inventory_counts").insert({
      id: randomUUID(), item_id: item.id, counted: Math.round(item.balance * [0.8, 1.15][k]), balance: item.balance,
      counted_by: recorder, counted_at: new Date(Date.parse(countedAt) - (1 - k) * 3_600_000).toISOString(), state: "waiting",
    }));
  }
  console.log(`Saved ${matched.length} matching, ${adjusted.length} adjusted and ${waiting.length} waiting counts.`);

  // INV-12: of the 3 items with no movements, 2 get an opening balance on the first day of the history, the first
  // with an opening unit cost and the second without one (marked No unit cost). The third stays uncounted.
  const used = new Set(ok("read lines", await selectAll((from, to) => db.from("inventory_movement_lines").select("item_id").order("id").range(from, to))).map((l) => l.item_id));
  const unused = items.filter((i) => !used.has(i.id)).sort((a, b) => `${a.name} ${a.size ?? ""}`.localeCompare(`${b.name} ${b.size ?? ""}`));
  expect(unused.length).toBe(3);
  for (const [k, item] of unused.slice(0, 2).entries()) {
    const movement = randomUUID();
    const quantity = [24, 12][k];
    ok("add an opening balance", await db.from("inventory_movements").insert({
      id: movement, kind: "Adjustment", stockroom: item.inventory_categories!.stockroom, moved_on: "2026-09-01", recorded_by: recorder, reason: "Opening balance",
    }));
    ok("add its line", await db.from("inventory_movement_lines").insert({
      id: randomUUID(), movement_id: movement, item_id: item.id, quantity, line_total: k === 0 ? peso(new Decimal("85.50").times(quantity)).toNumber() : null,
    }));
    ok("add its count", await db.from("inventory_counts").insert({
      id: randomUUID(), item_id: item.id, counted: quantity, balance: 0, counted_by: recorder,
      counted_at: "2026-09-01T08:00:00+08:00", state: "applied", movement_id: movement,
    }));
  }
});
