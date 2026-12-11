import { Suspense } from "react";
import type { Metadata } from "next";
import { Download } from "iconoir-react";
import { BackLink } from "@/components/back-link";
import { DataTable, type Column, type Row } from "@/components/data-table";
import { EmptyState, PageHeader } from "@/components/page-header";
import { btnOutline, card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { loadCertificates } from "../report-data";
import { YearSwitcher, reportYear } from "../year-switcher";

export const metadata: Metadata = {
  title: "Certificate of Compensation (BIR 2316) · Acme Enterprises",
};

export default function CertificatesPage({ searchParams }: PageProps<"/payroll/reports/certificates">) {
  return (
    <>
      <BackLink href="/payroll/reports">Reports & Exports</BackLink>
      <Suspense fallback={<div className={`${card} h-64`} />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </>
  );
}

async function Report({ searchParams }: Pick<PageProps<"/payroll/reports/certificates">, "searchParams">) {
  // Sign-in first: it makes the page request-time, so the clock read in reportYear is allowed.
  const me = await getCurrentAdmin();
  const year = reportYear(await searchParams);
  if (!me.can("payroll", "view")) {
    return <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>;
  }
  const { rows, cutoffs } = await loadCertificates(year);

  const columns: Column[] = [
    { key: "name", label: "Employee", kind: "employee", link: "href", muted: "inactive", colour: "colour", status: "status", flag: "flag" },
    { key: "tin", label: "TIN", hide: "md" },
    { key: "gross", label: "Pay earned", kind: "money", align: "right", total: true },
    { key: "adjustments", label: "Adjustments / others", kind: "money", align: "right", dashZero: true, total: true, hide: "xl" },
    { key: "thirteenth", label: "13th month", kind: "money", align: "right", total: true, hide: "md" },
    { key: "contributions", label: "SSS, PhilHealth, Pag-IBIG", kind: "money", align: "right", total: true, hide: "lg" },
    { key: "taxable", label: "Taxable", kind: "money", align: "right", strong: true, total: true },
    { key: "withheld", label: "Tax withheld", kind: "money", align: "right", total: true, hide: "md" },
    { key: "previousTaxable", label: "Previous employer taxable", kind: "money", align: "right", dashZero: true, total: true, hide: "xl" },
    { key: "previousWithheld", label: "Previous employer tax withheld", kind: "money", align: "right", dashZero: true, total: true, hide: "xl" },
  ];
  const data: Row[] = rows.map((r) => ({
    id: r.employee.id,
    href: `/payroll/cutoffs/${r.latestCutoffId}/payslips/${r.employee.id}`, // the year's last approved payslip
    name: `${r.employee.last_name}, ${r.employee.first_name}`,
    no: r.employee.employee_no,
    tin: r.employee.tin,
    flag: r.employee.tin ? null : "No TIN yet",
    status: r.employee.status,
    inactive: r.employee.status !== "active",
    gross: r.gross.toFixed(2),
    adjustments: r.adjustments.toFixed(2),
    thirteenth: r.thirteenth.toFixed(2),
    contributions: r.contributions.toFixed(2),
    taxable: r.taxable.toFixed(2),
    withheld: r.withheld.toFixed(2),
    previousTaxable: r.previousTaxable.toFixed(2),
    previousWithheld: r.previousWithheld.toFixed(2),
  }));
  const noTin = rows.filter((r) => !r.employee.tin).length;

  return (
    <>
      <PageHeader
        title={`Certificate of Compensation (BIR 2316) for ${year}`}
        sub={`${cutoffs ? `Based on ${cutoffs} approved payroll ${cutoffs === 1 ? "cutoff" : "cutoffs"} in ${year}. ` : ""}Taxable compensation includes the taxable pay on every approved payslip, plus the part of the 13th month and other benefits over the ₱90,000 exemption. Tax withheld adds up the withholding tax on every approved payslip, year-end adjustments and refunds included. Pay and tax from previous employers are shown separately.`}
        actions={<YearSwitcher path="/payroll/reports/certificates" year={year} />}
      />
      {rows.length ? (
        <section>
          <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
            {noTin ? <span className="text-sm text-notice-ink">{noTin} {noTin === 1 ? "employee has" : "employees have"} no TIN on record.</span> : <span />}
            {me.can("payroll", "export") ? (
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <a href={`/payroll/reports/export/bir-2316.pdf?year=${year}`} download className={btnOutline}>
                  <Download width={16} height={16} aria-hidden="true" />
                  Worksheets (PDF)
                </a>
                <a href={`/payroll/reports/export/bir-2316.csv?year=${year}`} download className={btnOutline}>
                  <Download width={16} height={16} aria-hidden="true" />
                  All figures (CSV)
                </a>
              </div>
            ) : null}
          </div>
          <div className="mt-8">
            <DataTable
              columns={columns}
              rows={data}
              rowKey="id"
              searchKeys={["name", "no", "tin"]}
              searchLabel="Search name or TIN"
              noun={["employee", "employees"]}
              caption={`Certificate of Compensation (BIR 2316) ${year}`}
              view="Certificate of Compensation (BIR 2316)"
              details={["tin", "gross", "adjustments", "thirteenth", "contributions", "taxable", "withheld", "previousTaxable", "previousWithheld"]}
            />
          </div>
        </section>
      ) : (
        <EmptyState title={`No approved payrolls in ${year} yet`}>Only approved cutoffs are counted.</EmptyState>
      )}
    </>
  );
}
