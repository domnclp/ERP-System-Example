import type { Column, Row } from "@/components/data-table";
import { missingGovIdFlag } from "@/lib/gov-ids";
import { EMPLOYEE_STATUS_PILLS, EMPLOYMENT_TYPE_COLOUR, EMPLOYMENT_TYPE_LABEL, SEPARATION_REASON_LABEL } from "@/lib/labels";
import { fullName, lastName } from "@/lib/names";
import { payslipSheet } from "@/lib/payslip-sheet";
import { sum } from "@/lib/money";
import { contributionsOnly, premiumOf } from "@/lib/payslip";
import { type PayslipRow } from "../../payslips";
import { PayslipReview } from "./payslip-peek";

const COLUMNS: Column[] = [
  { key: "name", label: "Employee", kind: "employee", link: "href", muted: "inactive", colour: "colour", status: "status", flag: "flag" },
  { key: "department", label: "Department", kind: "department", colour: "colour", filter: true, filterAll: "All departments", hide: "md" },
  { key: "type", label: "Employment type", kind: "department", colour: "typeColour", filter: true, filterAll: "All employment types" },
  { key: "status", label: "Status", kind: "pill", pills: EMPLOYEE_STATUS_PILLS, filter: true, filterOnly: true, filterAll: "All statuses" },
  { key: "rate", label: "Daily rate", kind: "money", align: "right", sub: "rateNote", average: true, hide: "md" },
  { key: "paidDays", label: "Paid days", kind: "number", align: "right", total: true },
  { key: "overtime", label: "Overtime", kind: "money", align: "right", dashZero: true, total: true, hide: "wide" },
  { key: "night", label: "Night diff.", kind: "money", align: "right", dashZero: true, total: true, hide: "wide" },
  { key: "premium", label: "Premium", kind: "money", align: "right", dashZero: true, total: true, hide: "wide" },
  { key: "leave", label: "Leave", kind: "money", align: "right", dashZero: true, total: true, hide: "wide" },
  { key: "gross", label: "Gross", kind: "money", align: "right", total: true },
  { key: "bale", label: "Cash advance", kind: "money", align: "right", sub: "baleNote", dashZero: true, total: true, hide: "md" },
  { key: "sss", label: "SSS", kind: "money", align: "right", total: true, hide: "2xl" },
  { key: "philhealth", label: "PhilHealth", kind: "money", align: "right", total: true, hide: "2xl" },
  { key: "pagibig", label: "Pag-IBIG", kind: "money", align: "right", total: true, hide: "2xl" },
  { key: "tax", label: "Withholding tax", kind: "money", align: "right", dashZero: true, total: true, hide: "2xl" },
  { key: "late", label: "Late / UT", kind: "money", align: "right", dashZero: true, total: true, hide: "wide" },
  { key: "loans", label: "Gov. loans", kind: "money", align: "right", dashZero: true, total: true, hide: "wide" },
  { key: "net", label: "Net pay", kind: "money", align: "right", strong: true, total: true },
];

// The payroll register: every payslip in the cutoff, with totals. A click on a
// row opens that employee's payslip in the peek beside it (DES-11).
export function RegisterSection({
  cutoff,
  rows,
  canExport,
}: {
  cutoff: { id: string; status: string };
  rows: PayslipRow[];
  canExport: boolean;
}) {
  const sheets = Object.fromEntries(
    rows.map(({ employee: e, payslip: p }) => [
      e.id,
      {
        name: `${e.first_name} ${lastName(e)}`,
        sheet: payslipSheet(e, p),
      },
    ]),
  );
  const data: Row[] = rows.map(({ employee: e, payslip: p }) => ({
    id: e.id,
    href: `/payroll/cutoffs/${cutoff.id}/payslips/${e.id}`,
    name: fullName(e),
    inactive: e.status !== "active",
    no: e.employee_no,
    flag:
      [
        ...(contributionsOnly(p)
          ? ["Contributions only"]
          : [p.finalPay && `Final pay · ${SEPARATION_REASON_LABEL[p.finalPay.reason]}`, (p.warnings.length || p.blockers.length) && "Needs a look"]),
        // Only regulars pay contributions and tax, so only their IDs are needed (REC-6, PAY-24).
        p.employmentType === "regular" && missingGovIdFlag(e),
      ]
        .filter(Boolean)
        .join(" · ") || null,
    look: p.warnings.length || p.blockers.length ? "yes" : null,
    department: e.departments?.name ?? null,
    colour: e.departments?.colour ?? null,
    job: e.job_designation,
    type: EMPLOYMENT_TYPE_LABEL[p.employmentType],
    typeColour: EMPLOYMENT_TYPE_COLOUR[p.employmentType],
    status: e.status,
    rate: p.dailyRate?.toFixed(2) ?? null,
    rateNote: p.rateChanged ? "changed" : null,
    paidDays: p.paidDays.toNumber(),
    overtime: p.overtimePay.toFixed(2),
    night: p.nightDifferential.plus(p.regularNightDifferential).toFixed(2),
    premium: premiumOf(p).toFixed(2),
    // Paid leave of every kind, plus December's unused-leave payout (PAY-9).
    leave: sum([p.earnings?.paidLeave ?? 0, p.earnings?.unusedLeave ?? 0]).toFixed(2),
    gross: p.gross.toFixed(2),
    bale: p.bale.toFixed(2),
    baleNote: p.bale.isZero() ? null : `${p.baleDays.toString()} d`,
    sss: p.sss.toFixed(2),
    philhealth: p.philhealth.toFixed(2),
    pagibig: p.pagibig.toFixed(2),
    tax: p.withholdingTax.toFixed(2),
    late: p.lateUndertime.toFixed(2),
    loans: sum(p.governmentLoans.map((l) => l.amount)).toFixed(2),
    net: p.net.toFixed(2),
  }));
  const warned = rows.filter((r) => r.payslip.warnings.length || r.payslip.blockers.length).length;
  const before = cutoff.status === "open" ? "sending for review" : cutoff.status === "in_review" ? "approving" : null;

  return (
    <section id="register" aria-label="Payroll register" className="scroll-mt-16">
      <PayslipReview
        table={{
          columns: COLUMNS,
          rows: data,
          warned,
          before,
          view: "Register",
          caption: "Payroll register",
          searchKeys: ["name", "no", "department", "job"],
        }}
        cutoffId={cutoff.id}
        sheets={sheets}
        canExport={canExport}
      />
    </section>
  );
}
