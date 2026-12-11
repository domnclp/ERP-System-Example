import Link from "next/link";
import type Decimal from "decimal.js";
import { nameLink } from "@/components/ui";
import { formatPeso, sum } from "@/lib/money";
import { counted, receiptTotal, totalSpent, type Receipt } from "@/lib/receipts";
import { Row, ShortCard } from "../inventory-band";

const REASONS = [
  ["No proof photo", (f: string) => f === "No proof photo"],
  ["Supplier has no address", (f: string) => f === "Supplier has no address"],
  ["Price above average", (f: string) => f.endsWith("above its average")],
] as const;

// INV-5: the month at a glance, in Inventory's short cards: the spend against the days before,
// the top three suppliers by spend, and the receipts that need a look. Cancelled receipts count in none (INV-9).
export function ReceiptBand({ monthName, receipts, before, beforeLabel, supplierHref, flaggedHref }: {
  monthName: string;
  receipts: (Receipt & { flags: string[] })[];
  before: Decimal;
  beforeLabel: string;
  supplierHref: (name: string) => string | null;
  flaggedHref: string;
}) {
  const live = counted(receipts);
  const spent = totalSpent(receipts);
  const change = before.isZero() ? null : spent.minus(before).div(before).times(100);
  const top = [...Map.groupBy(live, (r) => r.supplier)]
    .map(([name, rs]) => ({ name, spent: sum(rs.map(receiptTotal)), count: rs.length }))
    .toSorted((a, b) => b.spent.comparedTo(a.spent) || a.name.localeCompare(b.name)).slice(0, 3);
  const flagged = receipts.filter((r) => r.flags.length).length;

  return (
    // Inventory's cards row (design/inventory.md), the same breakpoints.
    <section aria-label="Receipts overview" className="@container mb-6">
      <div className="grid snap-x snap-mandatory auto-cols-[min(340px,88cqw)] grid-flow-col gap-4 overflow-x-auto pb-2 @min-[64rem]:auto-cols-[minmax(0,1fr)] @min-[64rem]:overflow-visible @min-[64rem]:pb-0 @max-[37.5rem]:pb-0 @max-[37.5rem]:[scrollbar-width:none] @max-[37.5rem]:[&::-webkit-scrollbar]:hidden">
        <ShortCard id="spent-card" title={`Spent in ${monthName}`}>
          <dl className="mt-1.5 text-sm tabular-nums">
            <Row label="Receipts">{live.length}</Row>
            <Row label={beforeLabel}>{formatPeso(before)}</Row>
            <div className="mt-1 flex items-center justify-between gap-3 border-t border-hairline pt-1.5">
              <dt className="font-semibold text-ink">
                Total
                {change && !change.isZero() ? (
                  <span className={`ml-2 text-xs font-medium ${change.isNegative() ? "text-pay-net" : "text-leave-ink"}`}>
                    {change.isNegative() ? "↓" : "↑"} {change.abs().toFixed(0)}%<span className="sr-only"> against {beforeLabel}</span>
                  </span>
                ) : null}
              </dt>
              <dd className="text-lg font-bold tracking-tight whitespace-nowrap text-ink">{formatPeso(spent)}</dd>
            </div>
          </dl>
        </ShortCard>
        <ShortCard id="top-suppliers-card" title="Top suppliers">
          {top.length ? (
            <dl className="mt-1.5 flex flex-1 flex-col justify-between text-sm tabular-nums">
              {top.map((x) => {
                const href = supplierHref(x.name);
                return (
                  <div key={x.name} className="flex items-center justify-between gap-3">
                    <dt className="min-w-0 truncate">{href ? <Link href={href} className={`${nameLink} font-normal`}>{x.name}</Link> : x.name}</dt>
                    <dd className="whitespace-nowrap text-ink">
                      {formatPeso(x.spent)} <span className="text-xs text-slate">· {x.count}<span className="sr-only"> receipts</span></span>
                    </dd>
                  </div>
                );
              })}
            </dl>
          ) : <p className="mt-1.5 text-sm text-slate">No receipts in {monthName}.</p>}
        </ShortCard>
        <ShortCard
          id="needs-look-card"
          title={
            <>
              Needs a look
              {flagged ? (
                <span className="rounded-full border border-notice-line bg-notice-bg px-2 text-xs font-medium text-notice-ink tabular-nums">
                  <span className="sr-only">: </span>{flagged}<span className="sr-only"> receipts</span>
                </span>
              ) : null}
            </>
          }
          action={flagged ? <Link href={flaggedHref} className="text-sm text-link hover:underline">Show</Link> : null}
        >
          {flagged ? (
            <dl className="mt-1.5 flex flex-1 flex-col justify-between text-sm tabular-nums">
              {REASONS.map(([label, is]) => {
                const n = receipts.filter((r) => r.flags.some(is)).length;
                return <Row key={label} label={label} tone={n ? "text-leave-ink" : "text-ink"}>{n}</Row>;
              })}
            </dl>
          ) : (
            <div className="mt-1.5 text-sm">
              <p className="text-ink">Nothing needs a look.</p>
              <p className="text-slate">Missing photos, missing addresses and high prices show here.</p>
            </div>
          )}
        </ShortCard>
      </div>
    </section>
  );
}
