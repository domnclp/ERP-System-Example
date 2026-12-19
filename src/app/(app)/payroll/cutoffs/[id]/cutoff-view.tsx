import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { Download } from "@material-symbols-svg/react/w300";
import { Menu } from "@/components/menu";
import { LookCallout } from "@/components/flagged-table";
import { EmptyState, PageHeader } from "@/components/page-header";
import { getCurrentAdmin } from "@/lib/auth";
import { lastName } from "@/lib/names";
import { AGENCIES, monthChecks } from "@/lib/contributions";
import { addDays, cutoffDays, cutoffOptions, dayTiles, emptyWorkDays, enteredByDay, isWorkingDay, sameHalfLastMonth } from "@/lib/cutoffs";
import { createClient } from "@/lib/supabase/server";
import { formatDayMonth, formatFullDayMonth, formatLongPeriod, formatPeriod, todayInManila } from "@/lib/dates";
import { finalPayDue, finalPayLate } from "@/lib/final-cutoff";
import { formatPeso } from "@/lib/money";
import { cutoffTotals } from "@/lib/payslip";
import { CreateCutoffButton, CutoffSwitcher, PayrollMenu } from "../../controls";
import { ExportSteps } from "../../export-steps";
import { loadAttendanceToCheck, loadCutoffAttendance, loadHolidays, loadPayrollSettings, loadWaitingRequests } from "../../data";
import { loadCutoffPayroll } from "../../payslips";
import { Comparison } from "./comparison";
import { DeductionsChart } from "./deductions-chart";
import { NeedsAttention } from "./needs-attention";
import { RegisterSection } from "./register-section";
import { RunControls } from "./run-controls";
import { ApprovalWorkflow } from "./run-panel";
import { BandCard, TotalsSum } from "./totals-card";


