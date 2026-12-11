import { changeOf, formatPeso, type Money } from "@/lib/money";

// Net pay compared with the same half of last month, under net pay.
export function Comparison({ period, net, before }: { period: string; net: Money; before: Money }) {
  const { amount, percent } = changeOf(net, before);
  const tone = amount.isPositive() ? "text-pay-net" : "text-pay-less";
  return (
    <p className="text-right text-xs tabular-nums text-slate">
      {amount.isZero() ? (
        "No change"
      ) : (
        <span className={`whitespace-nowrap ${tone}`}>
          <span aria-hidden="true">{amount.isPositive() ? "▲" : "▼"}</span>
          <span className="sr-only">{amount.isPositive() ? "Up" : "Down"}</span> {formatPeso(amount.abs())}
          {percent ? ` (${percent.abs().toFixed(1)}%)` : null}
        </span>
      )}{" "}
      <span className="whitespace-nowrap">from {period}</span>
    </p>
  );
}
