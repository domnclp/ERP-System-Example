import { renderToBuffer } from "@react-pdf/renderer";
import { getCurrentAdmin } from "@/lib/auth";
import { lastName } from "@/lib/names";
import { onAttendanceList } from "@/lib/cutoff-membership";
import { cutoffDays } from "@/lib/cutoffs";
import { formatLongPeriod, formatStamp } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { TimeRecordDocument, TimeRecordsSheetDocument } from "@/lib/pdf/reports";
import { createClient } from "@/lib/supabase/server";
import { scheduleLabel, sheetDepartments, sheetRow, timeRecordRows } from "@/lib/time-record";
import { loadCutoffAttendance, loadFixedPay, loadHolidays, loadRestDays, loadWorkDay } from "@/app/(app)/payroll/data";
import { pdfResponse } from "@/app/(app)/payroll/exports";

// Time records (ATT-12): one sheet for everyone on the cutoff's Attendance list, by
// department, or one employee's own page with ?employee=<id>. Attendance View prints
// them; printing records nothing. Fixed pay keeps no attendance, so no time
// record (PAY-28).
export async function GET(req: Request, ctx: RouteContext<"/attendance/cutoffs/[id]/time-records">) {
  const me = await getCurrentAdmin();
  if (!me.can("attendance", "view")) {
    return new Response("Printing time records needs the Attendance View permission.", { status: 403 });
  }
  const { id } = await ctx.params;
  const one = new URL(req.url).searchParams.get("employee");
  if (!isId(id) || (one !== null && !isId(one))) return new Response("Not found", { status: 404 });

  const supabase = await createClient();
  const people = supabase
    .from("employees")
    .select("id, employee_no, first_name, last_name, name_extension, status, separated_on, ...job_designations(field_staff), departments(name)")
    .order("last_name")
    .order("first_name");
  const loaded = await Promise.all([
    supabase.from("cutoffs").select("id, period_start, period_end, status, archived_at").eq("id", id).maybeSingle(),
    one ? people.eq("id", one) : people.is("archived_at", null),
    loadRestDays(),
    loadWorkDay(),
    // Needs Employees View; without it the business name falls back.
    supabase.rpc("employer_letterhead").maybeSingle(),
  ]).catch(() => null);
  if (!loaded) return new Response("Couldn't load the time records. Try again.", { status: 503 });
  const [{ data: c }, { data: employees, error }, restDays, work, { data: letterhead }] = loaded;
  if (!c || c.archived_at) return new Response("Not found", { status: 404 });
  if (error || !employees || !restDays || !work) return new Response("Couldn't load the time records. Try again.", { status: 503 });
  if (one && !employees.length) return new Response("Not found", { status: 404 });

  const [holidays, attendance, fixed] = await Promise.all([
    loadHolidays(c.period_start, c.period_end),
    loadCutoffAttendance({ id: c.id, start: c.period_start, end: c.period_end, status: c.status }, one ?? undefined),
    loadFixedPay(c.period_start),
  ]).catch(() => [null, null, null] as const);
  if (!holidays || !attendance || !fixed) return new Response("Couldn't load the time records. Try again.", { status: 503 });
  if (one && fixed.has(one)) return new Response("On fixed pay. No attendance is kept, so there's no time record.", { status: 404 });

  const { days, holidays: daysOff } = cutoffDays(c.period_start, c.period_end, restDays, holidays);
  const common = {
    company: letterhead?.business_name?.trim() || "Example ERP",
    period: formatLongPeriod(c.period_start, c.period_end),
    printed: formatStamp(new Date()),
    notFinal: c.status === "open" || c.status === "in_review",
  };

  if (one) {
    const [p] = employees;
    const flexible = Boolean(p.field_staff);
    const pages = [{
      name: `${p.first_name} ${lastName(p)}`,
      no: p.employee_no,
      department: p.departments?.name ?? null,
      schedule: scheduleLabel(work, flexible),
      flexible,
      rows: timeRecordRows(days, attendance.days.get(p.id) ?? [], work, flexible),
    }];
    return pdfResponse(await renderToBuffer(TimeRecordDocument({ ...common, pages })), `time-record-${p.employee_no}-${c.period_start}.pdf`, true);
  }

  const listed = employees
    // The Attendance list's people (attendance-section.tsx).
    .filter((p) => !fixed.has(p.id))
    .filter((p) => onAttendanceList({ status: p.status, separatedOn: p.separated_on }, attendance.days.get(p.id) ?? [], attendance.bale.get(p.id) ?? [], { start: c.period_start }))
    .map((p) => ({
      department: p.departments?.name ?? null,
      row: sheetRow(`${lastName(p)}, ${p.first_name}`, days, attendance.days.get(p.id) ?? [], work),
    }));
  if (!listed.length) return new Response("Nobody is on this cutoff's Attendance list.", { status: 404 });

  const pdf = await renderToBuffer(TimeRecordsSheetDocument({
    ...common,
    days: days.map((d) => ({ date: d.date, off: d.kind !== "work" })),
    holidays: daysOff,
    departments: sheetDepartments(listed),
  }));
  return pdfResponse(pdf, `time-records-${c.period_start}.pdf`, true);
}
