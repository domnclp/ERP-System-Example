import { Suspense } from "react";
import type { Metadata } from "next";
import Decimal from "decimal.js";
import Link from "next/link";
import { Add, ChevronRight, Lock, Upload } from "@material-symbols-svg/react/w300";
import { BackLink } from "@/components/back-link";
import { EmptyState, PageHeader } from "@/components/page-header";
import { card, nameLink } from "@/components/ui";
import { getCurrentAdmin } from "@/lib/auth";
import { AGENCIES, tableOn } from "@/lib/contributions";
import { formatDate, todayInManila } from "@/lib/dates";
import { dayRates, PAY_GUIDE, percentOf } from "@/lib/holiday-pay";
import { formatPeso, peso } from "@/lib/money";
import { bracketText, firstUse, shareText, taxRowText } from "@/lib/table-rows";
import { withholdingOn, type WithholdingTable } from "@/lib/withholding";
import { MinimumWageForm } from "../contribution-controls";
import { loadMinimumWages } from "../data";
import { ComputeRail } from "./try-month";
import { loadApprovedCutoffs, loadContributionTables, loadPayrollSettings, loadWithholdingTables } from "../payslips";

export const metadata: Metadata = {
  title: "Deductions · Example ERP",
};

export default function DeductionsPage() {
  return (
    // Full width, like Holidays: the tables in a grid that sizes to the space, and a rail beside them.
    <div>
      <BackLink href="/payroll">Payroll</BackLink>
      <PageHeader
        title="Deductions"
        sub="Payslips use these tables. The first cutoff deducts Pag-IBIG and half of SSS. The second deducts PhilHealth and the rest of SSS. Tax comes off both."
      />
      <Suspense fallback={<div className={`${card} h-72`} />}>
        <Deductions />
      </Suspense>
    </div>
  );
}

const cell = "h-9 px-3 text-left font-normal whitespace-nowrap first:pl-0 border-l border-line/60 first:border-l-0";

// One table as a row, left to right (Super Admin, 2026-11-10): its name and one slate line,
// then its table, then its versions and actions. Stacked below 56rem of the area's own width.
// `wide` lets the content take the side column too, for a table with many columns.
// The tables lead (a 20px name, more air); a `setting` row (the minimum wage)
// sits back with a 14px name and tighter spacing.
function Block({
  title,
  sub,
  side,
  wide,
  setting,
  children,
}: {
  title: string;
  sub?: string;
  side?: React.ReactNode;
  wide?: boolean;
  setting?: boolean;
  children: React.ReactNode;
}) {
  const id = `deductions-${title.toLowerCase().replace(/[^a-z0-9]+/g, "-")}`;
  return (
    <section
      aria-labelledby={id}
      className={`grid min-w-0 items-start gap-x-8 gap-y-3 border-t border-line @min-[56rem]:grid-cols-[10rem_minmax(0,1fr)_14rem] @min-[72rem]:grid-cols-[13rem_minmax(0,1fr)_17rem] ${setting ? "py-4" : "pt-6 pb-7"}`}
    >
      <div>
        <h2 id={id} className={setting ? "text-sm font-semibold text-ink" : "text-xl font-bold tracking-tight text-ink"}>{title}</h2>
        {sub ? <p className={`mt-1 text-slate ${setting ? "text-xs" : "text-sm"}`}>{sub}</p> : null}
      </div>
      <div className={`min-w-0 ${wide ? "@min-[56rem]:col-span-2" : ""}`}>{children}</div>
      {side ? <div className="min-w-0">{side}</div> : null}
    </section>
  );
}

