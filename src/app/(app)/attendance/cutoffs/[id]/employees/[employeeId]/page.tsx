import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { Warning } from "@material-symbols-svg/react/w300";
import { BackLink } from "@/components/back-link";
import { MetaLine } from "@/components/meta-line";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { OWN_ATTENDANCE, dayChoices, dayResult, formatMinutes, savedDay, summarizeCutoff, type LeaveStatus } from "@/lib/attendance";
import { lastName } from "@/lib/names";
import { dayRequestKind, isDayRequestWaiting, overtimeMinutes } from "@/lib/attendance-requests";
import { getCurrentAdmin } from "@/lib/auth";
import { OWN_PAY } from "@/lib/access-labels";
import { cutoffDays } from "@/lib/cutoffs";
import { isEmptyDay, passed as hasPassed } from "@/lib/cutoff-membership";
import { holidayStatuses, holidaysPaidBefore, lookbackDays } from "@/lib/holiday-pay";
import { isId } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { formatDateWithWeekday, formatPeriod, formatStamp, todayInManila } from "@/lib/dates";
import { HOLIDAY_KIND_LABEL } from "@/lib/labels";
import { loadCutoffAttendance, loadFixedPay, loadHolidays, loadLookback, loadMaternityPeriods, loadRestDays, loadWorkDay } from "@/app/(app)/payroll/data";
import { loadLeave } from "@/app/(app)/payroll/yearly-data";
import { PrintTimeRecordButton } from "../../attendance-controls";
import { DaySheet, RequestsPanel, type RequestRow } from "./controls";

export const metadata: Metadata = {
  title: "Attendance · Example ERP",
};

export default function EmployeeAttendancePage({ params }: PageProps<"/attendance/cutoffs/[id]/employees/[employeeId]">) {
  return (
    <Suspense
      fallback={
        <>
          <PageHeader title="Attendance" sub="Loading…" />
          <div className={`${card} h-96`} />
        </>
      }
    >
      <EmployeeAttendance params={params} />
    </Suspense>
  );
}

