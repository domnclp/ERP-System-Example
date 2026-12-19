"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { MAX_CUTOFF_DAYS, MAX_PAY_DELAY_DAYS, checkCutoff, payDaysOff, type CutoffHalf } from "@/lib/cutoffs";
import { formatPeriod } from "@/lib/dates";
import { type FormResult, explainDbError, isId, typedValues } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { loadHolidays, loadRestDays } from "./data";

const isoDate = z.string().trim().regex(/^\d{4}-\d{2}-\d{2}$/, "Enter a valid date.");

// Database errors this file's actions can hit, in words an admin can act on.
const KNOWN_ERRORS = {
  cutoffs_no_overlap: "Those dates overlap another cutoff.",
  holidays_one_per_date: "There's already a holiday on that date.",
  cutoffs_at_most_16_days: `A cutoff can't be longer than ${MAX_CUTOFF_DAYS} days (Labor Code Art. 103).`,
  cutoffs_pay_day_within_16_days: `The pay day must be within ${MAX_PAY_DELAY_DAYS} days of the period end.`,
  cutoffs_one_half_per_month: "That month already has a cutoff with that mark.",
};
const explain = (error: { code?: string; message: string }, what: string) => explainDbError(error, what, KNOWN_ERRORS);

const CUTOFF_FIELDS = ["periodStart", "periodEnd", "payDay", "payMonth", "half"] as const;

// The field a database refusal of a cutoff's dates belongs under.
function cutoffErrorField(message: string): (typeof CUTOFF_FIELDS)[number] {
  if (/one_half_per_month/.test(message)) return "half";
  return /pay_day|pay day|Choose a working day/.test(message) ? "payDay" : "periodEnd";
}

// A cutoff's dates, month and mark from the form, checked against every rule
// (PAY-3, PAY-18) so each error lands under its field; the database checks
// them again. `self` is the cutoff being changed, which can't overlap itself.
async function readCutoffDates(formData: FormData, self?: string) {
  const typed = typedValues(formData, CUTOFF_FIELDS);
  const fail = (fields: FormResult["fields"]): FormResult => ({ fields, values: typed, at: Date.now() });

  const fieldErrors: Record<string, string> = {};
  for (const key of ["periodStart", "periodEnd", "payDay"] as const) {
    if (!isoDate.safeParse(typed[key]).success) fieldErrors[key] = "Choose a date.";
  }
  // The month comes from a month field, like 2026-11.
  if (!/^\d{4}-\d{2}$/.test(typed.payMonth)) fieldErrors.payMonth = "Choose the month.";
  if (typed.half !== "first" && typed.half !== "month_end") fieldErrors.half = "Choose first or second cutoff.";
  if (Object.keys(fieldErrors).length) return { refused: fail(fieldErrors) };
  const dates = {
    periodStart: typed.periodStart,
    periodEnd: typed.periodEnd,
    payDay: typed.payDay,
    payMonth: `${typed.payMonth}-01`,
    half: typed.half as CutoffHalf,
  };

  const supabase = await createClient();
  const [restDays, holidays, { data: others }] = await Promise.all([
    loadRestDays(),
    loadHolidays(dates.payDay, dates.payDay),
    supabase.from("cutoffs").select("id, period_start, period_end, pay_day, pay_month, half").is("archived_at", null),
  ]);
  const { errors } = checkCutoff(dates, {
    restDays: restDays ?? [],
    holidays,
    others: (others ?? []).filter((o) => o.id !== self).map((o) => ({ id: o.id, periodStart: o.period_start, periodEnd: o.period_end, payDay: o.pay_day, payMonth: o.pay_month, half: o.half })),
  });
  if (Object.keys(errors).length) return { refused: fail(errors) };
  return { typed, supabase, dates };
}

// A database refusal of a cutoff's dates: a permission or status refusal for
// the whole form, anything else under the field it belongs to.
function refusedDates(error: { code?: string; message: string }, what: string, typed: Record<string, string>): FormResult {
  const sentence = explain(error, what);
  return error.code === "42501"
    ? { error: sentence, values: typed, at: Date.now() }
    : { fields: { [cutoffErrorField(error.message)]: sentence }, values: typed, at: Date.now() };
}

// A new cutoff, created by hand (PAY-3).
export async function createCutoff(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const read = await readCutoffDates(formData);
  if (read.refused) return read.refused;
  const { typed, supabase, dates } = read;

  const { data, error } = await supabase
    .from("cutoffs")
    .insert({ period_start: dates.periodStart, period_end: dates.periodEnd, pay_day: dates.payDay, pay_month: dates.payMonth, half: dates.half })
    .select("id")
    .single();
  if (error) return refusedDates(error, "create cutoffs", typed);
  if (!data) return { error: "Couldn't create the cutoff. Try again.", values: typed, at: Date.now() };

  revalidatePath("/payroll", "layout");
  revalidatePath("/attendance", "layout");
  redirect(`/payroll/cutoffs/${data.id}`);
}