// Where each rate comes from, in plain words (PAY-11, PAY-13, PAY-17), so
// anyone can check it against the source.
function RateSources() {
  const item = "border-t border-hairline py-2";
  return (
    <details className="group mt-5 max-w-5xl text-sm">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-slate hover:text-ink [&::-webkit-details-marker]:hidden">
        <ChevronRight width={14} height={14} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-90" />
        Where these come from
      </summary>
      <ul className="mt-1 grid gap-x-8 text-slate @min-[56rem]:grid-cols-2">
        <li className={item}>
          <span className="text-ink">Rest days and holidays.</span> A rest day or special non-working day worked pays 30% more, or 50% on a rest day. A regular holiday pays double, 260% on a rest day, and is paid even unworked. Labor Code Art. 93 and 94, and DOLE&apos;s yearly holiday pay advisory.
        </li>
        <li className={item}>
          <span className="text-ink">Overtime.</span> Past 8 hours, 25% more on an ordinary day, or 30% on top of the day&apos;s own rate on a rest day or holiday. Labor Code Art. 87.
        </li>
        <li className={item}>
          <span className="text-ink">Night differential.</span> At least 10% more for each hour from 10 PM to 6 AM, worked out on that hour&apos;s own rate. Labor Code Art. 86.
        </li>
        <li className={item}>
          <span className="text-ink">Late and undertime.</span> No work, no pay, and overtime can&apos;t make up for them (Art. 88). On a premium day an hour takes back that day&apos;s rate, less anything paid even unworked, so a regular holiday&apos;s holiday pay stays. That last part follows from DOLE&apos;s holiday pay rules; DOLE hasn&apos;t written it as a rule of its own.
        </li>
        <li className={item}>
          All of these are explained in DOLE&apos;s Handbook on Workers&apos; Statutory Monetary Benefits.
        </li>
      </ul>
    </details>
  );
}

// Where each table's figures come from (PAY-4, PAY-14), in plain words, so anyone can check them against the law.
const TABLE_SOURCES = {
  sss: "Effective January 2025, the monthly contribution is 15% of the applicable Monthly Salary Credit (MSC), with 5% paid by the employee and 10% by the employer. The MSC ranges from ₱5,000 to ₱35,000, following the official SSS contribution brackets. Contributions on MSC above ₱20,000 include the Mandatory Provident Fund (MPF). Employers also pay Employees’ Compensation (EC): ₱10 for MSC up to ₱14,500 or ₱30 for MSC of ₱15,000 and above. Legal basis: RA 11199 (Social Security Act of 2018) and SSS Circular No. 2024-006.",
  philhealth:
    "Effective January 2024, the monthly premium is 5% of the employee's monthly basic salary, shared equally between employee and employer at 2.5% each. The contribution basis has a ₱10,000 minimum and ₱100,000 maximum, resulting in a total monthly premium of ₱500 to ₱5,000. Monthly basic salary excludes allowances, overtime, bonuses, and other supplementary compensation. The 5% rate remains applicable in 2026. Legal basis: RA 11223 (Universal Health Care Act), PhilHealth Circular Nos. 2018-0001 and 2020-0005.",
  pagibig:
    "Effective February 2024, employees and employers each contribute 2% of the applicable monthly fund salary, capped at ₱10,000. Mandatory contributions are therefore limited to ₱200 per month for each party. Employees earning ₱1,500 or less contribute only 1%, while the employer continues to contribute 2%. Legal basis: RA 9679 (Home Development Mutual Fund Law of 2009) and Pag-IBIG Fund Circular No. 460.",
  tax: "Effective January 2023, compensation income is subject to the revised TRAIN Law tax brackets, with annual taxable income of ₱250,000 or less exempt from income tax. Payroll withholding follows the applicable BIR withholding tax table, while annual tax liability is determined through year-end annualization. Minimum wage earners are exempt on statutory minimum wages, holiday pay, overtime pay, night shift differential, and hazard pay; other taxable compensation remains subject to income tax. Legal basis: RA 10963 (TRAIN Law), RA 9504, BIR Revenue Regulations Nos. 8-2018 and 11-2018 (Annex E).",
};

