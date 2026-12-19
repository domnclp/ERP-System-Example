"use server";

import { revalidatePath } from "next/cache";
import { usesLocalSupabase } from "@/lib/supabase/env";
import { z } from "zod";
import { OWN_ATTENDANCE } from "@/lib/attendance";
import { fieldRowProblem } from "@/lib/attendance-import";
import { cutoffDays } from "@/lib/cutoffs";
import { formatFullDayMonth, todayInManila } from "@/lib/dates";
import { type FormResult, explainDbError, isId, typedValues } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { selectAll } from "@/lib/select-all";
import { loadFixedPay, loadHolidays, loadPayrollSettings } from "@/app/(app)/payroll/data";

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.");
const clock = z
  .string()
  .trim()
  .refine((v) => !v || /^([01]?\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(v), "Enter times like 08:00 or 17:30.")
  .transform((v) => (v ? v : null));

// Database errors this file's actions can hit, in words an admin can act on.
const KNOWN_ERRORS = {
  attendance_days_next_day: "A next-day time out must be 07:00 or earlier.",
  attendance_days_afternoon: "Tick Next day for a time out after midnight.",
  attendance_days_field_day: "On a flexible schedule, a day has one time in and one time out. Tick Next day for a time out after midnight.",
  "check constraint \"attendance_days": "Check the times: time out must be after time in, an absence or leave has no times, and an excused day needs a note.",
  attendance_one_per_day: "That day already has an entry. Reload the page.",
};
const explain = (error: { code?: string; message: string }, what: string) => explainDbError(error, what, KNOWN_ERRORS);

function refresh(cutoffId: string) {
  revalidatePath(`/attendance/cutoffs/${cutoffId}`, "layout");
  revalidatePath("/attendance");
  // The register on Payroll reads attendance too.
  revalidatePath("/payroll", "layout");
}

const DayRequestInput = z.object({
  cutoffId: z.string().refine(isId),
  dayId: z.string().refine(isId),
  updatedAt: z.string().min(1),
  decision: z.enum(["approved", "rejected", "undo"]),
  replacement: z.enum(["present", "half_day", "absent"]).optional(),
  dayOff: z.boolean().optional(),
});
const CashAdvanceRequestInput = DayRequestInput.omit({ dayId: true, replacement: true, dayOff: true }).extend({ id: z.string().refine(isId) });
const TimeRequestInput = DayRequestInput.omit({ replacement: true, dayOff: true }).extend({
  kind: z.enum(["late", "undertime"]),
  decision: z.enum(["waived", "with_deduction", "not_approved", "undo"]),
  reason: z.string().trim().max(300).optional(),
});
const OvertimeRequestInput = DayRequestInput.omit({ replacement: true, dayOff: true }).extend({
  minutes: z.number().int().min(0).optional(),
  reason: z.string().trim().max(300).optional(),
});

export async function decideOvertimeRequest(input: z.input<typeof OvertimeRequestInput>): Promise<FormResult> {
  const parsed = OvertimeRequestInput.safeParse(input);
  if (!parsed.success) return { error: "Enter approved minutes and a reason of up to 300 characters.", at: Date.now() };
  const { cutoffId, dayId, updatedAt, decision, minutes, reason } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_day_overtime", {
    p_day_id: dayId, p_cutoff_id: cutoffId, p_updated_at: updatedAt,
    p_decision: decision, p_minutes: minutes, p_reason: reason,
  });
  if (error) return { error: explain(error, "decide this overtime request"), at: Date.now() };
  refresh(cutoffId);
  return { ok: decision === "undo" ? "Decision undone." : "Decision saved.", at: Date.now() };
}

export async function decideTimeRequest(input: z.input<typeof TimeRequestInput>): Promise<FormResult> {
  const parsed = TimeRequestInput.safeParse(input);
  if (!parsed.success) return { error: "Check the decision and keep the reason under 300 characters.", at: Date.now() };
  const { cutoffId, dayId, updatedAt, kind, decision, reason } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_time_request", {
    p_day_id: dayId, p_cutoff_id: cutoffId, p_updated_at: updatedAt,
    p_kind: kind, p_decision: decision, p_reason: reason,
  });
  if (error) return { error: explain(error, `decide this ${kind} request`), at: Date.now() };
  refresh(cutoffId);
  return { ok: decision === "undo" ? "Decision undone." : "Decision saved.", at: Date.now() };
}

