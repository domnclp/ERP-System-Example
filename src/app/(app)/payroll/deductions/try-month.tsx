"use client";

import { useId, useState } from "react";
import Decimal from "decimal.js";
import { SlidingHighlight } from "@/components/sliding-highlight";
import { input } from "@/components/ui";
import { AGENCIES, contributionFor, tableOn, type ContributionTable } from "@/lib/contributions";
import { dayExtras, PAY_GUIDE, percentOf, type GuideDay } from "@/lib/holiday-pay";
import { formatPeso, peso, sum, type Money } from "@/lib/money";
import { monthlySalary } from "@/lib/payslip";
import { withholdingFor, type WithholdingTable } from "@/lib/withholding";

// The Deductions rail (prototype B, 2026-11-11): one daily rate shared by two
// tabs. Monthly deduction is what a full month takes, from the tables in force
// today (PAY-4, PAY-14): SSS and Pag-IBIG on the month's pay, PhilHealth on
// the rate × 313 ÷ 12, and tax as if both cutoffs paid the same. Overtime pay is one
// day's overtime, night differential, late and undertime at DOLE's rates for
// the kind of day (PAY-11, PAY-13), priced as payslips price them. A guide
// only: nothing here is saved.
export function ComputeRail({
  today,
  defaultRate,
  tables,
  tax,
  nightPercent,
}: {
  today: string;
  defaultRate: string;
  tables: ContributionTable[];
  tax: WithholdingTable | null;
  nightPercent: string;
}) {
  const id = useId();
  const [tab, setTab] = useState<"month" | "day">("month");
  const [rate, setRate] = useState(defaultRate);
  const rateOk = /^\d+(\.\d{1,2})?$/.test(rate.trim()) && new Decimal(rate.trim()).greaterThan(0);
  const tabs = [
    { key: "month", label: "Monthly deduction" },
    { key: "day", label: "Overtime pay" },
  ] as const;

  return (
    <section aria-labelledby={`${id}-title`} className="text-sm">
      <h2 id={`${id}-title`} className="mb-3 text-base font-bold text-ink">Compute pay</h2>
      <div className="rounded-lg border border-hairline bg-card p-4">
        <div role="tablist" aria-label="Compute" className="relative isolate grid grid-cols-2 rounded-md border border-line bg-surface p-0.5">
          {tabs.map((t) => (
            <button
              key={t.key}
              type="button"
              role="tab"
              id={`${id}-tab-${t.key}`}
              aria-selected={tab === t.key}
              aria-controls={`${id}-panel`}
              onClick={() => setTab(t.key)}
              className={`h-9 rounded px-3 text-sm font-medium whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-link ${tab === t.key ? "text-white" : "text-ink hover:bg-copy-2"}`}
            >
              {t.label}
            </button>
          ))}
          <SlidingHighlight className="rounded bg-navy-800" />
        </div>
        <div role="tabpanel" id={`${id}-panel`} aria-labelledby={`${id}-tab-${tab}`} className="mt-4">
          <p className="text-xs text-slate">
            {tab === "month" ? "A full month at one daily rate, using today's tables." : "One day's overtime, night hours, late and undertime, at DOLE's rates."}
          </p>
          <div className="mt-3">
            <label htmlFor={`${id}-rate`} className="mb-1 block text-xs text-slate">Daily rate (₱)</label>
            <input id={`${id}-rate`} value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" aria-invalid={!rateOk || undefined} className={`${input} h-10 tabular-nums`} />
          </div>
          {tab === "month" ? (
            <Month id={id} rate={rateOk ? rate.trim() : null} today={today} tables={tables} tax={tax} />
          ) : (
            <Day id={id} rate={rateOk ? rate.trim() : null} nightPercent={nightPercent} />
          )}
        </div>
      </div>
    </section>
  );
}

function Field({ id, label, value, set, bad }: { id: string; label: string; value: string; set: (v: string) => void; bad: boolean }) {
  return (
    <div>
      <label htmlFor={id} className="mb-1 block text-xs text-slate">{label}</label>
      <input id={id} value={value} onChange={(e) => set(e.target.value)} inputMode="decimal" aria-invalid={bad || undefined} className={`${input} h-10 tabular-nums`} />
    </div>
  );
}

// The tab's answer, in the house headline figure: a 14px slate label over the
// amount at 30px, pay-net green since it's pay the employee receives.
function Headline({ label, value, note }: { label: string; value: Money; note?: string }) {
  return (
    <dl className="border-y border-line py-3">
      <dt className="text-sm text-slate">{label}</dt>
      <dd className="mt-0.5 text-[1.875rem] leading-tight font-semibold tracking-tight text-pay-net tabular-nums">{formatPeso(value)}</dd>
      {note ? <dd className="mt-0.5 text-xs text-slate">{note}</dd> : null}
    </dl>
  );
}

