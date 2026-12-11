import "server-only";
import { expectedInCutoff } from "@/lib/cutoff-membership";
import { cutoffDays, type Holiday } from "@/lib/cutoffs";
import { selectAll } from "@/lib/select-all";
import { readData } from "@/lib/supabase/read-data";
import { createClient } from "@/lib/supabase/server";

// The schedule of the cutoff that covers today in Manila, for anyone signed in
// (DES-10): current_cutoff_calendar returns only its period, rest days and
// holidays. Null when no cutoff covers today.
export async function loadCurrentSchedule() {
  const supabase = await createClient();
  const { data } = await supabase.rpc("current_cutoff_calendar");
  const row = data?.[0];
  if (!row) return null;
  return {
    periodStart: row.period_start,
    periodEnd: row.period_end,
    // The function builds this list itself: date, name and kind per holiday.
    ...cutoffDays(row.period_start, row.period_end, row.rest_days, row.holidays as Holiday[]),
  };
}

// The same cutoff's row, readable with Payroll View or Attendance View (RLS); null otherwise.
export async function loadCutoffStarting(periodStart: string) {
  const supabase = await createClient();
  const { data } = await supabase
    .from("cutoffs")
    .select("id, period_start, period_end, pay_month, half, status")
    .eq("period_start", periodStart)
    .is("archived_at", null)
    .maybeSingle();
  return data;
}

// Ids of the employees expected to attend the cutoff, by the rule Payroll uses
// (cutoff-membership). Reads only employees, so Attendance View is enough (ACC-5).
export async function loadExpectedToAttend(periodEnd: string) {
  const supabase = await createClient();
  const people = await selectAll((from, to) =>
    supabase.from("employees").select("id, status, hire_date").is("archived_at", null).order("id").range(from, to),
  );
  return readData(people)
    .filter((e) => expectedInCutoff({ status: e.status, hireDate: e.hire_date }, { end: periodEnd }))
    .map((e) => e.id);
}
