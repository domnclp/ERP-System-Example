import { card, td, th } from "@/components/ui";
import { formatPeso } from "@/lib/money";
import { formatUnitCost, yearEndTotals } from "@/lib/year-end";
import type { Stockroom } from "./data";

type Line = { itemId: string; stockroom: Stockroom; item: string; unit: string; quantity: string; unitCost: string | null; totalCost: string };

const STOCKROOMS: Stockroom[] = ["Materials", "Office"];
const quantity = (value: string) => Number(value).toLocaleString("en-US", { maximumFractionDigits: 2 });

// INV-20: the Year-end list, a table per stockroom with its total, then the grand total. Items by name.
export function YearEndTables({ lines }: { lines: Line[] }) {
  const totals = yearEndTotals(lines);
  return (
    <div className="space-y-6">
      {STOCKROOMS.map((room) => {
        const these = lines.filter((l) => l.stockroom === room).toSorted((a, b) => a.item.localeCompare(b.item));
        return (
          <section key={room} aria-labelledby={`room-${room}`} className={`${card} overflow-x-auto`}>
            <h3 id={`room-${room}`} className="px-5 pt-4 pb-2 text-sm font-semibold text-ink">{room} stockroom</h3>
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-hairline">
                  <th scope="col" className={th}>Item</th>
                  <th scope="col" className={th}>Unit</th>
                  <th scope="col" className={`${th} text-right`}>Quantity</th>
                  <th scope="col" className={`${th} text-right`}>Unit cost</th>
                  <th scope="col" className={`${th} text-right`}>Total cost</th>
                </tr>
              </thead>
              <tbody>
                {these.length ? these.map((l) => (
                  <tr key={l.itemId} className="border-b border-rule">
                    <th scope="row" className={`${td} text-left font-medium text-ink`}>{l.item}</th>
                    <td className={`${td} text-slate`}>{l.unit}</td>
                    <td className={`${td} text-right tabular-nums`}>{quantity(l.quantity)}</td>
                    <td className={`${td} text-right tabular-nums`}>{l.unitCost ? formatUnitCost(l.unitCost) : <span className="text-danger">No unit cost</span>}</td>
                    <td className={`${td} text-right tabular-nums`}>{formatPeso(l.totalCost)}</td>
                  </tr>
                )) : (
                  <tr className="border-b border-rule"><td colSpan={5} className={`${td} text-slate`}>No stock at Dec 31.</td></tr>
                )}
              </tbody>
              <tfoot>
                <tr>
                  <th scope="row" colSpan={4} className={`${td} text-left font-semibold text-ink`}>{room} total</th>
                  <td className={`${td} text-right font-semibold tabular-nums text-ink`}>{formatPeso(totals[room])}</td>
                </tr>
              </tfoot>
            </table>
          </section>
        );
      })}
      <p className="flex justify-between px-5 text-base font-semibold text-ink">
        <span>Grand total</span><span className="tabular-nums">{formatPeso(totals.all)}</span>
      </p>
    </div>
  );
}
