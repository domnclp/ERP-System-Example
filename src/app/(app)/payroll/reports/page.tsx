import { Suspense } from "react";
import type { Metadata } from "next";
import Link from "next/link";
import { CheckCircle, Coins, Download, Lock, NavArrowLeft, NavArrowRight, WarningCircle } from "iconoir-react";
import { BackLink } from "@/components/back-link";
import { Menu } from "@/components/menu";
import { EmptyState, PageHeader } from "@/components/page-header";
import { Status } from "@/components/status";
import { btnSecondary, card, nameLink } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { AGENCIES } from "@/lib/contributions";
import { MONTHS, formatDayMonth, formatPeriod, todayInManila } from "@/lib/dates";
import { THIRTEENTH_MENU } from "@/lib/exports";
import { CUTOFF_STATUS_LABEL, CUTOFF_STATUS_TONE } from "@/lib/labels";
import { formatPeso, sum } from "@/lib/money";
import { createClient } from "@/lib/supabase/server";
import { ExportSteps } from "../export-steps";
import { loadRecordedRemittances, loadRemittances } from "./report-data";
import { loadCutoffPayroll, loadSavedPayslips } from "../payslips";
import { YearSwitcher, reportYear } from "./year-switcher";

export const metadata: Metadata = {
  title: "Reports & Exports · Acme Enterprises",
};

// A cutoff that isn't approved or locked yet: its files are marked DRAFT (PAY-10).
const DRAFT: string[] = ["open", "in_review"];
// The Cutoffs table shows this many rows a page, newest first.
const CUTOFFS_PER_PAGE = 5;
const TITLE = "Reports & Exports";
const link = `inline-flex items-center gap-1 text-sm ${nameLink}`;
const th = "h-9 px-3 text-xs font-medium whitespace-nowrap text-slate first:pl-5 last:pr-5";
const td = "px-3 py-2 first:pl-5 last:pr-5";
// Month tabs: slate text, the chosen month in ink with a navy underline.
const tab = (on: boolean) =>
  `-mb-px inline-flex h-9 items-center justify-center border-b-2 text-xs font-medium ${on ? "border-navy-800 text-ink" : "border-transparent text-slate hover:border-copy-edge hover:text-ink"}`;

export default function ReportsPage({ searchParams }: PageProps<"/payroll/reports">) {
  return (
    <>
      <BackLink href="/payroll">Payroll</BackLink>
      <Suspense
        fallback={
          <>
            <PageHeader title={TITLE} />
            <div className={`${card} h-64`} />
          </>
        }
      >
        <Reports searchParams={searchParams} />
      </Suspense>
    </>
  );
}

