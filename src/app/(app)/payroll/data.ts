import "server-only";
import { cache } from "react";
import { attendanceFlags, savedDay, summarizeCutoff, workDayOf, type AttendanceStatus, type WorkDay } from "@/lib/attendance";
import { addDays, type Holiday } from "@/lib/cutoffs";
import { HOLIDAY_LOOKBACK_DAYS } from "@/lib/holiday-pay";
import { onAttendanceList } from "@/lib/cutoff-membership";
import type { PayBasisRow } from "@/lib/rates";
import { createClient } from "@/lib/supabase/server";
import { readData } from "@/lib/supabase/read-data";
import { selectAll } from "@/lib/select-all";

// Every loader here is wrapped in React's cache(): each runs once per request,
// however many components ask. Nothing is shared between requests.

// The one payroll settings row; rest days and the work day come from it too.
export const loadPayrollSettings = cache(async () => {
  const supabase = await createClient();
  const result = await supabase
    .from("payroll_settings")
    .select("rest_days, work_start, work_end, morning_end, afternoon_start, morning_break_start, morning_break_end, afternoon_break_start, afternoon_break_end, grace_minutes, night_differential_percent, leave_annual_days, leave_sick_days, leave_by_hire_month")
    .maybeSingle();
  return readData(result);
});

// Days of the week nobody works: 0 = Sunday ... 6 = Saturday.
export async function loadRestDays(): Promise<number[] | null> {
  return (await loadPayrollSettings())?.rest_days ?? null;
}

export const loadHolidays = cache(async (from: string, to: string): Promise<(Holiday & { id: string })[]> => {
  const supabase = await createClient();
  const result = await supabase
    .from("holidays")
    .select("id, holiday_date, name, kind")
    .is("archived_at", null)
    .gte("holiday_date", from)
    .lte("holiday_date", to)
    .order("holiday_date");
  return (readData(result) ?? []).map((h) => ({ id: h.id, date: h.holiday_date, name: h.name, kind: h.kind }));
});

// Live maternity leave periods touching from–to, by employee: no holiday pay
// inside one (PAY-27). Only the dates, through a function Payroll View may call.
export const loadMaternityPeriods = cache(async (from: string, to: string) => {
  const supabase = await createClient();
  const byEmployee = new Map<string, { start: string; end: string }[]>();
  for (const m of readData(await supabase.rpc("maternity_periods_between", { p_from: from, p_to: to })) ?? []) {
    byEmployee.set(m.employee_id, [...(byEmployee.get(m.employee_id) ?? []), { start: m.starts_on, end: m.ends_on }]);
  }
  return byEmployee;
});

export async function loadWorkDay(): Promise<WorkDay | null> {
  const data = await loadPayrollSettings();
  return data ? workDayOf(data) : null;
}

// Minimum wage versions, oldest first (contribution-split ticket 04), as dated
// rows like rates. Cached per request.
export const loadMinimumWages = cache(async () => {
  const supabase = await createClient();
  const result = await supabase
    .from("minimum_wages")
    .select("id, daily_rate, effective_date")
    .is("archived_at", null)
    .order("effective_date");
  return (readData(result) ?? []).map((m) => ({ id: m.id, dailyRate: m.daily_rate, effectiveDate: m.effective_date }));
});

// Everything entered against one cutoff, grouped by employee. Pass employeeId
// for one person's sheet, so it doesn't read the whole cutoff.
export function loadCutoffAttendance(period: { id: string; start: string; end: string; status?: string }, employeeId?: string) {
  const legacyOvertime = period.status === "in_review" || period.status === "approved" || period.status === "locked";
  return attendanceFor(period.id, period.start, period.end, employeeId ?? null, legacyOvertime);
}

// The two weeks before a period, so an absence there can block a regular
// holiday early in it (PAY-17). Pass employeeId for one person's sheet. Payroll
// and the sheet both read it here, so they see the same days.
export async function loadLookback(start: string, employeeId?: string) {
  const supabase = await createClient();
  const lookbackStart = addDays(start, -HOLIDAY_LOOKBACK_DAYS);
  const lookbackEnd = addDays(start, -1);
  const [holidays, rows] = await Promise.all([
    loadHolidays(lookbackStart, lookbackEnd),
    selectAll((from, to) => {
      const q = supabase
        .from("attendance_days")
        .select("employee_id, work_date, status")
        .is("archived_at", null)
        .gte("work_date", lookbackStart)
        .lte("work_date", lookbackEnd);
      return (employeeId ? q.eq("employee_id", employeeId) : q).order("work_date").order("id").range(from, to);
    }),
  ]);
  const days = new Map<string, { work_date: string; status: AttendanceStatus }[]>();
  for (const d of readData(rows)) days.set(d.employee_id, [...(days.get(d.employee_id) ?? []), d]);
  return { holidays, days };
}

