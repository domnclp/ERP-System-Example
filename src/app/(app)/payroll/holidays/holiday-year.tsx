"use client";

import { useId, useState } from "react";
import Decimal from "decimal.js";
import { input } from "@/components/ui";
import { addDays, toDate, type Holiday } from "@/lib/cutoffs";
import { MONTHS, formatDateWithWeekday, formatDayMonth } from "@/lib/dates";
import { PAY_GUIDE, guidePay, percentOf, type GuideDay, type GuideWork } from "@/lib/holiday-pay";
import { HOLIDAY_KIND_LABEL } from "@/lib/labels";
import { formatPeso } from "@/lib/money";
import { RemoveHolidayButton } from "./controls";

type YearHoliday = { id: string; date: string; name: string; kind: Holiday["kind"] };

// A holiday's tint by kind, on the calendar, its legend and the month lists:
// regular solid brick, special non-working in the day strip's pale holiday
// colours, special working (a normal paid day) only outlined.
const TINT: Record<Holiday["kind"], string> = {
  regular: "bg-holiday-ink font-semibold text-surface",
  special_non_working: "bg-holiday-bg text-holiday-ink",
  special_working: "outline-1 -outline-offset-1 outline-dashed outline-line-strong text-ink",
};
const LETTERS = ["S", "M", "T", "W", "T", "F", "S"];
const WORK: { key: GuideWork; label: string }[] = [
  { key: "whole", label: "Whole day" },
  { key: "half", label: "Half day" },
  { key: "none", label: "Not worked" },
];
const HEADING = "text-base font-bold text-ink";
// Remove shows on hover or keyboard focus with a mouse, always on touch, and stays while it shows an error.
// With a mouse it floats over the end of the row, so the name gets the full width until then.
const REVEAL =
  "shrink-0 pointer-fine:absolute pointer-fine:right-0 pointer-fine:bg-mist pointer-fine:pl-2 pointer-fine:opacity-0 pointer-fine:group-hover:opacity-100 group-focus-within:opacity-100 has-[[role=alert]]:opacity-100";

/** The kind of day selected in Compute a holiday when a calendar date is clicked. */
function guideDayOf(h: YearHoliday, rest: number[]): GuideDay {
  const onRest = rest.includes(toDate(h.date).getUTCDay());
  if (h.kind === "regular") return onRest ? "regular_rest" : "regular";
  if (h.kind === "special_non_working") return onRest ? "special_rest" : "special";
  return onRest ? "rest" : "special_working";
}