// An Open cutoff's dates, changed with the same rules as creating one (PAY-3).
// Past Open the database refuses (cutoff_dates_fixed_after_open).
export async function updateCutoffDates(id: string, _prev: FormResult, formData: FormData): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const read = await readCutoffDates(formData, id);
  if (read.refused) return read.refused;
  const { typed, supabase, dates } = read;

  const { data, error } = await supabase
    .from("cutoffs")
    .update({ period_start: dates.periodStart, period_end: dates.periodEnd, pay_day: dates.payDay, pay_month: dates.payMonth, half: dates.half })
    .eq("id", id)
    .select("id");
  if (error) return refusedDates(error, "change cutoffs", typed);
  if (!data?.length) return { error: "You don't have permission to change cutoffs.", values: typed, at: Date.now() };

  revalidatePath("/payroll", "layout");
  revalidatePath("/attendance", "layout");
  return { ok: "Dates saved.", values: typed, at: Date.now() };
}

// The database refuses a cutoff past Open, or one with live adjustments or
// cash advances (cutoff_status_rules), in words shown as they are.
export async function archiveCutoff(id: string): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();

  const { error } = await supabase.from("cutoffs").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: explain(error, "remove cutoffs"), at: Date.now() };

  revalidatePath("/payroll", "layout");
  revalidatePath("/attendance", "layout");
  return { ok: "Removed.", at: Date.now() };
}

// A removed cutoff back in use. The database refuses it if another cutoff now
// has its dates or its month and mark (cutoffs_no_overlap, cutoffs_one_half_per_month),
// or if its pay day is now more than 16 days from a neighbour's (cutoffs_pay_interval, PAY-18).
export async function restoreCutoff(id: string): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();

  const { data, error } = await supabase.from("cutoffs").update({ archived_at: null }).eq("id", id).select("id");
  if (error) return { error: explain(error, "restore cutoffs"), at: Date.now() };
  if (!data?.length) return { error: "You don't have permission to restore cutoffs.", at: Date.now() };

  revalidatePath("/payroll", "layout");
  revalidatePath("/attendance", "layout");
  return { ok: "Restored.", at: Date.now() };
}

// Open cutoffs whose pay day isn't a working day any more (PAY-18), all of
// them or those paid on `payDay`. A cutoff past Open is left alone.
async function openCutoffsPaidOnDayOff(payDay?: string) {
  const supabase = await createClient();
  let query = supabase.from("cutoffs").select("period_start, period_end, pay_day").eq("status", "open").is("archived_at", null);
  if (payDay) query = query.eq("pay_day", payDay);
  const { data } = await query;
  const cutoffs = (data ?? []).map((c) => ({ periodStart: c.period_start, periodEnd: c.period_end, payDay: c.pay_day }));
  if (!cutoffs.length) return [];
  const days = cutoffs.map((c) => c.payDay).sort();
  const [restDays, holidays] = await Promise.all([loadRestDays(), loadHolidays(days[0], days[days.length - 1])]);
  return payDaysOff(cutoffs, restDays ?? [], holidays);
}

const periods = (cutoffs: { periodStart: string; periodEnd: string }[]) =>
  cutoffs.map((c) => formatPeriod(c.periodStart, c.periodEnd)).join(" and ");

const TIMES = ["workStart", "morningBreakStart", "morningBreakEnd", "morningEnd", "afternoonStart", "afternoonBreakStart", "afternoonBreakEnd", "workEnd"] as const;
const clock = z.string().regex(/^\d{2}:\d{2}$/, "Enter every time of the work day.");

// The two sessions and their short breaks, in the order they happen (ATT-7).
const WorkScheduleInput = z
  .object({
    restDays: z.array(z.coerce.number().int().min(0).max(6)).max(6, "At least one day of the week must be a working day."),
    workStart: clock, morningBreakStart: clock, morningBreakEnd: clock, morningEnd: clock,
    afternoonStart: clock, afternoonBreakStart: clock, afternoonBreakEnd: clock, workEnd: clock,
    graceMinutes: z.coerce.number().int().min(0, "Grace is 0 to 60 minutes.").max(60, "Grace is 0 to 60 minutes."),
    // PAY-11: DOLE's floor is 10%; the company may pay more.
    nightDifferentialPercent: z.coerce.number().min(10, "Enter a night differential from 10% to 100%. DOLE's minimum is 10%.").max(100, "Enter a night differential from 10% to 100%. DOLE's minimum is 10%."),
  })
  .refine((v) => v.workStart < v.morningEnd && v.afternoonStart < v.workEnd, { message: "Each session must end after it starts." })
  .refine((v) => v.morningEnd <= v.afternoonStart, { message: "The afternoon must start after the morning ends." })
  .refine(
    (v) => v.workStart <= v.morningBreakStart && v.morningBreakStart < v.morningBreakEnd && v.morningBreakEnd <= v.morningEnd &&
      v.afternoonStart <= v.afternoonBreakStart && v.afternoonBreakStart < v.afternoonBreakEnd && v.afternoonBreakEnd <= v.workEnd,
    { message: "Each short break must end after it starts, inside its session." },
  );

