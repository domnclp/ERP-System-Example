"use client";

import { useActivePart, type ChartPart } from "../payroll/cutoffs/[id]/totals-charts";
import { BandCard } from "../payroll/cutoffs/[id]/totals-card";
import { DepartmentWaffle } from "./department-waffle";

const interaction = "rounded-md text-left transition-[background-color,opacity] duration-200 ease-out focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-link motion-reduce:transition-none";

function chartPart(key: string, label: string, colour: string, count: number, total: number): ChartPart {
  const share = total ? count / total : 0;
  return { key, label, colour, share, amount: String(count), percent: `${(share * 100).toFixed(1)}%` };
}

// Headcount as a tree (Super Admin, 2026-11-13): one trunk runs from the total
// on payroll through the middle to a spine, which branches to two columns of
// departments, each link as thick as its headcount. Two columns keep it half as
// tall as one list. It fills its card's height, at least ROW pixels a row.
const ROW = 22;
const [ROOT_X, LEFT_END, SPINE, RIGHT_START] = [16, 43, 54, 66];
const curve = (x1: number, y1: number, x2: number, y2: number) => {
  const mid = (x1 + x2) / 2;
  return `M${x1} ${y1} C${mid} ${y1} ${mid} ${y2} ${x2} ${y2}`;
};

// The right column takes the larger half. With an odd number of rows the
// middle row of the left column stays empty, so the trunk can pass through it.
function treeRows(n: number) {
  let rows = Math.ceil(n / 2);
  if (rows % 2 === 1 && n % 2 === 0) rows++;
  const right = Math.min(rows, n);
  const free = [...Array(rows).keys()].filter((r) => rows % 2 === 0 || r !== (rows - 1) / 2);
  const start = Math.floor((free.length - (n - right)) / 2);
  const left = free.slice(start, start + n - right);
  return { rows, place: (i: number) => (i < left.length ? { side: "left" as const, row: left[i]! } : { side: "right" as const, row: i - left.length }) };
}

function HeadcountTree({ total, parts }: { total: number; parts: ChartPart[] }) {
  const { active, rootProps, partProps } = useActivePart(parts);
  const { rows, place } = treeRows(parts.length);
  // In percent of the tree's height, so the rows spread out when the column is taller.
  const y = (row: number) => ((row + 0.5) / rows) * 100;
  const fade = (i: number) => (active !== null && active !== i ? "opacity-30" : "");

  return (
    <div {...rootProps} className="relative flex-1 text-xs tabular-nums" style={{ minHeight: Math.max(rows * ROW, 120) }}>
        <svg aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 size-full overflow-visible">
          <path d={`M${ROOT_X} 50 L${SPINE} 50`} fill="none" stroke="var(--slate)" strokeOpacity="0.55" strokeWidth="3" vectorEffect="non-scaling-stroke" />
          {parts.map((part, i) => {
            const { side, row } = place(i);
            return (
              <path
                key={part.key}
                d={curve(SPINE, 50, side === "left" ? LEFT_END : RIGHT_START, y(row))}
                fill="none"
                stroke={part.colour}
                strokeOpacity="0.55"
                strokeWidth={1.25 + part.share * 6}
                vectorEffect="non-scaling-stroke"
                className={`transition-opacity duration-200 ease-out motion-reduce:transition-none ${fade(i)}`}
              />
            );
          })}
        </svg>
        <span aria-hidden="true" className="absolute size-2.5 -translate-1/2 rounded-full bg-slate" style={{ left: `${ROOT_X}%`, top: "50%" }} />
        <p className="absolute -translate-y-1/2 pr-3 text-right leading-none" style={{ right: `${100 - ROOT_X}%`, top: "50%" }}>
          <span className="block text-2xl font-semibold text-heading">{total}</span>
          <span className="text-xs whitespace-nowrap text-slate">On payroll</span>
        </p>
        <ul>
          {parts.map((part, i) => {
            const { side, row } = place(i);
            const left = side === "left";
            return (
              <li
                key={part.key}
                className={`absolute -translate-y-1/2 transition-opacity duration-200 ease-out motion-reduce:transition-none ${fade(i)}`}
                style={left ? { right: `${100 - LEFT_END}%`, top: `${y(row)}%`, width: `${LEFT_END - ROOT_X}%` } : { left: `${RIGHT_START}%`, top: `${y(row)}%`, width: `${100 - RIGHT_START}%` }}
              >
                <button
                  type="button"
                  {...partProps(i)}
                  title={`${part.label}, ${part.amount}`}
                  className={`flex min-h-5.5 w-full items-center gap-1.5 px-1.5 ${left ? "-mr-1.5 justify-end" : "-ml-1.5"} ${interaction} ${active === i ? "bg-copy-2" : ""}`}
                  aria-label={`${part.label}, ${part.amount} on payroll, ${part.percent}`}
                >
                  {left ? null : <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: part.colour }} />}
                  <span className="min-w-0 truncate font-medium text-ink">{part.label}</span>
                  <span className="shrink-0 text-slate">{part.amount}</span>
                  {left ? <span aria-hidden="true" className="size-2.5 shrink-0 rounded-full" style={{ background: part.colour }} /> : null}
                </button>
              </li>
            );
          })}
        </ul>
    </div>
  );
}

export function EmployeeBand({
  onPayroll,
  departments,
}: {
  onPayroll: number;
  departments: { key: string; name: string; colour: string; count: number }[];
}) {
  const departmentParts = departments.map((d) => chartPart(d.key, d.name, d.colour, d.count, onPayroll));
  return (
    // Payroll's totals cards row (totals cards, 2026-11-22), the same row and breakpoints.
    <section aria-label="Employee overview" className="@container mb-6">
      <div className="grid snap-x snap-mandatory auto-cols-[min(340px,88cqw)] grid-flow-col gap-4 overflow-x-auto pb-2 @min-[64rem]:auto-cols-[minmax(0,1fr)] @min-[64rem]:overflow-visible @min-[64rem]:pb-0 @max-[37.5rem]:pb-0 @max-[37.5rem]:[scrollbar-width:none] @max-[37.5rem]:[&::-webkit-scrollbar]:hidden">
        <BandCard id="headcount-card" title="Headcount">
          <HeadcountTree total={onPayroll} parts={departmentParts} />
        </BandCard>
        <BandCard id="department-card" title="By department">
          <div className="h-32">
            <DepartmentWaffle parts={departmentParts} counted={onPayroll} />
          </div>
        </BandCard>
      </div>
    </section>
  );
}
