import { CheckCircle } from "@material-symbols-svg/react/w300";
import type { DueStatus } from "@/lib/due-dates";

// The report tabs and figures band shared by Government remittances and
// Year-end reports (design/reports.md).

// A report tab, as the inventory category tabs: ink 600 over a navy underline when picked.
// The underline is the row's SlidingHighlight.
export const tab = (on: boolean) =>
  `-mb-px inline-flex h-11 items-center gap-2 border-b-2 px-3 text-sm whitespace-nowrap transition-colors focus-visible:outline-2 focus-visible:outline-offset-0 focus-visible:outline-link ${
    on ? "border-transparent font-semibold text-ink" : "border-transparent font-medium text-slate hover:border-hairline hover:text-ink"
  }`;

const DOT: Partial<Record<DueStatus, [string, string]>> = {
  upcoming: ["bg-slate", "due"],
  soon: ["bg-leave-ink", "due soon"],
  late: ["bg-danger", "late"],
};

// Each tab's mark (PAY-21): a dot by how near the due date is, a check once done.
export function TabMark({ state, done }: { state: DueStatus; done: string }) {
  if (state === "recorded") return <CheckCircle width={14} height={14} aria-label={done} className="text-pay-net" />;
  const dot = DOT[state];
  return dot ? <span role="img" aria-label={dot[1]} className={`size-1.5 rounded-full ${dot[0]}`} /> : null;
}

// The figures between two hairlines: equal columns across the page, the first
// large; on phones the first on its own line, the rest two to a line.
export function FiguresBand({ figures, net }: { figures: [string, string][]; net?: boolean }) {
  return (
    <dl className="mt-4 grid grid-cols-2 items-end gap-x-6 gap-y-2 border-y border-hairline py-2.5 tabular-nums sm:auto-cols-fr sm:grid-flow-col sm:grid-cols-none sm:gap-x-0">
      {figures.map(([label, value], i) => (
        <div key={label} className={i ? "sm:border-l sm:border-rule sm:px-6" : "col-span-2 sm:col-span-1 sm:pr-6"}>
          <dt className="text-xs text-slate">{label}</dt>
          <dd className={i ? "text-lg font-semibold text-ink" : `text-2xl font-semibold tracking-tight ${net ? "text-pay-net" : "text-entered"}`}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}
