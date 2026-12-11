import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle, Download } from "iconoir-react";
import { BackLink } from "@/components/back-link";
import { DataTable, type Column, type Row } from "@/components/data-table";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Status } from "@/components/status";
import { bandRow, card, nameLink } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { MONTHS, formatDayMonth, formatStamp, todayInManila } from "@/lib/dates";
import { GOVERNMENT_LOAN_KINDS } from "@/lib/government-loans";
import { formatPeso, sum } from "@/lib/money";
import { CONTRIBUTIONS, type ContributionKind } from "../../payslips";
import { loadRecordedRemittances, loadRemittances } from "../report-data";
import { RecordRemittance } from "./remittance-form";
import { YearSwitcher, reportYear } from "../year-switcher";

export const metadata: Metadata = {
  title: "Government remittances · Acme Enterprises",
};


export default function RemittancesPage({ searchParams }: PageProps<"/payroll/reports/remittances">) {
  return (
    <>
      <BackLink href="/payroll/reports">Reports & Exports</BackLink>
      <Suspense fallback={<div className={`${card} h-64`} />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </>
  );
}

const ID_NO = { sss: "sss_no", philhealth: "philhealth_no", pagibig: "pagibig_no" } as const;
const ID_LABEL = { sss: "SSS no.", philhealth: "PhilHealth no.", pagibig: "Pag-IBIG MID" } as const;
// Which of the three ID numbers an employee has no value for, by name.
const missingIds = (e: Record<(typeof ID_NO)[ContributionKind], string | null>) =>
  (Object.keys(ID_NO) as ContributionKind[]).filter((k) => !e[ID_NO[k]]);
// Month and agency tabs: slate text, the chosen one in ink over a navy underline, as on Reports & Exports.
const tab = (on: boolean) =>
  `-mb-px inline-flex h-10 items-center justify-center border-b-2 px-1 text-sm font-medium focus-visible:outline-2 focus-visible:outline-link ${on ? "border-navy-800 text-ink" : "border-transparent text-slate hover:border-copy-edge hover:text-ink"}`;
const download = `inline-flex items-center gap-1 text-sm ${nameLink}`;

async function Report({ searchParams }: Pick<PageProps<"/payroll/reports/remittances">, "searchParams">) {
  // Sign-in first: it makes the page request-time, so the clock reads below are allowed.
  const me = await getCurrentAdmin();
  const query = await searchParams;
  const year = reportYear(query);
  const askedMonth = Number(typeof query.month === "string" ? query.month : NaN);
  const month = Number.isInteger(askedMonth) && askedMonth >= 1 && askedMonth <= 12 ? askedMonth : Number(todayInManila().slice(5, 7));
  const agency = CONTRIBUTIONS.find((c) => c.key === query.agency) ?? CONTRIBUTIONS[0];

  if (!me.can("payroll", "view")) {
    return <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>;
  }
  const [{ rows, cutoffs }, { recorded, secondCutoffApproved }] = await Promise.all([loadRemittances(year, month), loadRecordedRemittances(year, month)]);
  const record = recorded[agency.key];
  // Per ID, how many employees lack it: "SSS no. for 2 employees, Pag-IBIG MID for 1 employee".
  const missing = (Object.keys(ID_NO) as ContributionKind[])
    .map((k) => [k, rows.filter((r) => missingIds(r.employee).includes(k)).length] as const)
    .filter(([, n]) => n)
    .map(([k, n]) => `${ID_LABEL[k]} for ${n} ${n === 1 ? "employee" : "employees"}`);
  const totals = (key: ContributionKind) => {
    const sent = rows.map((r) => r.sent[key]);
    return {
      employee: sum(sent.map((x) => x.employee)),
      paidByEmployer: sum(sent.map((x) => x.paidByEmployer)),
      employer: sum(sent.map((x) => x.employer)),
      ec: sum(sent.map((x) => x.ec)),
      total: sum(sent.map((x) => x.total)),
    };
  };

  const columns: Column[] = [
    { key: "name", label: "Employee", kind: "employee", link: "href", muted: "inactive", colour: "colour", status: "status", flag: "flag" },
    { key: "idNo", label: ID_LABEL[agency.key], hide: "lg" },
    { key: "employee", label: "Employee share", kind: "money", align: "right", total: true },
    { key: "paidByEmployer", label: "Paid by employer", kind: "money", align: "right", total: true },
    { key: "employer", label: "Employer share", kind: "money", align: "right", total: true },
    ...(agency.key === "sss" ? [{ key: "ec", label: "EC", kind: "money", align: "right", total: true } satisfies Column] : []),
    { key: "total", label: "Total", kind: "money", align: "right", total: true },
    { key: "ids", label: "ID numbers", kind: "pill", filter: true, filterOnly: true, filterAll: "All ID states", pills: { complete: { label: "Complete", tone: "plain" }, missing: { label: "Missing", tone: "amber" } } },
  ];
  const data: Row[] = rows.map((r) => ({
    id: r.employee.id,
    href: `/employees/${r.employee.id}`,
    name: `${r.employee.last_name}, ${r.employee.first_name}`,
    no: r.employee.employee_no,
    flag: missingIds(r.employee).length ? `Missing ${new Intl.ListFormat("en").format(missingIds(r.employee).map((k) => ID_LABEL[k]))}` : null,
    status: r.employee.status,
    inactive: r.employee.status !== "active",
    idNo: r.employee[ID_NO[agency.key]] ?? "—",
    employee: r.sent[agency.key].employee.toFixed(2),
    paidByEmployer: r.sent[agency.key].paidByEmployer.toFixed(2),
    employer: r.sent[agency.key].employer.toFixed(2),
    ec: r.sent[agency.key].ec.toFixed(2),
    total: r.sent[agency.key].total.toFixed(2),
    ids: missingIds(r.employee).length ? "missing" : "complete",
  }));
  // This agency's government loan payments, one row per employee and kind (PAY-4).
  const loanColumns: Column[] = [
    { key: "name", label: "Employee", kind: "employee", link: "href", muted: "inactive", colour: "colour", status: "status", flag: "flag" },
    { key: "idNo", label: ID_LABEL[agency.key], hide: "lg" },
    { key: "loan", label: "Loan" },
    { key: "taken", label: "Taken", kind: "money", align: "right", total: true },
    { key: "notTaken", label: "Not taken", kind: "money", align: "right", total: true },
  ];
  const loanData: Row[] = data.flatMap((d, i) =>
    rows[i]!.loans
      .filter((l) => GOVERNMENT_LOAN_KINDS[l.kind].agency === agency.key)
      .map((l) => ({ ...d, id: `${d.id}-${l.kind}`, loan: GOVERNMENT_LOAN_KINDS[l.kind].label, taken: l.taken.toFixed(2), notTaken: l.notTaken.toFixed(2) })),
  );
  const q = `year=${year}&month=${month}`;

  const period = `${MONTHS[month - 1]} ${year}`;

  return (
    <>
      <PageHeader
        title="Government remittances"
        sub={`${period} · What's sent for ${cutoffs ? `${cutoffs} approved ${cutoffs === 1 ? "cutoff" : "cutoffs"}` : "approved cutoffs"} ending in ${MONTHS[month - 1]}: the employee's share, the employer's share and, for SSS, EC.`}
        actions={<YearSwitcher path="/payroll/reports/remittances" year={year} keep={`&month=${month}&agency=${agency.key}`} />}
      />
      <nav aria-label="Month" className="mb-8 grid grid-cols-6 gap-x-1 border-b border-hairline sm:grid-cols-12">
        {MONTHS.map((m, i) => (
          <Link
            key={m}
            href={`/payroll/reports/remittances?year=${year}&month=${i + 1}&agency=${agency.key}`}
            aria-current={i + 1 === month ? "page" : undefined}
            className={tab(i + 1 === month)}
          >
            {m === "September" ? "Sept" : m.slice(0, 3)}
          </Link>
        ))}
      </nav>
      {rows.length ? (
        <>
          <section aria-labelledby="overview" className="@container">
            <SectionHead id="overview" title="Totals by agency" sub={`What each agency receives for ${period}.`} />
            <div className={`${bandRow} border-y border-hairline py-6 tabular-nums`}>
              {CONTRIBUTIONS.map(({ key, label }) => {
                const t = totals(key);
                return (
                  <div key={key} className="flex flex-col items-start gap-3">
                    <dl>
                      <dt className="text-sm font-medium text-ink">{label}</dt>
                      <dd className="mt-1 text-3xl font-semibold tracking-tight text-entered">{formatPeso(t.total)}</dd>
                      <dd className="mt-1.5 text-xs text-slate">
                        {formatPeso(t.employee)} employee · {formatPeso(t.employer)} employer
                        {key === "sss" ? ` · ${formatPeso(t.ec)} EC` : ""}
                      </dd>
                    </dl>
                    {me.can("payroll", "export") ? (
                      <span className="flex items-center gap-4">
                        {(["pdf", "csv"] as const).map((ext) => (
                          <a key={ext} href={`/payroll/reports/export/${key}.${ext}?${q}`} download aria-label={`${label}, ${period}, ${ext.toUpperCase()}`} className={download}>
                            <Download width={14} height={14} aria-hidden="true" />
                            {ext.toUpperCase()}
                          </a>
                        ))}
                      </span>
                    ) : null}
                  </div>
                );
              })}
            </div>
            {missing.length ? (
              <p className="mt-3 text-sm text-notice-ink">
                Missing ID numbers: {missing.join(", ")}. Add them on each employee&apos;s page.
              </p>
            ) : null}
          </section>
          <section aria-labelledby="register" className="mt-10">
            <SectionHead id="register" title="Employee contributions" sub={`Each employee's ${agency.label} contribution for ${period}.`} />
            <nav aria-label="Agency" className="mb-3 flex gap-6 border-b border-hairline">
              {CONTRIBUTIONS.map((c) => (
                <Link
                  key={c.key}
                  href={`/payroll/reports/remittances?${q}&agency=${c.key}`}
                  aria-current={c.key === agency.key ? "page" : undefined}
                  className={tab(c.key === agency.key)}
                >
                  {c.label}
                </Link>
              ))}
            </nav>
            <div className="mb-4 flex flex-wrap items-start justify-between gap-3">
              {record ? (
                <div className="text-sm">
                  <Status tone="green" icon={CheckCircle}>Remitted {formatDayMonth(record.paidOn)} · {record.referenceNo}</Status>
                  {record.note ? <p className="mt-1 text-ink">{record.note}</p> : null}
                  <p className="mt-1 text-xs text-slate">Changed by {record.changedBy}, {formatStamp(record.changedAt)}</p>
                </div>
              ) : (
                <p className="text-sm text-slate">
                  {secondCutoffApproved ? `${agency.label} for ${period} isn't recorded as remitted yet.` : `Record the remittance once ${MONTHS[month - 1]}'s second cutoff is approved.`}
                </p>
              )}
              {secondCutoffApproved && me.can("payroll", "edit") ? (
                <RecordRemittance
                  key={`${year}-${month}-${agency.key}`}
                  agency={agency.key}
                  agencyLabel={agency.label}
                  month={`${year}-${String(month).padStart(2, "0")}-01`}
                  period={period}
                  today={todayInManila()}
                  saved={record}
                />
              ) : null}
            </div>
            <DataTable
              columns={columns}
              rows={data}
              rowKey="id"
              searchKeys={["name", "no", "idNo"]}
              searchLabel="Search name or ID number"
              noun={["employee", "employees"]}
              caption={`${agency.label} remittances ${period}`}
              view={`${agency.label} register`}
            />
          </section>
          {loanData.length ? (
            <section aria-labelledby="loans" className="mt-10">
              <SectionHead
                id="loans"
                title="Government loans"
                sub={`Each employee's ${agency.label} loan payments for ${period}. Remit what was taken with the contributions; check what wasn't against the agency's next billing.`}
              />
              <DataTable
                columns={loanColumns}
                rows={loanData}
                rowKey="id"
                searchKeys={["name", "no", "idNo", "loan"]}
                searchLabel="Search name, ID number or loan"
                noun={["loan payment", "loan payments"]}
                caption={`${agency.label} loan payments ${period}`}
                view={`${agency.label} loans`}
              />
            </section>
          ) : null}
        </>
      ) : (
        <EmptyState title={`No approved payrolls end in ${period}`}>
          Only approved cutoffs are counted.
        </EmptyState>
      )}
    </>
  );
}

// A section's Playfair heading and slate line.
function SectionHead({ id, title, sub }: { id: string; title: string; sub: string }) {
  return (
    <div className="mb-4">
      <h2 id={id} className="font-display text-2xl font-bold tracking-tight text-heading">
        {title}
      </h2>
      <p className="mt-0.5 text-sm text-slate">{sub}</p>
    </div>
  );
}
