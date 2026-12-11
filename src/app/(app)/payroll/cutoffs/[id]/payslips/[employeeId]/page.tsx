import { Suspense } from "react";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { EmptyState, PageHeader } from "@/components/page-header";
import { PayslipBody, PayslipNotices } from "@/components/payslip-sheet";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { isId } from "@/lib/forms";
import { createClient } from "@/lib/supabase/server";
import { cutoffOptions } from "@/lib/cutoffs";
import { formatPeriod, todayInManila } from "@/lib/dates";
import { payslipSheet } from "@/lib/payslip-sheet";
import { loadCutoffPayroll, loadPayrollSettings } from "../../../../payslips";
import { Adjustments } from "./adjustments";
import { LeaveSummary } from "./leave-summary";
import { PayslipHeader } from "./payslip-header";
import { loadLeave } from "../../../../yearly-data";

export const metadata: Metadata = {
  title: "Payslip · Acme Enterprises",
};

export default function PayslipPage({ params }: PageProps<"/payroll/cutoffs/[id]/payslips/[employeeId]">) {
  return (
    <div className="max-w-4xl">
      <Suspense
        fallback={
          <>
            <PageHeader title="Payslip" sub="Working it out…" />
            <div className={`${card} h-96`} />
          </>
        }
      >
        <PayslipView params={params} />
      </Suspense>
    </div>
  );
}

async function PayslipView({ params }: Pick<PageProps<"/payroll/cutoffs/[id]/payslips/[employeeId]">, "params">) {
  const { id, employeeId } = await params;
  if (!isId(id) || !isId(employeeId)) notFound();

  const me = await getCurrentAdmin();
  if (!me.can("payroll", "view")) {
    return <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>;
  }

  const supabase = await createClient();
  const { data: c } = await supabase
    .from("cutoffs")
    .select("id, period_start, period_end, pay_day, pay_month, half, status, archived_at")
    .eq("id", id)
    .maybeSingle();
  if (!c || c.archived_at) notFound();
  const year = Number(c.period_start.slice(0, 4));
  const [payroll, settings, { data: adjustmentRows }, { data: openCutoffs }, leave, { data: emp }, { data: allCutoffs }] = await Promise.all([
    // shortcut: loads the whole cutoff to show one payslip; fine at ~130 employees, add a one-employee read if this page gets slow.
    loadCutoffPayroll(c),
    loadPayrollSettings(),
    // Adjustments paid in this cutoff, and ones made from it into later cutoffs.
    supabase
      .from("adjustments")
      .select("id, amount, reason, kind, taxable, cutoff_id, corrects_cutoff_id, target:cutoffs!adjustments_cutoff_id_fkey(period_start, period_end), source:cutoffs!adjustments_corrects_cutoff_id_fkey(period_start, period_end)")
      .eq("employee_id", employeeId)
      .or(`cutoff_id.eq.${id},corrects_cutoff_id.eq.${id}`)
      .is("archived_at", null)
      .order("created_at"),
    supabase.from("cutoffs").select("id, period_start, period_end").eq("status", "open").is("archived_at", null).order("period_start"),
    loadLeave(employeeId, year),
    supabase.from("employees").select("first_name, last_name, employee_no, ...job_designations(job_designation:name)").eq("id", employeeId).maybeSingle(),
    supabase.from("cutoffs").select("id, period_start, period_end").is("archived_at", null).order("period_start"),
  ]);
  const row = payroll?.rows.find((r) => r.employee.id === employeeId);
  if (!emp || !settings) notFound();
  const period = formatPeriod(c.period_start, c.period_end);

  // The switcher keeps the employee and changes the cutoff. A cutoff they aren't on
  // keeps the header and switcher, so Previous and Next still work.
  const head = (
    <PayslipHeader
      backHref={`/payroll/cutoffs/${c.id}`}
      backLabel={`Cutoff ${period}`}
      cutoffId={c.id}
      employeeId={employeeId}
      name={`${emp.first_name} ${emp.last_name}`}
      status={c.status}
      options={cutoffOptions(allCutoffs ?? [], todayInManila())}
      hasPayslip={Boolean(row)}
      isFinalPay={Boolean(row?.payslip.finalPay)}
      canExport={me.can("payroll", "export")}
    />
  );
  if (!row) {
    return (
      <>
        {head}
        <EmptyState title="No payslip in this cutoff">
          {emp.first_name} {emp.last_name} isn&apos;t on the payroll for {period}. Pick another cutoff.
        </EmptyState>
      </>
    );
  }
  const { employee: e, payslip: p } = row;
  const sheet = payslipSheet(e, p);

  return (
    <>
      {head}

      <PayslipNotices notices={sheet.notices} />

      <article aria-label="Payslip" className={`${card} px-6 py-6`}>
        <PayslipBody sheet={sheet} />
      </article>

      <Adjustments
        employeeId={e.id}
        thisCutoff={{ id: c.id, label: period, open: c.status === "open" }}
        entries={(adjustmentRows ?? [])
          .filter((a) => (c.status === "open" ? a.cutoff_id === c.id : a.corrects_cutoff_id === c.id))
          .map((a) => ({
            id: a.id,
            amount: Number(a.amount).toFixed(2),
            reason: c.status === "open" ? a.reason : `${a.reason} (in ${a.target ? formatPeriod(a.target.period_start, a.target.period_end) : "a later cutoff"})`,
            corrects: c.status === "open" && a.source ? formatPeriod(a.source.period_start, a.source.period_end) : null,
            taxable: a.taxable,
            otherBenefit: a.kind === "other_benefit",
          }))}
        openCutoffs={(openCutoffs ?? []).map((o) => ({ id: o.id, label: formatPeriod(o.period_start, o.period_end) }))}
        canEdit={me.can("payroll", "edit")}
      />

      <LeaveSummary year={year} leave={leave} unusedDays={p.unusedLeaveDays} />
    </>
  );
}