function Line({ label, sub, value, minus }: { label: string; sub?: string; value: Money; minus?: boolean }) {
  return (
    <p className="flex items-baseline justify-between gap-3 border-b border-hairline py-1.5 tabular-nums last:border-0">
      <span className="text-ink">
        {label}
        {sub ? <span className="block text-xs text-slate">{sub}</span> : null}
      </span>
      <span className="text-ink">{minus && !value.isZero() ? `−${formatPeso(value)}` : formatPeso(value)}</span>
    </p>
  );
}

function Month({ id, rate, today, tables, tax }: { id: string; rate: string | null; today: string; tables: ContributionTable[]; tax: WithholdingTable | null }) {
  const [days, setDays] = useState("26");
  const daysOk = /^\d{1,2}(\.5)?$/.test(days.trim()) && Number(days) <= 31;
  const figures = (() => {
    if (!rate || !daysOk) return null;
    const daily = peso(rate);
    const pay = peso(daily.times(days.trim()));
    const basic = monthlySalary(daily);
    const rows = AGENCIES.map(({ key, label }) => {
      const table = tableOn(today, key, tables);
      const found = table && contributionFor(table, key === "philhealth" ? basic : pay);
      return { key, label, employee: found?.employee ?? null, employer: found?.employer ?? null, ec: found?.ec ?? null };
    });
    const shares = sum(rows.map((r) => r.employee ?? peso(0)));
    const taxable = peso(Decimal.max(pay.minus(shares), 0).dividedBy(2));
    const perCutoff = tax ? withholdingFor(tax, taxable) : null;
    return { pay, basic, rows, taxable, perCutoff, net: peso(pay.minus(shares).minus((perCutoff ?? peso(0)).times(2))) };
  })();

  return (
    <>
      <div className="mt-3">
        <Field id={`${id}-days`} label="Paid days" value={days} set={setDays} bad={!daysOk} />
      </div>
      {figures ? (
        <div role="status" className="mt-4">
          <Headline label="Take-home pay" value={figures.net} />
          <p className="mt-3 flex items-baseline justify-between gap-3 tabular-nums">
            <span className="text-slate">Month&apos;s pay</span>
            <span className="font-semibold text-ink">{formatPeso(figures.pay)}</span>
          </p>
          <table className="mt-2 w-full border-y border-line text-xs tabular-nums">
            <caption className="sr-only">What the month takes, employee and employer</caption>
            <thead>
              <tr className="border-b border-line text-slate">
                <th scope="col" className="py-1.5 text-left font-medium">From pay</th>
                <th scope="col" className="py-1.5 pl-3 text-right font-medium">Employee</th>
                <th scope="col" className="py-1.5 pl-3 text-right font-medium">Employer</th>
              </tr>
            </thead>
            <tbody>
              {figures.rows.map((r) => (
                <tr key={r.key} className="border-b border-hairline">
                  <th scope="row" className="py-1.5 text-left font-normal text-ink">
                    {r.label}
                    {r.key === "philhealth" ? <span className="block text-slate">On {formatPeso(figures.basic)} basic salary</span> : null}
                    {r.key === "sss" && r.ec && !r.ec.isZero() ? <span className="block text-slate">Plus {formatPeso(r.ec)} EC from the employer</span> : null}
                  </th>
                  <td className="py-1.5 pl-3 text-right align-top text-ink">{r.employee ? formatPeso(r.employee) : "No table"}</td>
                  <td className="py-1.5 pl-3 text-right align-top text-slate">{r.employer ? formatPeso(r.employer) : "–"}</td>
                </tr>
              ))}
              <tr>
                <th scope="row" className="py-1.5 text-left font-normal text-ink">
                  Withholding tax
                  <span className="block text-slate">{figures.perCutoff ? `${formatPeso(figures.perCutoff)} per cutoff, on ${formatPeso(figures.taxable)} taxable pay` : "No table yet"}</span>
                </th>
                <td className="py-1.5 pl-3 text-right align-top text-ink">{figures.perCutoff ? formatPeso(peso(figures.perCutoff.times(2))) : "–"}</td>
                <td className="py-1.5 pl-3 text-right align-top text-slate">–</td>
              </tr>
            </tbody>
          </table>
        </div>
      ) : (
        <p role="status" className="mt-4 text-danger">Enter a daily rate, like 645, and paid days from 1 to 31.</p>
      )}
      <details className="mt-3 text-xs">
        <summary className="cursor-pointer font-medium text-link">How the month is split</summary>
        <ul className="mt-2 flex list-disc flex-col gap-1 pl-4 text-slate">
          <li>The first cutoff deducts Pag-IBIG and half of SSS.</li>
          <li>The second deducts PhilHealth and the rest of SSS.</li>
          <li>Each cutoff is taxed on its own pay. This splits the month evenly, so a real payslip can differ by a few pesos.</li>
          <li>A regular at or below the minimum wage pays no tax. Contractual and project-based pay has no contributions or tax.</li>
        </ul>
      </details>
    </>
  );
}

