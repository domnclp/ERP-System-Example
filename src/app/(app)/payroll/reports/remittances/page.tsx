import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle, Download } from "@material-symbols-svg/react/w300";
import { BackLink } from "@/components/back-link";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { Menu } from "@/components/menu";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Status, StatusBadge } from "@/components/status";
import { card, menuItem, td, th } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { fullName } from "@/lib/names";
import { MONTHS, formatDate, formatDayMonth, formatStamp, pickMonth, todayInManila } from "@/lib/dates";
import { REMITTANCE_AGENCIES, dueDate, dueStatus, type DueStatus } from "@/lib/due-dates";
import { GOVERNMENT_LOAN_KINDS } from "@/lib/government-loans";
import { onStlrf } from "@/lib/stlrf-form";
import { maskGovId } from "@/lib/gov-ids";
import { formatPeso, sum } from "@/lib/money";
import type { ReturnItem } from "@/lib/withholding-return";
import { CONTRIBUTIONS, type ContributionKind } from "../../payslips";
import { MonthPicker } from "../month-picker";
import { loadApprovedMonths, loadRecordedRemittances, loadRemittances, loadWithholdingReturn } from "../report-data";
import { DueDateRules } from "./due-date-form";
import { RemittanceList, type ListColumn, type ListRow } from "./controls";
import { RecordRemittance } from "./remittance-form";
import { FiguresBand, TabMark, tab } from "../report-tabs";

export const metadata: Metadata = {
  title: "Government remittances · Example ERP",
};

const PATH = "/payroll/reports/remittances";

