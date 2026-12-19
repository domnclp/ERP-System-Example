import { fullName } from "./names";
import { formatMinutes, LEAVE_LINES } from "./attendance";
import { AGENCIES } from "./contributions";
import { formatLongDate } from "./dates";
import { GOVERNMENT_LOAN_KINDS } from "./government-loans";
import { ADJUSTMENT_KIND_LABEL, SEPARATION_REASON_LABEL } from "./labels";
import { formatPeso, peso } from "./money";
import { type Payslip, contributionLine, leavePaid, nightWorking, overtimeWorking, premiumOf, regularNightWorking, taxDetail } from "./payslip";

// One payslip as display text, for the payslip page and the payslip peek
// (DES-11): every amount is formatted here, so the browser does no money maths.

export type SheetLine = { label: string; detail?: string; amount?: string; strong?: boolean };

export type PayslipSheet = {
  /** Final pay's heading (PAY-26), or null on any other payslip. */
  heading: string | null;
  /** Approval blockers, then warnings. */
  notices: string[];
  info: { label: string; value: string; note?: string }[];
  earnings: SheetLine[];
  deductions: SheetLine[];
  /** Said under the deductions, such as why the first cutoff took no contributions. */
  notes: string[];
  net: { amount: string; negative: boolean };
  /** Adjustments / others on this payslip and their total, or one line saying there are none. */
  adjustments: SheetLine[];
};

/** "Final pay · Resigned · Last day of work: September 2, 2026" on a final payslip (PAY-26), else null. */
export const finalPayHeading = (p: Pick<Payslip, "finalPay">) =>
  p.finalPay ? `Final pay · ${SEPARATION_REASON_LABEL[p.finalPay.reason]} · Last day of work: ${formatLongDate(p.finalPay.separatedOn)}` : null;

export function payslipSheet(
  e: { employee_no: string; first_name: string; last_name: string; name_extension: string | null; job_designation: string | null; departments: { name: string } | null },
  p: Payslip,
): PayslipSheet {
  const rate = p.dailyRate ? formatPeso(p.dailyRate) : "no rate";
  // Per-line amounts only when one rate covered the whole cutoff; otherwise each
  // day used its own rate and only the gross is meaningful.
  const at = (units: number) => (p.dailyRate && !p.rateChanged ? formatPeso(peso(p.dailyRate.times(units))) : undefined);
  const holidays = p.holidays.length ? ` (${p.holidays.map((h) => h.name).join(", ")})` : "";

  return {
    heading: finalPayHeading(p),
    notices: [...p.blockers, ...p.warnings],
    info: [
      { label: "Employee", value: `${fullName(e)} (${e.employee_no})` },
      { label: "Job designation", value: e.job_designation ?? "—" },
      { label: "Department", value: e.departments?.name ?? "—" },
      {
        label: "Daily rate",
        value: p.rateChanged ? `${rate} (changed in this cutoff)` : rate,
        ...(p.hourlyRate ? { note: `${formatPeso(p.hourlyRate)} an hour` } : {}),
      },
    ],
    earnings: [
      // Fixed pay's one line replaces the attendance lines (PAY-28).
      ...(p.payBasis === "fixed"
        ? [{ label: "Fixed days", detail: `${p.fixedDays} × ${rate}`, amount: formatPeso(p.earnings?.fixedDays ?? 0) }]
        : [
            { label: "Days worked", detail: `${p.daysWorked} × ${rate}`, amount: at(p.daysWorked) },
            { label: "Half days", detail: `${p.halfDays} × 0.5 × ${rate}`, amount: at(p.halfDays * 0.5) },
            ...LEAVE_LINES.filter((k) => !k.statutory || p[k.days]).map((k) =>
              leavePaid(p, k) ? { label: k.label, detail: `${p[k.days]} × ${rate}`, amount: at(p[k.days]) } : { label: k.label, detail: `${p[k.days]} ${p[k.days] === 1 ? "day" : "days"}`, amount: formatPeso(0) },
            ),
            { label: "Holidays", detail: `${p.holidays.length} × ${rate}${holidays}`, amount: at(p.holidays.length) },
            ...(p.premiumDays ? [{ label: "Premium", detail: `${p.premiumDays} ${p.premiumDays === 1 ? "day" : "days"} on a rest day or holiday, DOLE rates`, amount: formatPeso(premiumOf(p)) }] : []),
            ...(p.approvedOvertimeMinutes
              ? [
                  {
                    label: "Overtime",
                    detail: overtimeWorking(p, formatPeso),
                    amount: formatPeso(p.overtimePay),
                  },
                ]
              : []),
            ...(p.nightMinutes ? [{ label: "Night differential", detail: nightWorking(p), amount: formatPeso(p.nightDifferential) }] : []),
            ...(p.regularNightDifferential.isZero() ? [] : [{ label: "Night differential, regular hours", detail: regularNightWorking(p), amount: formatPeso(p.regularNightDifferential) }]),
          ]),
      ...(p.unusedLeaveDays
        ? [{ label: "Unused leave", detail: `${p.unusedLeaveDays} × ${rate}, service incentive leave not taken`, amount: formatPeso(p.earnings?.unusedLeave ?? 0) }]
        : []),
      // Final pay only (PAY-8).
      ...(p.earnings?.thirteenthMonth.isZero() === false
        ? [{ label: "13th month", detail: "Basic pay for the year so far ÷ 12", amount: formatPeso(p.earnings.thirteenthMonth) }]
        : []),
      { label: "Gross pay", detail: `${p.paidDays.toString()} paid days`, amount: formatPeso(p.gross), strong: true },
    ],
    deductions: [
      { label: "Cash advance (bale)", detail: `${p.baleDays.toString()} ${p.baleDays.equals(1) ? "day" : "days"} × ${rate}`, amount: formatPeso(p.bale) },
      ...AGENCIES.map(({ key, label }) => ({ label, detail: contributionLine(p, key, formatPeso).detail, amount: formatPeso(p[key]) })),
      { label: "Withholding tax", detail: taxDetail(p, formatPeso), amount: formatPeso(p.withholdingTax) },
      {
        label: "Late / undertime",
        // Payslips saved before PAY-13 was settled show their minutes as not deducted.
        detail:
          p.lateMinutes || p.undertimeMinutes
            ? `${formatMinutes(p.lateMinutes)} late, ${formatMinutes(p.undertimeMinutes)} undertime${p.lateUndertime.isZero() ? " · not deducted" : " at the hourly rate"}`
            : undefined,
        amount: formatPeso(p.lateUndertime),
      },
      ...p.governmentLoans.map((l) => ({ label: GOVERNMENT_LOAN_KINDS[l.kind].label, detail: l.notTaken.isZero() ? undefined : `${formatPeso(l.notTaken)} not taken`, amount: formatPeso(l.amount) })),
      { label: "Total deductions", amount: formatPeso(p.deductions), strong: true },
    ],
    notes: p.notes,
    net: { amount: formatPeso(p.net), negative: p.net.isNegative() },
    adjustments: p.adjustments.length
      ? [
          ...p.adjustments.map((a) => ({ label: ADJUSTMENT_KIND_LABEL[a.kind] ?? (a.amount.isNegative() ? "Deducted" : "Paid"), detail: a.reason, amount: formatPeso(a.amount) })),
          { label: "Total adjustments / others", amount: formatPeso(p.adjustmentTotal), strong: true },
        ]
      : [{ label: "No adjustments / others", amount: formatPeso(p.adjustmentTotal), strong: true }],
  };
}