export async function decideCashAdvance(input: z.input<typeof CashAdvanceRequestInput>): Promise<FormResult> {
  const parsed = CashAdvanceRequestInput.safeParse(input);
  if (!parsed.success) return { error: "Reload the sheet and try again.", at: Date.now() };
  const { cutoffId, id, updatedAt, decision } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_cash_advance", {
    p_id: id, p_cutoff_id: cutoffId, p_updated_at: updatedAt, p_decision: decision,
  });
  if (error) return { error: explain(error, "decide this cash advance"), at: Date.now() };
  refresh(cutoffId);
  return { ok: decision === "undo" ? "Decision undone." : "Decision saved.", at: Date.now() };
}

export async function decideDayRequest(input: z.input<typeof DayRequestInput>): Promise<FormResult> {
  const parsed = DayRequestInput.safeParse(input);
  if (!parsed.success) return { error: "Reload the sheet and try again.", at: Date.now() };
  const { cutoffId, dayId, updatedAt, decision, replacement, dayOff } = parsed.data;
  const supabase = await createClient();
  const { error } = await supabase.rpc("decide_day_request", {
    p_day_id: dayId, p_cutoff_id: cutoffId, p_updated_at: updatedAt,
    p_decision: decision, p_replacement: replacement, p_day_off_work: dayOff,
  });
  if (error) return { error: explain(error, "decide this request"), at: Date.now() };
  refresh(cutoffId);
  return { ok: decision === "undo" ? "Decision undone." : "Decision saved.", at: Date.now() };
}

// An empty working day before today is an absence waiting for a decision
// (ATT-6). Approving it saves it as Absent and decides it in one step; to turn
// it down, pick what they did instead.
export async function approveEmptyDay(ctx: { cutoffId: string; employeeId: string }, date: string): Promise<FormResult> {
  if (!isId(ctx.cutoffId) || !isId(ctx.employeeId) || !isoDate.safeParse(date).success) return { error: "Reload the sheet and try again.", at: Date.now() };
  const supabase = await createClient();
  const { error } = await supabase.rpc("approve_empty_day", { p_employee_id: ctx.employeeId, p_cutoff_id: ctx.cutoffId, p_date: date });
  if (error) return { error: explain(error, "approve this absence"), at: Date.now() };
  refresh(ctx.cutoffId);
  return { ok: "Decision saved.", at: Date.now() };
}

// ---------------------------------------------------------------------------
// One employee's days, saved together
// ---------------------------------------------------------------------------

const DayInput = z
  .object({
    date: isoDate,
    status: z.enum(["present", "half_day", "absent", "leave", "sick_leave", "paternity_leave", "solo_parent_leave", "special_leave_women", "vawc_leave", "maternity_leave_allocation", "holiday", "rest_day"], "Choose what the day was."),
    morningIn: clock,
    morningOut: clock,
    afternoonIn: clock,
    afternoonOut: clock,
    nextDay: z.boolean(),
    // Shown by the sheet, so the checks below read the right times. The database sets the flag itself.
    fieldDay: z.boolean().optional(),
    note: z.string().trim().max(300, "Keep the note under 300 characters.").transform((v) => (v ? v : null)),
  })
  // A field day's time in is the morning time in, and it has no other session (ATT-6).
  .transform((v) => ({ ...v, outFrom: v.fieldDay ? v.morningIn : v.afternoonIn }))
  .refine((v) => !v.morningIn || !v.morningOut || v.morningOut > v.morningIn, { message: "The morning's time out must be after its time in." })
  // Only the afternoon can end after midnight, ticked Next day, up to 07:00 (ATT-6).
  .refine((v) => !v.outFrom || !v.afternoonOut || v.nextDay || v.afternoonOut > v.outFrom, { message: "Tick Next day for a time out after midnight." })
  .refine((v) => !v.nextDay || !v.afternoonOut || (v.afternoonOut <= "07:00" && (!v.outFrom || v.afternoonOut <= v.outFrom)), {
    message: "A next-day time out must be 07:00 or earlier.",
  })
  // A half day is one session (ATT-6); the database refuses it too.
  .refine((v) => v.fieldDay || v.status !== "half_day" || !((v.morningIn || v.morningOut) && (v.afternoonIn || v.afternoonOut)), {
    message: "A half day has one session. Clear the other session's times or pick Present.",
  });

/** "" for status means nothing saved: No entry yet, Rest day or Not worked (ATT-6). */
export type DayChange = { date: string; status: string; morningIn: string; morningOut: string; afternoonIn: string; afternoonOut: string; nextDay: boolean; fieldDay?: boolean; note: string };
const SESSION_COLUMNS = [["morningIn", "morning_in"], ["morningOut", "morning_out"], ["afternoonIn", "afternoon_in"], ["afternoonOut", "afternoon_out"]] as const;