// Payroll's reports and every download on one page (PAY-10; Super Admin,
// 2026-11-20): the year's cutoffs as a full-width table with their files, then
// remittances beside a column of 13th-month pay and the Certificate of Compensation.
async function Reports({ searchParams }: Pick<PageProps<"/payroll/reports">, "searchParams">) {
  // Sign-in first: it makes the page request-time, so the clock read in reportYear is allowed.
  const me = await getCurrentAdmin();
  const query = await searchParams;
  const year = reportYear(query);
  if (!me.can("payroll", "view")) {
    return (
      <>
        <PageHeader title={TITLE} />
        <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>
      </>
    );
  }
  const canExport = me.can("payroll", "export");
  const today = todayInManila();
  const asked = Number(query.month);
  const month = Number.isInteger(asked) && asked >= 1 && asked <= 12 ? asked : year === Number(today.slice(0, 4)) ? Number(today.slice(5, 7)) : 12;

  // A cutoff belongs to the year of its marked month, as in the reports (PAY-3).
  const supabase = await createClient();
  const { data } = await supabase
    .from("cutoffs")
    .select("id, period_start, period_end, status, pay_month, half")
    .is("archived_at", null)
    .gte("pay_month", `${year}-01-01`)
    .lte("pay_month", `${year}-12-31`)
    .order("period_start", { ascending: false });
  const cutoffs = data ?? [];
  const approved = cutoffs.filter((c) => !DRAFT.includes(c.status));
  const drafts = cutoffs.length - approved.length;
  const paidMonths = new Set(approved.map((c) => c.pay_month.slice(0, 7))).size;
  // The 13th-month files stay DRAFT until every cutoff of the year, December's month-end one included, is approved.
  const yearDraft = drafts > 0 || !approved.some((c) => c.half === "month_end" && c.pay_month.slice(5, 7) === "12");
  const pages = Math.max(1, Math.ceil(cutoffs.length / CUTOFFS_PER_PAGE));
  const askedPage = Number(query.page);
  const page = Number.isInteger(askedPage) && askedPage >= 1 && askedPage <= pages ? askedPage : 1;
  const first = (page - 1) * CUTOFFS_PER_PAGE;
  const pageCutoffs = cutoffs.slice(first, first + CUTOFFS_PER_PAGE);

  // Each cutoff's head count and net pay: approved ones from their saved
  // payslips, the rest worked out as they stand. Only with Payroll Export,
  // which the table needs.
  const figures = new Map<string, { employees: number; net: string } | null>();
  if (canExport && cutoffs.length) {
    const [saved, live] = await Promise.all([
      approved.length ? loadSavedPayslips(`${year}-01-01`, `${year}-12-31`) : [],
      Promise.all(cutoffs.filter((c) => DRAFT.includes(c.status)).map(async (c) => [c.id, await loadCutoffPayroll(c)] as const)),
    ]);
    for (const c of approved) {
      const mine = saved.filter((r) => r.cutoffId === c.id);
      figures.set(c.id, { employees: mine.length, net: formatPeso(sum(mine.map((r) => r.payslip.net))) });
    }
    for (const [id, p] of live) figures.set(id, p ? { employees: p.summary.payslipCount, net: formatPeso(p.summary.net) } : null);
  }

  const q = `year=${year}&month=${month}`;
  const monthName = `${MONTHS[month - 1]} ${year}`;
  // Remittances count approved cutoffs marked for the month (as loadRemittances does).
  const remitReady = approved.some((c) => c.pay_month.slice(0, 7) === `${year}-${String(month).padStart(2, "0")}`);
  const [remittances, { recorded }] = await Promise.all([remitReady ? loadRemittances(year, month) : null, loadRecordedRemittances(year, month)]);
  // What the month sends to the agencies not yet remitted, employer's share and EC included (PAY-21);
  // once all three are remitted, everything it sent.
  const allRemitted = AGENCIES.every(({ key }) => recorded[key]);
  const toRemit = remittances ? sum(remittances.rows.flatMap((r) => AGENCIES.filter(({ key }) => allRemitted || !recorded[key]).map(({ key }) => r.sent[key].total))) : null;
  const view = (href: string, label = "View report") => (
    <Link href={href} className={link}>
      {label}
      <NavArrowRight width={14} height={14} aria-hidden="true" />
    </Link>
  );
  // PDF and CSV as quiet links, the download icon on the first.
  const files = (href: (ext: string) => string, name: string) => (
    <span className="flex items-center gap-3">
      {(["pdf", "csv"] as const).map((ext, i) => (
        <a key={ext} href={href(ext)} download aria-label={`${name} ${ext.toUpperCase()}`} className={link}>
          {i === 0 ? <Download width={14} height={14} aria-hidden="true" /> : null}
          {ext.toUpperCase()}
        </a>
      ))}
    </span>
  );
  const bar = (part: number, whole: number) => (
    <div className="mt-3 h-1 overflow-hidden rounded-full bg-copy-2" aria-hidden="true">
      <div className="h-full rounded-full bg-navy-900" style={{ width: `${(part / whole) * 100}%` }} />
    </div>
  );

  return (
    <div className="@container min-w-0">
      <PageHeader
        title={TITLE}
        sub={`Every report and every PDF and CSV, one year at a time. Reports use approved and locked payrolls only, so they match what was paid.${canExport ? "" : " Downloads need the Payroll Export permission."}`}
        actions={<YearSwitcher path="/payroll/reports" year={year} keep={`&month=${month}`} />}
      />

      {canExport ? (
        <section aria-labelledby="cutoffs" className="mb-10">
          <SectionHead
            id="cutoffs"
            title="Cutoffs"
            sub={`Payslips, the register and the payout list for each cutoff in ${year}.`}
            aside={
              drafts ? (
                <span className="flex items-center gap-1.5 text-notice-ink">
                  <WarningCircle width={16} height={16} aria-hidden="true" />
                  {drafts} {drafts === 1 ? "cutoff isn't approved yet, so its files are" : "cutoffs aren't approved yet, so their files are"} marked DRAFT.
                </span>
              ) : cutoffs.length ? (
                <span className="tabular-nums">
                  {cutoffs.length} {cutoffs.length === 1 ? "cutoff" : "cutoffs"}, all approved
                </span>
              ) : null
            }
          />
          <div className={`${card} @container`}>
            {cutoffs.length ? (
              // No scroll box, so the Download menu opens over the page; narrow
              // widths drop the figures and Payout list (it's in the menu too) to fit.
              <table className="w-full text-sm">
                <thead className="border-b border-hairline">
                  <tr>
                    <th className={`${th} text-left`}>Cutoff</th>
                    <th className={`${th} hidden text-left @min-[32rem]:table-cell`}>Status</th>
                    <th className={`${th} hidden text-right @min-[44rem]:table-cell`}>Employees</th>
                    <th className={`${th} hidden text-right @min-[44rem]:table-cell`}>Net pay</th>
                    <th className={th}>
                      <span className="sr-only">Downloads</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pageCutoffs.map((c) => {
                    const draft = DRAFT.includes(c.status);
                    const f = figures.get(c.id);
                    return (
                      <tr key={c.id} className="border-b border-rule last:border-0">
                        <td className={`${td} font-medium text-ink`}>
                          <span className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span className="whitespace-nowrap">{formatPeriod(c.period_start, c.period_end)}</span>
                            {draft ? <Status tone="amber" className="@min-[32rem]:hidden">Draft</Status> : null}
                          </span>
                        </td>
                        <td className={`${td} hidden @min-[32rem]:table-cell`}>
                          <Status tone={draft ? "amber" : CUTOFF_STATUS_TONE[c.status]} icon={c.status === "locked" ? Lock : undefined}>
                            {CUTOFF_STATUS_LABEL[c.status]}
                            {draft ? <span className="text-slate">· Draft</span> : null}
                          </Status>
                        </td>
                        <td className={`${td} hidden text-right text-ink tabular-nums @min-[44rem]:table-cell`}>{f ? f.employees : "–"}</td>
                        <td className={`${td} hidden text-right whitespace-nowrap text-ink tabular-nums @min-[44rem]:table-cell`}>{f ? f.net : "–"}</td>
                        <td className={td}>
                          <div className="flex items-center justify-end gap-3">
                            <a href={`/payroll/cutoffs/${c.id}/export/payout.csv`} download className={`${link} hidden @min-[36rem]:inline-flex`}>
                              Payout list
                            </a>
                            {/* The same choices as the cutoff page's Export menu (lib/exports.ts). */}
                            <Menu label="Download" icon={<Download width={16} height={16} aria-hidden="true" />}>
                              <ExportSteps base={`/payroll/cutoffs/${c.id}/export`} draft={draft} />
                            </Menu>
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <p className="px-5 py-4 text-sm text-ink">No cutoffs in {year}.</p>
            )}
            {pages > 1 ? (
              <nav aria-label="Cutoff pages" className="flex items-center justify-between gap-2 border-t border-hairline px-5 py-2">
                <p className="text-sm text-slate tabular-nums">
                  {pageCutoffs.length > 1 ? `${first + 1}–${first + pageCutoffs.length}` : first + 1} of {cutoffs.length} cutoffs
                </p>
                <div className="flex items-center gap-1">
                  {[
                    { to: page - 1, label: "Newer", icon: <NavArrowLeft width={16} height={16} aria-hidden="true" /> },
                    { to: page + 1, label: "Older", icon: <NavArrowRight width={16} height={16} aria-hidden="true" /> },
                  ].map(({ to, label, icon }) =>
                    to >= 1 && to <= pages ? (
                      <Link key={label} href={`/payroll/reports?${q}&page=${to}`} scroll={false} className={`${btnSecondary} ${label === "Older" ? "flex-row-reverse" : ""}`}>
                        {icon}
                        {label}
                      </Link>
                    ) : (
                      <span key={label} aria-disabled="true" className={`${btnSecondary} pointer-events-none opacity-40 ${label === "Older" ? "flex-row-reverse" : ""}`}>
                        {icon}
                        {label}
                      </span>
                    ),
                  )}
                </div>
              </nav>
            ) : null}
          </div>
        </section>
      ) : null}

      <section aria-labelledby="statutory">
        <SectionHead id="statutory" title="Remittances and year-end reports" sub="What each month sends to the agencies, and the documents due at year end." />
        <div className="grid gap-4 @min-[56rem]:grid-cols-[3fr_2fr]">
          <Panel
            title="Government remittances"
            sub="SSS, PhilHealth and Pag-IBIG contributions for the chosen month."
            action={
              <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
                {!toRemit ? null : allRemitted ? (
                  <Status tone="green" icon={CheckCircle} className="tabular-nums">
                    Remitted, with the employer&apos;s share: {formatPeso(toRemit)}
                  </Status>
                ) : (
                  <Status tone="navy" icon={Coins} className="tabular-nums">
                    Due to remit, with the employer&apos;s share: {formatPeso(toRemit)}
                  </Status>
                )}
                {view(`/payroll/reports/remittances?${q}`)}
              </span>
            }
          >
            <nav aria-label="Month" className="grid grid-cols-6 border-b border-hairline px-5 @min-[36rem]:grid-cols-12">
              {MONTHS.map((m, i) => (
                <Link key={m} href={`/payroll/reports?year=${year}&month=${i + 1}${page > 1 ? `&page=${page}` : ""}`} scroll={false} aria-current={i + 1 === month ? "page" : undefined} className={tab(i + 1 === month)}>
                  {m === "September" ? "Sept" : m.slice(0, 3)}
                </Link>
              ))}
            </nav>
            <ul className="flex flex-1 flex-col">
              {AGENCIES.map(({ key, label }) => (
                <li key={key} className="flex min-h-12 flex-1 flex-wrap items-center justify-between gap-x-4 gap-y-1 border-b border-rule px-5 py-2 last:border-0">
                  <span className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-sm font-medium text-ink">
                    {label} <span className="font-normal text-slate">· {monthName}</span>
                    {recorded[key] ? (
                      <>
                        <span className="font-normal text-slate">·</span>
                        <Status tone="green" icon={CheckCircle}>
                          Remitted {formatDayMonth(recorded[key].paidOn)}
                        </Status>
                      </>
                    ) : null}
                  </span>
                  {!canExport ? null : remitReady ? (
                    files((ext) => `/payroll/reports/export/${key}.${ext}?${q}`, `${label}, ${monthName},`)
                  ) : (
                    <span className="text-xs text-slate">Not approved yet</span>
                  )}
                </li>
              ))}
            </ul>
          </Panel>

          <div className="grid gap-4 @min-[56rem]:grid-rows-2">
            <Panel
              title="13th-month pay"
              sub="Basic pay earned in the year, divided by 12 (PD 851)."
              footer={
                <>
                  {view(`/payroll/reports/thirteenth-month?year=${year}`)}
                  {canExport && paidMonths ? (
                    <Menu label="Download" icon={<Download width={16} height={16} aria-hidden="true" />}>
                      <ExportSteps base="/payroll/reports/thirteenth-month/export" query={`?year=${year}`} menu={THIRTEENTH_MENU} draft={yearDraft} />
                    </Menu>
                  ) : null}
                </>
              }
            >
              <Count part={paidMonths} whole={12} noun="months" note={`approved so far. Due by December 24, ${year}.`} />
              {bar(paidMonths, 12)}
            </Panel>
            <Panel
              title="Certificate of Compensation (BIR 2316)"
              sub={`Each employee's compensation and contributions for ${year}.`}
              footer={
                <>
                  {view(`/payroll/reports/certificates?year=${year}`)}
                  {canExport ? files((ext) => `/payroll/reports/export/bir-2316.${ext}?year=${year}`, `Certificate of Compensation (BIR 2316), ${year},`) : null}
                </>
              }
            >
              <Count part={approved.length} whole={24} noun="cutoffs" note="approved so far, counted in the figures." />
              {bar(Math.min(approved.length, 24), 24)}
            </Panel>
          </div>
        </div>
      </section>
    </div>
  );
}

// A section's Playfair heading and slate line, with a short note on the right.
function SectionHead({ id, title, sub, aside }: { id: string; title: string; sub: string; aside?: React.ReactNode }) {
  return (
    <div className="mb-3 flex flex-wrap items-end justify-between gap-x-6 gap-y-1">
      <div>
        <h2 id={id} className="font-display text-2xl font-bold tracking-tight text-heading">
          {title}
        </h2>
        <p className="mt-0.5 text-sm text-slate">{sub}</p>
      </div>
      {aside ? <p className="text-sm text-slate">{aside}</p> : null}
    </div>
  );
}

// A report panel: its name and slate line (with a link on the right), the body,
// then a footer row of links under a hairline.
function Panel({ title, sub, action, footer, children }: { title: string; sub: string; action?: React.ReactNode; footer?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section aria-label={title} className={`${card} flex h-full flex-col`}>
      <div className="flex flex-wrap items-start justify-between gap-x-3 gap-y-1 px-5 pt-4 pb-3">
        <div>
          <h3 className="text-base font-semibold text-ink">{title}</h3>
          <p className="mt-0.5 text-xs text-slate">{sub}</p>
        </div>
        {action}
      </div>
      {footer ? (
        <>
          <div className="px-5 pb-4">{children}</div>
          <div className="mt-auto flex min-h-12 flex-wrap items-center justify-between gap-x-4 gap-y-2 border-t border-hairline px-5 py-2">{footer}</div>
        </>
      ) : (
        children
      )}
    </section>
  );
}

function Count({ part, whole, noun, note }: { part: number; whole: number; noun: string; note: string }) {
  return (
    <p className="flex flex-wrap items-baseline gap-x-2">
      <span className="text-2xl font-bold tracking-tight text-ink tabular-nums">{part}</span>
      <span className="text-sm font-medium text-slate">
        of {whole} {noun}
      </span>
      <span className="text-xs text-slate">{note}</span>
    </p>
  );
}
