"use client";

import Link from "next/link";
import { ArrowOutward, Check } from "@material-symbols-svg/react/w300";
import { useLookFilter } from "@/components/flagged-table";
import { nameLink } from "@/components/ui";
import { DeductionsDonut, useActivePart, type ChartPart } from "@/app/(app)/payroll/cutoffs/[id]/totals-charts";
import { BandCard } from "@/app/(app)/payroll/cutoffs/[id]/totals-card";

// The Attendance page's chart band (Super Admin, 2026-11-12), in Payroll's
// three totals cards: the day's attendance as a donut, each working day as a
// stacked column, and the people to check before review.

export type BandData = {
  day: {
    title: string;
    when: "today" | "last" | "upcoming";
    kind: "work" | "rest" | "holiday";
    /** "Rest day", or the holiday's name. */
    offLabel: string | null;
    onTime: number;
    late: number;
    absent: number;
    noEntry: number;
    leave: number;
    dayOffWork: number;
    counted: number;
    passed: boolean;
    expected: number;
  };
  /** Every working day of the cutoff; `fig` is null for days still to come. */
  trend: { date: string; label: string; today: boolean; fig: { came: number; onTime: number; late: number; absent: number; noEntry: number; counted: number } | null }[];
  review:
    | {
        open: true;
        /** Who needs a look, in the table's order. */
        people: { id: string; name: string; href: string; why: string; colour: string | null }[];
        /** Null without Payroll View. */
        payrollHref: string | null;
      }
    | { open: false; step: string; done: string | null; payrollHref: string | null };
};

// Teal, ochre, the brand burgundy and dusty rose, from Payroll's palette (Super Admin, 2026-11-13).
const COLOUR = { onTime: "var(--chart-teal)", late: "var(--chart-saffron)", absent: "var(--pay-less)", noEntry: "var(--chart-coral)" };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const pct = (n: number, of: number) => (of ? `${((n / of) * 100).toFixed(1)}%` : "–");

export function AttendanceBand({ data }: { data: BandData }) {
  const r = data.review;
  return (
    // Payroll's three totals cards (totals cards, 2026-11-22), the same row and breakpoints.
    <section aria-label="Attendance charts" className="@container mb-6">
      <div className="grid snap-x snap-mandatory auto-cols-[min(340px,88cqw)] grid-flow-col gap-4 overflow-x-auto pb-2 @min-[64rem]:auto-cols-[minmax(0,1fr)] @min-[64rem]:overflow-visible @min-[64rem]:pb-0 @max-[37.5rem]:pb-0 @max-[37.5rem]:[scrollbar-width:none] @max-[37.5rem]:[&::-webkit-scrollbar]:hidden">
        <BandCard id="day-card" title={data.day.title}>
          <DayDonut d={data.day} />
        </BandCard>
        <BandCard id="arrivals-card" title="Arrivals, day by day">
          <DailyArrivals trend={data.trend} />
        </BandCard>
        <BandCard id="review-card" title={r.open ? `Ready for review${r.people.length ? ` (${r.people.length})` : ""}` : "Review"}>
          {r.open ? <PeopleToCheck r={r} /> : <Passed r={r} />}
        </BandCard>
      </div>
    </section>
  );
}

// --- Column 1: the day, as a donut -------------------------------------------