// Every day the admin changed on the sheet, in one write: all saved or none.
// A day with an entry is matched to it by date on the server, so the page
// can't point an id at someone else's row. A day with no times left on the
// empty choice archives its entry, as it was.
export async function saveDays(ctx: { cutoffId: string; employeeId: string }, changes: DayChange[]): Promise<FormResult> {
  if (!isId(ctx.cutoffId) || !isId(ctx.employeeId) || !Array.isArray(changes)) return { error: "Reload the sheet and try again.", at: Date.now() };
  const rows = [];
  const cleared: string[] = [];
  for (const change of changes.slice(0, 31)) {
    if (change.status === "") {
      if (isoDate.safeParse(change.date).success) cleared.push(change.date);
      continue;
    }
    const parsed = DayInput.safeParse(change);
    if (!parsed.success) return { error: `${formatFullDayMonth(change.date)}: ${parsed.error.issues[0]?.message}`, at: Date.now() };
    const v = parsed.data;
    const timed = v.status === "present" || v.status === "half_day";
    rows.push({
      work_date: v.date,
      status: v.status,
      ...Object.fromEntries(SESSION_COLUMNS.map(([k, col]) => [col, timed && v[k] ? v[k] : null])) as Record<(typeof SESSION_COLUMNS)[number][1], string | null>,
      ends_next_day: timed && v.nextDay && Boolean(v.afternoonOut),
      note: v.note,
    });
  }
  if (!rows.length && !cleared.length) return { ok: "Nothing to save.", at: Date.now() };

  const supabase = await createClient();
  const { data: existing } = await supabase
    .from("attendance_days")
    .select("id, work_date, status, morning_in, morning_out, afternoon_in, afternoon_out, note, source")
    .eq("employee_id", ctx.employeeId)
    .in("work_date", [...rows.map((r) => r.work_date), ...cleared])
    .is("archived_at", null);
  const byDate = new Map((existing ?? []).map((e) => [e.work_date, e]));
  // Cleared days go in the same write, unchanged but archived.
  const archived = new Date().toISOString();
  const clears = cleared.flatMap((date) => {
    const e = byDate.get(date);
    return e ? [{ ...e, archived_at: archived }] : [];
  });
  if (!rows.length && !clears.length) return { ok: "Nothing to save.", at: Date.now() };
  // shortcut: an upsert needs Attendance Create as well as Edit, even when every day already has an entry; split the write if a role ever corrects without entering.
  const { error } = await supabase.from("attendance_days").upsert(
    [
      ...rows.map((r) => {
        const old = byDate.get(r.work_date);
        return {
          ...r,
          ...(old ? { id: old.id } : {}),
          // An unchanged time keeps its seconds, so it doesn't count as a change.
          ...Object.fromEntries(SESSION_COLUMNS.map(([, col]) => [col, old?.[col]?.slice(0, 5) === r[col] ? old[col] : r[col]])),
          source: "manual" as const,
          archived_at: null,
        };
      }),
      ...clears,
    ].map((r) => ({ ...r, employee_id: ctx.employeeId })),
    { onConflict: "id", defaultToNull: false },
  );
  if (error) return { error: explain(error, "save attendance"), at: Date.now() };

  refresh(ctx.cutoffId);
  const saved = rows.length + clears.length;
  return { ok: `Saved ${saved} ${saved === 1 ? "day" : "days"}.`, at: Date.now() };
}

// Marks a saved day checked, or takes the mark off (ATT-8). The database
// records who and when, and clears the mark if the day is changed later.
export async function checkDay(ctx: { cutoffId: string; employeeId: string }, date: string, checked: boolean): Promise<FormResult> {
  if (!isId(ctx.cutoffId) || !isId(ctx.employeeId) || typeof checked !== "boolean") return { error: "Reload the sheet and try again.", at: Date.now() };
  if (!isoDate.safeParse(date).success) return { error: "Enter a valid date.", at: Date.now() };
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("attendance_days")
    .update({ checked_at: checked ? new Date().toISOString() : null })
    .eq("employee_id", ctx.employeeId)
    .eq("work_date", date)
    .is("archived_at", null)
    .select("id");
  if (error) return { error: explain(error, "mark this day"), at: Date.now() };
  if (!data?.length) return { error: "Save the day first, then mark it checked.", at: Date.now() };

  refresh(ctx.cutoffId);
  return { ok: checked ? "Marked checked." : "Mark taken off.", at: Date.now() };
}

