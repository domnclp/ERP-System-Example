import { Suspense } from "react";
import { Lock, Schedule } from "@material-symbols-svg/react/w300";
import type { Metadata } from "next";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { SettingsCard, SettingsSection } from "@/components/settings-section";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { formatMinutes, minutesOf, paidMinutes } from "@/lib/attendance";
import { addDays, pickCurrentCutoff } from "@/lib/cutoffs";
import { formatLongPeriod, formatStampDate, todayInManila } from "@/lib/dates";
import { isId } from "@/lib/forms";
import { CUTOFF_STATUS_LABEL, CUTOFF_STATUS_TONE } from "@/lib/labels";
import { Status } from "@/components/status";
import { createClient } from "@/lib/supabase/server";
import { CutoffDatesPanel, RemoveCutoff, RestoreCutoffButton } from "../cutoffs/[id]/controls";
import { loadHolidays, loadPayrollSettings, loadRestDays, loadWorkDay } from "../data";
import { LeaveSettingsForm } from "../leave/leave-settings-form";
import { WorkScheduleForm } from "../work-schedule/work-schedule-form";
import { RunHistory } from "./run-history";

const eyebrow = "text-xs font-semibold uppercase tracking-wider text-slate";

export const metadata: Metadata = {
  title: "Payroll settings · Example ERP",
};

// Payroll's settings on one page: the cutoff's dates, the work schedule, leave,
// and Cutoff management: archive this cutoff, restore archived ones. The Menu opens it with ?cutoff= set to
// the cutoff being looked at; without it, the current cutoff.
export default function PayrollSettingsPage({ searchParams }: PageProps<"/payroll/settings">) {
  return (
    <Suspense fallback={<div className={`${card} h-96`} />}>
      <Settings searchParams={searchParams} />
    </Suspense>
  );
}

