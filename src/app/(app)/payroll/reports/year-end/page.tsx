import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle, Download, Error as ErrorIcon } from "@material-symbols-svg/react/w300";
import { BackLink } from "@/components/back-link";
import { DataTable, type Column, type Row } from "@/components/data-table";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { Menu } from "@/components/menu";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Status, StatusBadge } from "@/components/status";
import { card, menuItem, nameLink } from "@/components/ui";
import { employerKeys } from "@/lib/alphalist";
import { fullName } from "@/lib/names";
import { getCurrentAdmin } from "@/lib/auth";
import { formatDate, todayInManila } from "@/lib/dates";
import { maskGovId } from "@/lib/gov-ids";
import { THIRTEENTH_MENU } from "@/lib/exports";
import { EMPLOYEE_STATUS_PILLS } from "@/lib/labels";
import { formatPeso, sum } from "@/lib/money";
import { certificateLines } from "@/lib/pdf/reports";
import type { YearEndCard } from "@/lib/report-cards";
import { ExportSteps } from "../../export-steps";
import { loadAlphalist } from "../alphalist/data";
import { loadApprovedMonths } from "../report-data";
import { FiguresBand, TabMark, tab } from "../report-tabs";
import { CertificateReview } from "./certificate-peek";
import { PayThirteenthMonthButton } from "./controls";
import { loadYearEnd } from "./data";

export const metadata: Metadata = {
  title: "Year-end reports · Example ERP",
};

const PATH = "/payroll/reports/year-end";