function DayDonut({ d }: { d: BandData["day"] }) {
  if (d.when === "upcoming") return <p className="text-sm text-slate">{plural(d.expected, "person", "people")} expected. Nothing to show until it starts.</p>;
  if (d.kind !== "work")
    return (
      <p className="text-sm text-slate">
        <span className="font-semibold text-ink">{d.offLabel}.</span> {d.dayOffWork ? `${plural(d.dayOffWork, "person")} worked, as rest day or holiday work.` : "No one worked."}
      </p>
    );
  const parts = [
    { key: "onTime", label: "On time", n: d.onTime },
    { key: "late", label: "Late", n: d.late },
    { key: "absent", label: "Absent", n: d.absent },
    { key: "noEntry", label: "No entry yet", n: d.noEntry },
  ] as const;
  const chart: ChartPart[] = parts.map((p) => ({
    key: p.key,
    label: p.label,
    colour: COLOUR[p.key],
    amount: String(p.n),
    percent: pct(p.n, d.counted),
    share: d.counted ? p.n / d.counted : 0,
    detail: plural(p.n, "person", "people"),
  }));
  return <DeductionsDonut fill parts={chart} total={`${d.onTime + d.late} of ${d.counted}`} caption="came in" label="The day's attendance" />;
}

// --- Column 2: each day as a stacked column -----------------------------------

const DAY_PARTS = [
  { key: "onTime", label: "On time" },
  { key: "late", label: "Late" },
  { key: "absent", label: "Absent" },
  { key: "noEntry", label: "No entry yet" },
] as const;

/**
 * Every working day of the cutoff as a full-height column, split among everyone
 * expected: on time, late, absent (an empty day once it has passed) and no entry yet, in the day donut's colours
 * (Super Admin, 2026-11-13). Days still to come are dashed outlines, so a 12-day
 * cutoff always shows 12 columns (Super Admin, 2026-11-20). Pointing at a day, tapping it, or focusing it (one
 * tab stop, arrow keys between days, the same as Payroll's charts) shows it in
 * the headline; otherwise the latest day with figures.
 */
function DailyArrivals({ trend }: { trend: BandData["trend"] }) {
  const { active, rootProps, partProps } = useActivePart(trend.map(() => ({ share: 1 })));
  if (!trend.length) return <p className="text-sm text-slate">No working days in this cutoff.</p>;
  const on = trend[active ?? trend.findLastIndex((d) => d.fig)] ?? trend[0]!;
  const f = on.fig;
  const done = trend.filter((d) => d.fig).length;
  // Short, so the legend stays beside it: on time is the headline less the late ones.
  const breakdown = (d: NonNullable<typeof f>) =>
    d.late || d.absent || d.noEntry
      ? [d.late && `${d.late} late`, d.absent && `${d.absent} absent`, d.noEntry && `${d.noEntry} no entry`].filter(Boolean).join(", ")
      : "all on time";

  return (
    <div {...rootProps}>
      {/* The headline and, beside it, the legend, so the columns get the rest without the band growing. */}
      <div className="mb-3 flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div aria-live="polite" className="min-w-0 flex-1 basis-40 tabular-nums">
          {f ? (
            <p className="flex items-baseline gap-1.5">
              <span className="text-2xl leading-tight font-bold tracking-tight text-ink">{f.came} of {f.counted}</span>
              <span className="text-sm text-slate">came in</span>
            </p>
          ) : (
            <p className="text-2xl leading-tight font-bold tracking-tight text-slate">Not yet</p>
          )}
          <p className="text-xs text-slate">
            <span className="font-medium text-ink">{on.today ? `Today, ${on.label}` : on.label}</span> · {f ? breakdown(f) : "still to come"}
          </p>
        </div>
        <ul aria-hidden="true" className="grid grid-cols-2 gap-x-3 gap-y-0.5 text-xs text-slate">
          {DAY_PARTS.map((p) => (
            <li key={p.key} className="flex items-center gap-1.5 whitespace-nowrap">
              <span className="size-2 rounded-xs" style={{ background: COLOUR[p.key] }} />
              {p.label}
            </li>
          ))}
        </ul>
      </div>
      <ol role="group" aria-label="Attendance each working day" className="flex h-24 gap-1">
        {trend.map((d, i) => (
          <li
            key={d.date}
            {...partProps(i)}
            aria-label={d.fig ? `${d.label}: ${d.fig.onTime} on time, ${d.fig.late} late, ${d.fig.absent} absent, ${d.fig.noEntry} no entry yet` : `${d.label}: still to come`}
            className={`group flex flex-1 cursor-pointer justify-center outline-none transition-opacity duration-200 ease-out motion-reduce:transition-none ${active !== null && active !== i ? "opacity-40" : ""}`}
          >
            {d.fig ? (
              <span className="flex w-full max-w-4 flex-col-reverse gap-px overflow-hidden rounded-sm group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-ink">
                {DAY_PARTS.map((p) => (d.fig![p.key] ? <span key={p.key} style={{ flexGrow: d.fig![p.key], background: COLOUR[p.key] }} /> : null))}
              </span>
            ) : (
              <span className="w-full max-w-4 rounded-sm border border-dashed border-line-strong group-focus-visible:outline-2 group-focus-visible:outline-offset-2 group-focus-visible:outline-ink" />
            )}
          </li>
        ))}
      </ol>
      <div aria-hidden="true" className="mt-1.5 flex justify-between text-xs whitespace-nowrap text-slate">
        <span>{trend[0]!.label}</span>
        <span>{done} of {trend.length} days</span>
        <span>{trend.at(-1)!.label}</span>
      </div>
    </div>
  );
}