// Marks every working day with no entry yet as present at the regular hours,
// for everyone not separated. Days already entered are left alone. Past Open,
// the attendance trigger refuses and its sentence is shown. Local test data only.
export async function fillPresentDays(cutoffId: string): Promise<FormResult> {
  if (!usesLocalSupabase()) return { error: "Fill in present days is only for local test data.", at: Date.now() };
  if (!isId(cutoffId)) return { error: "Reload the sheet and try again.", at: Date.now() };
  const supabase = await createClient();
  const [{ data: cutoff }, settings] = await Promise.all([
    supabase.from("cutoffs").select("period_start, period_end").eq("id", cutoffId).maybeSingle(),
    loadPayrollSettings(),
  ]);
  if (!cutoff || !settings) return { error: "You don't have access to this cutoff.", at: Date.now() };

  const holidays = await loadHolidays(cutoff.period_start, cutoff.period_end);
  const today = todayInManila();
  // Days up to and including today; the days ahead stay empty.
  const workDays = cutoffDays(cutoff.period_start, cutoff.period_end, settings.rest_days, holidays)
    .days.filter((d) => d.kind === "work" && d.date <= today)
    .map((d) => d.date);

  // One write: the database adds only the days without a live entry.
  // The database fills both sessions at the scheduled hours.
  const { data, error } = await supabase.rpc("fill_present_days", { p_days: workDays }).single();
  if (error) return { error: explain(error, "enter attendance"), at: Date.now() };
  // Your own days are left for another admin (ACC-3).
  const own = data.skipped ? ` Skipped your own ${data.skipped} ${data.skipped === 1 ? "day" : "days"}: ask another admin with Attendance access.` : "";
  if (!data.added) {
    return { ok: data.skipped ? own.trim() : "Every working day up to today already has an entry.", at: Date.now() };
  }

  refresh(cutoffId);
  return { ok: `Filled ${data.added} days as present at regular hours. Correct the exceptions per employee.${own}`, at: Date.now() };
}

// ---------------------------------------------------------------------------
// CSV import
// ---------------------------------------------------------------------------

const ImportRow = z.object({
  employeeNo: z.string().trim().min(1),
  date: isoDate,
  morningIn: clock,
  morningOut: clock,
  afternoonIn: clock,
  afternoonOut: clock,
});

export type ImportOutcome = FormResult & { added?: number; updated?: number; skipped?: string[] };

