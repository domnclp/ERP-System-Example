import type { ReactNode } from "react";
import { card } from "@/components/ui";
import { formatPeso, type Money } from "@/lib/money";

// One of the three cards above the register (totals cards, Super Admin
// 2026-11-22): the heading, then a body that fills the card's height so the
// cards stay level. Each is `min(340px, 88%)` of the row when the row scrolls.
export function BandCard({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`${card} flex snap-start flex-col`}>
      <h2 id={id} className="px-5 pt-4 text-base font-semibold text-ink">{title}</h2>
      <div className="flex flex-1 flex-col gap-4 px-5 pt-4 pb-5">{children}</div>
    </section>
  );
}

// A term of the sum: the sign in a 14px column, the label, the amount on the right.
function Term({ sign, signName, label, tone, children }: { sign?: string; signName?: string; label: string; tone: string; children: ReactNode }) {
  return (
    <div className="flex flex-1 items-center gap-2 py-1.5">
      <dt className="flex items-center gap-2 text-slate">
        <span className="w-3.5 flex-none text-center">
          {sign ? <span aria-hidden="true">{sign}</span> : null}
          {signName ? <span className="sr-only">{signName}</span> : null}
        </span>
        {label}
      </dt>
      <dd className={`ml-auto font-semibold whitespace-nowrap ${tone}`}>{children}</dd>
    </div>
  );
}

// Gross − deductions + adjustments = net pay, the amounts in one column, then
// the change from last month under net pay. The rows share the card's height.
export function TotalsSum({ gross, deductions, adjustments, net, comparison }: { gross: Money; deductions: Money; adjustments: Money; net: Money; comparison: ReactNode }) {
  const less = adjustments.isNegative();
  return (
    <>
      <dl className="flex flex-1 flex-col text-sm tabular-nums">
        <Term label="Gross pay" tone="text-entered">{formatPeso(gross)}</Term>
        <Term sign="−" signName="minus" label="Deductions" tone="text-pay-less">{formatPeso(deductions)}</Term>
        {/* Always shown, at ₱0.00 when there are none, so the card keeps its shape. */}
        <Term sign={less ? "−" : "+"} signName={less ? "minus" : "plus"} label="Adjustments / others" tone="text-ink">{formatPeso(adjustments.abs())}</Term>
        <div className="mt-1.5 flex flex-1 items-center gap-2 border-t border-hairline pt-2.5">
          <dt className="flex items-center gap-2 font-semibold text-ink">
            <span className="w-3.5 flex-none text-center font-normal text-slate">
              <span aria-hidden="true">=</span>
              <span className="sr-only">equals</span>
            </span>
            Net pay
          </dt>
          <dd className="ml-auto text-2xl font-bold tracking-tight whitespace-nowrap text-pay-net">{formatPeso(net)}</dd>
        </div>
      </dl>
      {comparison ? <div className="-mt-2.5">{comparison}</div> : null}
    </>
  );
}