// The year's calendar, each month naming its own holidays, beside a rail with
// Compute a holiday and what each kind of day pays (PAY-17, Super Admin, 2026-11-10,
// prototype B). Clicking a holiday selects its kind of day. The
// rates come from the payslip's own rules (lib/holiday-pay.ts); nothing here is saved.
export function HolidayYear({
  year,
  today,
  rest,
  restLabel,
  canEdit,
  defaultRate,
  holidays,
}: {
  year: number;
  today: string;
  rest: number[];
  restLabel: string;
  canEdit: boolean;
  defaultRate: string;
  holidays: YearHoliday[];
}) {
  const id = useId();
  const [rate, setRate] = useState(defaultRate);
  const [day, setDay] = useState<GuideDay>("rest");
  const [work, setWork] = useState<GuideWork>("whole");
  const [picked, setPicked] = useState<YearHoliday | null>(null);
  const valid = /^\d+(\.\d{1,2})?$/.test(rate.trim()) && new Decimal(rate.trim()).greaterThan(0);
  const result = valid ? guidePay(rate.trim(), day, work) : null;
  const named = (label: string) => label.replace("Rest day", `Rest day (${restLabel})`).replace("a rest day", `a rest day (${restLabel})`);
  const byDate = new Map(holidays.map((h) => [h.date, h]));
  const pick = (h: YearHoliday) => {
    setPicked(h);
    setDay(guideDayOf(h, rest));
  };

  return (
    <div className="grid items-start gap-x-10 gap-y-8 lg:grid-cols-[minmax(0,1fr)_20rem] xl:grid-cols-[minmax(0,1fr)_22rem]">
      <section aria-labelledby={`${id}-cal`} className="@container min-w-0">
        {/* The legend sits up here, so the calendar ends with December. */}
        <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-2">
          <h2 id={`${id}-cal`} className={HEADING}>Calendar</h2>
          <div className="flex flex-col items-end gap-1 max-sm:items-start">
            <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-slate">
              {(Object.keys(TINT) as Holiday["kind"][]).map((k) => (
                <li key={k} className="flex items-center gap-1.5">
                  <span aria-hidden="true" className={`size-3 rounded-sm ${TINT[k]}`} />
                  {HOLIDAY_KIND_LABEL[k]}
                </li>
              ))}
              <li className="flex items-center gap-1.5">
                <span aria-hidden="true" className="size-3 rounded-sm ring-1 ring-entered ring-inset" />
                Today
              </li>
            </ul>
            {holidays.length ? null : <p className="text-xs text-slate">Add {year}&apos;s holidays from the proclamation.</p>}
          </div>
        </div>
        <div className="mt-3 grid gap-x-7 gap-y-5 @min-[30rem]:grid-cols-2 @min-[44rem]:grid-cols-3 @min-[56rem]:grid-cols-4 @min-[84rem]:grid-cols-6">
          {MONTHS.map((month, m) => {
            const first = `${year}-${String(m + 1).padStart(2, "0")}-01`;
            const days = new Date(Date.UTC(year, m + 1, 0)).getUTCDate();
            const lead = toDate(first).getUTCDay();
            const inMonth = holidays.filter((h) => h.date.slice(0, 7) === first.slice(0, 7));
            return (
              <div key={month} className="border-t border-hairline pt-2.5">
                <h3 className="text-sm font-semibold text-ink">{month}</h3>
                <div className="mt-1.5 grid grid-cols-7 text-center text-xs tabular-nums">
                  {LETTERS.map((d, i) => (
                    <span key={i} aria-hidden="true" className={`pb-0.5 text-[0.6875rem] leading-5 ${rest.includes(i) ? "text-placeholder" : "text-slate"}`}>{d}</span>
                  ))}
                  {Array.from({ length: lead }, (_, i) => <span key={`lead-${i}`} aria-hidden="true" />)}
                  {Array.from({ length: days }, (_, i) => {
                    const iso = addDays(first, i);
                    const h = byDate.get(iso);
                    const ring = iso === today ? "ring-1 ring-entered ring-inset" : "";
                    // Plain days are hidden from screen readers, which get each month's list instead.
                    if (!h) {
                      return (
                        <span key={iso} aria-hidden="true" className={`grid h-7 place-items-center rounded ${rest.includes(toDate(iso).getUTCDay()) ? "text-placeholder" : "text-ink"} ${ring}`}>
                          {i + 1}
                        </span>
                      );
                    }
                    return (
                      <button
                        key={iso}
                        type="button"
                        title={h.name}
                        aria-label={`${formatDayMonth(iso)}, ${h.name}: see what it pays`}
                        onClick={() => pick(h)}
                        className={`grid h-7 cursor-pointer place-items-center rounded ${TINT[h.kind]} ${ring} ${picked?.id === h.id ? "ring-2 ring-link ring-offset-1 ring-offset-mist" : ""} hover:opacity-85 focus-visible:outline-2 focus-visible:outline-link`}
                      >
                        {i + 1}
                      </button>
                    );
                  })}
                </div>
                {inMonth.length ? (
                  <ul aria-label={`Holidays in ${month}`} className="mt-2 flex flex-col">
                    {inMonth.map((h) => (
                      <li key={h.id} className="group relative flex min-h-8 items-center gap-2 text-sm">
                        <span aria-hidden="true" className={`size-2 shrink-0 rounded-full ${TINT[h.kind]}`} />
                        <button
                          type="button"
                          onClick={() => pick(h)}
                          title={`${h.name}, ${HOLIDAY_KIND_LABEL[h.kind]}`}
                          className={`min-w-0 flex-1 truncate text-left hover:underline ${picked?.id === h.id ? "font-semibold text-link" : h.date < today ? "text-slate" : "text-ink"}`}
                        >
                          <span className="mr-1.5 tabular-nums text-slate">{Number(h.date.slice(8))}</span>
                          {h.name}
                          <span className="sr-only">, {HOLIDAY_KIND_LABEL[h.kind]}</span>
                        </button>
                        {canEdit ? (
                          <span className={REVEAL}>
                            <RemoveHolidayButton id={h.id} name={h.name} />
                          </span>
                        ) : null}
                      </li>
                    ))}
                  </ul>
                ) : null}
              </div>
            );
          })}
        </div>
      </section>

      {/* First on phones: what admins come here for most is what a day pays. */}
      <aside aria-label="Holiday pay" className="flex flex-col gap-6 text-sm max-lg:order-first lg:sticky lg:top-6">
        <section aria-labelledby={`${id}-try`} className="rounded-lg border border-hairline bg-card p-4">
          <h2 id={`${id}-try`} className={HEADING}>Compute a holiday</h2>
          {picked && (
            <p className="mt-0.5 truncate text-xs text-slate">
              {picked.name}, {formatDateWithWeekday(picked.date, { year: false })}
            </p>
          )}
          <div className="mt-3 grid gap-3">
            <div>
              <label htmlFor={`${id}-rate`} className="mb-1 block text-xs text-slate">Daily rate (₱)</label>
              <input
                id={`${id}-rate`}
                value={rate}
                onChange={(e) => setRate(e.target.value)}
                inputMode="decimal"
                aria-invalid={!valid || undefined}
                aria-describedby={`${id}-result`}
                className={`${input} h-10 tabular-nums`}
              />
            </div>
            <div>
              <label htmlFor={`${id}-day`} className="mb-1 block text-xs text-slate">Day</label>
              <select
                id={`${id}-day`}
                value={day}
                onChange={(e) => {
                  setPicked(null);
                  setDay(e.target.value as GuideDay);
                }}
                className={`${input} h-10`}
              >
                {PAY_GUIDE.map((r) => (
                  <option key={r.day} value={r.day}>{named(r.label)}</option>
                ))}
              </select>
            </div>
            <div role="radiogroup" aria-label="How much of the day was worked" className="grid grid-cols-3 rounded-md border border-line bg-surface p-0.5">
              {WORK.map((w) => (
                <button
                  key={w.key}
                  type="button"
                  role="radio"
                  aria-checked={work === w.key}
                  onClick={() => setWork(w.key)}
                  className={`h-8 rounded text-xs whitespace-nowrap focus-visible:outline-2 focus-visible:outline-link ${work === w.key ? "bg-navy-800 font-medium text-white" : "text-ink hover:bg-copy-2"}`}
                >
                  {w.label}
                </button>
              ))}
            </div>
          </div>
          <p id={`${id}-result`} role="status" className="mt-3 rounded-md bg-copy-2 px-3 py-2.5 tabular-nums">
            {result ? (
              <>
                <span className="text-slate">{formatPeso(rate.trim())} × {percentOf(result.share)} = </span>
                <span className="text-base font-semibold text-ink">{formatPeso(result.pay)}</span>
              </>
            ) : (
              <span className="text-danger">Enter a daily rate, like 645 or 645.50.</span>
            )}
          </p>
        </section>

        <section aria-labelledby={`${id}-rates`}>
          <h2 id={`${id}-rates`} className={HEADING}>Holiday computation table</h2>
          <p className="mt-0.5 text-xs text-slate">Percent of the daily rate. Payslips use the same rates.</p>
          <table className="mt-2 w-full border-y border-hairline text-xs">
            <thead>
              <tr className="border-b border-hairline text-slate">
                <th scope="col" className="py-1.5 text-left font-medium">Day</th>
                <th scope="col" className="py-1.5 pl-3 text-right font-medium">Whole</th>
                <th scope="col" className="py-1.5 pl-3 text-right font-medium">Half</th>
                <th scope="col" className="py-1.5 pl-3 text-right font-medium whitespace-nowrap">Not worked</th>
              </tr>
            </thead>
            <tbody>
              {PAY_GUIDE.map((r) => (
                <tr key={r.day} className={`border-b border-rule last:border-0 ${day === r.day ? "bg-copy-2" : ""}`}>
                  <th scope="row" className="py-1.5 pr-1 text-left font-normal text-ink">{named(r.label)}</th>
                  <td className="py-1.5 pl-3 text-right tabular-nums">{percentOf(r.shares.whole)}</td>
                  <td className="py-1.5 pl-3 text-right tabular-nums">{percentOf(r.shares.half)}</td>
                  <td className={`py-1.5 pl-3 text-right tabular-nums ${r.shares.none ? "" : "text-slate"}`}>{percentOf(r.shares.none)}</td>
                </tr>
              ))}
            </tbody>
          </table>
          <details className="mt-3 text-xs">
            <summary className="cursor-pointer font-medium text-link">More rules</summary>
            <ul className="mt-2 flex list-disc flex-col gap-1 pl-4 text-slate">
              <li>Special non-working day: no work, no pay. Special working day: paid like any other day.</li>
              <li>An unworked regular holiday isn&apos;t paid to anyone hired after it, or absent on the working day before it.</li>
              <li>A half day pays half the day and half the premium. A worked regular holiday still pays the full holiday pay.</li>
              <li>Leave can&apos;t be filed on a rest day or a holiday.</li>
              <li>
                Overtime, night differential and late on these days are under Payroll › Deductions, Rates by kind of day. Not built yet:
                double holidays (200% unworked, 300% worked, 390% on a rest day).
              </li>
            </ul>
          </details>
        </section>
      </aside>
    </div>
  );
}