function TableSource({ text }: { text: string }) {
  return (
    <details className="group mt-4 max-w-2xl text-sm">
      <summary className="flex w-fit cursor-pointer list-none items-center gap-1.5 text-xs font-medium text-slate hover:text-ink [&::-webkit-details-marker]:hidden">
        <ChevronRight width={14} height={14} aria-hidden="true" className="shrink-0 transition-transform group-open:rotate-90" />
        Where these come from
      </summary>
      <p className="mt-1 border-t border-hairline py-2 text-slate">{text}</p>
    </details>
  );
}

// A BIR tax table's rows: the pay band and the tax on it (PAY-14, PAY-23).
function TaxRows({ table, name, pay }: { table: WithholdingTable; name: string; pay: string }) {
  return (
    <details className="group" open={table.rows.length <= 5}>
      <summary className="cursor-pointer text-sm font-medium text-link hover:underline group-open:mb-2">
        <span className="group-open:hidden">Show the {table.rows.length} brackets</span>
        <span className="hidden group-open:inline">Brackets</span>
      </summary>
    <div className="overflow-x-auto">
      <table className="w-full max-w-2xl text-sm tabular-nums">
        <caption className="sr-only">{name} from {formatDate(table.effectiveDate)}</caption>
        <thead className="text-xs text-slate">
          <tr className="border-b border-line">
            <th scope="col" className={cell}>{pay}</th>
            <th scope="col" className={`${cell} text-right`}>Tax</th>
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => {
            const { band, tax } = taxRowText(table.rows, i);
            return (
              <tr key={String(r.from)} className="border-b border-line/60 last:border-0">
                <th scope="row" className={`${cell} text-ink`}>{band}</th>
                <td className={`${cell} text-right text-ink`}>{tax}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </details>
  );
}

// Every version of one table, newest first: its start date, whether it's in
// force, and Edit while no approved cutoff has used it (the guard trigger
// enforces the lock). Payroll Edit also gets Add version.
function Versions({
  table,
  versions,
  inForce,
  usedBy,
  canEdit,
}: {
  table: string;
  versions: { id?: string; effectiveDate: string }[];
  inForce: unknown;
  usedBy: (v: { id?: string; effectiveDate: string }) => string | null;
  canEdit: boolean;
}) {
  return (
    <div className="text-xs text-slate">
      <h3 className="font-medium">Versions</h3>
      <ul className="mt-1">
        {versions.map((v) => {
          const used = usedBy(v);
          return (
            <li key={v.id ?? v.effectiveDate} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hairline py-1.5 last:border-0">
              <span className={v === inForce ? "text-ink" : undefined}>From {formatDate(v.effectiveDate)}</span>
              {v === inForce ? <span className="text-slate">in force</span> : v.effectiveDate > todayInManila() ? <span className="text-slate">upcoming</span> : null}
              {used ? (
                <span className="inline-flex items-center gap-1 text-slate">
                  <Lock width={12} height={12} aria-hidden="true" />
                  Used by the approved cutoff ending {formatDate(used)}
                </span>
              ) : canEdit && v.id ? (
                <Link href={`/payroll/deductions/${table}?version=${v.id}`} className={nameLink}>Edit</Link>
              ) : null}
            </li>
          );
        })}
      </ul>
      {canEdit ? (
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1">
          <Link href={`/payroll/deductions/${table}`} className={`inline-flex items-center gap-1 ${nameLink}`}>
            <Add width={14} height={14} aria-hidden="true" />
            Add version
          </Link>
          <Link href={`/payroll/deductions/${table}/upload`} className={`inline-flex items-center gap-1 ${nameLink}`}>
            <Upload width={14} height={14} aria-hidden="true" />
            Upload CSV
          </Link>
        </div>
      ) : null}
    </div>
  );
}

async function Deductions() {
  const me = await getCurrentAdmin();
  if (!me.can("payroll", "view")) {
    return <EmptyState title="You don't have access to Payroll">Ask the Super Admin if you need it.</EmptyState>;
  }
  const [tables, withholding, annual, settings, approved, minimums] = await Promise.all([
    loadContributionTables(),
    loadWithholdingTables(),
    loadWithholdingTables("annual"),
    loadPayrollSettings(),
    loadApprovedCutoffs(),
    loadMinimumWages(),
  ]);
  if (!settings) return null;
  const today = todayInManila();
  const tax = withholdingOn(today, withholding);
  const annualTax = withholdingOn(today, annual);
  const canEdit = me.can("payroll", "edit");
  const currentMinimum = [...minimums].reverse().find((m) => m.effectiveDate <= today);

  // One agency's block: its table in force, versions and actions.
  const agencyBlock = ({ key, label }: (typeof AGENCIES)[number]) => {
        const now = tableOn(today, key, tables);
        const versions = tables.filter((t) => t.agency === key);
        const ec = now?.rows.some((r) => !new Decimal(r.ec).isZero());
        return (
          <Block
            key={key}
            title={label}
            sub={now ? `Used since ${formatDate(now.effectiveDate)}. ${now.rows.length} pay ${now.rows.length === 1 ? "bracket" : "brackets"}.` : "No table yet."}
            side={
              <Versions
                table={key}
                versions={versions}
                inForce={now}
                usedBy={(v) => firstUse(v, approved.contributions, (d) => tableOn(d, key, tables))}
                canEdit={canEdit}
              />
            }
          >
            {now ? (
              <details className="group" open={now.rows.length <= 5}>
                <summary className="cursor-pointer text-sm font-medium text-link hover:underline group-open:mb-2">
                  <span className="group-open:hidden">Show the {now.rows.length} brackets</span>
                  <span className="hidden group-open:inline">Brackets</span>
                </summary>
                <div className="overflow-x-auto">
                  <table className="w-full max-w-2xl text-sm tabular-nums">
                    <caption className="sr-only">{label} contribution table from {formatDate(now.effectiveDate)}</caption>
                    <thead className="text-xs text-slate">
                      <tr className="border-b border-line">
                        <th scope="col" className={cell}>Monthly pay</th>
                        <th scope="col" className={`${cell} text-right`}>Employee</th>
                        <th scope="col" className={`${cell} text-right`}>Employer</th>
                        {ec ? <th scope="col" className={`${cell} text-right`}>EC</th> : null}
                      </tr>
                    </thead>
                    <tbody>
                      {now.rows.map((r) => (
                        <tr key={String(r.from)} className="border-b border-line/60 last:border-0">
                          <th scope="row" className={`${cell} text-ink`}>{bracketText(r)}</th>
                          <td className={`${cell} text-right text-ink`}>{shareText(r.employee)}</td>
                          <td className={`${cell} text-right text-slate`}>{shareText(r.employer)}</td>
                          {ec ? <td className={`${cell} text-right text-slate`}>{formatPeso(r.ec)}</td> : null}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </details>
            ) : (
              <p className="text-sm text-notice-ink">Payslips deduct no {label} until you add a table.</p>
            )}
            <TableSource text={TABLE_SOURCES[key]} />
          </Block>
        );
      };

  return (
    <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
    <div className="@container min-w-0 border-b border-line">
      {AGENCIES.map(agencyBlock)}
      <Block
        title="Withholding tax"
        sub={tax ? `BIR's semi-monthly table, used since ${formatDate(tax.effectiveDate)}. Tax is on gross pay, minus late or undertime and the employee's SSS, PhilHealth and Pag-IBIG.` : "No table yet."}
        side={
          <Versions
            table="withholding"
            versions={withholding}
            inForce={tax}
            usedBy={(v) => firstUse(v, approved.withholding, (d) => withholdingOn(d, withholding))}
            canEdit={canEdit}
          />
        }
      >
        {tax ? <TaxRows table={tax} name="Withholding table" pay="Taxable pay per cutoff" /> : (
          <p className="text-sm text-notice-ink">Payslips deduct no tax until you add a table.</p>
        )}
        <TableSource text={TABLE_SOURCES.tax} />
      </Block>
      <Block
        title="Annual tax table"
        sub={annualTax ? `BIR's yearly table, used since ${formatDate(annualTax.effectiveDate)}. December's second cutoff, or a leaver's final pay, squares the year's tax with it.` : "No table yet."}
        side={
          <Versions
            table="annual_tax"
            versions={annual}
            inForce={annualTax}
            usedBy={(v) => firstUse(v, approved.withholding, (d) => withholdingOn(d, annual))}
            canEdit={canEdit}
          />
        }
      >
        {annualTax ? <TaxRows table={annualTax} name="Annual tax table" pay="Taxable pay for the year" /> : (
          <p className="text-sm text-notice-ink">The year-end adjustment needs this table. Add one.</p>
        )}
        <TableSource text={TABLE_SOURCES.tax} />
      </Block>
      <Block
        setting
        title="Minimum wage"
        sub="No regular can earn less a day. A new minimum raises anyone below it from the next cutoff, and days already paid at the old rate are topped up as a wage differential."
        side={canEdit ? <MinimumWageForm today={today} /> : undefined}
      >
        {minimums.length ? (
          <ul className="text-sm">
            {[...minimums].reverse().map((m) => (
              <li key={m.id} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-hairline py-1.5 last:border-0">
                <span className="font-medium text-ink tabular-nums">{formatPeso(peso(m.dailyRate))}</span>
                <span className="text-ink">from {formatDate(m.effectiveDate)}</span>
                {m === currentMinimum ? <span className="text-slate">in force</span> : m.effectiveDate > today ? <span className="text-slate">upcoming</span> : null}
              </li>
            ))}
          </ul>
        ) : (
          <p className="text-sm text-notice-ink">No minimum wage set, so daily rates aren&apos;t checked.</p>
        )}
      </Block>
      <Block
        title="Rates by kind of day"
        sub="What payslips pay and deduct for an hour or a day, as a percent of the daily or hourly rate. These follow DOLE."
        wide
      >
        <div className="overflow-x-auto">
          <table className="w-full max-w-3xl text-sm tabular-nums">
            <caption className="sr-only">Pay and deduction rates by kind of day</caption>
            <thead className="text-xs text-slate">
              <tr className="border-b border-line">
                <th scope="col" className={cell}>Kind of day</th>
                <th scope="col" className={`${cell} text-right`}>Work</th>
                <th scope="col" className={`${cell} text-right`}>Overtime</th>
                <th scope="col" className={`${cell} text-right`}>Late hour</th>
                <th scope="col" className={`${cell} text-right`}>Night differential</th>
              </tr>
            </thead>
            <tbody>
              {PAY_GUIDE.map((row) => {
                const r = dayRates(row.day);
                return (
                  <tr key={row.day} className="border-b border-line/60 last:border-0">
                    <th scope="row" className={`${cell} text-ink`}>{row.label}</th>
                    <td className={`${cell} text-right text-ink`}>{row.day === "special" ? "No work, no pay" : percentOf(r.work.toNumber())}</td>
                    <td className={`${cell} text-right text-ink`}>{percentOf(r.overtime.toNumber())}</td>
                    <td className={`${cell} text-right text-ink`}>{percentOf(r.late.toNumber())}</td>
                    <td className={`${cell} text-right text-slate`}>
                      +{r.overtime.times(settings.night_differential_percent).toDecimalPlaces(1).toString()}%
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
        <p className="mt-2 max-w-3xl text-xs text-slate">
          Work is what a whole day worked pays, as a share of the daily rate. A special non-working day pays 130% if worked. Overtime, late hour (what an hour late or under takes back) and night differential are shares of the hourly rate; night differential is for an overtime hour at today&apos;s {settings.night_differential_percent}%.
        </p>
        <RateSources />
      </Block>
    </div>

    <aside aria-label="Compute pay" className="lg:sticky lg:top-6">
      <ComputeRail
        today={today}
        defaultRate={currentMinimum ? String(currentMinimum.dailyRate) : "645"}
        tables={tables}
        tax={tax}
        nightPercent={String(settings.night_differential_percent)}
      />
    </aside>
    </div>
  );
}
