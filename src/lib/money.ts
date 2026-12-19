import Decimal from "decimal.js";

// All payroll math goes through Decimal; never JavaScript numbers.
// Amounts are Philippine pesos, rounded half-up to the centavo.
export type Money = Decimal;

export function peso(value: Decimal.Value): Money {
  return new Decimal(value).toDecimalPlaces(2, Decimal.ROUND_HALF_UP);
}

export function sum(values: Decimal.Value[]): Money {
  return peso(values.reduce<Decimal>((acc, v) => acc.plus(v), new Decimal(0)));
}

const formatter = new Intl.NumberFormat("en-PH", {
  style: "currency",
  currency: "PHP",
  minimumFractionDigits: 2,
});

export function formatPeso(value: Decimal.Value): string {
  return formatter.format(peso(value).toNumber());
}

/**
 * Each part's share of their total, in percent to one decimal, adding up to
 * exactly 100 (largest remainder). All zero when the total is zero.
 */
export function percentsOf(parts: Decimal.Value[]): Decimal[] {
  const total = parts.reduce<Decimal>((acc, v) => acc.plus(v), new Decimal(0));
  if (total.isZero()) return parts.map(() => new Decimal(0));
  const tenths = parts.map((v) => new Decimal(v).div(total).times(1000));
  const floors = tenths.map((t) => t.floor());
  let left = 1000 - floors.reduce((acc, f) => acc + f.toNumber(), 0);
  const byRemainder = tenths.map((t, i) => i).sort((a, b) => tenths[b]!.minus(floors[b]!).comparedTo(tenths[a]!.minus(floors[a]!)));
  for (const i of byRemainder) if (left-- > 0) floors[i] = floors[i]!.plus(1);
  return floors.map((f) => f.div(10));
}

/** The change from before to now, and as a percent of before to one decimal (null when before is ₱0). */
export function changeOf(now: Decimal.Value, before: Decimal.Value) {
  const amount = peso(new Decimal(now).minus(before));
  const base = new Decimal(before);
  return { amount, percent: base.isZero() ? null : amount.div(base.abs()).times(100).toDecimalPlaces(1, Decimal.ROUND_HALF_UP) };
}

const ONES = ["", "one", "two", "three", "four", "five", "six", "seven", "eight", "nine", "ten", "eleven", "twelve", "thirteen", "fourteen", "fifteen", "sixteen", "seventeen", "eighteen", "nineteen"];
const TENS = ["", "", "twenty", "thirty", "forty", "fifty", "sixty", "seventy", "eighty", "ninety"];
const SCALES = ["", " thousand", " million", " billion"];

// 0 to 999 in words: "nine hundred seventy-five".
function hundreds(n: number): string {
  const h = Math.floor(n / 100);
  const rest = n % 100;
  const tail = rest < 20 ? ONES[rest]! : `${TENS[Math.floor(rest / 10)]!}${rest % 10 ? `-${ONES[rest % 10]!}` : ""}`;
  return [h ? `${ONES[h]!} hundred` : "", tail].filter(Boolean).join(" ");
}

/**
 * An amount in words, as a form spells it out under the figure:
 * "Nine hundred seventy-five pesos and 38 centavos". The sign is left off.
 */
export function pesoInWords(value: Decimal.Value): string {
  const amount = peso(value).abs();
  let whole = amount.floor().toNumber();
  const centavos = amount.minus(amount.floor()).times(100).toNumber();
  const groups: string[] = [];
  for (let i = 0; whole > 0; i++, whole = Math.floor(whole / 1000)) {
    if (whole % 1000) groups.unshift(`${hundreds(whole % 1000)}${SCALES[i]!}`);
  }
  const pesos = groups.length ? `${groups.join(" ")} ${groups.join(" ") === "one" ? "peso" : "pesos"}` : "";
  const cents = centavos ? `${centavos} ${centavos === 1 ? "centavo" : "centavos"}` : "";
  const words = pesos && cents ? `${pesos} and ${cents}` : pesos || cents || "zero pesos";
  return words[0]!.toUpperCase() + words.slice(1);
}