// Imported rows become days with their two sessions' times; the database works
// out Present or Half day from them (ATT-6). A day someone entered by hand is
// never overwritten; an earlier import of the same day is replaced.
export async function importAttendance(cutoffId: string, raw: unknown[]): Promise<ImportOutcome> {
  if (!isId(cutoffId)) return { error: "Reload the sheet and try again.", at: Date.now() };
  const rows = z.array(ImportRow).max(5000, "Import at most 5,000 rows at a time.").safeParse(raw);
  if (!rows.success) return { error: "Some rows aren't in the expected shape. Check the preview.", at: Date.now() };

  const supabase = await createClient();
  const dates = rows.data.map((r) => r.date).sort();
  const [{ data: cutoff, error: cutoffError }, { data: people, error: peopleError }, { data: saved, error: savedError }] = await Promise.all([
    supabase.from("cutoffs").select("period_start, period_end").eq("id", cutoffId).is("archived_at", null).maybeSingle(),
    selectAll((from, to) =>
      supabase.from("employees").select("id, employee_no, job_designations(field_staff)").is("archived_at", null).order("id").range(from, to),
    ),
    // A saved import day keeps its field-day flag after a designation change (D15).
    selectAll((from, to) =>
      supabase.from("attendance_days").select("id, employee_id, work_date, field_day")
        .gte("work_date", dates[0] ?? "").lte("work_date", dates.at(-1) ?? "").eq("source", "import").is("archived_at", null).order("id").range(from, to),
    ),
  ]);
  if (cutoffError || peopleError || savedError) return { error: "Couldn't load the cutoff or employees. Try the import again.", at: Date.now() };
  if (!cutoff) return { error: "You don't have access to this cutoff.", at: Date.now() };
  // Fixed pay keeps no attendance (PAY-28), so their rows are skipped.
  const fixed = await loadFixedPay(cutoff.period_start);

  const savedField = new Map(saved.map((d) => [`${d.employee_id}|${d.work_date}`, d.field_day]));
  const byNo = new Map(people.map((p) => [p.employee_no.toUpperCase(), { id: p.id, field: Boolean(p.job_designations?.field_staff) }]));
  type ImportedDay = { line: number; employee_id: string; work_date: string; morning_in: string | null; morning_out: string | null; afternoon_in: string | null; afternoon_out: string | null };
  const skipped: string[] = [];
  const days: ImportedDay[] = [];
  const seen = new Set<string>();

  rows.data.forEach((r, i) => {
    const line = `Row ${i + 2}`;
    const person = byNo.get(r.employeeNo.toUpperCase());
    if (!person) return skipped.push(`${line}: no employee ${r.employeeNo}`);
    const employeeId = person.id;
    if (fixed.has(employeeId)) return skipped.push(`${line}: ${r.employeeNo} is on fixed pay. No attendance is kept.`);
    if (r.date < cutoff.period_start || r.date > cutoff.period_end) return skipped.push(`${line}: ${r.date} is outside this cutoff`);
    // Field staff have one time in and one time out (D19); the database sets the Next day tick.
    const field = savedField.get(`${employeeId}|${r.date}`) ?? person.field;
    const fieldProblem = field ? fieldRowProblem(r) : null;
    if (fieldProblem) return skipped.push(`${line}: ${fieldProblem}`);
    // An afternoon time out earlier than its time in is the next day, up to 07:00; the database sets the tick (ATT-6).
    if ((r.morningIn && r.morningOut && r.morningOut <= r.morningIn) || (r.afternoonIn && r.afternoonOut && r.afternoonOut === r.afternoonIn)) {
      return skipped.push(`${line}: a time out isn't after its time in`);
    }
    if (r.afternoonIn && r.afternoonOut && r.afternoonOut < r.afternoonIn && r.afternoonOut > "07:00") {
      return skipped.push(`${line}: a next-day time out must be 07:00 or earlier`);
    }
    const key = `${employeeId}|${r.date}`;
    if (seen.has(key)) return skipped.push(`${line}: ${r.employeeNo} on ${r.date} appears twice`);
    seen.add(key);
    days.push({ line: i + 2, employee_id: employeeId, work_date: r.date, morning_in: r.morningIn, morning_out: r.morningOut, afternoon_in: r.afternoonIn, afternoon_out: r.afternoonOut });
  });

  let added = 0;
  let updated = 0;
  if (days.length) {
    const { data, error } = await supabase.rpc("import_attendance_days", { p_cutoff_id: cutoffId, p_days: days }).single();
    if (error) return { error: explain(error, "import attendance"), skipped, at: Date.now() };
    ({ added, updated } = data);
    for (const line of data.skipped) {
      const row = rows.data[line - 2];
      skipped.push(`Row ${line}: Kept existing attendance for ${row.employeeNo} on ${row.date}.`);
    }
    // Your own rows aren't imported (ACC-3).
    for (const line of data.own) skipped.push(`Row ${line}: ${OWN_ATTENDANCE}`);
    skipped.sort((a, b) => parseInt(a.slice(4)) - parseInt(b.slice(4)));
  }

  refresh(cutoffId);
  return {
    ok: `Imported ${added} new ${added === 1 ? "day" : "days"} and updated ${updated}.`,
    added,
    updated,
    skipped,
    at: Date.now(),
  };
}

// ---------------------------------------------------------------------------
// Cash advances (bale)
// ---------------------------------------------------------------------------

const BaleInput = z.object({
  days: z
    .string()
    .trim()
    .regex(/^\d{1,2}(\.5)?$/, "Enter the days as a whole or half number, like 1 or 1.5.")
    .refine((v) => Number(v) > 0 && Number(v) <= 15, "Between 0.5 and 15 days."),
  note: z.string().trim().max(300).transform((v) => (v ? v : null)),
});

export async function addCashAdvance(
  ctx: { cutoffId: string; employeeId: string },
  _prev: FormResult,
  formData: FormData,
): Promise<FormResult> {
  if (!isId(ctx.cutoffId) || !isId(ctx.employeeId)) return { error: "Reload the sheet and try again.", at: Date.now() };
  const typed = typedValues(formData, ["days", "note"]);
  const parsed = BaleInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };

  const supabase = await createClient();
  const { error } = await supabase.from("cash_advances").insert({
    employee_id: ctx.employeeId,
    cutoff_id: ctx.cutoffId,
    days: Number(parsed.data.days),
    note: parsed.data.note,
  });
  if (error) return { error: explain(error, "add cash advances"), values: typed, at: Date.now() };

  refresh(ctx.cutoffId);
  return { ok: "Cash advance added.", at: Date.now() };
}

export async function archiveCashAdvance(cutoffId: string, id: string): Promise<FormResult> {
  if (!isId(cutoffId) || !isId(id)) return { error: "Reload the sheet and try again.", at: Date.now() };
  const supabase = await createClient();
  const { error } = await supabase.from("cash_advances").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: explain(error, "remove cash advances"), at: Date.now() };
  refresh(cutoffId);
  return { ok: "Removed.", at: Date.now() };
}