async function EmployeeAttendance({ params }: Pick<PageProps<"/attendance/cutoffs/[id]/employees/[employeeId]">, "params">) {
  const { id, employeeId } = await params;
  if (!isId(id) || !isId(employeeId)) notFound();

  const supabase = await createClient();
  // RLS hides these rows from anyone without access, so they can start before
  // the permission check.
  const [me, { data: c }, { data: e }, restDays, work, { data: ownEmployeeId }, { data: adminEmployee }] = await Promise.all([
    getCurrentAdmin(),
    supabase.from("cutoffs").select("id, period_start, period_end, status, archived_at").eq("id", id).maybeSingle(),
    supabase.from("employees").select("id, employee_no, first_name, last_name, name_extension, ...job_designations(job_designation:name, field_staff), status, hire_date, separated_on").eq("id", employeeId).maybeSingle(),
    loadRestDays(),
    loadWorkDay(),
    supabase.rpc("own_employee_id"),
    supabase.rpc("is_admin_employee", { p_employee_id: employeeId }),
  ]);
  if (!me.can("attendance", "view")) {
    return <EmptyState title="You don't have access to Attendance">Ask the Super Admin if you need it.</EmptyState>;
  }
  if (!c || c.archived_at || !e || !restDays || !work) notFound();

  // The days before the period too, so an absence there can stop a regular
  // holiday turning on, as payroll does (PAY-17).
  const [holidays, attendance, lookback, leave, { data: statutory }, maternity, fixedPay] = await Promise.all([
    loadHolidays(c.period_start, c.period_end),
    loadCutoffAttendance({ id: c.id, start: c.period_start, end: c.period_end, status: c.status }, e.id),
    loadLookback(c.period_start, e.id),
    // The leave days left, shown in the sheet's list (PAY-9).
    loadLeave(e.id, Number(c.period_start.slice(0, 4))),
    // Each statutory kind's days left and why it's closed, per day (PAY-27).
    supabase.rpc("statutory_leave_open", { p_employee: e.id, p_from: c.period_start, p_to: c.period_end }),
    loadMaternityPeriods(c.period_start, c.period_end),
    loadFixedPay(c.period_start),
  ]);
  // On fixed pay on the cutoff's first day, no attendance is kept (PAY-28).
  // Days saved before the switch stay in the database, unused.
  const fixed = fixedPay.has(e.id);
  const entries = attendance.days.get(e.id) ?? [];
  const overtime = attendance.overtime.get(e.id) ?? [];
  const bale = attendance.bale.get(e.id) ?? [];
  // Everyone in this sheet's trail: who checked (ATT-8), entered or excused a day
  // (ATT-5, ATT-6), decided undertime (PAY-13), and recorded or decided overtime or bale.
  const people = [
    ...new Set(
      [
        ...entries.flatMap((d) => [d.checked_by, d.undertime_decided_by, d.entered_by, d.excused_by, d.late_decided_by, d.day_decided_by, d.overtime_decided_by]),
        ...overtime.flatMap((o) => [o.requested_by, o.decided_by]),
        ...bale.flatMap((b) => [b.entered_by, b.decided_by]),
      ].filter((x): x is string => Boolean(x)),
    ),
  ];
  const { data: accounts } = people.length
    ? await supabase.rpc("admin_names", { p_ids: people })
    : { data: [] };
  // Rows saved before the trail have no author: they show the time alone.
  const nameOf = (id: string | null) => accounts?.find((a) => a.user_id === id)?.display_name ?? null;
  const checkerName = (id: string | null) => nameOf(id) ?? "An admin";
  const trail = (who: string | null, at: string | null) => (at ? { who: nameOf(who), at: formatStamp(at) } : null);
  const byDate = new Map(entries.map((d) => [d.work_date, d]));
  const withEarlier = new Map([...(lookback.days.get(e.id) ?? []), ...entries].map((d) => [d.work_date, { status: d.status }] as const));
  const days = cutoffDays(c.period_start, c.period_end, restDays, holidays).days;
  const calendar = new Map(days.map((day) => [day.date, day]));
  const today = todayInManila();
  // The same rule the payslip pays from, so the sheet shows what gets paid.
  const holidayOf = holidayStatuses({
    days,
    daysBefore: lookbackDays(c.period_start, restDays, lookback.holidays),
    entries: withEarlier,
    hireDate: e.hire_date,
    separatedOn: e.separated_on,
    paidBefore: holidaysPaidBefore(c.status, today),
    maternity: maternity.get(e.id),
  });
  const member = { status: e.status, hireDate: e.hire_date, separatedOn: e.separated_on };
  const summary = summarizeCutoff(
    { start: c.period_start, end: c.period_end },
    entries.map((d) => savedDay(d).entry),
    work,
    restDays,
    holidays,
  );
  // Empty working days before today, for someone active and hired by then:
  // absences waiting for a decision, not saved yet (ATT-6).
  const emptyDays = days.filter((d) => isEmptyDay(member, d, byDate.has(d.date), today));
  // Requests and approvals: each day's leave, absence, half day, late, undertime or
  // excuse, and each overtime, in date order.
  const requests: RequestRow[] = [
    ...entries.flatMap((d): RequestRow[] => {
      // Days saved before the trail have no entered_at; they were entered when created.
      const base = { id: d.id, date: d.work_date, label: formatDateWithWeekday(d.work_date, { year: false }), minutes: null, note: d.note, status: null, entered: trail(d.entered_by, d.entered_at ?? d.created_at), decided: null };
      const out: RequestRow[] = [];
      const saved = savedDay(d);
      const day = calendar.get(d.work_date);
      const dayOff = day?.kind === "rest" || day?.kind === "holiday";
      const wasDayOffWork = d.requested_status && (d.status === "rest_day" || d.status === "holiday");
      const waits = (c.status === "open" || c.status === "in_review") &&
        isDayRequestWaiting(d.status, d.day_decision, dayOff, d.day_request_off);
      const requested = waits ? dayRequestKind(d.status, dayOff)
        : dayRequestKind(d.requested_status ?? d.status, d.day_request_off ?? (d.requested_status ? Boolean(wasDayOffWork) : dayOff));
      if (requested) {
        out.push({
          ...base,
          kind: requested,
          session: d.status === "half_day" && Boolean(d.morning_in || d.morning_out) !== Boolean(d.afternoon_in || d.afternoon_out) ? (d.morning_in || d.morning_out ? "Morning" : "Afternoon") : undefined,
          status: waits ? null : d.day_decision,
          decided: waits && d.day_decision ? null : trail(d.day_decided_by, d.day_decided_at),
          dayRequest: {
            updatedAt: d.updated_at,
            replacement: !waits && d.requested_status ? d.status : null,
            waiting: waits,
            allowAbsent: !day?.rest && day?.holiday?.kind !== "regular",
            fromTimes: d.status === "half_day" && Boolean(d.morning_in || d.morning_out || d.afternoon_in || d.afternoon_out),
          },
        });
      }
      const waiting = c.status === "open" || c.status === "in_review";
      const raw = dayResult(saved.before, work);
      if (raw.lateMinutes || d.late_decision) out.push({
        ...base, kind: "late", minutes: raw.lateMinutes, status: d.late_decision ?? (d.excused ? "waived" : null),
        decided: d.excused ? trail(d.excused_by, d.excused_at) : trail(d.late_decided_by, d.late_decided_at),
        timeRequest: { updatedAt: d.updated_at, reason: d.late_reason, waiting },
      });
      if (raw.undertimeMinutes || d.undertime_decision) out.push({
        ...base, kind: "undertime", minutes: raw.undertimeMinutes, status: d.undertime_decision ?? (d.excused ? "waived" : null),
        decided: d.excused ? trail(d.excused_by, d.excused_at) : trail(d.undertime_decided_by, d.undertime_decided_at),
        timeRequest: { updatedAt: d.updated_at, reason: d.undertime_reason, waiting },
      });
      const overtime = overtimeMinutes(d.status, saved.overtimeIn, saved.overtimeOut, work, saved.sessions.nextDay, saved.sessions.fieldDay);
      if ((waiting && overtime) || d.overtime_decision) out.push({
        ...base, kind: "overtime", minutes: overtime || d.overtime_minutes, status: d.overtime_decision,
        decided: trail(d.overtime_decided_by, d.overtime_decided_at),
        overtimeRequest: { updatedAt: d.updated_at, approvedMinutes: d.overtime_minutes, reason: d.overtime_reason },
      });
      return out;
    }),
    ...overtime.map((o): RequestRow => ({
      kind: "overtime",
      id: o.id,
      date: o.work_date,
      label: formatDateWithWeekday(o.work_date, { year: false }),
      minutes: o.minutes,
      note: o.reason,
      status: o.status,
      entered: trail(o.requested_by, o.created_at),
      decided: trail(o.decided_by, o.decided_at),
    })),
    ...c.status === "open" || c.status === "in_review"
      ? emptyDays
          .map((d): RequestRow => ({
            kind: "absent", id: `empty-${d.date}`, date: d.date, label: formatDateWithWeekday(d.date, { year: false }),
            minutes: null, note: null, status: null, entered: null, decided: null, emptyDay: true,
            dayRequest: { updatedAt: "", replacement: null, waiting: true, allowAbsent: true },
          }))
      : [],
  ].sort((x, y) => x.date.localeCompare(y.date));
  // Nobody enters or decides their own attendance (ACC-3); the database refuses it too.
  const own = ownEmployeeId === e.id;
  const isOpen = c.status === "open";
  const mayWrite = isOpen && !own;
  const canEnter = mayWrite && me.can("attendance", "create");
  const canCorrect = mayWrite && me.can("attendance", "edit");
  const periodLabel = formatPeriod(c.period_start, c.period_end);

  return (
    <>
      <BackLink href={`/attendance/cutoffs/${c.id}`}>Attendance · {periodLabel}</BackLink>
      <PageHeader
        title={`${e.first_name} ${lastName(e)}`}
        sub={<MetaLine items={[`Attendance for ${periodLabel}`, <span key="no" className="tabular-nums">{e.employee_no}</span>, e.job_designation, mayWrite ? null : "read-only"]} />}
        actions={fixed ? null : <PrintTimeRecordButton href={`/attendance/cutoffs/${c.id}/time-records?employee=${e.id}`} label="Print time record" final={c.status === "approved" || c.status === "locked"} />}
      />

      {/* On the page itself, split by hairlines; a zero is muted, a missed day or lost time takes its colour. */}
      {fixed ? null : <div className="mb-6 grid grid-cols-2 gap-y-4 border-b border-hairline pb-5 sm:grid-cols-3 lg:grid-cols-6">
        {([
          ["Days worked", String(summary.daysWorked), summary.daysWorked, "text-ink"],
          ["Half days", String(summary.halfDays), summary.halfDays, "text-ink"],
          ["Leave", String(summary.leaveDays), summary.leaveDays, "text-ink"],
          // An empty working day before today is an absence waiting for a decision (ATT-6).
          ["Absent", String(summary.absentDays + emptyDays.length), summary.absentDays + emptyDays.length, "text-att-absent"],
          ["Late", formatMinutes(summary.lateMinutes), summary.lateMinutes, "text-att-late"],
          ["Undertime", formatMinutes(summary.undertimeMinutes), summary.undertimeMinutes, "text-att-late"],
        ] as const).map(([label, value, n, tone]) => (
          <div key={label} className="px-5 first:pl-0 not-first:border-l not-first:border-hairline max-sm:odd:border-l-0 max-sm:odd:pl-0 sm:max-lg:[&:nth-child(3n+1)]:border-l-0 sm:max-lg:[&:nth-child(3n+1)]:pl-0">
            <p className="text-xs text-slate">{label}</p>
            <p className={`mt-1 text-2xl leading-tight font-semibold tabular-nums ${n ? tone : "text-slate"}`}>{value}</p>
          </div>
        ))}
      </div>}

      {own && (!fixed || (["create", "edit", "delete", "approve"] as const).some((a) => me.can("payroll", a))) ? (
        <p role="status" className="mb-5 flex items-start gap-2 rounded-md bg-notice-bg px-3 py-2.5 text-sm text-notice-ink">
          <Warning width={16} height={16} aria-hidden="true" className="mt-0.5 shrink-0" />
          {fixed ? OWN_PAY : OWN_ATTENDANCE}
        </p>
      ) : null}

      <div className="flex flex-col gap-5">
        {/* No container: the day rows sit on the page. The sheet scrolls sideways inside, so its Save bar can stick to the window. */}
        <section aria-labelledby="days-title">
          <h2 id="days-title" className="text-base font-bold text-ink">Attendance</h2>
          {fixed ? (
            <div className="mt-3">
              <EmptyState title="On fixed pay. No attendance is kept.">
                The cutoff pays them a set number of days, whatever they attend.{me.can("payroll", "view") ? " Bale is entered below, as for anyone else." : ""}
              </EmptyState>
            </div>
          ) : <DaySheet
            ctx={{ cutoffId: c.id, employeeId: e.id }}
            work={work}
            active={e.status === "active"}
            leaveLeft={{ leave: leave.annual.left, sick_leave: leave.sick.left }}
            statutory={(statutory ?? []).map((r) => ({ date: r.work_date, status: r.status as LeaveStatus, left: r.days_left, reason: r.reason }))}
            days={days.map((d) => {
              const entry = byDate.get(d.date) ?? null;
              const auto = holidayOf.get(d.date) === "automatic";
              const { choices, empty, label } = dayChoices({
                kind: d.kind,
                rest: d.rest,
                holiday: d.holiday,
                saved: entry?.status ?? null,
                auto,
              });
              return {
                date: d.date,
                label: formatDateWithWeekday(d.date, { year: false }),
                dayKind: d.holiday ? HOLIDAY_KIND_LABEL[d.holiday.kind] : d.kind === "rest" ? "Rest day" : null,
                workDay: d.kind === "work",
                past: hasPassed(d.date, today),
                emptyDay: isEmptyDay(member, d, Boolean(entry), today),
                dayLabel: label,
                choices,
                empty,
                auto,
                unpaid: holidayOf.get(d.date) === "blocked",
                entry: entry
                  ? {
                      status: entry.status,
                      ...savedDay(entry).sessions,
                      note: entry.note ?? "",
                      source: entry.source,
                      enteredBy: nameOf(entry.entered_by),
                      checked: entry.checked_at ? { by: checkerName(entry.checked_by), at: formatStamp(entry.checked_at) } : null,
                      dayOffDecided: entry.day_decision !== null,
                      dayDecided: entry.day_decision !== null,
                    }
                  : null,
                // A maternity leave day changes only with its period (PAY-27).
                editable: entry ? canCorrect && entry.status !== "maternity_leave" : canEnter,
                // A saved day keeps its own flag (D15); a new one is a field day for field staff.
                fieldDay: entry ? entry.field_day : Boolean(e.field_staff),
              };
            })}
          />}
        </section>

        {/* Fixed pay keeps the bale only, and without Payroll View there's none to show. */}
        {fixed && !me.can("payroll", "view") ? null : <RequestsPanel
          ctx={{ cutoffId: c.id, employeeId: e.id }}
          rows={fixed ? [] : requests}
          baleOnly={fixed}
          statutory={[...new Set((statutory ?? []).map((r) => r.status))]}
          // Bale stays Payroll (S5): its tab shows only with Payroll View.
          bale={me.can("payroll", "view") ? bale.map((b) => ({
            id: b.id, days: Number(b.days), note: b.note,
            entered: trail(b.entered_by, b.created_at),
            decided: trail(b.decided_by, b.decided_at),
            updatedAt: b.updated_at,
            signedOn: b.signed_on,
            badge: b.decision === "approved" || b.decision === "rejected"
              ? b.decision : isOpen || c.status === "in_review" ? "waiting" : null,
          })) : null}
          can={{
            // Only the Super Admin decides another admin's days (ACC-3).
            approve: mayWrite && me.can("attendance", "approve") && (!adminEmployee || me.isSuperAdmin),
            // Nobody enters or decides their own bale either (ACC-3).
            addBale: mayWrite && me.can("payroll", "create"),
            approveBale: mayWrite && me.can("payroll", "approve"),
            removeBale: mayWrite && me.can("payroll", "delete"),
            // Signed on can be entered after the cutoff locks (PAY-6).
            signBale: !own && me.can("payroll", "edit"),
          }}
        />}
      </div>
    </>
  );
}