// --- Column 3: the people to check before review ------------------------------

function PeopleToCheck({ r }: { r: Extract<BandData["review"], { open: true }> }) {
  if (!r.people.length)
    return (
      <div className="text-sm">
        <p className="flex items-center gap-2 font-semibold text-pay-net">
          <Check width={18} height={18} aria-hidden="true" /> Ready to send for review.
        </p>
        <p className="mt-1 text-slate">Nobody needs a look, and every request is decided.</p>
        {r.payrollHref ? <Link href={r.payrollHref} className={`mt-3 inline-block ${nameLink}`}>Send it for review in Payroll</Link> : null}
      </div>
    );
  const shown = r.people.slice(0, 3);
  return (
    <div className="text-sm">
      <ul className="divide-y divide-hairline">
        {shown.map((p) => (
          <li key={p.id} className="flex items-center gap-2.5 py-1.5 first:pt-0">
            <span aria-hidden="true" className="size-2 flex-none rounded-full" style={{ background: p.colour ? `var(--chart-${p.colour})` : "var(--line-strong)" }} />
            <Link href={p.href} className={`${nameLink} truncate`}>{p.name}</Link>
            <span className="ml-auto truncate text-xs text-slate">{p.why}</span>
          </li>
        ))}
      </ul>
      {r.people.length > shown.length ? (
        <p className="flex items-center gap-2.5 border-t border-hairline py-1.5 text-xs text-slate">
          <span aria-hidden="true" className="size-2 flex-none rounded-full bg-line" />
          and {plural(r.people.length - shown.length, "more person", "more people")}…
        </p>
      ) : null}
      <ShowThem count={r.people.length} />
    </div>
  );
}

// Filters the table to the people who need a look, the same filter as the table's own.
function ShowThem({ count }: { count: number }) {
  const [asked, setAsked] = useLookFilter();
  return (
    <button type="button" onClick={() => setAsked(!asked)} className={`mt-2 inline-flex min-h-8 cursor-pointer items-center gap-1 ${nameLink}`}>
      {asked ? "Show everyone" : `Show all ${count} in the table`}
      {asked ? null : <ArrowOutward width={14} height={14} aria-hidden="true" />}
    </button>
  );
}

function Passed({ r }: { r: Extract<BandData["review"], { open: false }> }) {
  return (
    <div className="text-sm">
      <p className="font-semibold text-ink">{r.step}</p>
      {r.done ? <p className="mt-0.5 text-slate">{r.done}</p> : null}
      {r.payrollHref ? <Link href={r.payrollHref} className={`mt-3 inline-block ${nameLink}`}>Open this cutoff in Payroll</Link> : null}
    </div>
  );
}
