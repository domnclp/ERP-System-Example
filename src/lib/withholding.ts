import Decimal from "decimal.js";
import { peso, type Money } from "./money";

// The BIR semi-monthly withholding table (PAY-14): each version starts on a
// date and holds rows of from, fixed amount and percent over. Pure: no database.

export type WithholdingRow = { from: Decimal.Value; fixed: Decimal.Value; percent: Decimal.Value };
export type WithholdingTable = { id?: string; effectiveDate: string; rows: WithholdingRow[] };

/** The table in force on a date: the latest one started on or before it. */
export function withholdingOn(date: string, tables: WithholdingTable[]) {
  return tables
    .filter((t) => t.effectiveDate <= date)
    .reduce<WithholdingTable | null>((best, t) => (!best || t.effectiveDate > best.effectiveDate ? t : best), null);
}

/** Tax on one cutoff's taxable pay: the fixed amount plus the percent of the pay over the row's start. */
export function withholdingFor(table: WithholdingTable, taxable: Decimal.Value): Money {
  const pay = peso(taxable);
  const row = table.rows.filter((r) => pay.gte(r.from)).at(-1);
  return row ? peso(new Decimal(row.fixed).plus(pay.minus(row.from).times(row.percent).dividedBy(100))) : peso(0);
}

/** How the tax on taxable pay is worked out, for the payslip PDF: the BIR step it falls in. */
export function withholdingBasis(table: WithholdingTable, taxable: Decimal.Value, money: (v: Decimal) => string) {
  const pay = peso(taxable);
  const at = table.rows.findLastIndex((r) => pay.gte(r.from));
  const row = table.rows[at];
  if (!row || (new Decimal(row.fixed).isZero() && new Decimal(row.percent).isZero())) {
    const next = table.rows[at + 1];
    return next ? `${money(pay)} taxable pay, under ${money(new Decimal(next.from))}` : `${money(pay)} taxable pay`;
  }
  const fixed = new Decimal(row.fixed).isZero() ? "" : `${money(new Decimal(row.fixed))} + `;
  return `${money(pay)} taxable pay: ${fixed}${new Decimal(row.percent).toString()}% over ${money(new Decimal(row.from))}`;
}