export async function updateWorkSchedule(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = {
    restDays: formData.getAll("restDays").map(String).join(","),
    ...Object.fromEntries(TIMES.map((t) => [t, String(formData.get(t) ?? "")])),
    graceMinutes: String(formData.get("graceMinutes") ?? ""),
    nightDifferentialPercent: String(formData.get("nightDifferentialPercent") ?? ""),
  };
  const parsed = WorkScheduleInput.safeParse({ ...typed, restDays: formData.getAll("restDays") });
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };

  const supabase = await createClient();
  const { data: claims } = await supabase.auth.getClaims();
  const { data, error } = await supabase
    .from("payroll_settings")
    .update({
      work_start: parsed.data.workStart,
      morning_break_start: parsed.data.morningBreakStart,
      morning_break_end: parsed.data.morningBreakEnd,
      morning_end: parsed.data.morningEnd,
      afternoon_start: parsed.data.afternoonStart,
      afternoon_break_start: parsed.data.afternoonBreakStart,
      afternoon_break_end: parsed.data.afternoonBreakEnd,
      work_end: parsed.data.workEnd,
      grace_minutes: parsed.data.graceMinutes,
      night_differential_percent: parsed.data.nightDifferentialPercent,
      rest_days: [...new Set(parsed.data.restDays)].sort(),
      updated_by: claims?.claims.sub ?? null,
    })
    .eq("id", true)
    .select("id");
  if (error || !data?.length) {
    return { error: error ? explain(error, "change the work schedule") : "You don't have permission to change the work schedule.", values: typed, at: Date.now() };
  }

  // A rest-day change is never refused because of a pay day; say which Open
  // cutoffs now need another one.
  const off = await openCutoffsPaidOnDayOff();
  revalidatePath("/payroll", "layout");
  revalidatePath("/attendance", "layout");
  const note = !off.length
    ? ""
    : off.length === 1
      ? ` The pay day of ${periods(off)} is now a rest day: choose another pay day there.`
      : ` The pay days of ${periods(off)} are now rest days: choose other pay days there.`;
  return { ok: `Saved.${note}`, values: typed, at: Date.now() };
}

const HolidayInput = z.object({
  date: isoDate,
  name: z.string().trim().min(1, "Enter the holiday's name.").max(120, "Keep the name under 120 characters."),
  kind: z.enum(["regular", "special_non_working", "special_working"], "Choose the kind of holiday."),
});

export async function addHoliday(_prev: FormResult, formData: FormData): Promise<FormResult> {
  const typed = typedValues(formData, ["date", "name", "kind"]);
  const parsed = HolidayInput.safeParse(typed);
  if (!parsed.success) return { error: parsed.error.issues[0]?.message, values: typed, at: Date.now() };

  const supabase = await createClient();
  const { error } = await supabase
    .from("holidays")
    .insert({ holiday_date: parsed.data.date, name: parsed.data.name, kind: parsed.data.kind });
  if (error) return { error: explain(error, "add holidays"), values: typed, at: Date.now() };

  // A holiday on an Open cutoff's pay day is saved all the same (PAY-18).
  const off = parsed.data.kind === "special_working" ? [] : await openCutoffsPaidOnDayOff(parsed.data.date);
  revalidatePath("/payroll", "layout");
  revalidatePath("/attendance", "layout");
  const note = off.length ? ` It's the pay day of ${periods(off)}: choose another pay day there.` : "";
  return { ok: `${parsed.data.name} added.${note}`, at: Date.now() };
}

export async function archiveHoliday(id: string): Promise<FormResult> {
  if (!isId(id)) return { error: "Refresh the page and try again.", at: Date.now() };
  const supabase = await createClient();
  const { error } = await supabase.from("holidays").update({ archived_at: new Date().toISOString() }).eq("id", id);
  if (error) return { error: explain(error, "remove holidays"), at: Date.now() };

  revalidatePath("/payroll", "layout");
  revalidatePath("/attendance", "layout");
  return { ok: "Removed.", at: Date.now() };
}
