import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { Download, Lock } from "@material-symbols-svg/react/w300";
import { BackLink } from "@/components/back-link";
import { Menu } from "@/components/menu";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Status } from "@/components/status";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { card } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { AGENCIES } from "@/lib/contributions";
import { formatDayRange, pickMonth, todayInManila } from "@/lib/dates";
import { dueDate } from "@/lib/due-dates";
import { EXPORT_MENU, type MenuStep } from "@/lib/exports";
import { CUTOFF_STATUS_LABEL, CUTOFF_STATUS_TONE } from "@/lib/labels";
import { formatPeso, sum } from "@/lib/money";
import { filingCard, remittanceCard } from "@/lib/report-cards";
import { createClient } from "@/lib/supabase/server";
import { ExportSteps } from "../export-steps";
import { MonthPicker } from "./month-picker";
import { DueDateRules } from "./remittances/due-date-form";
import { loadCutoffFact, loadDownloads, loadRecordedRemittances, loadRemittances, loadWithholdingReturn } from "./report-data";
import { ReportRow } from "./report-row";
import { loadYearEnd } from "./year-end/data";

export const metadata: Metadata = {
  title: "Reports & Exports · Example ERP",
};

const TITLE = "Reports & Exports";
const SUB = "Download, file and track your monthly remittances and year-end reports for SSS, PhilHealth, Pag-IBIG and BIR.";
const ID_NO = { sss: "sss_no", philhealth: "philhealth_no", pagibig: "pagibig_no" } as const;
const isApproved = (status: string) => status === "approved" || status === "locked";
// Least done first: the status line names the cutoff that is behind.
const ORDER = ["open", "in_review", "approved", "locked"];
const pill = (on: boolean) => `inline-flex h-8 items-center rounded px-3 text-sm font-medium whitespace-nowrap transition-colors ${on ? "text-on-navy" : "text-ink hover:bg-copy-2"}`;
const column = "mx-auto w-full max-w-[68rem] min-w-0";
// From 1024px the rows stretch to fill the window, less the main area's padding and a little room.
const fill = `${column} flex flex-col lg:min-h-[calc(100dvh-5rem)]`;

// One cutoff's Export choices under the cutoffs path, for a month with two cutoffs.
const under = (id: string, steps: MenuStep[]): MenuStep[] =>
  steps.map((s) => ({ ...s, file: s.file && `${id}/export/${s.file}`, next: s.next && { ...s.next, choices: under(id, s.next.choices) } }));

export default function ReportsPage({ searchParams }: PageProps<"/payroll/reports">) {
  return (
    <Suspense
      fallback={
        <div className={column}>
          <BackLink href="/payroll">Payroll</BackLink>
          <PageHeader title={TITLE} sub={SUB} />
          <div className="flex flex-col gap-4">
            {[0, 1, 2, 3].map((i) => (
              <div key={i} className={`${card} h-32`} />
            ))}
          </div>
        </div>
      }
    >
      <Reports searchParams={searchParams} />
    </Suspense>
  );
}