export default function YearEndPage({ searchParams }: PageProps<"/payroll/reports/year-end">) {
  return (
    // A centred column, wider than Government remittances' so the BIR 2316 peek fits beside its table.
    <div className="mx-auto w-full max-w-[76rem] min-w-0">
      <BackLink href="/payroll/reports">Reports & Exports</BackLink>
      <Suspense fallback={<div className={`${card} h-64`} />}>
        <Report searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

// The four tabs (PAY-8, PAY-21), with each report's due line.
const REPORTS = [
  { key: "13th-month", tab: "13th month", title: "13th-month pay", due: "Due" },
  { key: "bir-2316", tab: "BIR 2316", title: "Certificate of Compensation (BIR 2316)", due: "Give to employees by" },
  { key: "alphalist", tab: "Alphalist 1604-C", title: "Alphalist (BIR 1604-C)", due: "File by" },
  { key: "annex-f", tab: "Annex F", title: "Annex F", due: "Send to BIR by" },
] as const;

const noTinNote = (n: number) => (n ? <span className="text-notice-ink"> {n} {n === 1 ? "employee has" : "employees have"} no TIN on record.</span> : null);

// What one tab shows under its header.
type Body = {
  rows: number;
  source: React.ReactNode;
  /** The figures band: label, value. The first is the large one. */
  figures: [string, string][];
  /** The first figure in pay-net green, for an amount owed or a count that qualifies. */
  net?: boolean;
  files: React.ReactNode;
  action?: React.ReactNode;
  notice?: React.ReactNode;
  table: React.ReactNode;
};

async function Report({ searchParams }: Pick<PageProps<"/payroll/reports/year-end">, "searchParams">) {
  // Sign-in first: it makes the page request-time, so the clock reads below are allowed.
  const me = await getCurrentAdmin();
  const query = await searchParams;
  if (!me.can("payroll", "view")) {
    return <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>;
  }
  const { first, latest } = await loadApprovedMonths();
  if (!first || !latest) {
    return (
      <>
        <PageHeader title="Year-end reports" />
        <EmptyState title="No approved payrolls yet">Year-end reports start once a cutoff is approved.</EmptyState>
      </>
    );
  }
  // Opens on the latest year with an approved cutoff; only years with one are listed.
  const firstYear = Number(first.slice(0, 4));
  const lastYear = Number(latest.slice(0, 4));
  const asked = Number(query.year);
  const year = Number.isInteger(asked) && asked >= 2020 && asked <= 2100 ? asked : lastYear;
  const report = REPORTS.find((r) => r.key === query.report) ?? REPORTS[0];
  const yearPicker = (
    <Menu label={String(year)}>
      {Array.from({ length: lastYear - firstYear + 1 }, (_, i) => lastYear - i).map((y) => (
        <Link key={y} href={`${PATH}?year=${y}&report=${report.key}`} aria-current={y === year ? "page" : undefined} className={`${menuItem} tabular-nums aria-[current]:font-semibold`}>
          {y}
        </Link>
      ))}
      <p className="max-w-60 px-2.5 pt-1 pb-2 text-xs text-slate">Years open once a cutoff in them is approved.</p>
    </Menu>
  );
  // A year from an old link with no approved cutoff says so, as the old pages did.
  if (year < firstYear || year > lastYear) {
    return (
      <>
        <PageHeader title="Year-end reports" actions={yearPicker} />
        <EmptyState title={`No approved payrolls in ${year} yet`}>Only approved cutoffs are counted.</EmptyState>
      </>
    );
  }
  const today = todayInManila();
  const canExport = me.can("payroll", "export");
  const data = await loadYearEnd(year, today, canExport);
  const picked = data.cards[report.key];
  const body: Body =
    report.key === "13th-month"
      ? thirteenthMonth(data.thirteenth, year, today, canExport, me.can("payroll", "approve"))
      : report.key === "bir-2316"
        ? certificates(data.certificates, year, canExport)
        : report.key === "alphalist"
          ? alphalist(await loadAlphalist(year), year, canExport, data.decemberApproved)
          : annexF(data.annex, year, canExport);

  return (
    <>
      <PageHeader
        title="Year-end reports"
        sub={`13th-month pay, certificates and BIR's year-end lists for ${year}, from approved payslips.`}
        actions={yearPicker}
      />
      <nav aria-label="Report" className="relative isolate mb-6 flex flex-wrap gap-x-1.5 border-b border-hairline">
        {REPORTS.map((r) => {
          return (
            <Link key={r.key} href={`${PATH}?year=${year}&report=${r.key}`} aria-current={r.key === report.key ? "page" : undefined} className={tab(r.key === report.key)}>
              {r.tab}
              <TabMark state={data.cards[r.key].state} done="done" />
            </Link>
          );
        })}
        <SlidingHighlight bar name="year-end-report" className="bg-navy-800" />
      </nav>

      {body.rows ? (
        <>
          <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3">
            <div>
              <h2 className="font-display text-[1.75rem] leading-tight font-extrabold tracking-tight text-heading">{report.title}</h2>
              <p className="mt-1 text-[0.8125rem] text-slate">{body.source}</p>
            </div>
            <div className="flex flex-col items-end gap-2">
              <div className="flex items-start gap-2">
                {canExport ? (
                  <Menu label="Export" icon={<Download width={16} height={16} aria-hidden="true" />}>
                    {body.files}
                  </Menu>
                ) : null}
                {body.action}
              </div>
              <DueBadge card={picked} verb={report.due} />
            </div>
          </div>
          {body.notice}
          <FiguresBand figures={body.figures} net={body.net} />
          <div className="mt-5">{body.table}</div>
        </>
      ) : (
        <EmptyState title={`No approved payrolls in ${year} yet`}>Only approved cutoffs are counted.</EmptyState>
      )}
    </>
  );
}

// The report header's due badge: grey due, amber soon, red late, green once done.
function DueBadge({ card, verb }: { card: YearEndCard; verb: string }) {
  if (card.state === "recorded") {
    return (
      <StatusBadge tone="green" icon={CheckCircle}>
        {card.status.label}
      </StatusBadge>
    );
  }
  if (card.state === "late") return <StatusBadge tone="red">{card.status.label}</StatusBadge>;
  return (
    <StatusBadge tone={card.status.tone}>
      {verb} {formatDate(card.due)}
    </StatusBadge>
  );
}

type YearEnd = Awaited<ReturnType<typeof loadYearEnd>>;

// 13th-month pay (PAY-8): owed from December 1–15's approval, paid by December 24.
function thirteenthMonth(t: YearEnd["thirteenth"], year: number, today: string, canExport: boolean, canApprove: boolean): Body {
  const { rows, counted, pending, draft, stage, yearEnd } = t;
  const total = sum(rows.map((r) => r.due));
  const owed = stage === "owed" ? rows.filter((r) => r.payment?.amount.greaterThan(0)) : [];
  const amountLabel = stage === "owed" ? "Owed by Dec 24" : stage === "paid" ? "13th-month payment" : "13th-month pay";
  const basicLabel = stage === "earning" || (stage === "owed" && yearEnd) ? "Basic pay" : "Basic pay counted";
  const trueUp = stage === "paid" && yearEnd;
  // PAY-8: a warning from December 25 until it's paid.
  const overdue = rows.length > 0 && stage !== "paid" && today >= `${year}-12-25`;

  const columns: Column[] = [
    { key: "name", label: "Employee", kind: "employee", link: "href", linkNewTab: canExport, muted: "inactive", colour: "colour", status: "status", flag: "flag" },
    { key: "department", label: "Department", kind: "department", colour: "colour", filter: true, filterAll: "All departments", hide: "md" },
    { key: "status", label: "Status", kind: "pill", pills: EMPLOYEE_STATUS_PILLS, filter: true, filterAll: "All statuses", filterOnly: true },
    { key: "cutoffs", label: "Cutoffs", kind: "number", align: "right", hide: "sm" },
    { key: "basic", label: basicLabel, kind: "money", align: "right", total: true },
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
    name: fullName(r.employee),
    no: r.employee.employee_no,
    inactive: r.employee.status !== "active",
    department: r.employee.departments?.name ?? null,
    colour: r.employee.departments?.colour ?? null,
    status: r.employee.status,
    cutoffs: r.cutoffs,
    basic: (stage === "earning" ? r.basic : (r.payment?.basic ?? r.basic)).toFixed(2),
    estimate: r.payment?.estimate.toFixed(2) ?? "0.00",
    estimateNote: r.payment?.days && r.payment.dailyRate ? `${r.payment.days} ${r.payment.fixed ? "fixed days" : "days"} × ${formatPeso(r.payment.dailyRate)}` : null,
    amount: r.due.toFixed(2),
    earned: r.earned.toFixed(2),
    shortfall: r.shortfall?.toFixed(2) ?? "0.00",
    // What's paid is the year's 13th month less what final pay paid (PAY-8).
    paidNote: r.paidAtFinalPay.isZero() ? null : `Paid at final pay: ${formatPeso(r.paidAtFinalPay)}`,
  }));
  const column = (key: string) => formatPeso(sum(data.map((r) => r[key] as string)));

  return {
    rows: rows.length,
    source: [
      !counted
        ? pending ? `No cutoffs in ${year} approved yet.` : ""
        : pending
          ? `${counted} of ${counted + pending} cutoffs in ${year} approved so far.`
          : `From ${counted} approved ${counted === 1 ? "cutoff" : "cutoffs"} in ${year}.`,
      stage === "owed" && !yearEnd ? "Owed is basic pay so far plus December 16–31 at full attendance, ÷ 12." : "",
      trueUp ? "A shortfall is paid on January's first cutoff. An overpayment is kept." : "",
    ]
      .filter(Boolean)
      .join(" "),
    figures: [
      [stage === "owed" ? "Owed by December 24" : stage === "paid" ? "Paid" : "Total 13th-month pay", formatPeso(total)],
      [basicLabel, column("basic")],
      ...(stage === "earning" ? [] : [["Dec 16–31 estimate", column("estimate")] as [string, string]]),
      ...(trueUp ? [["Shortfall", column("shortfall")] as [string, string]] : []),
      ["Employees", String(rows.length)],
    ],
    net: true,
    files: <ExportSteps base="/payroll/reports/thirteenth-month/export" query={`?year=${year}`} menu={THIRTEENTH_MENU} draft={draft} />,
    action:
      owed.length && canApprove ? <PayThirteenthMonthButton year={year} count={owed.length} total={total.toFixed(2)} totalLabel={formatPeso(total)} /> : null,
    notice: overdue ? (
      <p role="status" className="mt-3 flex w-fit items-center gap-2 rounded-lg bg-notice-bg px-3 py-2 text-sm text-notice-ink ring-1 ring-notice-line ring-inset">
        <ErrorIcon width={18} height={18} aria-hidden="true" className="shrink-0" />
        The 13th month was due December 24. Pay it now.
      </p>
    ) : null,
    table: (
      <DataTable
        columns={columns}
        rows={data}
        rowKey="id"
        searchKeys={["name", "no", "department"]}
        searchLabel="Search employee"
        noun={["employee", "employees"]}
        caption={`13th-month pay ${year}`}
        view="13th-month pay"
      />
    ),
  };
}

