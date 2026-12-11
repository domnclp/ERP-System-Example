import type { ReactNode } from "react";
import type { Column, Row } from "@/components/data-table";
import { FlaggedTable } from "@/components/flagged-table";
import { attendanceFlags, savedDay, summarizeCutoff } from "@/lib/attendance";
import { attendanceTotals } from "@/lib/attendance-totals";
import { bandDay, dailyTrend, dayAttendance, type BandEntry } from "@/lib/attendance-band";
import { cutoffDays, type Holiday } from "@/lib/cutoffs";
import { expectedOn, onAttendanceList } from "@/lib/cutoff-membership";
import { formatDayMonth, formatStamp, todayInManila } from "@/lib/dates";
import { CUTOFF_STATUS_LABEL } from "@/lib/labels";
import { getCurrentAdmin } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { loadCutoffAttendance, loadWaitingRequests, loadWorkDay } from "@/app/(app)/payroll/data";
import { DONE, loadRunEvents } from "@/app/(app)/payroll/cutoffs/[id]/run-panel";
import { AttendanceBand, type BandData } from "./attendance-band";

const CHECK_PILLS = {
  ok: { label: "Complete", tone: "plain" },
  attention: { label: "Needs a look", tone: "amber" },
} as const;

// The cutoff's attendance at a glance (the day strip is on the Dashboard, DES-10): one row per
// employee, each opening the day-by-day sheet where it's entered and corrected.
export async function AttendanceSection({
  cutoff,
  restDays,
  holidays,
  switcher,
}: {
  cutoff: { id: string; period_start: string; period_end: string; status: string };
  restDays: number[];
  holidays: Holiday[];
  /** The cutoff switcher, shown in one row with the callout. */
  switcher: ReactNode;
}) {
  const supabase = await createClient();
  const [me, work, attendance, { data: people }, waitingRequests, run] = await Promise.all([
    getCurrentAdmin(),
    loadWorkDay(),
    loadCutoffAttendance({ id: cutoff.id, start: cutoff.period_start, end: cutoff.period_end, status: cutoff.status }),
    supabase
      .from("employees")
      .select("id, employee_no, first_name, last_name, status, ...job_designations(job_designation:name), hire_date, separated_on, departments(name, colour)")
      .is("archived_at", null)
      .order("last_name"),
    cutoff.status === "open" ? loadWaitingRequests(cutoff.id) : null,
    cutoff.status === "open" ? null : loadRunEvents(cutoff.id),
  ]);
  if (!work) return <div className="mb-6">{switcher}</div>;
  const payrollHref = me.can("payroll", "view") ? `/payroll/cutoffs/${cutoff.id}` : null;

  // Separated people only up to their last day of work, or while they still have something in this cutoff.
  const rows = (people ?? [])
    .filter((p) => onAttendanceList({ status: p.status, separatedOn: p.separated_on }, attendance.days.get(p.id) ?? [], attendance.bale.get(p.id) ?? [], { start: cutoff.period_start }))
    .map((p) => {
      const days = attendance.days.get(p.id) ?? [];
      const summary = summarizeCutoff({ start: cutoff.period_start, end: cutoff.period_end }, days.map((d) => savedDay(d).entry), work, restDays, holidays);
      const totals = attendanceTotals({ days, bale: attendance.bale.get(p.id) ?? [], overtime: attendance.overtime.get(p.id) ?? [] }, work, cutoff.status === "open");
      return { person: p, summary, totals };
    });
  const columns: Column[] = [
    { key: "name", label: "Employee", kind: "employee", link: "href", muted: "inactive", colour: "colour", status: "status", flag: "flag", waitingFlag: "waitingFlag" },
    { key: "department", label: "Department", kind: "department", colour: "colour", filter: true, filterAll: "All departments", hide: "md" },
    { key: "check", label: "Check", kind: "pill", filter: true, filterOnly: true, filterAll: "Everyone", pills: CHECK_PILLS },
    { key: "days", label: "Days", kind: "number", align: "right", total: true },
    { key: "half", label: "Half days", kind: "number", align: "right", total: true },
    { key: "leave", label: "Leave", kind: "number", align: "right", total: true },
    { key: "absent", label: "Absent", kind: "number", align: "right", total: true, hide: "md" },
    { key: "late", label: "Late", kind: "minutes", align: "right", total: true, hide: "md" },
    { key: "undertime", label: "Undertime", kind: "minutes", align: "right", total: true, hide: "md" },
    { key: "bale", label: "Bale (days)", kind: "number", align: "right", dashZero: true, total: true },
    { key: "overtime", label: "Overtime", kind: "minutes", align: "right", sub: "otNote", subWarn: "otPending", total: true, hide: "lg" },
  ];
  const data: Row[] = rows.map(({ person: p, summary: s, totals }) => {
    const otPending = totals.pendingOvertimeDays;
    const flags = attendanceFlags(s);
    const waiting = waitingRequests?.employees.get(p.id) ?? 0;
    const needsAttention = flags.length > 0 || waiting > 0;
    return {
      id: p.id,
      href: `/attendance/cutoffs/${cutoff.id}/employees/${p.id}`,
      name: `${p.last_name}, ${p.first_name}`,
      no: p.employee_no,
      department: p.departments?.name ?? null,
      colour: p.departments?.colour ?? null,
      status: p.status,
      job: p.job_designation,
      inactive: p.status !== "active",
      flag: flags.length ? flags.join(" · ") : null,
      waitingFlag: waiting ? `${waiting} ${waiting === 1 ? "request" : "requests"} waiting` : null,
      check: needsAttention ? "attention" : "ok",
      look: needsAttention ? "yes" : null,
      days: s.daysWorked,
      half: s.halfDays,
      leave: s.leaveDays,
      absent: s.absentDays,
      late: s.lateMinutes,
      undertime: s.undertimeMinutes,
      bale: totals.baleDays.toNumber(),
      overtime: totals.approvedOvertimeMinutes,
      otNote: otPending ? `${otPending} pending` : null,
      otPending: otPending > 0,
    };
  });

  const warned = data.filter((r) => r.look).length;

  // The chart band (Super Admin, 2026-11-12).
  const today = todayInManila();
  const period = { start: cutoff.period_start, end: cutoff.period_end };
  const calendar = cutoffDays(period.start, period.end, restDays, holidays).days;
  const everyone = (people ?? []).map((p) => ({ id: p.id, status: p.status, hireDate: p.hire_date, separatedOn: p.separated_on }));
  const entries: BandEntry[] = [...attendance.days.values()].flat();
  const shown = bandDay(period, calendar, today);
  const calendarDay = calendar.find((d) => d.date === shown.date) ?? { date: shown.date, kind: "work" as const, holiday: null };
  const counts = dayAttendance(calendarDay, everyone, entries, work, today);
  const latest = run?.events.find((e) => e.to_status === cutoff.status);
  const band: BandData = {
    day: {
      ...counts,
      title: `${shown.when === "today" ? "Today" : shown.when === "last" ? "Last working day" : "Starts"} ${formatDayMonth(shown.date)}`.replace(/^(Today|Last working day) /, "$1, "),
      when: shown.when,
      kind: calendarDay.kind,
      offLabel: calendarDay.kind === "rest" ? "Rest day" : calendarDay.holiday?.name ?? null,
      expected: everyone.filter((p) => expectedOn(p, shown.date)).length,
    },
    trend: dailyTrend(calendar, everyone, entries, work, today).map((d) => ({ ...d, label: formatDayMonth(d.date), today: d.date === today })),
    review:
      cutoff.status === "open"
        ? {
            open: true,
            people: data
              .filter((r) => r.look)
              .map((r) => ({ id: String(r.id), name: String(r.name), href: String(r.href), why: [r.flag, r.waitingFlag].filter(Boolean).join(" · "), colour: (r.colour as string | null) ?? null })),
            payrollHref,
          }
        : {
            open: false,
            step: CUTOFF_STATUS_LABEL[cutoff.status as keyof typeof CUTOFF_STATUS_LABEL],
            done: latest ? `${DONE[latest.from_status as keyof typeof DONE]} by ${run!.name(latest.actor)}, ${formatStamp(latest.created_at)}.` : null,
            payrollHref,
          },
  };

  return (
    <>
      <section aria-label="Attendance">
        <FlaggedTable
          columns={columns}
          rows={data}
          warned={warned}
          before={cutoff.status === "open" ? "sending the cutoff for review" : null}
          view="Attendance"
          caption="Attendance"
          searchKeys={["name", "no", "department", "job"]}
          beside={switcher}
        >
          <AttendanceBand data={band} />
        </FlaggedTable>
      </section>
    </>
  );
}