// The summary page (PAY-10, PAY-21; direction A · Stacked rows, Super Admin
// 2026-12-12): Export and Set due dates in the title row, Monthly remittances |
// Year-end reports with the month picker, then one row per report. Each
// row opens its tab of Government remittances or Year-end reports, which holds
// the full figures, files and Record.
async function Reports({ searchParams }: Pick<PageProps<"/payroll/reports">, "searchParams">) {
  // Sign-in first: it makes the page request-time, so the clock read below is allowed.
  const me = await getCurrentAdmin();
  const query = await searchParams;
  if (!me.can("payroll", "view")) {
    return (
      <div className={column}>
        <BackLink href="/payroll">Payroll</BackLink>
        <PageHeader title={TITLE} />
        <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>
      </div>
    );
  }
  const canExport = me.can("payroll", "export");
  const today = todayInManila();
  const supabase = await createClient();
  const { data } = await supabase
    .from("cutoffs")
    .select("id, period_start, period_end, status, pay_month, half")
    .is("archived_at", null)
    .order("period_start", { ascending: false });
  const cutoffs = data ?? [];
  if (!cutoffs.length) {
    return (
      <div className={column}>
        <BackLink href="/payroll">Payroll</BackLink>
        <PageHeader title={TITLE} sub={SUB} />
        <EmptyState title="No cutoffs yet">Reports start once a cutoff is approved.</EmptyState>
      </div>
    );
  }

  // Opens on the latest month with an approved cutoff, where the work is; later months can't be picked.
  const latest = (cutoffs.find((c) => isApproved(c.status)) ?? cutoffs[0]!).pay_month.slice(0, 7);
  const asked = pickMonth(query.month, `${latest}-01`).month;
  const picked = asked > latest ? latest : asked;
  // A cutoff counts in its marked month (PAY-3).
  const month = `${picked}-01`;
  const year = Number(picked.slice(0, 4));
  const m = Number(picked.slice(5, 7));
  const yearEnd = query.view === "year";
  const keep = yearEnd ? "&view=year" : "";
  const find = (pay: string, half: string) => cutoffs.find((c) => c.pay_month === pay && c.half === half);
  const inMonth = cutoffs.filter((c) => c.pay_month === month).reverse();
  const label = (c: (typeof cutoffs)[number]) => `${formatDayRange(c.period_start, c.period_end)} cutoff`;
  const behind = inMonth.reduce<(typeof cutoffs)[number] | undefined>((a, c) => (!a || ORDER.indexOf(c.status) < ORDER.indexOf(a.status) ? c : a), undefined);
  const same = inMonth.length === 2 && inMonth[0]!.status === inMonth[1]!.status;

  const [{ due }, cards] = await Promise.all([
    loadRecordedRemittances(year, m),
    yearEnd ? loadYearEnd(year, today, canExport).then((y) => Object.values(y.cards)) : monthlyCards(year, m, today, canExport, find),
  ]);

  return (
    <div className={fill}>
      <BackLink href="/payroll">Payroll</BackLink>
      <PageHeader
        title={TITLE}
        sub={`${SUB}${canExport ? "" : " Downloads need the Payroll Export permission."}`}
        actions={
          <>
            {canExport && inMonth.length ? (
              // The cutoff page's Export choices (lib/exports.ts), first picking the cutoff when the month has two; a draft's files are marked DRAFT.
              <Menu label="Export" icon={<Download width={16} height={16} aria-hidden="true" />}>
                {inMonth.length === 1 ? (
                  <ExportSteps base={`/payroll/cutoffs/${inMonth[0]!.id}/export`} draft={!isApproved(inMonth[0]!.status)} />
                ) : (
                  <ExportSteps
                    base="/payroll/cutoffs"
                    menu={inMonth.map((c) => ({ label: label(c), pdf: true, next: { title: label(c), choices: under(c.id, EXPORT_MENU) } }))}
                    draft={inMonth.some((c) => !isApproved(c.status))}
                  />
                )}
              </Menu>
            ) : null}
            {me.isSuperAdmin ? <DueDateRules month={month} rules={Object.fromEntries(Object.entries(due).map(([k, d]) => [k, d.rule]))} /> : null}
          </>
        }
      />

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Reports" className="relative isolate inline-flex rounded-md border border-line bg-surface p-0.5">
          <Link href={`/payroll/reports?month=${picked}`} aria-current={yearEnd ? undefined : "page"} className={pill(!yearEnd)}>
            Monthly remittances
          </Link>
          <Link href={`/payroll/reports?month=${picked}&view=year`} aria-current={yearEnd ? "page" : undefined} className={pill(yearEnd)}>
            Year-end reports
          </Link>
          <SlidingHighlight name="reports-view" className="rounded bg-navy-800" />
        </nav>
        <div className="flex flex-wrap items-center gap-3">
          {behind ? (
            <Status tone={CUTOFF_STATUS_TONE[behind.status]} icon={behind.status === "locked" ? Lock : undefined} className="text-sm!">
              {same ? "Both cutoffs" : label(behind)} {CUTOFF_STATUS_LABEL[behind.status].toLowerCase()}
            </Status>
          ) : null}
          <MonthPicker
            path="/payroll/reports"
            current={picked}
            latest={latest}
            firstYear={Number(cutoffs.at(-1)!.pay_month.slice(0, 4))}
            keep={keep}
            note={`${inMonth.length ? `${inMonth.map((c) => formatDayRange(c.period_start, c.period_end)).join(" and ")} ${inMonth.length === 1 ? "cutoff" : "cutoffs"}. ` : ""}Months open once a cutoff in them is approved.`}
          />
        </div>
      </div>

      <section aria-label={yearEnd ? "Year-end reports" : "Monthly remittances"} className="flex flex-1 flex-col gap-4">
        {cards.map((c) => (
          <ReportRow key={c.title} row={{ ...c, figures: c.figures.map((f) => ({ label: f.label, value: f.amount && formatPeso(f.amount) })) }} />
        ))}
      </section>
    </div>
  );
}

type Find = (pay: string, half: string) => { id: string; status: string } | undefined;

// SSS, PhilHealth, Pag-IBIG and the BIR 1601-C for one month.
async function monthlyCards(year: number, m: number, today: string, canExport: boolean, find: Find) {
  const month = `${year}-${String(m).padStart(2, "0")}-01`;
  const [{ rows }, withholding, { recorded, due }, downloads, secondCutoff] = await Promise.all([
    loadRemittances(year, m),
    loadWithholdingReturn(year, m),
    loadRecordedRemittances(year, m),
    loadDownloads(month),
    loadCutoffFact(find(month, "month_end")),
  ]);
  const dueOn = (key: keyof typeof due) => dueDate(month, due[key]!.rule, due[key]!.moved);
  return [
    ...AGENCIES.map(({ key }) =>
      remittanceCard({
        agency: key,
        month,
        today,
        due: dueOn(key),
        secondCutoff,
        employees: rows.length,
        employeeShare: sum(rows.map((r) => r.sent[key].employee)),
        employerShare: sum(rows.flatMap((r) => [r.sent[key].employer, r.sent[key].ec])),
        missingIds: rows.filter((r) => !r.employee[ID_NO[key]]).length,
        downloads: downloads[key] ?? [],
        recorded: recorded[key] ?? null,
        canExport,
      }),
    ),
    filingCard({
      month,
      today,
      due: dueOn("bir"),
      secondCutoff,
      employees: withholding.employees,
      withheld: withholding.withheld,
      downloads: downloads.bir_1601c ?? [],
      recorded: recorded.bir ?? null,
      canExport,
    }),
  ];
}