async function Settings({ searchParams }: Pick<PageProps<"/payroll/settings">, "searchParams">) {
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "view")) {
    return <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>;
  }
  const { cutoff: asked } = await searchParams;
  const supabase = await createClient();
  const today = todayInManila();
  const [{ data: all }, { data: removed }, restDays, work, settings] = await Promise.all([
    supabase.from("cutoffs").select("id, period_start, period_end, pay_day, pay_month, half, status").is("archived_at", null).order("period_start"),
    supabase.from("cutoffs").select("id, period_start, period_end, archived_at").not("archived_at", "is", null).order("archived_at", { ascending: false }),
    loadRestDays(),
    loadWorkDay(),
    loadPayrollSettings(),
  ]);
  if (!restDays || !work || !settings) {
    return <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>;
  }
  const c = (typeof asked === "string" && isId(asked) ? all?.find((o) => o.id === asked) : undefined) ?? pickCurrentCutoff(all ?? [], today);
  // For the date fields' calendars: holidays a year either side of today and of this cutoff.
  const canChangeDates = c?.status === "open" && me.can("payroll", "edit");
  const holidays = c && canChangeDates
    ? await loadHolidays(addDays(c.period_start < today ? c.period_start : today, -366), addDays(c.pay_day > today ? c.pay_day : today, 400))
    : [];
  const canEdit = me.can("payroll", "edit");
  const workDays = 7 - restDays.length;
  const lunch = minutesOf(work.afternoonStart) - minutesOf(work.morningEnd);

  // This cutoff first, then what every cutoff uses (the work schedule, then
  // leave), and Remove cutoff last, apart from the rest. One card each.
  return (
    <div className="grid items-start gap-x-[24px] gap-y-5 xl:grid-cols-[minmax(0,7fr)_minmax(0,3fr)]">
      <div className="col-span-full">
        <BackLink href={c ? `/payroll/cutoffs/${c.id}` : "/payroll"}>Payroll</BackLink>
        <PageHeader title="Payroll settings" sub="This cutoff's dates, the work schedule and leave." />
      </div>

      <div className="flex min-w-0 flex-col gap-5">
      {c ? (
        <SettingsCard title="This cutoff" aside={<Status tone={CUTOFF_STATUS_TONE[c.status]} icon={c.status === "locked" ? Lock : undefined}>{CUTOFF_STATUS_LABEL[c.status]}</Status>}>
          <SettingsSection level={3} title="Dates" sub="The dates change only while the cutoff is Open.">
            {/* Keyed by cutoff: switching ?cutoff= keeps this page mounted, and the dialog's fields would keep the last cutoff's dates. */}
            <CutoffDatesPanel
              key={c.id}
              cutoff={{ id: c.id, periodStart: c.period_start, periodEnd: c.period_end, payDay: c.pay_day, payMonth: c.pay_month, half: c.half }}
              status={c.status}
              canChange={me.can("payroll", "edit")}
              others={(all ?? [])
                .filter((o) => o.id !== c.id)
                .map((o) => ({ id: o.id, periodStart: o.period_start, periodEnd: o.period_end, payDay: o.pay_day, payMonth: o.pay_month, half: o.half }))}
              restDays={restDays}
              holidays={holidays}
              today={today}
            />
          </SettingsSection>
        </SettingsCard>
      ) : null}

      <SettingsCard
        title="Work schedule"
        aside={
          // The saved schedule in one line. Paid work is both sessions less the short breaks (ATT-7).
          <span className="flex items-center gap-1.5 rounded-full bg-mist px-3 py-1 text-xs text-ink">
            <Schedule width={14} height={14} aria-hidden="true" />
            {formatMinutes(paidMinutes(work))} paid work · {formatMinutes(lunch)} unpaid lunch · {workDays} work {workDays === 1 ? "day" : "days"} a week
          </span>
        }
      >
        <WorkScheduleForm
          canEdit={canEdit}
          initial={{
            workStart: work.start,
            morningEnd: work.morningEnd,
            morningBreakStart: work.breaks[0]!.start,
            morningBreakEnd: work.breaks[0]!.end,
            afternoonStart: work.afternoonStart,
            workEnd: work.end,
            afternoonBreakStart: work.breaks[1]!.start,
            afternoonBreakEnd: work.breaks[1]!.end,
            graceMinutes: String(work.graceMinutes),
            nightDifferentialPercent: String(settings.night_differential_percent),
            // Sorted like the day toggles, so an unchanged form reads as unchanged.
            restDays: [...restDays].sort((a, b) => a - b).join(","),
          }}
        />
      </SettingsCard>

      <SettingsCard title="Leave" aside={<span className="text-sm text-slate">Regular employees</span>}>
        <LeaveSettingsForm
          canEdit={canEdit}
          initial={{
            annualDays: String(settings.leave_annual_days),
            sickDays: String(settings.leave_sick_days),
            ...Object.fromEntries(settings.leave_by_hire_month.map((d, i) => [`m${i}`, String(d)])),
          }}
        />
      </SettingsCard>

      {/* Archive this cutoff and restore archived ones, in one card (ADR 0003). */}
      {me.can("payroll", "delete") && (c?.status === "open" || removed?.length) ? (
        <section aria-label="Cutoff management" className={`${card} divide-y divide-hairline`}>
            {c?.status === "open" ? (
              <div className="px-6 py-5">
                <p className={eyebrow}>Current cutoff</p>
                <div className="mt-3 flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <h2 className="text-sm font-semibold text-ink">Archive this cutoff</h2>
                    <p className="mt-1 text-sm text-slate">Hide this cutoff from Payroll and Attendance without permanently deleting it.</p>
                  </div>
                  <RemoveCutoff cutoffId={c.id} />
                </div>
              </div>
            ) : null}
            {removed?.length ? (
              <div className="px-6 py-5">
                <div className="flex items-center justify-between gap-4">
                  <h2 className={eyebrow}>Archived cutoffs</h2>
                  <span className="text-xs text-slate tabular-nums">{removed.length} archived</span>
                </div>
                <ul className="mt-3 border-t border-rule">
                  {removed.map((r) => (
                    <li key={r.id} className="grid grid-cols-[1fr_auto] items-center gap-x-4 gap-y-1 border-b border-rule py-3 text-sm last:border-b-0 sm:grid-cols-[1fr_1fr_auto]">
                      <span className="font-semibold text-ink tabular-nums">{formatLongPeriod(r.period_start, r.period_end)}</span>
                      <span className="order-last col-span-2 text-slate tabular-nums sm:order-none sm:col-span-1">Archived {formatStampDate(r.archived_at!)}</span>
                      <RestoreCutoffButton id={r.id} period={formatLongPeriod(r.period_start, r.period_end)} />
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
        </section>
      ) : null}
      </div>
      {c ? <RunHistory cutoffId={c.id} period={formatLongPeriod(c.period_start, c.period_end)} /> : null}
    </div>
  );
}