// The guide's kinds of day, except the special working day, which pays like an ordinary one.
const KINDS = PAY_GUIDE.filter((r) => r.day !== "special_working");

function Day({ id, rate, nightPercent }: { id: string; rate: string | null; nightPercent: string }) {
  const [kind, setKind] = useState<GuideDay>("ordinary");
  const [v, setV] = useState({ hours: "2", night: "0", late: "0", under: "0" });
  const set = (k: keyof typeof v) => (x: string) => setV({ ...v, [k]: x });
  const hoursOk = (s: string) => /^\d{1,2}(\.\d{1,2})?$/.test(s.trim()) && Number(s) <= 16;
  const minutesOk = (s: string) => /^\d{1,3}$/.test(s.trim()) && Number(s) <= 480;
  const ok = { hours: hoursOk(v.hours), night: hoursOk(v.night), late: minutesOk(v.late), under: minutesOk(v.under) };
  const all = rate && ok.hours && ok.night && ok.late && ok.under;
  const f = all
    ? dayExtras(rate, kind, {
        overtimeMinutes: Math.round(Number(v.hours) * 60),
        nightMinutes: Math.round(Number(v.night) * 60),
        lateMinutes: Number(v.late),
        undertimeMinutes: Number(v.under),
        nightPercent,
      })
    : null;
  const h = (m: number) => new Decimal(m).dividedBy(60).toDecimalPlaces(2).toString();

  return (
    <>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <label htmlFor={`${id}-kind`} className="mb-1 block text-xs text-slate">Kind of day</label>
          <select id={`${id}-kind`} value={kind} onChange={(e) => setKind(e.target.value as GuideDay)} className={`${input} h-10`}>
            {KINDS.map((k) => <option key={k.day} value={k.day}>{k.label}</option>)}
          </select>
        </div>
        <Field id={`${id}-hours`} label="Overtime hours" value={v.hours} set={set("hours")} bad={!ok.hours} />
        <Field id={`${id}-night`} label="Of those, after 10 PM" value={v.night} set={set("night")} bad={!ok.night} />
        <Field id={`${id}-late`} label="Late (minutes)" value={v.late} set={set("late")} bad={!ok.late} />
        <Field id={`${id}-under`} label="Undertime (minutes)" value={v.under} set={set("under")} bad={!ok.under} />
      </div>
      {f ? (
        <div role="status" className="mt-4">
          <Headline label="Overtime and night pay" value={peso(f.overtime.plus(f.night))} note={`Less ${formatPeso(peso(f.late.plus(f.undertime)))} late and undertime`} />
          <p className="mt-3 text-xs text-slate">
            {KINDS.find((k) => k.day === kind)!.label}: work pays {percentOf(f.rates.work.toNumber())}, overtime {percentOf(f.rates.overtime.toNumber())}, and a late hour deducts {percentOf(f.rates.late.toNumber())}.
          </p>
          <div className="mt-2">
            <Line label="Hourly rate" sub="Daily rate ÷ 8 hours" value={f.hourly} />
            <Line label="Overtime pay" sub={`${formatPeso(f.hourly)} × ${v.hours.trim()} h × ${percentOf(f.rates.overtime.toNumber())}`} value={f.overtime} />
            <Line label="Night differential" sub={`${formatPeso(f.hourly)} × ${h(f.nightMinutes)} h × ${percentOf(f.rates.overtime.toNumber())} × ${nightPercent}%`} value={f.night} />
            <Line label="Late" sub={`${formatPeso(f.hourly)} × ${v.late.trim()} min ÷ 60 × ${percentOf(f.rates.late.toNumber())}`} value={f.late} minus />
            <Line label="Undertime" sub={`${formatPeso(f.hourly)} × ${v.under.trim()} min ÷ 60 × ${percentOf(f.rates.late.toNumber())}`} value={f.undertime} minus />
          </div>
        </div>
      ) : (
        <p role="status" className="mt-4 text-danger">Enter a daily rate, like 645, hours up to 16 and minutes up to 480.</p>
      )}
    </>
  );
}
