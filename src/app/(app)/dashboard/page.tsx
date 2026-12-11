import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { DayStrip } from "@/components/day-strip";
import { PageHeader } from "@/components/page-header";
import { btnSecondary } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { dayTiles, enteredByDay } from "@/lib/cutoffs";
import { formatFullDayMonth, formatLongPeriod, todayInManila } from "@/lib/dates";
import { loadCutoffAttendance } from "../payroll/data";
import { loadCurrentSchedule, loadCutoffStarting, loadExpectedToAttend } from "./data";

export const metadata: Metadata = {
  title: "Dashboard · Acme Enterprises",
};

// The screen everyone opens on after signing in: the days of the cutoff that
// covers today (DES-9, DES-10).
export default function DashboardPage() {
  return (
    <>
      <PageHeader title="Dashboard" />
      <Suspense fallback={<div className="h-24 rounded-lg bg-copy-2" />}>
        <CurrentCutoffDays />
      </Suspense>
    </>
  );
}

async function CurrentCutoffDays() {
  // Before the clock: the admin check makes the page render per request.
  const [me, schedule] = await Promise.all([getCurrentAdmin(), loadCurrentSchedule()]);
  if (!schedule) return <p className="text-sm text-slate">No cutoff covers today.</p>;
  const today = todayInManila();

  // Everyone gets the schedule; Attendance View adds the attendance counts and the
  // links (DES-10). RLS hides the cutoff row from anyone else.
  let tiles = dayTiles(schedule.days, today, null, 0);
  let headcount = 0;
  const cutoff = me.can("attendance", "view") ? await loadCutoffStarting(schedule.periodStart) : null;
  if (cutoff) {
    // Counted against the employees expected to attend, as on Payroll.
    const [expected, attendance] = await Promise.all([
      loadExpectedToAttend(cutoff.period_end),
      loadCutoffAttendance({ id: cutoff.id, start: cutoff.period_start, end: cutoff.period_end }),
    ]);
    tiles = dayTiles(schedule.days, today, enteredByDay(attendance.days, expected), expected.length);
    headcount = expected.length;
  }

  return (
    <section aria-labelledby="dashboard-cutoff">
      <div className="mb-3 flex flex-wrap items-center gap-2">
        <h2 id="dashboard-cutoff" className="mr-auto text-base font-bold text-ink">
          {formatLongPeriod(schedule.periodStart, schedule.periodEnd)}
        </h2>
        {cutoff ? (
          <>
            <Link href={`/attendance/cutoffs/${cutoff.id}`} className={btnSecondary}>Attendance</Link>
            {me.can("payroll", "view") ? <Link href={`/payroll/cutoffs/${cutoff.id}`} className={btnSecondary}>Payroll</Link> : null}
          </>
        ) : null}
      </div>
      <DayStrip
        tiles={tiles}
        headcount={headcount}
        note={schedule.holidays.map((h) => (
          <span key={h.date}>{h.name}, {formatFullDayMonth(h.date)}</span>
        ))}
      />
    </section>
  );
}
