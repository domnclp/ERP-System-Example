import Decimal from "decimal.js";
import { peso, sum, type Money } from "./money";
import { certificateFigures } from "./yearly";

// The Monthly withholding return (BIR 1601-C, January 2018 form), items 14 to
// 36, from one month's saved payslips (PAY-21). Pure.

type CertificatePayslip = Parameters<typeof certificateFigures>[0][number];

export type ReturnEmployee = {
  /** The employee's saved payslips from January to the month, each with its marked month (PAY-3). */
  payslips: (CertificatePayslip & { payMonth: string })[];
  /** The year's 13th-month payment (PAY-8), counted in December; null when there's none. */
  thirteenthMonthPayment: Decimal.Value | null;
};

export type ReturnItem = { no: number; label: string; amount: Money; fillIn?: true };

// The certificate's figures through a month. The 13th month counts only once
// paid: at final pay, or the year's payment by December 24 (PAY-8).
function through(e: ReturnEmployee, month: string) {
  const payment = month.slice(5, 7) === "12" ? (e.thirteenthMonthPayment ?? "0") : "0";
  const f = certificateFigures(e.payslips.filter((p) => p.payMonth <= month), payment);
  const x = f.exempt;
  return {
    compensation: f.gross.plus(f.adjustments).plus(f.thirteenth),
    minimumWage: x.minimumWage,
    mweExtras: x.holiday.plus(x.overtime).plus(x.nightDifferential),
    benefits: f.nonTaxableThirteenth,
    deMinimis: f.nonTaxableLeave,
    contributions: f.contributions,
    taxable: f.taxable,
    withheld: f.withheld,
  };
}

/**
 * One month's 1601-C. Each employee's figures are their year so far less their
 * year to the month before, so the 12 months add up to the year's Certificate
 * of Compensation (BIR 2316) and the part of the 13th month and other
 * benefits over ₱90,000 is taxable in the month it was paid. `month` is "2027-01-01".
 */
export function withholdingReturn(month: string, employees: ReturnEmployee[]) {
  const before = month.slice(5, 7) === "01" ? null : `${month.slice(0, 4)}-${String(Number(month.slice(5, 7)) - 1).padStart(2, "0")}-01`;
  const zero = { compensation: 0, minimumWage: 0, mweExtras: 0, benefits: 0, deMinimis: 0, contributions: 0, taxable: 0, withheld: 0 };
  const rows = employees
    .filter((e) => e.payslips.some((p) => p.payMonth === month))
    .map((e) => {
      const now = through(e, month);
      const then = before ? through(e, before) : zero;
      const diff = Object.fromEntries(Object.entries(now).map(([k, v]) => [k, peso(v.minus(then[k as keyof typeof then]))])) as typeof now;
      // Item 23: an employee other than a minimum wage earner with no tax withheld
      // so far this year is under the 0% bracket (₱250,000 a year).
      const notWithheld = !e.payslips.some((p) => p.payMonth === month && p.minimumWageEarner) && now.withheld.isZero();
      return { ...diff, notWithheld: notWithheld ? diff.taxable : new Decimal(0) };
    });
  const total = (k: keyof (typeof rows)[number]) => sum(rows.map((r) => r[k]));

  const i14 = total("compensation");
  const [i15, i16, i17, i18, i19] = [total("minimumWage"), total("mweExtras"), total("benefits"), total("deMinimis"), total("contributions")];
  const i22 = total("taxable");
  const i21 = peso(i14.minus(i22));
  // Non-taxable pay that isn't one of the named lines, such as an adjustment not ticked Taxable.
  const i20 = peso(i21.minus(sum([i15, i16, i17, i18, i19])));
  const i23 = total("notWithheld");
  const i25 = total("withheld");
  const z = new Decimal(0);
  const items: ReturnItem[] = [
    { no: 14, label: "Total Amount of Compensation", amount: i14 },
    { no: 15, label: "Statutory Minimum Wage for Minimum Wage Earners (MWEs)", amount: i15 },
    { no: 16, label: "Holiday Pay, Overtime Pay, Night Shift Differential Pay, Hazard Pay (for MWEs only)", amount: i16 },
    { no: 17, label: "13th Month Pay and Other Benefits", amount: i17 },
    { no: 18, label: "De Minimis Benefits", amount: i18 },
    { no: 19, label: "SSS, GSIS, PHIC, HDMF Mandatory Contributions & Union Dues (employee's share only)", amount: i19 },
    { no: 20, label: "Other Non-Taxable Compensation", amount: i20 },
    { no: 21, label: "Total Non-Taxable Compensation", amount: i21 },
    { no: 22, label: "Total Taxable Compensation", amount: i22 },
    { no: 23, label: "Less: Taxable compensation not subject to withholding tax (for employees, other than MWEs, receiving ₱250,000 and below for the year)", amount: i23 },
    { no: 24, label: "Net Taxable Compensation", amount: peso(i22.minus(i23)) },
    { no: 25, label: "Total Taxes Withheld", amount: i25 },
    { no: 26, label: "Add/(Less): Adjustment of Taxes Withheld from Previous Month/s", amount: z, fillIn: true },
    { no: 27, label: "Taxes Withheld for Remittance", amount: i25 },
    { no: 28, label: "Less: Tax Remitted in Return Previously Filed, if this is an amended return", amount: z, fillIn: true },
    { no: 29, label: "Other Remittances Made", amount: z, fillIn: true },
    { no: 30, label: "Total Tax Remittances Made", amount: z },
    { no: 31, label: "Tax Still Due/(Over-remittance)", amount: i25 },
    { no: 32, label: "Surcharge", amount: z, fillIn: true },
    { no: 33, label: "Interest", amount: z, fillIn: true },
    { no: 34, label: "Compromise", amount: z, fillIn: true },
    { no: 35, label: "Total Penalties", amount: z },
    { no: 36, label: "Total Amount Still Due/(Over-remittance)", amount: i25 },
  ];
  return { items, employees: rows.length, withheld: i25 };
}