export default function RemittancesPage({ searchParams }: PageProps<"/payroll/reports/remittances">) {
  return (
    // A centred column, as on Reports & Exports.
    <div className="mx-auto w-full max-w-[68rem] min-w-0">
      <BackLink href="/payroll/reports">Reports & Exports</BackLink>
      <Suspense fallback={<div className={`${card} h-64`} />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

const ID_NO = { sss: "sss_no", philhealth: "philhealth_no", pagibig: "pagibig_no" } as const;
const ID_LABEL = { sss: "SSS no.", philhealth: "PhilHealth no.", pagibig: "Pag-IBIG MID" } as const;
// Which of the three ID numbers an employee has no value for, by name.
const missingIds = (e: Record<(typeof ID_NO)[ContributionKind], string | null>) =>
  (Object.keys(ID_NO) as ContributionKind[]).filter((k) => !e[ID_NO[k]]);
const tabName = (key: string, label: string) => (key === "bir" ? "BIR 1601-C" : label);
// Each agency's upload file (PAY-22).
const UPLOAD_FILE = { sss: "SSS file (CSV)", philhealth: "EPRS upload file (CSV)", pagibig: "Pag-IBIG file (CSV)" } as const;

async function Report({ searchParams }: Pick<PageProps<"/payroll/reports/remittances">, "searchParams">) {
  // Sign-in first: it makes the page request-time, so the clock reads below are allowed.
  const me = await getCurrentAdmin();
  const query = await searchParams;
  if (!me.can("payroll", "view")) {
    return <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>;
  }
  const today = todayInManila();
  const { first, latest } = await loadApprovedMonths();
  if (!first || !latest) {
    return (
      <>
        <PageHeader title="Government remittances" />
        <EmptyState title="No approved payrolls yet">Remittances start once a cutoff is approved.</EmptyState>
      </>
    );
  }
  // Opens on the latest month with an approved cutoff; later months can't be picked.
  const asked = pickMonth(query.month, `${latest}-01`).month;
  const picked = asked > latest ? latest : asked;
  const year = Number(picked.slice(0, 4));
  const month = Number(picked.slice(5, 7));
  const monthIso = `${picked}-01`;
  const period = `${MONTHS[month - 1]} ${year}`;
  const q = `year=${year}&month=${month}`;
  // The tab: an agency, or BIR's filing.
  const agencyTab = REMITTANCE_AGENCIES.find((a) => a.key === query.agency) ?? REMITTANCE_AGENCIES[0]!;
  const bir = agencyTab.key === "bir";
  const agency = CONTRIBUTIONS.find((c) => c.key === agencyTab.key) ?? CONTRIBUTIONS[0];

  const [{ rows }, { recorded, secondCutoffApproved, due }, withholding] = await Promise.all([
    loadRemittances(year, month),
    loadRecordedRemittances(year, month),
    bir ? loadWithholdingReturn(year, month) : null,
  ]);
  const statusOf = (key: (typeof REMITTANCE_AGENCIES)[number]["key"]) => {
    const rule = due[key];
    return rule ? dueStatus({ due: dueDate(monthIso, rule.rule, rule.moved), today, approved: secondCutoffApproved, recorded: Boolean(recorded[key]) }) : "none";
  };
  const record = recorded[agencyTab.key];
  const rule = due[agencyTab.key];
  const dueOn = rule ? dueDate(monthIso, rule.rule, rule.moved) : null;
  const status = statusOf(agencyTab.key);
  const missingHere = rows.filter((r) => !r.employee[ID_NO[agency.key]]).length;
  const total = (part: "employee" | "employer" | "ec" | "total") => sum(rows.map((r) => r.sent[agency.key][part]));
  const figures: [string, string][] = [
    ["Total to send", formatPeso(total("total"))],
    ["Employee share", formatPeso(total("employee"))],
    ["Employer share", formatPeso(total("employer"))],
    ...(agency.key === "sss" ? [["EC", formatPeso(total("ec"))] as [string, string]] : []),
  ];
  // Where the BIR tab's return comes from, after who changed the filing.
  const source = withholding
    ? `Part II, from ${withholding.cutoffs} approved ${withholding.cutoffs === 1 ? "cutoff" : "cutoffs"} marked ${MONTHS[month - 1]}`
    : null;

  const head: ListColumn[] = [
    { key: "name", label: "Employee" },
    { key: "idNo", label: ID_LABEL[agency.key], full: "idNoFull" },
  ];
  const columns: ListColumn[] = [
    ...head,
    { key: "employee", label: "Employee share", money: true },
    { key: "employer", label: "Employer share", money: true },
    ...(agency.key === "sss" ? [{ key: "ec", label: "EC", money: true }] : []),
    // PAY-21: the employee share includes what pay couldn't cover, shown here.
    { key: "coveredByEmployer", label: "Covered by employer", money: true },
    { key: "total", label: "Total", money: true, strong: true },
  ];
  const data: ListRow[] = rows.map((r) => ({
    id: r.employee.id,
    href: `/employees/${r.employee.id}`,
    name: fullName(r.employee),
    no: r.employee.employee_no,
    flag: missingIds(r.employee).length ? `Missing ${new Intl.ListFormat("en").format(missingIds(r.employee).map((k) => ID_LABEL[k]))}` : null,
    inactive: r.employee.status !== "active",
    idNo: maskGovId(r.employee[ID_NO[agency.key]] ?? "Missing"),
    idNoFull: r.employee[ID_NO[agency.key]] ?? "Missing",
    employee: r.sent[agency.key].employee.toFixed(2),
    coveredByEmployer: r.sent[agency.key].coveredByEmployer.toFixed(2),
    employer: r.sent[agency.key].employer.toFixed(2),
    ec: r.sent[agency.key].ec.toFixed(2),
    total: r.sent[agency.key].total.toFixed(2),
  }));
  // This agency's government loan payments, one row per employee and kind (PAY-4).
  const loanColumns: ListColumn[] = [
    ...head,
    { key: "loan", label: "Loan" },
    { key: "taken", label: "Taken", money: true },
    { key: "notTaken", label: "Not taken", money: true },
  ];
  const loanData: ListRow[] = data.flatMap((d, i) =>
    rows[i]!.loans
      .filter((l) => GOVERNMENT_LOAN_KINDS[l.kind].agency === agency.key)
      .map((l) => ({ ...d, id: `${d.id}-${l.kind}`, loan: GOVERNMENT_LOAN_KINDS[l.kind].label, taken: l.taken.toFixed(2), notTaken: l.notTaken.toFixed(2) })),
  );

  return (
    <>
      <PageHeader
        title="Government remittances"
        actions={
          <>
            {me.isSuperAdmin ? <DueDateRules month={monthIso} rules={Object.fromEntries(Object.entries(due).map(([k, d]) => [k, d.rule]))} /> : null}
            <MonthPicker
              path={PATH}
              current={picked}
              latest={latest}
              firstYear={Number(first.slice(0, 4))}
              keep={`&agency=${agencyTab.key}`}
              note="Months open once a cutoff in them is approved."
            />
          </>
        }
      />
      <nav aria-label="Agency" className="relative isolate mb-6 flex flex-wrap gap-x-1.5 border-b border-hairline">
        {REMITTANCE_AGENCIES.map((a) => {
          const s = statusOf(a.key);
          return (
            <Link key={a.key} href={`${PATH}?month=${picked}&agency=${a.key}`} aria-current={a.key === agencyTab.key ? "page" : undefined} className={tab(a.key === agencyTab.key)}>
              {tabName(a.key, a.label)}
              <TabMark state={s} done={a.key === "bir" ? "filed" : "remitted"} />
            </Link>
          );
        })}
        <SlidingHighlight bar name="remittance-agency" className="bg-navy-800" />
      </nav>

      {rows.length ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div>
              <h2 className="font-display text-[1.75rem] leading-tight font-extrabold tracking-tight text-heading">
                {bir ? "BIR 1601-C" : agency.label}
              </h2>
              {!record && (status === "none" || !dueOn) ? (
                <p className="mt-1 text-sm text-slate">
                  Record the {bir ? "filing" : "remittance"} once {MONTHS[month - 1]}&apos;s second cutoff is approved.
                </p>
              ) : null}
              {record || source ? (
                <p className="mt-1 text-xs text-slate">
                  {record?.note ? <span className="text-ink">{record.note} · </span> : null}
                  {record ? `Changed by ${record.changedBy}, ${formatStamp(record.changedAt)} · Reference number: ${record.referenceNo}` : null}
                  {record && source ? " · " : null}
                  {source}
                </p>
              ) : null}
            </div>
            <div className="flex flex-col items-end gap-2">
              <div className="flex items-start gap-2">
                {me.can("payroll", "export") ? (
                  <Menu label="Export" icon={<Download width={16} height={16} aria-hidden="true" />}>
                    {bir ? (
                      <>
                        <a href={`/payroll/reports/export/bir-1601c.csv?${q}`} download className={menuItem}>Figures (CSV)</a>
                        {/* BIR's own form (PAY-21), once the month's figures can't change. */}
                        {secondCutoffApproved ? (
                          <a href={`/payroll/reports/export/bir-1601c.pdf?${q}`} download className={menuItem}>
                            1601-C (official form)
                          </a>
                        ) : null}
                      </>
                    ) : (
                      <>
                        {(["pdf", "csv"] as const).map((ext) => (
                          <a key={ext} href={`/payroll/reports/export/${agency.key}.${ext}?${q}`} download className={menuItem}>
                            {agency.label} list ({ext.toUpperCase()})
                          </a>
                        ))}
                        {/* The agency's own form (PAY-21), once the month's figures can't change. The R-3 is quarterly. */}
                        {agency.key === "sss" && secondCutoffApproved && month % 3 === 0 ? (
                          <a href={`/payroll/reports/export/sss-r3.pdf?${q}`} download className={menuItem}>
                            R-3 (official form)
                          </a>
                        ) : null}
                        {agency.key === "philhealth" && secondCutoffApproved ? (
                          <a href={`/payroll/reports/export/philhealth-rf1.pdf?${q}`} download className={menuItem}>
                            RF-1 (official form)
                          </a>
                        ) : null}
                        {agency.key === "pagibig" && secondCutoffApproved ? (
                          <a href={`/payroll/reports/export/pagibig-msrf.pdf?${q}`} download className={menuItem}>
                            MSRF (official form)
                          </a>
                        ) : null}
                        {/* Only in a month with Pag-IBIG loan payments taken from pay. */}
                        {agency.key === "pagibig" && secondCutoffApproved && rows.some((r) => r.loans.some(onStlrf)) ? (
                          <a href={`/payroll/reports/export/pagibig-stlrf.pdf?${q}`} download className={menuItem}>
                            STLRF (official form)
                          </a>
                        ) : null}
                        {/* The upload file (PAY-22), unconfirmed until a real upload works. */}
                        <a href={`/payroll/reports/export/${agency.key}-upload.csv?${q}`} download className={menuItem}>
                          {UPLOAD_FILE[agency.key]}
                          <Status tone="amber" className="ml-auto">Unconfirmed</Status>
                        </a>
                        <p className="max-w-72 px-2.5 pb-2 text-xs text-slate">
                          No upload with it has worked yet, so check it first.
                          {missingHere ? (
                            <span className="mt-1 block text-notice-ink">
                              {missingHere} {missingHere === 1 ? "employee has" : "employees have"} no {ID_LABEL[agency.key]}, so it&apos;s blank in the file.
                            </span>
                          ) : null}
                        </p>
                      </>
                    )}
                  </Menu>
                ) : null}
                {secondCutoffApproved && me.can("payroll", "edit") ? (
                  <RecordRemittance
                    key={`${monthIso}-${agencyTab.key}`}
                    agency={agencyTab.key}
                    agencyLabel={bir ? "Monthly withholding return (BIR 1601-C)" : agencyTab.label}
                    month={monthIso}
                    period={period}
                    today={today}
                    saved={record}
                  />
                ) : null}
              </div>
              <DueBadge status={status} record={record} bir={bir} dueOn={dueOn} movedFrom={rule?.moved ? dueDate(monthIso, rule.rule) : null} />
            </div>
          </div>

          {withholding ? (
            <WithholdingReturn items={withholding.items} period={period} />
          ) : (
            <>
              <FiguresBand figures={figures} />
              <div className="mt-5">
                <RemittanceList
                  title="Employees"
                  sub={`Each employee's ${agency.label} share for ${period}.`}
                  columns={columns}
                  rows={data}
                  noun={["employee", "employees"]}
                  caption={`${agency.label} remittances ${period}`}
                  searchKeys={["name", "no", "idNo"]}
                  searchLabel={`Search name or ${ID_LABEL[agency.key]}`}
                />
              </div>
              {loanData.length ? (
                <div className="mt-8">
                  <RemittanceList
                    minor
                    title={`${agency.label} loans`}
                    sub={`Remit what was taken with the contributions. Check what wasn't against ${agency.label}'s next billing.`}
                    columns={loanColumns}
                    rows={loanData}
                    noun={["loan payment", "loan payments"]}
                    caption={`${agency.label} loan payments ${period}`}
                  />
                </div>
              ) : null}
            </>
          )}
        </>
      ) : (
        <EmptyState title={`No approved payrolls end in ${period}`}>Only approved cutoffs are counted.</EmptyState>
      )}
    </>
  );
}

// The agency header's due badge (PAY-21): grey due, amber soon, red late, green once recorded.
function DueBadge(props: { status: DueStatus | "none"; record: { paidOn: string } | undefined; bir: boolean; dueOn: string | null; movedFrom: string | null }) {
  if (props.record) {
    return (
      <StatusBadge tone="green" icon={CheckCircle}>
        {props.bir ? "Filed" : "Remitted"} {formatDayMonth(props.record.paidOn)}
      </StatusBadge>
    );
  }
  if (props.status === "none" || !props.dueOn) return null;
  return (
    <span className="inline-flex items-center gap-2">
      {props.movedFrom ? <span className="text-xs text-slate">Moved from {formatDayMonth(props.movedFrom)}</span> : null}
      <StatusBadge tone={props.status === "late" ? "red" : props.status === "soon" ? "amber" : "grey"}>
        {props.status === "late" ? "Late · was due" : "Due"} {formatDate(props.dueOn)}
      </StatusBadge>
    </span>
  );
}

// The BIR tab's return (PAY-21): Part II, items 14 to 36, in three parts to type
// into eBIRForms or eFPS from top to bottom.
const PARTS = [
  { title: "Compensation", from: 14, to: 24 },
  { title: "Tax", from: 25, to: 31 },
  { title: "Penalties", from: 32, to: 36 },
] as const;
// The figures band follows the form's sum: 14 − 21 = 22 → 25.
const SUM = [
  { op: null, label: "Compensation", no: 14 },
  { op: "−", label: "Non-taxable", no: 21 },
  { op: "=", label: "Taxable", no: 22 },
  { op: "→", label: "Tax withheld", no: 25 },
] as const;
// A dashed box marks an amount the accountant fills in.
const fillInBox = "rounded-sm border border-dashed border-leave-ink";

function WithholdingReturn({ items, period }: { items: ReturnItem[]; period: string }) {
  const amount = (no: number) => formatPeso(items.find((i) => i.no === no)!.amount);
  const part = (p: (typeof PARTS)[number]) => (
    <div className={`${card} overflow-x-auto`}>
      <table className="w-full text-sm">
        <caption className="px-5 pt-4 pb-2 text-left text-base font-semibold text-ink">
          {p.title} <span className="font-normal text-slate">· Items {p.from} to {p.to}</span>
          <span className="sr-only"> of the BIR 1601-C for {period}</span>
        </caption>
        <thead className="border-b border-hairline">
          <tr>
            <th scope="col" className={`${th} w-16`}>Item</th>
            <th scope="col" className={th}>Line on the form</th>
            <th scope="col" className={`${th} text-right`}>Amount</th>
          </tr>
        </thead>
        <tbody>
          {items
            .filter((i) => i.no >= p.from && i.no <= p.to)
            .map((i) => {
              const total = i.label.startsWith("Total");
              return (
                <tr key={i.no} className="border-b border-rule last:border-b-0">
                  <td className={`${td} text-slate tabular-nums`}>{i.no}</td>
                  <th scope="row" className={`${td} text-left text-ink ${total ? "font-semibold" : "font-normal"}`}>{i.label}</th>
                  <td className={`${td} text-right whitespace-nowrap tabular-nums ${total ? "font-semibold text-entered" : "text-ink"}`}>
                    {i.fillIn ? (
                      <span className={`${fillInBox} px-2 py-0.5`}>
                        {formatPeso(i.amount)}
                        <span className="sr-only">, the accountant fills this in</span>
                      </span>
                    ) : (
                      formatPeso(i.amount)
                    )}
                  </td>
                </tr>
              );
            })}
        </tbody>
      </table>
    </div>
  );
  return (
    <>
      <dl className="mt-4 flex flex-wrap items-end gap-x-5 gap-y-3 border-y border-hairline py-2.5 tabular-nums">
        {SUM.map((f) => (
          // The sign is a pseudo-element: a <dl>'s <div> may hold only <dt> and <dd>.
          <div
            key={f.no}
            data-op={f.op ?? undefined}
            className="grid grid-flow-col grid-rows-[auto_auto] items-end gap-x-5 data-op:before:row-span-2 data-op:before:pb-0.5 data-op:before:text-xl data-op:before:text-slate data-op:before:content-[attr(data-op)]"
          >
            <dt className="text-[0.8125rem] text-slate">{f.label} · {f.no}</dt>
            <dd className={`font-semibold tracking-tight ${f.no === 25 ? "text-[1.75rem] text-entered" : "text-[1.375rem] text-ink"}`}>{amount(f.no)}</dd>
          </div>
        ))}
      </dl>
      <p className="mt-4 flex items-center gap-2 text-sm text-slate">
        <span aria-hidden="true" className={`${fillInBox} h-3.5 w-6 shrink-0`} />
        A dashed box is for the accountant to fill in. Type each part into eBIRForms or eFPS from top to bottom.
      </p>
      <div className="mt-5 space-y-5">
        {part(PARTS[0])}
        <div className="grid items-start gap-5 lg:grid-cols-2">
          {part(PARTS[1])}
          {part(PARTS[2])}
        </div>
      </div>
      <p className="mt-3 text-sm text-slate">Item 23 counts employees, other than minimum wage earners, with no tax withheld so far this year.</p>
    </>
  );
}