// One cutoff's payroll, top to bottom: header with the callout, totals
// and the register (workspace redesign). Attendance has its own screen.
// Payroll opens on the current cutoff; the switcher moves to others. `notice`
// sits in the switcher row (the due line on Payroll, PAY-21).
export async function CutoffView({ id, notice }: { id: string; notice?: ReactNode }) {
  const supabase = await createClient();
  // RLS hides the cutoffs from anyone without Payroll view, so these can start
  // before the permission check.
  const [me, { data: c }, settings, { data: all }] = await Promise.all([
    getCurrentAdmin(),
    supabase.from("cutoffs").select("id, period_start, period_end, pay_day, pay_month, half, status, archived_at").eq("id", id).maybeSingle(),
    loadPayrollSettings(),
    supabase.from("cutoffs").select("id, period_start, period_end, pay_day, pay_month, half, status").is("archived_at", null).order("period_start"),
  ]);
  if (!me.can("payroll", "view")) {
    return <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>;
  }
  if (!c || c.archived_at) notFound();
  const restDays = settings?.rest_days ?? null;
  const today = todayInManila();
  const isOpen = c.status === "open";
  const canChangeDates = isOpen && me.can("payroll", "edit");
  const options = cutoffOptions(all ?? [], today);

  const before = sameHalfLastMonth(c, (all ?? []).filter((o) => o.id !== c.id));
  // The period's holidays and attendance are the same cached reads the
  // payslips use. The pay day can fall after the cutoff's end, so its
  // holiday is read on its own then.
  const [holidays, payDayHolidays, attendance, payroll, nearHolidays, beforePayroll, attendanceToCheck, waitingRequests] = await Promise.all([
    loadHolidays(c.period_start, c.period_end),
    c.pay_day > c.period_end ? loadHolidays(c.pay_day, c.pay_day) : null,
    loadCutoffAttendance({ id: c.id, start: c.period_start, end: c.period_end, status: c.status }),
    loadCutoffPayroll(c),
    // For the date fields' calendars: holidays a year either side of today and
    // of this cutoff.
    me.can("payroll", "create") || canChangeDates
      ? loadHolidays(addDays(c.period_start < today ? c.period_start : today, -366), addDays(c.pay_day > today ? c.pay_day : today, 400))
      : [],
    before ? loadCutoffPayroll(before) : null,
    loadAttendanceToCheck(c),
    isOpen || c.status === "in_review" ? loadWaitingRequests(c.id) : null,
  ]);
  const payHoliday = (payDayHolidays ?? holidays).find((h) => h.date === c.pay_day);
  const payOnDayOff = !isWorkingDay(c.pay_day, restDays ?? [0], payDayHolidays ?? holidays);
  const inside = cutoffDays(c.period_start, c.period_end, restDays ?? [0], holidays);
  const latestEnd = (all ?? []).reduce<string | null>((max, o) => (!max || o.period_end > max ? o.period_end : max), null);
  const otherCutoffs = (all ?? []).map((o) => ({ id: o.id, periodStart: o.period_start, periodEnd: o.period_end, payDay: o.pay_day, payMonth: o.pay_month, half: o.half }));

  // Needs attention counts the working days so far with no attendance, among
  // the employees expected to attend.
  const rows = payroll?.rows ?? null;
  const expected = payroll?.summary.expectedToAttend ?? [];
  const tiles = dayTiles(inside.days, today, enteredByDay(attendance.days, expected), expected.length);

  const totals = payroll?.summary ?? cutoffTotals([]);
  const { gross, net, deductions, adjustments } = totals;
  const beforeTotals = beforePayroll?.summary ?? null;
  const canExport = me.can("payroll", "export");
  const month = monthChecks(c, all ?? []);

  const warnOn = payroll && (c.status === "open" || c.status === "in_review");
  const warn = () =>
    payroll ? (
      <NeedsAttention
        cutoffId={c.id}
        warned={payroll.summary.needsALook}
        attendance={attendanceToCheck}
        requestsWaiting={waitingRequests?.total ?? 0}
        emptyDays={emptyWorkDays(tiles, today, expected.length)}
        missingMonthEnd={month.missingMonthEnd}
        earlier={month.earlierUnapproved}
        notTaken={payroll.summary.notTaken.map((n) => ({
          name: `${n.employee.first_name} ${lastName(n.employee)}`,
          amounts: AGENCIES.filter(({ key }) => n.notTaken[key].greaterThan(0))
            .map(({ key, label }) => `${label} ${formatPeso(n.notTaken[key])}`)
            .join(", "),
          maternityMonth: n.maternityMonth,
        }))}
        latePay={payroll.rows.flatMap(({ employee: e, payslip: { finalPay } }) =>
          finalPay && finalPayLate(finalPay.separatedOn, c.pay_day) ? [`${e.first_name} ${lastName(e)}'s final pay is due by ${formatFullDayMonth(finalPayDue(finalPay.separatedOn))}.`] : [],
        )}
      />
    ) : null;

  return (
    <>
      <PageHeader
        title={`Payroll for ${formatLongPeriod(c.period_start, c.period_end)}`}
        actions={
          // Pulled right by the borderless buttons' padding, so Menu's chevron
          // lines up with the bordered Create new cutoff edge below.
          <div className="flex items-center gap-1 sm:-mr-2.5">
            {canExport ? (
              <Menu label="Export" icon={<Download width={16} height={16} aria-hidden="true" />}>
                <ExportSteps base={`/payroll/cutoffs/${c.id}/export`} draft={c.status !== "approved" && c.status !== "locked"} />
              </Menu>
            ) : null}
            <PayrollMenu cutoffId={c.id} />
          </div>
        }
      />

      {/* The switcher, then the callout left of the run button (table cards,
          2026-11-22); under 1024px the callout takes its own line below. The
          payslip peek covers it while open, like the header's other actions. */}
      <div className="mb-6 flex flex-wrap items-center gap-2">
        <div className="mr-auto">
          <CutoffSwitcher current={c.id} options={options} />
        </div>
        {notice}
        <LookCallout
          warned={payroll?.summary.needsALook ?? 0}
          before={c.status === "open" ? "sending for review" : c.status === "in_review" ? "approving" : null}
        />
        <div className="flex flex-wrap items-center gap-2">
          {/* Keyed by the pay day, so a refusal about it clears once it changes. */}
          <RunControls
            key={c.pay_day}
            cutoffId={c.id}
            status={c.status}
            can={{ edit: me.can("payroll", "edit"), approve: me.can("payroll", "approve") }}
            summary={{
              period: formatLongPeriod(c.period_start, c.period_end, { year: false }),
              net: formatPeso(net),
              headcount: payroll?.summary.payslipCount ?? 0,
              warned: payroll?.summary.needsALook ?? 0,
              attendance: attendanceToCheck,
              requestsWaiting: waitingRequests?.total ?? 0,
            }}
          />
          {me.can("payroll", "create") ? (
            <CreateCutoffButton
              key={c.id}
              quiet
              suggestedStart={latestEnd ? addDays(latestEnd, 1) : null}
              others={otherCutoffs}
              restDays={restDays ?? [0]}
              holidays={nearHolidays}
              today={today}
            />
          ) : null}
        </div>
      </div>

      {/* A holiday or rest day saved after the cutoff can land on its pay day
          (PAY-18). An Open cutoff can't go to review until it's changed. */}
      {payOnDayOff ? (
        <p role="status" className="mb-6 rounded-lg bg-notice-bg px-3.5 py-2.5 text-sm text-notice-ink ring-1 ring-notice-line ring-inset">
          Pay day {formatDayMonth(c.pay_day)} is now {payHoliday ? `a holiday (${payHoliday.name})` : "a rest day"}.
          {isOpen ? " Choose another under Settings › Change dates." : null}
        </p>
      ) : null}

      {payroll && rows ? (
        <>
          {/* The totals, as three cards of one height (totals cards, 2026-11-22):
              the sum with the change from last month; the deductions donut; the
              approval workflow with anything that needs attention. From 1024px of
              band width they are three equal columns. Below that they stay in one
              row that scrolls sideways, each snapping to its start with the next
              one's edge showing; phones get no scrollbar. */}
          <section aria-label="Totals" className="@container mb-6">
            <div className="grid snap-x snap-mandatory auto-cols-[min(340px,88cqw)] grid-flow-col gap-4 overflow-x-auto pb-2 @min-[64rem]:auto-cols-[minmax(0,1fr)] @min-[64rem]:overflow-visible @min-[64rem]:pb-0 @max-[37.5rem]:pb-0 @max-[37.5rem]:[scrollbar-width:none] @max-[37.5rem]:[&::-webkit-scrollbar]:hidden">
              <BandCard id="totals-card" title="Totals">
                <TotalsSum
                  gross={gross}
                  deductions={deductions}
                  adjustments={adjustments}
                  net={net}
                  comparison={
                    before && beforeTotals ? (
                      <Comparison period={formatPeriod(before.period_start, before.period_end)} net={net} before={beforeTotals.net} />
                    ) : null
                  }
                />
              </BandCard>
              {/* Shown even at ₱0 (an upcoming cutoff), greyed out, so the row keeps its three cards. */}
              <BandCard id="deductions-chart" title="Deductions">
                <DeductionsChart parts={payroll.summary.parts} total={deductions} />
              </BandCard>
              <BandCard id="workflow" title="Approval workflow status">
                <ApprovalWorkflow cutoffId={c.id} status={c.status} />
                {warnOn ? warn() : null}
              </BandCard>
            </div>
          </section>
          <RegisterSection cutoff={c} rows={rows} canExport={canExport} />
        </>
      ) : (
        <EmptyState title="The register can't be worked out yet">Set the rest days and the work schedule under Settings.</EmptyState>
      )}
    </>
  );
}


