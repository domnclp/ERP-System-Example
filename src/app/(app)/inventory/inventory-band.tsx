import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowOutward } from "@material-symbols-svg/react/w300";
import { card } from "@/components/ui";
import type Decimal from "decimal.js";
import { waitingTotals, type monthEndValues } from "@/lib/inventory";
import { formatPeso, sum } from "@/lib/money";
import { ValueChart } from "./value-chart";

type BandItem = { stockroom: "Office" | "Materials"; stockValue: string | null };
type WaitingCount = { itemId: string; counted: string; balance: string };

// A short card: the heading, then its rows. Half the height of Payroll's totals cards.
export function ShortCard({ id, title, action, children }: { id: string; title: ReactNode; action?: ReactNode; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className={`${card} flex snap-start flex-col px-5 py-3`}>
      <div className="flex items-center justify-between gap-3">
        <h2 id={id} className="flex items-center gap-2 text-base font-semibold text-ink">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function Row({ label, tone = "text-ink", children }: { label: string; tone?: string; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="min-w-0 truncate text-slate">{label}</dt>
      <dd className={`whitespace-nowrap ${tone}`}>{children}</dd>
    </div>
  );
}

// INV-1, INV-11: the stock value by stockroom, now and at each month's end, and the counts waiting, short and over.
// `waiting` is null without Inventory Approve, and that card is left out.
export function InventoryBand({ items, months, waiting, averages }: {
  items: BandItem[]; months: ReturnType<typeof monthEndValues>; waiting: WaitingCount[] | null; averages: Map<string, Decimal>;
}) {
  const value = (stockroom: BandItem["stockroom"]) => sum(items.filter((i) => i.stockroom === stockroom && i.stockValue).map((i) => i.stockValue!));
  const office = value("Office");
  const materials = value("Materials");
  const totals = waiting && waitingTotals(waiting, averages);

  return (
    // Payroll's totals cards row (design/payroll.md), the same breakpoints.
    <section aria-label="Inventory overview" className="@container mb-6">
      <div className="grid snap-x snap-mandatory auto-cols-[min(340px,88cqw)] grid-flow-col gap-4 overflow-x-auto pb-2 @min-[64rem]:auto-cols-[minmax(0,1fr)] @min-[64rem]:overflow-visible @min-[64rem]:pb-0 @max-[37.5rem]:pb-0 @max-[37.5rem]:[scrollbar-width:none] @max-[37.5rem]:[&::-webkit-scrollbar]:hidden">
        <ShortCard id="inventory-value-card" title="Total inventory value">
          <dl className="mt-1.5 text-sm tabular-nums">
            <Row label="Office">{formatPeso(office)}</Row>
            <Row label="Materials">{formatPeso(materials)}</Row>
            <div className="mt-1 flex items-center justify-between gap-3 border-t border-hairline pt-1.5">
              <dt className="font-semibold text-ink">Total</dt>
              <dd className="text-lg font-bold tracking-tight whitespace-nowrap text-pay-net">{formatPeso(office.plus(materials))}</dd>
            </div>
          </dl>
        </ShortCard>
        {months.length ? (
          <ShortCard id="value-over-time-card" title="Inventory value over time">
            <ValueChart months={months} />
          </ShortCard>
        ) : null}
        {waiting === null ? null : (
          <ShortCard
            id="waiting-counts-card"
            title="Waiting counts"
            action={waiting.length ? (
              <Link href="/inventory/waiting-counts" className="inline-flex items-center gap-1 text-sm text-link hover:underline">
                Review <ArrowOutward width={14} height={14} aria-hidden="true" />
              </Link>
            ) : null}
          >
            {waiting.length ? (
              <>
                <p className="mt-2 flex items-baseline gap-2">
                  <span className="text-[28px] leading-none font-bold tracking-tight text-ink tabular-nums">{waiting.length}</span>
                  <span className="text-sm text-slate">{waiting.length === 1 ? "count waiting" : "counts waiting"}</span>
                </p>
                <dl className="mt-auto pt-1.5 text-sm tabular-nums">
                  <Row label="Short" tone={totals!.short.count ? "text-danger" : "text-ink"}>−{formatPeso(totals!.short.value)}</Row>
                  <Row label="Over" tone={totals!.over.count ? "text-pay-net" : "text-ink"}>+{formatPeso(totals!.over.value)}</Row>
                </dl>
              </>
            ) : (
              <div className="mt-1.5 text-sm">
                <p className="text-ink">Nothing waiting.</p>
                <p className="text-slate">Counts that don&apos;t match the stock show here.</p>
              </div>
            )}
          </ShortCard>
        )}
      </div>
    </section>
  );
}
