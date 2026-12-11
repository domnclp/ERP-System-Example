import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Download, SortDown, WarningCircle } from "iconoir-react";
import { BackLink } from "@/components/back-link";
import { Menu } from "@/components/menu";
import { DataTable, type Column, type Row } from "@/components/data-table";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { EMPLOYEE_STATUS_PILLS } from "@/lib/labels";
import { THIRTEENTH_MENU } from "@/lib/exports";
import { formatDate, todayInManila } from "@/lib/dates";
import { formatPeso, sum } from "@/lib/money";
import { ExportSteps } from "../../export-steps";
import { loadThirteenthMonth } from "../../yearly-data";
import { PayThirteenthMonthButton } from "./controls";
import { YearSwitcher, reportYear } from "../year-switcher";

export const metadata: Metadata = {
  title: "13th-month pay · Acme Enterprises",
};

export default function ThirteenthMonthPage({ searchParams }: PageProps<"/payroll/reports/thirteenth-month">) {
  return (
    <>
      <BackLink href="/payroll/reports">Reports & Exports</BackLink>
      <Suspense fallback={<div className={`${card} h-64`} />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Report({ searchParams }: Pick<PageProps<"/payroll/reports/thirteenth-month">, "searchParams">) {
  // Sign-in first: it makes the page request-time, so the clock read in reportYear is allowed.
  const me = await getCurrentAdmin();
  const query = await searchParams;
  const year = reportYear(query);
  const sort = typeof query.sort === "string" ? query.sort : "";
  if (!me.can("payroll", "view")) {
    return <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>;
  }
  const { rows, counted, pending, draft, stage, yearEnd, paidOn } = await loadThirteenthMonth(year);
  const total = sum(rows.map((r) => r.due));
  const canExport = me.can("payroll", "export");
  const owed = stage === "owed" ? rows.filter((r) => r.payment?.amount.greaterThan(0)) : [];
  const amountLabel = stage === "owed" ? "Owed by Dec 24" : stage === "paid" ? "13th-month payment" : "13th-month pay";
  const trueUp = stage === "paid" && yearEnd;
  // The reminder (PAY-8): a notice from December 1, a warning from December 25, until it's paid. A year with no payslips has nothing to pay.
  const today = todayInManila();
  const reminder = !rows.length || stage === "paid" || today < `${year}-12-01` ? null : today < `${year}-12-25` ? "notice" : "warning";

  const columns: Column[] = [
{ key: "name", label: "Employee", kind: "employee", link: "href", linkNewTab: canExport, muted: "inactive", colour: "colour", status: "status", flag: "flag" },
    { key: "department", label: "Department", kind: "department", colour: "colour", filter: true, filterAll: "All departments", hide: "md" },
    { key: "status", label: "Status", kind: "pill", pills: EMPLOYEE_STATUS_PILLS, filter: true, filterAll: "All statuses", filterOnly: true },
    { key: "cutoffs", label: "Cutoffs", kind: "number", align: "right", hide: "sm" },
    { key: "basic", label: stage === "earning" || (stage === "owed" && yearEnd) ? "Basic pay" : "Basic pay counted", kind: "money", align: "right", total: true },
    ...(stage === "earning" ? [] : [{ key: "estimate", label: "Dec 16–31 estimate", kind: "money", align: "right", total: true, sub: "estimateNote", hide: "md" } as Column]),
    { key: "amount", label: amountLabel, kind: "money", align: "right", strong: !trueUp, total: true, sub: "paidNote" },
    ...(trueUp
      ? ([
          { key: "earned", label: "13th month earned", kind: "money", align: "right", total: true, hide: "sm" },
          { key: "shortfall", label: "Shortfall", kind: "money", align: "right", strong: true, total: true },
        ] as Column[])
      : []),
  ];
  const data: Row[] = rows.map((r) => ({
    id: r.employee.id,
    // With Payroll Export the name opens that employee's 13th-month payslip (PAY-8); otherwise the employee page.
    href: canExport ? `/payroll/reports/thirteenth-month/export/payslips-1-a6.pdf?year=${year}&employee=${r.employee.id}&view=1` : `/employees/${r.employee.id}`,
    name: `${r.employee.last_name}, ${r.employee.first_name}`,
    no: r.employee.employee_no,
    inactive: r.employee.status !== "active",
    department: r.employee.departments?.name ?? null,
    colour: r.employee.departments?.colour ?? null,
    status: r.employee.status,
    cutoffs: r.cutoffs,
    basic: (stage === "earning" ? r.basic : (r.payment?.basic ?? r.basic)).toFixed(2),
    estimate: r.payment?.estimate.toFixed(2) ?? "0.00",
    estimateNote: r.payment?.days && r.payment.dailyRate ? `${r.payment.days} days × ${formatPeso(r.payment.dailyRate)}` : null,
    amount: r.due.toFixed(2),
    earned: r.earned.toFixed(2),
    shortfall: r.shortfall?.toFixed(2) ?? "0.00",
    // What's paid is the year's 13th month less what final pay paid (PAY-8).
    paidNote: r.paidAtFinalPay.isZero() ? null : `Paid at final pay: ${formatPeso(r.paidAtFinalPay)}`,
  }));

  return (
    <>
      <PageHeader
        title={`13th-month pay for ${year}`}
        sub={[
          counted ? `From ${counted} approved ${counted === 1 ? "cutoff" : "cutoffs"} in ${year}.` : "",
          pending ? `${pending} ${counted ? "more" : pending === 1 ? "cutoff" : "cutoffs"} ${pending === 1 ? "isn't" : "aren't"} approved yet.` : "",
          "Basic pay leaves out holiday pay, overtime and adjustments / others. Due by December 24.",
          stage === "owed" && !yearEnd ? "Owed is basic pay so far plus December 16–31 at full attendance, ÷ 12." : "",
          paidOn ? `Paid ${formatDate(paidOn)}.` : "",
          trueUp ? "A shortfall is paid on January's first cutoff. An overpayment is kept." : "",
        ].filter(Boolean).join(" ")}
        actions={
          <div className="flex items-center gap-1">
            {canExport && rows.length ? (
              <Menu label="Export" icon={<Download width={16} height={16} aria-hidden="true" />}>
                <ExportSteps base="/payroll/reports/thirteenth-month/export" query={`?year=${year}`} menu={THIRTEENTH_MENU} draft={draft} />
              </Menu>
            ) : null}
            <YearSwitcher path="/payroll/reports/thirteenth-month" year={year} />
          </div>
        }
      />
      {reminder || owed.length ? (
        <div className="mb-6 flex flex-wrap items-start gap-3">
          {reminder === "notice" ? (
            <p role="status" className="mr-auto rounded-md bg-mist px-3 py-2 text-sm text-ink">Pay the 13th month by December 24.</p>
          ) : reminder === "warning" ? (
            <p role="status" className="mr-auto flex items-center gap-2 rounded-lg bg-notice-bg px-3 py-2 text-sm text-notice-ink ring-1 ring-notice-line ring-inset">
              <WarningCircle width={18} height={18} aria-hidden="true" className="shrink-0" />
              The 13th month was due December 24. Pay it now.
            </p>
          ) : (
            <span className="mr-auto" />
          )}
          {owed.length && me.can("payroll", "approve") ? (
            <PayThirteenthMonthButton year={year} count={owed.length} total={total.toFixed(2)} totalLabel={formatPeso(total)} />
          ) : null}
        </div>
      ) : null}
      {rows.length ? (
        <section>
          {/* Each figure sorts the table by its column. The key on DataTable remounts the table so it reads the new ?sort=. */}
          <div className="mb-8 grid divide-y divide-hairline overflow-hidden rounded-lg border border-hairline tabular-nums sm:grid-cols-3 sm:divide-x sm:divide-y-0">
            {[
              { label: stage === "owed" ? "Owed by December 24" : stage === "paid" ? "Paid" : "Total 13th-month pay", value: formatPeso(total), tone: "text-pay-net", sort: "-amount", hint: "Sort highest first" },
              { label: "Basic pay", value: formatPeso(sum(data.map((r) => r.basic as string))), tone: "text-entered", sort: "-basic", hint: "Sort highest first" },
              { label: "Employees", value: String(rows.length), tone: "text-ink", sort: "name", hint: "Sort A to Z" },
            ].map((s) => (
              <div key={s.label}>
                <Link
                  href={`?year=${year}&sort=${s.sort}`}
                  scroll={false}
                  aria-current={sort === s.sort ? "true" : undefined}
                  className="group flex h-full flex-col px-5 py-4 hover:bg-copy-2 focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-link aria-[current]:bg-copy-2"
                >
                  <span className="flex items-center justify-between gap-2 text-sm text-slate">
                    {s.label}
                    <span className="inline-flex items-center gap-1 text-xs opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 group-aria-[current]:opacity-100">
                      <SortDown width={14} height={14} aria-hidden="true" />
                      {s.hint}
                    </span>
                  </span>
                  <span className={`mt-1 text-3xl font-semibold tracking-tight ${s.tone}`}>{s.value}</span>
                </Link>
              </div>
            ))}
          </div>
          <div>
            <DataTable
              key={sort}
              columns={columns}
              rows={data}
              rowKey="id"
              searchKeys={["name", "no", "department"]}
              searchLabel="Search employee"
              noun={["employee", "employees"]}
              caption={`13th-month pay ${year}`}
              view="13th-month pay"
            />
          </div>
        </section>
      ) : (
        <EmptyState title={`No approved payrolls in ${year} yet`}>
          Only approved cutoffs are counted.
        </EmptyState>
      )}
    </>
  );
}
