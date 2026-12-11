import Decimal from "decimal.js";
import { addDays, cutoffDays, type Holiday } from "./cutoffs";
import { peso, sum, type Money } from "./money";
import { rateOn, type RateRow } from "./rates";

// Maternity pay (PAY-27, RA 11210). Her full pay for the period is her daily
// rate on each working day in it, plus each regular holiday in it (on a rest
// day too), each at that day's rate. A special non-working day isn't paid.
// The salary differential is full pay less the SSS maternity benefit, never
// below ₱0. Null when a day in the period has no rate. Pure: no database.
export function maternityPay(p: {
  startsOn: string;
  days: number;
  restDays: number[];
  holidays: Holiday[];
  rates: RateRow[];
  benefit: Decimal.Value;
}): { fullPay: Money; differential: Money } | null {
  const { days } = cutoffDays(p.startsOn, addDays(p.startsOn, p.days - 1), p.restDays, p.holidays);
  const paid = days.filter((d) => d.kind === "work" || d.holiday?.kind === "regular");
  const rates = paid.map((d) => rateOn(d.date, p.rates)?.dailyRate);
  if (rates.some((r) => !r)) return null;
  const fullPay = sum(rates as Money[]);
  return { fullPay, differential: Decimal.max(0, fullPay.minus(peso(p.benefit))) };
}