// The Certificate of Compensation (BIR 2316, PAY-21), to each employee by January 31.
function certificates({ rows, cutoffs }: YearEnd["certificates"], year: number, canExport: boolean): Body {
  // Four columns; the rest of the certificate is in the peek.
  const columns: Column[] = [
    // The navy flag marks pay from a previous employer (it's the waiting-requests flag's tone).
    { key: "name", label: "Employee", kind: "employee", link: "href", muted: "inactive", status: "status", flag: "flag", waitingFlag: "previous" },
    { key: "tin", label: "TIN", hide: "sm" },
    { key: "taxable", label: "Taxable", kind: "money", align: "right", strong: true, total: true },
    { key: "withheld", label: "Tax withheld", kind: "money", align: "right", total: true },
  ];
  const data: Row[] = rows.map((r) => ({
    id: r.employee.id,
    // The year's last approved payslip: where the name goes without the peek (under 1280px, or a new tab).
    // The peek's figures are the row's other keys.
    href: `/payroll/cutoffs/${r.latestCutoffId}/payslips/${r.employee.id}`,
    name: fullName(r.employee),
    no: r.employee.employee_no,
    // REC-3: masked on screen, so search finds it by its last four digits.
    tin: r.employee.tin && maskGovId(r.employee.tin),
    flag: r.employee.tin ? null : "No TIN yet",
    previous: r.previousTaxable.isZero() && r.previousWithheld.isZero() ? null : "Previous employer",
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

  return {
    rows: rows.length,
    source: (
      <>
        From {cutoffs} approved {cutoffs === 1 ? "cutoff" : "cutoffs"} in {year}. Pay and tax from a previous employer are listed on their own.
        {noTinNote(rows.filter((r) => !r.employee.tin).length)}
      </>
    ),
    figures: [
      ["Taxable compensation", formatPeso(sum(rows.map((r) => r.taxable)))],
      ["Pay earned", formatPeso(sum(rows.map((r) => r.gross)))],
      ["Tax withheld", formatPeso(sum(rows.map((r) => r.withheld)))],
      ["Certificates", String(rows.length)],
    ],
    files: canExport ? (
      <>
        {/* PAY-21: every employee's 2316 on BIR's own form, by last name. */}
        <a href={`/payroll/reports/certificates/form?year=${year}`} download className={menuItem}>BIR 2316 forms (PDF)</a>
        <a href={`/payroll/reports/export/bir-2316.pdf?year=${year}`} download className={menuItem}>Worksheets (PDF)</a>
        <a href={`/payroll/reports/export/bir-2316.csv?year=${year}`} download className={menuItem}>All figures (CSV)</a>
      </>
    ) : null,
    table: (
      // No card title: the report's heading above already names it.
      <CertificateReview
        year={year}
        canExport={canExport}
        table={{
          columns,
          rows: data,
          rowKey: "id",
          searchKeys: ["name", "no", "tin"],
          searchLabel: "Search name or TIN",
          noun: ["certificate", "certificates"],
          caption: `Certificate of Compensation (BIR 2316) ${year}`,
        }}
      />
    ),
  };
}

// The alphalist for the Annual information return (BIR 1604-C, PAY-21), filed by January 31.
// BIR's own 1604-C joins the Export menu once December 16–31 is approved.
function alphalist({ employerTin, employees }: Awaited<ReturnType<typeof loadAlphalist>>, year: number, canExport: boolean, decemberApproved: boolean): Body {
  const keys = employerKeys(employerTin);
  const file = (name: string) => `/payroll/reports/alphalist/export/${name}?year=${year}`;
  const columns: Column[] = [
    { key: "name", label: "Employee", kind: "employee", muted: "inactive", status: "status", flag: "flag" },
    { key: "tin", label: "TIN", hide: "md" },
    { key: "schedule", label: "Schedule" },
    { key: "gross", label: "Gross compensation", kind: "money", align: "right", total: true, hide: "md" },
    { key: "taxable", label: "Taxable", kind: "money", align: "right", strong: true, total: true },
    { key: "withheld", label: "Tax withheld", kind: "money", align: "right", total: true },
    { key: "substituted", label: "Substituted filing", hide: "lg" },
  ];
  const data: Row[] = employees.map(({ id, no, status, e }) => ({
    id,
    name: `${e.lastName}, ${e.firstName}`,
    no,
    tin: e.tin && maskGovId(e.tin),
    flag: e.tin ? null : "No TIN yet",
    status,
    inactive: status !== "active",
    schedule: e.minimumWageEarner ? "2 · Minimum wage" : "1",
    gross: certificateLines({ ...e, no, name: "", address: null, birthDate: null }).grossComp.toFixed(2),
    taxable: e.taxable.toFixed(2),
    withheld: e.withheld.toFixed(2),
    substituted: e.substitutedFiling ? "Yes" : "No",
  }));
  const scheduleTwo = employees.filter((r) => r.e.minimumWageEarner).length;

  return {
    rows: employees.length,
    source: (
      <>
        Same figures as the BIR 2316 tab.
        {noTinNote(employees.filter((r) => !r.e.tin).length)}
      </>
    ),
    figures: [
      ["Tax withheld", formatPeso(sum(employees.map((r) => r.e.withheld)))],
      ["Schedule 1", String(employees.length - scheduleTwo)],
      ["Schedule 2", String(scheduleTwo)],
      ["Gross compensation", formatPeso(sum(data.map((r) => r.gross as string)))],
    ],
    files: canExport ? (
      <>
        {keys ? (
          <a href={file("alphalist.dat")} download className={menuItem}>
            Alphalist (DAT)
            <Status tone="amber" className="ml-auto">Check first</Status>
          </a>
        ) : null}
        <a href={file("schedule-1.csv")} download className={menuItem}>Schedule 1 (CSV)</a>
        <a href={file("schedule-2.csv")} download className={menuItem}>Schedule 2 (CSV)</a>
        {decemberApproved ? (
          <a href={file("bir-1604c.pdf")} download className={menuItem}>
            1604-C (official form)
          </a>
        ) : null}
        <p className="max-w-72 px-2.5 pb-2 text-xs text-slate">
          {keys ? (
            "Check the DAT file in BIR's Validation Module before sending. If it rejects the file, type the figures in from the CSVs."
          ) : (
            <span className="text-notice-ink">
              To download the DAT file, add the company&apos;s TIN with its branch code (123-456-789-000) on the{" "}
              <Link href="/employer" className={nameLink}>
                Employer page
              </Link>
              .
            </span>
          )}
        </p>
      </>
    ) : null,
    table: (
      <DataTable
        columns={columns}
        rows={data}
        rowKey="id"
        searchKeys={["name", "no", "tin"]}
        searchLabel="Search name or TIN"
        noun={["employee", "employees"]}
        caption={`Alphalist (BIR 1604-C) ${year}`}
        view="Alphalist (BIR 1604-C)"
        details={["tin", "gross", "substituted"]}
      />
    ),
  };
}

const PILLS = { yes: { label: "Qualifies", tone: "green" }, no: { label: "Doesn't qualify", tone: "amber" } } as const;

// Every employee paid in the year, checked for substituted filing (PAY-21).
// Annex F lists those who qualify, with their amounts; the rest show why not.
function annexF(list: YearEnd["annex"], year: number, canExport: boolean): Body {
  const columns: Column[] = [
    { key: "name", label: "Employee", kind: "employee", muted: "inactive", colour: "colour", status: "status", flag: "flag" },
    { key: "tin", label: "TIN", hide: "md" },
    { key: "filing", label: "Substituted filing", kind: "pill", pills: PILLS, filter: true, filterAll: "Everyone", sub: "reason", subBelow: true },
    { key: "compensation", label: "Compensation", kind: "money", align: "right", total: true, hide: "lg" },
    { key: "taxDue", label: "Tax due", kind: "money", align: "right", total: true },
    { key: "withheld", label: "Tax withheld", kind: "money", align: "right", total: true, hide: "md" },
  ];
  const person = (e: (typeof list.qualified)[number]["employee"]) => ({
    id: e.id,
    name: fullName(e),
    no: e.employee_no,
    tin: e.tin && maskGovId(e.tin),
    status: e.status,
    inactive: e.status !== "active",
    colour: e.departments?.colour ?? null,
  });
  const data: Row[] = [
    ...list.qualified.map((r) => ({
      ...person(r.employee),
      flag: r.employee.tin ? null : "No TIN yet",
      filing: "yes",
      reason: null,
      compensation: r.compensation.toFixed(2),
      taxDue: r.taxDue.toFixed(2),
      withheld: r.withheld.toFixed(2),
    })),
    // Amounts for Annex F's rows only, so the totals match the PDF's.
    ...list.notQualified.map(({ row: r, reason }) => ({
      ...person(r.employee),
      filing: "no",
      reason: reason[0]!.toUpperCase() + reason.slice(1),
      compensation: null,
      taxDue: null,
      withheld: null,
    })),
  ].sort((a, b) => a.name.localeCompare(b.name));
  const n = list.qualified.length;

  return {
    rows: data.length,
    source: (
      <>
        {n} of {list.employees} {list.employees === 1 ? "employee qualifies" : "employees qualify"} for substituted filing. Get it notarized and send it with the 2316 copies.
        {list.missingTins ? <span className="text-notice-ink"> {list.missingTins} of them {list.missingTins === 1 ? "has" : "have"} no TIN on record.</span> : null}
      </>
    ),
    figures: [
      ["Qualify", String(n)],
      ["Don't qualify", String(list.notQualified.length)],
      ["Tax due", formatPeso(sum(list.qualified.map((r) => r.taxDue)))],
      ["Tax withheld", formatPeso(sum(list.qualified.map((r) => r.withheld)))],
    ],
    net: true,
    files: canExport ? (
      <a href={`/payroll/reports/annex-f/export?year=${year}`} download className={menuItem}>Annex F (PDF)</a>
    ) : null,
    table: (
      <DataTable
        columns={columns}
        rows={data}
        rowKey="id"
        searchKeys={["name", "no", "tin"]}
        searchLabel="Search name or TIN"
        noun={["employee", "employees"]}
        caption={`Annex F ${year}`}
        view="Annex F"
        details={["tin", "filing", "compensation", "taxDue", "withheld"]}
      />
    ),
  };
}