// Every employee's pay basis switches, not archived (PAY-28). RLS returns none
// to admins without Payroll View, so everyone reads as daily pay.
export const loadPayBases = cache(async () => {
  const supabase = await createClient();
  const data = readData(await selectAll((from, to) =>
    supabase.from("employee_pay_basis").select("employee_id, basis, start_date").is("archived_at", null).order("id").range(from, to),
  ));
  const byEmployee = new Map<string, PayBasisRow[]>();
  for (const r of data) byEmployee.set(r.employee_id, [...(byEmployee.get(r.employee_id) ?? []), { basis: r.basis, startDate: r.start_date }]);
  return byEmployee;
});

// The employees on fixed pay on a cutoff's first day (PAY-28): the cutoff uses
// none of their attendance, so none of it needs checking. Attendance View reads
// these names too, through fixed_pay_on; the switches stay Payroll.
export const loadFixedPay = cache(async (periodStart: string) => {
  const supabase = await createClient();
  const rows = readData(await selectAll((from, to) =>
    supabase.rpc("fixed_pay_on", { p_date: periodStart }).order("employee_id").range(from, to),
  ));
  return new Set(rows.map((r) => r.employee_id));
});

// The database leaves fixed pay's attendance and empty days out (PAY-28).
export async function loadWaitingRequests(cutoffId: string) {
  const supabase = await createClient();
  const result = await selectAll((from, to) =>
    supabase.rpc("waiting_requests", { p_cutoff_id: cutoffId }).order("employee_id").range(from, to),
  );
  const rows = readData(result);
  return { employees: new Map(rows.map((row) => [row.employee_id, row.waiting])), total: rows.reduce((sum, row) => sum + row.waiting, 0) };
}

// Cached by plain values: cache() compares objects by identity.
const attendanceFor = cache(async (cutoffId: string, start: string, end: string, employeeId: string | null, legacyOvertime: boolean) => {
  const supabase = await createClient();
  const [days, bale, overtime] = await Promise.all([
    selectAll((from, to) => {
      const q = supabase
        .from("attendance_days")
        .select("id, employee_id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, ends_next_day, field_day, excused, note, source, checked_at, checked_by, undertime_decision, undertime_reason, undertime_decided_by, undertime_decided_at, late_decision, late_reason, late_decided_by, late_decided_at, entered_by, entered_at, created_at, excused_by, excused_at, day_decision, day_request_off, day_decided_by, day_decided_at, requested_status, updated_at, overtime_decision, overtime_minutes, overtime_reason, overtime_decided_by, overtime_decided_at")
        .is("archived_at", null)
        .gte("work_date", start)
        .lte("work_date", end);
      return (employeeId ? q.eq("employee_id", employeeId) : q).order("work_date").order("id").range(from, to);
    }),
    selectAll((from, to) => {
      const q = supabase.from("cash_advances").select("id, employee_id, days, note, created_at, entered_by, decision, decided_by, decided_at, updated_at, signed_on").eq("cutoff_id", cutoffId).is("archived_at", null);
      return (employeeId ? q.eq("employee_id", employeeId) : q).order("created_at").order("id").range(from, to);
    }),
    legacyOvertime ? selectAll((from, to) => {
      const q = supabase
        .from("overtime")
        .select("id, employee_id, work_date, minutes, reason, status, requested_by, created_at, decided_by, decided_at")
        .is("archived_at", null)
        .gte("work_date", start)
        .lte("work_date", end);
      return (employeeId ? q.eq("employee_id", employeeId) : q).order("work_date").order("id").range(from, to);
    }) : { data: [], error: null },
  ]);
  const group = <T extends { employee_id: string }>(rows: T[]) => {
    const map = new Map<string, T[]>();
    for (const r of rows) {
      const group = map.get(r.employee_id) ?? [];
      group.push(r);
      map.set(r.employee_id, group);
    }
    return map;
  };
  return { days: group(readData(days)), bale: group(readData(bale)), overtime: group(readData(overtime)) };
});

// How many employees the Attendance page marks "Needs a look" for a cutoff,
// so Payroll's review dialog and Needs attention agree with it.
export async function loadAttendanceToCheck(c: { id: string; period_start: string; period_end: string }) {
  const supabase = await createClient();
  const [work, settings, holidays, attendance, people, fixed] = await Promise.all([
    loadWorkDay(),
    loadPayrollSettings(),
    loadHolidays(c.period_start, c.period_end),
    loadCutoffAttendance({ id: c.id, start: c.period_start, end: c.period_end }),
    selectAll((from, to) =>
      supabase.from("employees").select("id, status, separated_on").is("archived_at", null).order("id").range(from, to),
    ),
    loadFixedPay(c.period_start),
  ]);
  if (!work) return 0;
  return readData(people).filter((p) => !fixed.has(p.id) && onAttendanceList({ status: p.status, separatedOn: p.separated_on }, attendance.days.get(p.id) ?? [], attendance.bale.get(p.id) ?? [], { start: c.period_start })).filter((p) => {
    const entries = (attendance.days.get(p.id) ?? []).map((d) => savedDay(d).entry);
    const s = summarizeCutoff({ start: c.period_start, end: c.period_end }, entries, work, settings?.rest_days ?? [0], holidays);
    return attendanceFlags(s).length > 0;
  }).length;
}
