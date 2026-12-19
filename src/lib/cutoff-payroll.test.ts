import { describe, expect, it } from "vitest";
import { annualLeaveLeft, buildCutoffPayroll, cashedOutDays, summarize, type PayrollEmployee, type PayrollSnapshot } from "./cutoff-payroll";
import { attendanceTotals } from "./attendance-totals";
import { workDayOf } from "./attendance";
import { cutoffDays } from "./cutoffs";
import type { ContributionTable } from "./contributions";
import { formatPeso, peso, sum } from "./money";
import { contributionsOnly, fromSaved, paidOnly, taxDetail, toSaved } from "./payslip";
import { thirteenthMonth } from "./yearly";

const period = { start: "2026-11-16", end: "2026-11-30" };
const holidays = [{ date: "2026-11-30", name: "Bonifacio Day", kind: "regular" as const }];

const person = (id: string, over: Partial<PayrollEmployee> = {}): PayrollEmployee => ({
  id,
  first_name: id,
  last_name: id,
  name_extension: null,
  status: "active",
  employment_type: "regular",
  hire_date: "2020-01-01",
  // The database requires a last day of work for a separated employee.
  separated_on: over.status === "separated" ? "2026-11-15" : null,
  separation_reason: over.status === "separated" ? "resigned" : null,
  department_id: "dept",
  archived_at: null,
  ...over,
});

const zeroTable = (agency: string): ContributionTable => ({
  agency: agency as ContributionTable["agency"],
  effectiveDate: "2020-01-01",
  rows: [{ from: 0, to: null, employee: { kind: "percent", value: 0 }, employer: { kind: "percent", value: 0 }, ec: 0 }],
});
// 5% employee shares of the month's pay, so the split is easy to follow.
const fivePercent = (agency: string): ContributionTable => ({
  ...zeroTable(agency),
  rows: [{ from: 0, to: null, employee: { kind: "percent", value: 5 }, employer: { kind: "percent", value: 5 }, ec: 0 }],
});

// Present on every working day of the cutoff.
const present = () =>
  cutoffDays(period.start, period.end, [0], holidays)
    .days.filter((d) => d.kind === "work")
    .map((d) => ({ work_date: d.date, status: "present" as const, morning_in: "08:00", morning_out: "12:00", afternoon_in: "13:00", afternoon_out: "17:00", excused: false }));

function snapshot(over: Partial<PayrollSnapshot<PayrollEmployee>> = {}): PayrollSnapshot<PayrollEmployee> {
  return {
    period,
    holidaysBefore: "9999-12-31",
    settings: {
      rest_days: [0],
      work_start: "08:00:00",
      work_end: "17:00:00",
      morning_end: "12:00:00",
      afternoon_start: "13:00:00",
      morning_break_start: "10:00:00",
      morning_break_end: "10:00:00",
      afternoon_break_start: "15:00:00",
      afternoon_break_end: "15:00:00",
      grace_minutes: 15,
      night_differential_percent: 10,
    },
    holidays,
    attendance: { days: new Map(), bale: new Map(), overtime: new Map() },
    // A first cutoff with ₱0 shares, so contributions stay out of the way.
    contributions: { half: "first", tables: ["sss", "philhealth", "pagibig"].map(zeroTable), on: "2026-11-01", takenOn: null },
    withholdingTables: [],
    employees: [],
    adjustments: [],
    ...over,
    minimumWages: over.minimumWages ?? [],
    // Everyone with a department earns ₱850, unless the test gives rates.
    rates: over.rates ?? new Map((over.employees ?? []).filter((e) => e.department_id).map((e) => [e.id, [{ dailyRate: "850.00", effectiveDate: "2020-01-01" }]])),
  };
}

const ids = (p: ReturnType<typeof buildCutoffPayroll>) => p.rows.map((r) => r.employee.id);

describe("buildCutoffPayroll", () => {
  it("pays only approved overtime minutes and waives late and undertime independently", () => {
    const day = (work_date: string, time_in: string, time_out: string) => ({
      work_date, status: "present" as const, morning_in: time_in, morning_out: "12:00", afternoon_in: "13:00", afternoon_out: time_out, excused: false,
    });
    const p = buildCutoffPayroll(snapshot({
      employees: [person("employee")],
      attendance: {
        days: new Map([["employee", [
          { ...day("2026-11-16", "08:30", "16:30"), late_decision: "waived", undertime_decision: "with_deduction" },
          { ...day("2026-11-17", "08:45", "16:30"), late_decision: "not_approved", undertime_decision: "waived" },
          { ...day("2026-11-18", "07:00", "21:34"), overtime_decision: "approved", overtime_minutes: 90 },
          { ...day("2026-11-19", "08:00", "21:34"), overtime_decision: "rejected" },
          day("2026-11-20", "08:00", "21:34"),
        ]]]),
        bale: new Map(),
        overtime: new Map(),
      },
    }));
    expect(p.rows[0].payslip.lateMinutes).toBe(45);
    expect(p.rows[0].payslip.undertimeMinutes).toBe(30);
    expect(p.rows[0].payslip.approvedOvertimeMinutes).toBe(90);
  });

  it("deducts waiting and approved cash advances and leaves out rejected advances", () => {
    const p = buildCutoffPayroll(snapshot({
      employees: [person("employee")],
      attendance: {
        days: new Map([["employee", present()]]),
        bale: new Map([["employee", [
          { days: 1, decision: null },
          { days: 2, decision: "approved" },
          { days: 4, decision: "rejected" },
        ]]]),
        overtime: new Map(),
      },
    }));
    expect(p.rows[0].payslip.bale.toFixed(2)).toBe("2550.00");
  });

  it("pays out unused service incentive leave to everyone still on the payroll, only when given the year's leave", () => {
    const people = [person("reg"), person("left", { status: "separated" }), person("contract", { employment_type: "contractual" }), person("used-up")];
    const days = new Map(people.map((e) => [e.id, present()]));
    const annualLeave = new Map([
      ["reg", { allowed: 5, used: 2 }],
      ["left", { allowed: 5, used: 0 }],
      ["contract", { allowed: 5, used: 0 }],
      ["used-up", { allowed: 5, used: 5 }],
    ]);
    const unused = (p: ReturnType<typeof buildCutoffPayroll>) => Object.fromEntries(p.rows.map((r) => [r.employee.id, r.payslip.unusedLeaveDays]));
    const december = buildCutoffPayroll(snapshot({ employees: people, attendance: { days, bale: new Map(), overtime: new Map() }, annualLeave }));
    expect(unused(december)).toEqual({ reg: 3, left: 0, contract: 5, "used-up": 0 });
    expect(december.rows.find((r) => r.employee.id === "reg")!.payslip.earnings!.unusedLeave.toFixed(2)).toBe("2550.00");
    // Any other cutoff gets no service incentive leave figures, so pays nothing out.
    const other = buildCutoffPayroll(snapshot({ employees: people, attendance: { days, bale: new Map(), overtime: new Map() } }));
    expect(Object.values(unused(other))).toEqual([0, 0, 0, 0]);
  });

  it("pays a separated employee only when something is entered for them", () => {
    const p = buildCutoffPayroll(
      snapshot({
        employees: [person("final-pay", { status: "separated" }), person("gone", { status: "separated" }), person("bale", { status: "separated" }), person("fixed", { status: "separated" })],
        attendance: { days: new Map([["final-pay", present().slice(0, 3)]]), bale: new Map([["bale", [{ days: 1 }]]]), overtime: new Map() },
        adjustments: [{ employee_id: "fixed", amount: "500", reason: "Missed day" }],
      }),
    );
    expect(ids(p)).toEqual(["bale", "final-pay", "fixed"]);
  });

  it("leaves archived employees out", () => {
    const p = buildCutoffPayroll(snapshot({ employees: [person("here"), person("archived", { archived_at: "2026-11-01T00:00:00Z" })] }));
    expect(ids(p)).toEqual(["here"]);
  });

  it("gives no payslip to an employee hired after the period end (PAY-19)", () => {
    const p = buildCutoffPayroll(snapshot({ employees: [person("on-end", { hire_date: "2026-11-30" }), person("day-after", { hire_date: "2026-12-01" })] }));
    expect(ids(p)).toEqual(["on-end"]);
  });

  it("still pays an employee hired after the period end who has days entered, so no pay is lost", () => {
    const p = buildCutoffPayroll(snapshot({
      employees: [person("wrong-hire-date", { hire_date: "2026-12-01" })],
      attendance: { days: new Map([["wrong-hire-date", present().slice(0, 1)]]), bale: new Map(), overtime: new Map() },
    }));
    expect(ids(p)).toEqual(["wrong-hire-date"]);
  });

  it("pays no holiday before the hire date", () => {
    const p = buildCutoffPayroll(snapshot({
      employees: [person("old"), person("new", { hire_date: "2026-11-25" })],
      holidays: [{ date: "2026-11-20", name: "A holiday", kind: "regular" }],
    }));
    const holidaysOf = (id: string) => p.rows.find((r) => r.employee.id === id)!.payslip.holidays.length;
    expect(holidaysOf("old")).toBe(1);
    expect(holidaysOf("new")).toBe(0);
  });

  it("blocks approval on a missing rate, and only warns on a missing table", () => {
    const p = buildCutoffPayroll(
      snapshot({
        employees: [person("no-rate", { department_id: null }), person("paid")],
        attendance: { days: new Map([["no-rate", present()], ["paid", present()]]), bale: new Map(), overtime: new Map() },
        contributions: { half: "month_end", tables: [], on: "2026-11-01", first: null },
      }),
    );
    expect(p.summary.blocked.map((e) => e.id)).toEqual(["no-rate"]);
    const paid = p.rows.find((r) => r.employee.id === "paid")!.payslip;
    expect(paid.blockers).toEqual([]);
    expect(paid.warnings.some((w) => w.startsWith("No SSS table"))).toBe(true);
    expect(p.summary.needsALook).toBe(2);
  });

  it("counts payslips and who is expected to attend", () => {
    const p = buildCutoffPayroll(
      snapshot({
        employees: [
          person("active"),
          person("on-leave", { status: "on_leave" }),
          person("hired-later", { hire_date: "2026-12-01" }),
          person("final-pay", { status: "separated" }),
        ],
        attendance: { days: new Map([["final-pay", present().slice(0, 2)]]), bale: new Map(), overtime: new Map() },
      }),
    );
    expect(p.summary.payslipCount).toBe(3);
    expect(p.summary.expectedToAttend).toEqual(["active", "on-leave"]);
  });

  it("adds the summary up from the payslips to the centavo", () => {
    const p = buildCutoffPayroll(
      snapshot({
        employees: [person("a"), person("b"), person("c")],
        attendance: { days: new Map([["a", present()], ["b", present().slice(0, 5)]]), bale: new Map([["b", [{ days: 1.5 }]]]), overtime: new Map() },
        adjustments: [{ employee_id: "c", amount: "-120.50", reason: "Overpaid" }],
      }),
    );
    const s = p.summary;
    for (const key of ["gross", "deductions", "adjustmentTotal", "net"] as const) {
      const total = sum(p.rows.map((r) => r.payslip[key]));
      expect((key === "adjustmentTotal" ? s.adjustments : s[key]).toFixed(2)).toBe(total.toFixed(2));
    }
    expect(s.net.toFixed(2)).toBe(s.gross.minus(s.deductions).plus(s.adjustments).toFixed(2));
  });

  it("pays the bale and overtime the Attendance table's totals show", () => {
    const days = [{ ...present()[0], overtime_decision: "approved", overtime_minutes: 90 }, ...present().slice(1)];
    const bale = [{ days: 1, decision: null }, { days: 0.5, decision: "approved" }, { days: 4, decision: "rejected" }];
    const overtime = [{ minutes: 60, status: "approved", work_date: "2026-11-17" }];
    const s = snapshot({ employees: [person("a")], attendance: { days: new Map([["a", days]]), bale: new Map([["a", bale]]), overtime: new Map([["a", overtime]]) } });
    const t = attendanceTotals({ days, bale, overtime }, workDayOf(s.settings), false);
    const slip = buildCutoffPayroll(s).rows[0]!.payslip;
    expect(slip.bale.toFixed(2)).toBe(t.baleDays.times(850).toFixed(2));
    expect(slip.approvedOvertimeMinutes).toBe(t.approvedOvertimeMinutes);
  });

  it("pays approved overtime only", () => {
    const p = buildCutoffPayroll(
      snapshot({
        employees: [person("a")],
        attendance: {
          days: new Map([["a", present()]]),
          bale: new Map(),
          overtime: new Map([["a", [{ minutes: 60, status: "approved", work_date: "2026-11-17" }, { minutes: 120, status: "pending", work_date: "2026-11-18" }, { minutes: 60, status: "rejected", work_date: "2026-11-19" }]]]),
        },
      }),
    );
    // 850 / 8 = 106.25 an hour; 1 approved hour x 125% = 132.8125.
    expect(p.rows[0]!.payslip.overtimePay.toFixed(2)).toBe("132.81");
  });

  it("has a month-end draft wait for an earlier cutoff that isn't approved", () => {
    const p = buildCutoffPayroll(
      snapshot({
        employees: [person("a")],
        attendance: { days: new Map([["a", present()]]), bale: new Map(), overtime: new Map() },
        contributions: { waitsFor: "Nov 1–15" },
      }),
    );
    const slip = p.rows[0]!.payslip;
    expect([slip.sss, slip.philhealth, slip.pagibig].map((x) => x.toFixed(2))).toEqual(["0.00", "0.00", "0.00"]);
    expect(slip.warnings[0]).toMatch(/^Contributions and withholding tax wait for Nov 1–15/);
  });

  describe("who the month end pays (PAY-4)", () => {
    const build = (employees: PayrollEmployee[], days: string[]) =>
      buildCutoffPayroll(
        snapshot({
          employees,
          attendance: { days: new Map(days.map((id) => [id, present()])), bale: new Map(), overtime: new Map() },
          contributions: {
            half: "month_end",
            tables: ["sss", "philhealth", "pagibig"].map(fivePercent),
            on: "2026-11-01",
            first: {
              label: "Nov 1–15",
              took: new Map([
                ["stayed", { gross: "10000", sss: "250", pagibig: "500" }],
                ["juan", { gross: "4000", sss: "100", pagibig: "200" }],
                ["final", { gross: "4000", sss: "100", pagibig: "200" }],
                ["unpaid", { gross: "0", sss: "0", pagibig: "0" }],
              ]),
            },
          },
        }),
      );
    const p = build(
      [
        person("stayed"),
        person("juan", { status: "separated" }),
        person("hired"),
        person("gone", { status: "separated" }),
        person("final", { status: "separated" }),
        person("unpaid", { status: "separated" }),
      ],
      ["stayed", "hired", "final"],
    );
    const slip = (id: string) => p.rows.find((r) => r.employee.id === id)!.payslip;

    it("pays everyone on the first cutoff, and a leaver with nothing entered gets a Contributions only payslip", () => {
      // gone left before the month's first cutoff; unpaid had no pay on it.
      expect(ids(p)).toEqual(["final", "hired", "juan", "stayed"]);
      expect(p.rows.filter((r) => contributionsOnly(r.payslip)).map((r) => r.employee.id)).toEqual(["juan"]);
    });

    it("keeps a leaver on the month end when a taxable deduction took their first cutoff's pay out of the base", () => {
      const took = new Map([["juan", { gross: "-500", adjusted: "-4500", sss: "0", pagibig: "0" }]]);
      const month = buildCutoffPayroll(
        snapshot({
          employees: [person("juan", { status: "separated" })],
          contributions: { half: "month_end", tables: ["sss", "philhealth", "pagibig"].map(fivePercent), on: "2026-11-01", first: { label: "Nov 1–15", took } },
        }),
      );
      expect(ids(month)).toEqual(["juan"]);
    });

    it("leaves Juan's Contributions only payslip out of the register and payout list", () => {
      expect(paidOnly(p.rows).map((r) => r.employee.id)).toEqual(["final", "hired", "stayed"]);
    });

    it("works out Juan's month on the first cutoff's pay, takes nothing, and saves what wasn't taken", () => {
      // Left on the 10th: ₱4,000 owes SSS ₱200 and Pag-IBIG ₱200, PhilHealth 5% of ₱850 × 313 ÷ 12 = ₱1,108.54; the first took 100 and 200.
      const j = slip("juan");
      expect([j.gross, j.net, j.sss, j.philhealth, j.pagibig].map((x) => x.toFixed(2))).toEqual(["0.00", "0.00", "0.00", "0.00", "0.00"]);
      expect(Object.values(j.employer).map((x) => x.toFixed(2))).toEqual(["200.00", "1108.54", "200.00", "0.00"]);
      expect(Object.values(j.notTaken!).map((x) => x.toFixed(2))).toEqual(["100.00", "1108.54", "0.00"]);
      expect(p.summary.notTaken.map((n) => n.employee.id)).toEqual(["juan"]);
      expect(j.blockers).toEqual([]);
    });

    it("leaves everyone else as before", () => {
      // Stayed: 12 days and Bonifacio Day at ₱850 = ₱11,050, so a ₱21,050 month; SSS 1,052.50 − 250.
      const s = slip("stayed");
      expect(s.contributionBase?.toFixed(2)).toBe("21050.00");
      expect([s.sss, s.pagibig].map((x) => x.toFixed(2))).toEqual(["802.50", "552.50"]);
      expect(s.notTaken).toBeNull();
      // Hired mid-month: the month is this cutoff's ₱11,050 alone.
      expect(slip("hired").contributionBase?.toFixed(2)).toBe("11050.00");
      // A leaver with final pay entered here: a normal payslip.
      expect(slip("final").gross.greaterThan(0)).toBe(true);
    });
  });

  describe("wage differential", () => {
    // The minimum goes from ₱645 to ₱695 on Nov 10, inside Nov 1–15.
    const day = (work_date: string, status: "present" | "half_day" = "present") => ({
      work_date, status, morning_in: "08:00", morning_out: "12:00", afternoon_in: status === "present" ? "13:00" : null, afternoon_out: status === "present" ? "17:00" : null, excused: false,
    });
    const previous = {
      period: { start: "2026-11-01", end: "2026-11-15" },
      holidays: [],
      attendance: {
        // Nov 9 is before the new minimum, so it doesn't count.
        days: new Map(["reg", "part"].map((id) => [id, [day("2026-11-09"), day("2026-11-10"), day("2026-11-11"), day("2026-11-12"), day("2026-11-13"), day("2026-11-14", "half_day")]])),
        bale: new Map(),
        overtime: new Map([["reg", [{ minutes: 60, status: "approved", work_date: "2026-11-09" }, { minutes: 120, status: "approved", work_date: "2026-11-12" }]]]),
      },
    };
    const build = () =>
      buildCutoffPayroll(
        snapshot({
          employees: [person("reg"), person("part", { employment_type: "project_based" })],
          rates: new Map([["reg", [{ dailyRate: "645", effectiveDate: "2020-01-01" }]], ["part", [{ dailyRate: "600", effectiveDate: "2020-01-01" }]]]),
          minimumWages: [{ dailyRate: "645", effectiveDate: "2026-01-01" }, { dailyRate: "695", effectiveDate: "2026-11-10" }],
          previous,
        }),
      );

    it("pays every unit from the start day at the difference, on the next cutoff", () => {
      // 4.5 days × ₱50 = ₱225, plus 2 overtime hours × ₱50 ÷ 8 × 125% = ₱15.63.
      const reg = build().rows.find((r) => r.employee.id === "reg")!.payslip;
      expect(reg.adjustments).toEqual([
        { amount: peso("240.63"), reason: "Minimum wage ₱695.00 from Nov 10: 4.5 days and 2 overtime hours at ₱50.00 more.", kind: "wage_differential", taxable: true },
      ]);
    });

    it("goes by the type on the previous cutoff's saved payslip, when there is one", () => {
      const types = new Map([["reg", "contractual"], ["part", "regular"]]);
      const p = buildCutoffPayroll(
        snapshot({
          employees: [person("reg"), person("part", { employment_type: "project_based" })],
          rates: new Map([["reg", [{ dailyRate: "645", effectiveDate: "2020-01-01" }]], ["part", [{ dailyRate: "600", effectiveDate: "2020-01-01" }]]]),
          minimumWages: [{ dailyRate: "645", effectiveDate: "2026-01-01" }, { dailyRate: "695", effectiveDate: "2026-11-10" }],
          previous: { ...previous, types },
        }),
      );
      const adjustments = (id: string) => p.rows.find((r) => r.employee.id === id)!.payslip.adjustments;
      // Made regular after working those days as contractual: nothing.
      expect(adjustments("reg")).toEqual([]);
      // Regular then, project-based now: still owed. 4.5 days × ₱95 = ₱427.50.
      expect(adjustments("part")).toEqual([
        { amount: peso("427.50"), reason: "Minimum wage ₱695.00 from Nov 10: 4.5 days at ₱95.00 more.", kind: "wage_differential", taxable: true },
      ]);
    });

    it("pays no project-based employee, and adds nothing on a cutoff that isn't the next one (owner, 2026-12-16)", () => {
      expect(build().rows.find((r) => r.employee.id === "part")!.payslip.adjustments).toEqual([]);
      const later = buildCutoffPayroll(snapshot({ employees: [person("reg")], minimumWages: [{ dailyRate: "695", effectiveDate: "2026-11-10" }], previous: { ...previous, period: { start: "2026-10-16", end: "2026-10-31" } } }));
      expect(later.rows[0]!.payslip.adjustments).toEqual([]);
    });

    it("doesn't pay a regular holiday on the start day after an absence just before it (PAY-17)", () => {
      const withHoliday = (nov9: "present" | "absent") =>
        buildCutoffPayroll(
          snapshot({
            employees: [person("reg")],
            rates: new Map([["reg", [{ dailyRate: "645", effectiveDate: "2020-01-01" }]]]),
            minimumWages: [{ dailyRate: "645", effectiveDate: "2026-01-01" }, { dailyRate: "695", effectiveDate: "2026-11-10" }],
            previous: {
              ...previous,
              holidays: [{ date: "2026-11-10", name: "Holiday", kind: "regular" }],
              attendance: { days: new Map([["reg", [{ ...day("2026-11-09"), status: nov9 }, day("2026-11-11")]]]), bale: new Map(), overtime: new Map() },
            },
          }),
        ).rows[0]!.payslip.adjustments.map((a) => a.amount.toFixed(2));
      // Present Nov 9: the holiday and Nov 11 at ₱50 more. Absent: Nov 11 only.
      expect(withHoliday("present")).toEqual(["100.00"]);
      expect(withHoliday("absent")).toEqual(["50.00"]);
    });

    it("holds a regular below the minimum back from approval, and no contractual", () => {
      const p = buildCutoffPayroll(snapshot({ employees: [person("reg"), person("con", { employment_type: "contractual" })], minimumWages: [{ dailyRate: "900", effectiveDate: "2026-01-01" }] }));
      expect(Object.fromEntries(p.rows.map((r) => [r.employee.id, r.payslip.blockers]))).toEqual({ reg: ["Their ₱850.00 daily rate is below the ₱900.00 minimum wage. Raise it first."], con: [] });
    });

    it("pays a regular on fixed pay each day from the start day that isn't a rest day (PAY-28)", () => {
      // Nov 10 to 15, less Sunday Nov 15: 5 days × ₱50, whatever was attended.
      const p = buildCutoffPayroll(
        snapshot({
          employees: [person("reg")],
          rates: new Map([["reg", [{ dailyRate: "645", effectiveDate: "2020-01-01" }]]]),
          minimumWages: [{ dailyRate: "645", effectiveDate: "2026-01-01" }, { dailyRate: "695", effectiveDate: "2026-11-10" }],
          previous,
          payBasis: new Map([["reg", [{ basis: "fixed", startDate: "2026-11-01" }]]]),
        }),
      );
      expect(p.rows[0]!.payslip.adjustments).toEqual([
        { amount: peso("250.00"), reason: "Minimum wage ₱695.00 from Nov 10: 5 days at ₱50.00 more.", kind: "wage_differential", taxable: true },
      ]);
      // Hired Thu Nov 12: Nov 12 to 14 only.
      const hire = buildCutoffPayroll(
        snapshot({
          employees: [person("reg", { hire_date: "2026-11-12" })],
          rates: new Map([["reg", [{ dailyRate: "645", effectiveDate: "2020-01-01" }]]]),
          minimumWages: [{ dailyRate: "645", effectiveDate: "2026-01-01" }, { dailyRate: "695", effectiveDate: "2026-11-10" }],
          previous,
          payBasis: new Map([["reg", [{ basis: "fixed", startDate: "2026-11-01" }]]]),
        }),
      );
      expect(hire.rows[0]!.payslip.adjustments.map((a) => a.amount.toFixed(2))).toEqual(["150.00"]);
      // On maternity leave from Fri Nov 13 in the previous cutoff: Nov 10 to 12 only.
      const leave = buildCutoffPayroll(
        snapshot({
          employees: [person("reg")],
          rates: new Map([["reg", [{ dailyRate: "645", effectiveDate: "2020-01-01" }]]]),
          minimumWages: [{ dailyRate: "645", effectiveDate: "2026-01-01" }, { dailyRate: "695", effectiveDate: "2026-11-10" }],
          previous: { ...previous, maternity: new Map([["reg", [{ start: "2026-11-13", end: "2027-02-25" }]]]) },
          payBasis: new Map([["reg", [{ basis: "fixed", startDate: "2026-11-01" }]]]),
        }),
      );
      expect(leave.rows[0]!.payslip.adjustments.map((a) => a.amount.toFixed(2))).toEqual(["150.00"]);
    });
  });
});

// PAY-28: a regular on fixed pay is paid the daily rate × 13 on every full
// cutoff, whatever they attend. 16–30 Nov 2026 has Bonifacio Day on Nov 30.
describe("fixed pay (PAY-28)", () => {
  const fixed = new Map([["boss", [{ basis: "fixed" as const, startDate: "2026-11-16" }]]]);
  // Absent three days, late one, 2 h overtime approved, and worked Sunday Nov 22.
  const patchy = () => {
    const days = present().filter((d) => !["2026-11-17", "2026-11-18", "2026-11-19"].includes(d.work_date));
    days[0] = { ...days[0]!, morning_in: "09:30" };
    return [
      ...days,
      { work_date: "2026-11-22", status: "present" as const, morning_in: "08:00", morning_out: "12:00", afternoon_in: "13:00", afternoon_out: "17:00", excused: false },
      { work_date: "2026-11-24", status: "absent" as const, morning_in: null, morning_out: null, afternoon_in: null, afternoon_out: null, excused: false },
    ];
  };
  const tables = ["sss", "philhealth", "pagibig"].map(fivePercent);
  const build = (over: Partial<PayrollSnapshot<PayrollEmployee>> = {}) =>
    buildCutoffPayroll(
      snapshot({
        employees: [person("boss"), person("staff")],
        attendance: {
          days: new Map([["boss", patchy()], ["staff", present()]]),
          bale: new Map(),
          overtime: new Map([["boss", [{ minutes: 120, status: "approved", work_date: "2026-11-20" }]]]),
        },
        payBasis: fixed,
        contributions: { half: "month_end", tables, on: "2026-11-01", first: null },
        withholdingTables: [{ effectiveDate: "2023-01-01", rows: [{ from: 0, fixed: 0, percent: 10 }] }],
        ...over,
      }),
    );
  const slipOf = (p: ReturnType<typeof buildCutoffPayroll>, id: string) => p.rows.find((r) => r.employee.id === id)!.payslip;

  it("pays 13 days at the daily rate with absences and a holiday", () => {
    const boss = slipOf(build(), "boss");
    expect(boss).toMatchObject({ payBasis: "fixed", fixedDays: 13, daysWorked: 0, halfDays: 0, premiumDays: 0, holidays: [] });
    expect([boss.earnings!.fixedDays, boss.gross, boss.basicPay].map((x) => x.toFixed(2))).toEqual(["11050.00", "11050.00", "11050.00"]);
    expect(boss.paidDays.toString()).toBe("13");
    const parts = Object.values(boss.earnings!).reduce((a, v) => a.plus(v), peso(0));
    expect(parts.toFixed(2)).toBe(boss.gross.toFixed(2));
  });

  it("adds no overtime, premium or night differential, and takes no late or undertime", () => {
    const boss = slipOf(build(), "boss");
    expect([boss.overtimePay, boss.nightDifferential, boss.regularNightDifferential, boss.lateUndertime].map((x) => x.toFixed(2))).toEqual(["0.00", "0.00", "0.00", "0.00"]);
    expect([boss.lateMinutes, boss.undertimeMinutes, boss.approvedOvertimeMinutes]).toEqual([0, 0, 0]);
  });

  it("takes contributions and tax as for a regular on the same pay", () => {
    // Staff is present every working day and paid Bonifacio Day: 13 days too.
    const p = build();
    const figures = (id: string) => {
      const s = slipOf(p, id);
      return [s.gross, s.sss, s.philhealth, s.pagibig, s.taxablePay!, s.withholdingTax, s.net].map((x) => x.toFixed(2));
    };
    expect(figures("boss")).toEqual(figures("staff"));
    expect(slipOf(p, "boss").sss.toFixed(2)).toBe("552.50");
  });

  it("prices the bale at days × the daily rate and still checks the minimum wage", () => {
    const boss = slipOf(
      build({ attendance: { days: new Map(), bale: new Map([["boss", [{ days: 2 }]]]), overtime: new Map() }, minimumWages: [{ dailyRate: "900", effectiveDate: "2026-01-01" }] }),
      "boss",
    );
    expect(boss.bale.toFixed(2)).toBe("1700.00");
    expect(boss.blockers).toEqual(["Their ₱850.00 daily rate is below the ₱900.00 minimum wage. Raise it first."]);
  });

  it("leaves them out of expected to attend, and never blocks them for missing attendance", () => {
    const p = build({ attendance: { days: new Map(), bale: new Map(), overtime: new Map() } });
    expect(p.summary.expectedToAttend).toEqual(["staff"]);
    expect(ids(p)).toEqual(["boss", "staff"]);
    expect(slipOf(p, "boss").blockers).toEqual([]);
    expect(slipOf(p, "boss").gross.toFixed(2)).toBe("11050.00");
    // Saved, the summary reads the pay basis off the payslip.
    const saved = p.rows.map((r) => ({ ...r, payslip: fromSaved(JSON.parse(JSON.stringify(toSaved(r.payslip)))) }));
    expect(summarize(saved, [person("boss"), person("staff")], period).expectedToAttend).toEqual(["staff"]);
  });

  it("pays no fixed days on a cutoff after their last day of work, or before their hire date", () => {
    // Left Nov 15, final pay already made: a later correction pays only itself.
    const p = build({
      employees: [person("boss", { status: "separated", separated_on: "2026-11-14" }), person("new", { hire_date: "2026-12-01" })],
      attendance: { days: new Map(), bale: new Map(), overtime: new Map() },
      payBasis: new Map([["boss", [{ basis: "fixed", startDate: "2026-11-01" }]], ["new", [{ basis: "fixed", startDate: "2026-11-16" }]]]),
      adjustments: [{ employee_id: "boss", amount: "500", reason: "Missed day" }, { employee_id: "new", amount: "100", reason: "Early start" }],
    });
    for (const id of ["boss", "new"]) {
      expect(slipOf(p, id)).toMatchObject({ payBasis: "fixed", fixedDays: 0 });
      expect(slipOf(p, id).gross.toFixed(2)).toBe("0.00");
    }
  });

  it("pays a hire mid-cutoff each day from the hire date that isn't a rest day", () => {
    // Wed Nov 25 to Mon Nov 30, less Sunday Nov 29.
    const boss = slipOf(build({ employees: [person("boss", { hire_date: "2026-11-25" })] }), "boss");
    expect(boss).toMatchObject({ payBasis: "fixed", fixedDays: 5 });
    expect(boss.gross.toFixed(2)).toBe("4250.00");
  });

  it("pays a leaver's final cutoff up to the separation date, with the rest of final pay and no unused leave (PAY-26)", () => {
    // Last day Fri Nov 20: Nov 16 to 20.
    const p = build({
      employees: [person("boss", { status: "separated", separated_on: "2026-11-20" })],
      finalPay: new Set(["boss"]),
      annualLeave: new Map([["boss", { allowed: 5, used: 0 }]]),
    });
    const boss = slipOf(p, "boss");
    expect(boss).toMatchObject({ payBasis: "fixed", fixedDays: 5, unusedLeaveDays: 0 });
    expect(boss.finalPay).not.toBeNull();
    expect(boss.basicPay.toFixed(2)).toBe("4250.00");
    expect(boss.earnings!.thirteenthMonth.toFixed(2)).toBe(thirteenthMonth(["4250.00"]).amount.toFixed(2));
    expect(boss.gross.toFixed(2)).toBe(peso(4250).plus(boss.earnings!.thirteenthMonth).toFixed(2));
  });

  it("takes maternity leave days that aren't rest days off the 13, and leaves the salary differential as it is (PAY-27)", () => {
    // On leave from Mon Nov 23: Nov 16 to 21 are left.
    const differential = { employee_id: "boss", amount: "6000", reason: "Salary differential, maternity leave", maternity_leave_period_id: "m1" };
    const boss = slipOf(build({ maternity: new Map([["boss", [{ start: "2026-11-23", end: "2027-03-22" }]]]), adjustments: [differential] }), "boss");
    expect(boss.fixedDays).toBe(6);
    expect(boss.earnings!.fixedDays.toFixed(2)).toBe("5100.00");
    expect(boss.adjustments.map((a) => [a.amount.toFixed(2), a.reason])).toEqual([["6000.00", "Salary differential, maternity leave"]]);
  });

  it("pays no unused service incentive leave on December's second cutoff (PAY-9)", () => {
    const p = build({
      period: { start: "2026-12-16", end: "2026-12-31" },
      holidays: [],
      attendance: { days: new Map(), bale: new Map(), overtime: new Map() },
      annualLeave: new Map([["boss", { allowed: 5, used: 0 }], ["staff", { allowed: 5, used: 0 }]]),
    });
    expect([slipOf(p, "boss").unusedLeaveDays, slipOf(p, "staff").unusedLeaveDays]).toEqual([0, 5]);
    expect(slipOf(p, "boss").earnings!.unusedLeave.toFixed(2)).toBe("0.00");
    expect(slipOf(p, "boss").fixedDays).toBe(13);
  });

  it("leaves a cutoff before the switch on daily pay", () => {
    const p = build({ payBasis: new Map([["boss", [{ basis: "fixed", startDate: "2026-12-01" }]]]) });
    const boss = slipOf(p, "boss");
    expect(boss).toMatchObject({ payBasis: "daily", fixedDays: 0 });
    expect(boss.earnings!.fixedDays.toFixed(2)).toBe("0.00");
    expect(boss.approvedOvertimeMinutes).toBe(120);
    expect(p.summary.expectedToAttend).toEqual(["boss", "staff"]);
  });
});

// PAY-23: 13 paid days at ₱850 make ₱11,050 gross and taxable pay on this cutoff.
// PAY-8, PD 851: unpaid days worked and wage differentials are basic pay paid
// late, so they count toward the 13th month; overpaid days taken back lower it.
describe("basic pay corrections (PAY-8)", () => {
  const basicWith = (...adjustments: { amount: string; kind: "other" | "wage_differential" | "basic_correction"; taxable?: boolean }[]) =>
    buildCutoffPayroll(snapshot({
      employees: [person("pedro")],
      attendance: { days: new Map([["pedro", present()]]), bale: new Map(), overtime: new Map() },
      adjustments: adjustments.map((a) => ({ employee_id: "pedro", reason: "Correction", ...a })),
    })).rows[0]!.payslip.basicPay.toFixed(2);
  const none = basicWith();

  it("raises basic pay by unpaid days worked", () => {
    expect(peso(basicWith({ amount: "1700", kind: "basic_correction", taxable: true })).minus(none).toFixed(2)).toBe("1700.00");
  });

  it("raises basic pay by Pedro's ₱105 wage differential", () => {
    expect(peso(basicWith({ amount: "105", kind: "wage_differential" })).minus(none).toFixed(2)).toBe("105.00");
  });

  it("lowers basic pay by overpaid days taken back", () => {
    expect(peso(basicWith({ amount: "-850", kind: "basic_correction", taxable: true })).minus(none).toFixed(2)).toBe("-850.00");
  });

  it("leaves basic pay unchanged for other back pay", () => {
    expect(basicWith({ amount: "850", kind: "other", taxable: true })).toBe(none);
  });

  // Pay like the days it corrects: taxed and in contributions even unticked, exempt for a minimum wage earner.
  const slipWith = (opts: { amount?: string; minimumWage?: string }) =>
    buildCutoffPayroll(snapshot({
      employees: [person("pedro")],
      attendance: { days: new Map([["pedro", present()]]), bale: new Map(), overtime: new Map() },
      contributions: { half: "month_end", tables: ["sss", "philhealth", "pagibig"].map(fivePercent), on: "2026-11-01", first: null },
      minimumWages: opts.minimumWage ? [{ dailyRate: opts.minimumWage, effectiveDate: "2020-01-01" }] : [],
      adjustments: opts.amount ? [{ employee_id: "pedro", amount: opts.amount, reason: "Worked Nov 3 and 4", kind: "basic_correction", taxable: false }] : [],
    })).rows[0]!.payslip;

  it("taxes unpaid days worked and counts them toward contributions (PAY-8)", () => {
    const none = slipWith({});
    const p = slipWith({ amount: "1700" });
    expect(p.adjustments[0]!.taxable).toBe(true);
    expect(p.sss.minus(none.sss).toFixed(2)).toBe("85.00");
    // ₱1,700 more pay less the ₱85 more SSS and ₱85 more Pag-IBIG; PhilHealth is on the daily rate.
    expect(p.taxablePay!.minus(none.taxablePay!).toFixed(2)).toBe(peso("1700").minus(p.sss.minus(none.sss)).minus(p.pagibig.minus(none.pagibig)).toFixed(2));
    expect(slipWith({ amount: "-850" }).sss.minus(none.sss).toFixed(2)).toBe("-42.50");
  });

  it("doesn't tax a minimum wage earner's unpaid days worked (RA 9504)", () => {
    expect(slipWith({ amount: "1700", minimumWage: "850" }).taxablePay!.toFixed(2)).toBe("0.00");
  });

  it("saves the corrected basic pay and reads it back as saved (ADR 0006)", () => {
    const p = buildCutoffPayroll(snapshot({
      employees: [person("pedro")],
      attendance: { days: new Map([["pedro", present()]]), bale: new Map(), overtime: new Map() },
      adjustments: [{ employee_id: "pedro", amount: "105", reason: "Differential", kind: "wage_differential" }],
    })).rows[0]!.payslip;
    const saved = toSaved(p);
    expect(saved.v).toBe(24);
    expect(fromSaved(saved).basicPay.toFixed(2)).toBe(p.basicPay.toFixed(2));
    // A v17 payslip keeps the basic pay it saved, differential or not.
    expect(fromSaved({ ...saved, v: 17, basicPay: "10200.00" }).basicPay.toFixed(2)).toBe("10200.00");
  });
});

describe("the year-end tax adjustment", () => {
  const annual = [{ effectiveDate: "2023-01-01", rows: [
    { from: 0, fixed: 0, percent: 0 },
    { from: 250000, fixed: 0, percent: 15 },
    { from: 400000, fixed: 22500, percent: 20 },
    { from: 800000, fixed: 102500, percent: 25 },
    { from: 2000000, fixed: 402500, percent: 30 },
    { from: 8000000, fixed: 2202500, percent: 35 },
  ] }];
  const run = (opts: {
    people: PayrollEmployee[];
    sofar?: Record<string, { taxablePay: string; withheld: string; basicPay: string; otherBenefits?: string }>;
    adjustments?: PayrollSnapshot<PayrollEmployee>["adjustments"];
    december?: boolean;
    waitsFor?: string | null;
    minimumWage?: string;
    noYearEnd?: boolean;
    previous?: Record<string, { taxablePay: string; withheld: string }>;
  }) => {
    const s = snapshot({ employees: opts.people, adjustments: opts.adjustments ?? [], attendance: { days: new Map(opts.people.map((e) => [e.id, present()])), bale: new Map(), overtime: new Map() } });
    return buildCutoffPayroll({
      ...s,
      minimumWages: opts.minimumWage ? [{ dailyRate: opts.minimumWage, effectiveDate: "2020-01-01" }] : [],
      yearEnd: opts.noYearEnd ? null : {
        december: opts.december ?? true,
        waitsFor: opts.waitsFor ?? null,
        sofar: new Map(Object.entries(opts.sofar ?? {})),
        previous: new Map(Object.entries(opts.previous ?? {})),
        annualTables: annual,
      },
    });
  };
  const slip = (p: ReturnType<typeof buildCutoffPayroll>, id: string) => p.rows.find((r) => r.employee.id === id)!.payslip;

  it("refunds tax withheld over what the year owes, raising net pay", () => {
    // 250,000 + 11,050 for the year: 15% over 250,000 is ₱1,657.50, less ₱3,000 withheld.
    const p = slip(run({ people: [person("reg")], sofar: { reg: { taxablePay: "250000.00", withheld: "3000.00", basicPay: "230000.00" } } }), "reg");
    expect(p.yearEnd).toEqual({ taxable: peso("261050"), due: peso("1657.50"), withheld: peso("3000"), previousWithheld: peso("0") });
    expect(p.withholdingTax.toFixed(2)).toBe("-1342.50");
    expect(p.net.toFixed(2)).toBe("12392.50");
  });

  it("takes in full what the year still owes", () => {
    const p = slip(run({ people: [person("reg")], sofar: { reg: { taxablePay: "250000.00", withheld: "1000.00", basicPay: "230000.00" } } }), "reg");
    expect(p.withholdingTax.toFixed(2)).toBe("657.50");
    expect(p.net.toFixed(2)).toBe("10392.50");
  });

  it("adds the 13th month over ₱90,000 to the year's taxable pay", () => {
    // Basic pay leaves out the ₱850 holiday: (1,200,000 + 10,200) ÷ 12 = 100,850, so 10,850 over the ceiling.
    const p = slip(run({ people: [person("reg")], sofar: { reg: { taxablePay: "1200000.00", withheld: "0.00", basicPay: "1200000.00" } } }), "reg");
    expect(p.yearEnd!.taxable.toFixed(2)).toBe("1221900.00");
    expect(p.withholdingTax.toFixed(2)).toBe("207975.00"); // 102,500 + 25% of 421,900
  });

  it("adds nothing to taxable pay for an other benefit, even ticked Taxable (PAY-14)", () => {
    const bonus = (amount: string) => [{ employee_id: "reg", amount, reason: "Christmas bonus 2027", kind: "other_benefit" as const, taxable: true }];
    const none = slip(run({ people: [person("reg")], noYearEnd: true }), "reg");
    const p = slip(run({ people: [person("reg")], noYearEnd: true, adjustments: bonus("20000") }), "reg");
    expect(p.taxablePay!.toFixed(2)).toBe(none.taxablePay!.toFixed(2));
    expect(p.sss.toFixed(2)).toBe(none.sss.toFixed(2));
    expect(p.net.minus(none.net).toFixed(2)).toBe("20000.00");
    expect(p.otherBenefits.toFixed(2)).toBe("20000.00");
    expect(p.adjustments).toMatchObject([{ reason: "Christmas bonus 2027", kind: "other_benefit", taxable: false }]);
    const warning = "Other benefits on this payslip pass ₱90,000. The part over it is taxed in the year-end tax adjustment.";
    expect(slip(run({ people: [person("reg")], noYearEnd: true, adjustments: bonus("90000") }), "reg").warnings).not.toContain(warning);
    // One cutoff's other benefits alone past ₱90,000 warn of a large December tax.
    expect(slip(run({ people: [person("reg")], noYearEnd: true, adjustments: bonus("90000.01") }), "reg").warnings).toContain(warning);
  });

  it("adds the year's other benefits with the 13th month over ₱90,000 (PAY-23)", () => {
    // As above, 10,850 over the ceiling, plus ₱5,000 saved earlier and a ₱3,000 bonus now.
    const p = slip(run({
      people: [person("reg")],
      sofar: { reg: { taxablePay: "1200000.00", withheld: "0.00", basicPay: "1200000.00", otherBenefits: "5000.00" } },
      adjustments: [{ employee_id: "reg", amount: "3000", reason: "Christmas bonus 2027", kind: "other_benefit" }],
    }), "reg");
    expect(p.yearEnd!.taxable.toFixed(2)).toBe("1229900.00");
  });

  it("still squares a minimum wage earner's year, with ₱0 taxable pay on this cutoff", () => {
    const p = slip(run({ people: [person("mwe")], minimumWage: "850.00", sofar: { mwe: { taxablePay: "300000.00", withheld: "6000.00", basicPay: "280000.00" } } }), "mwe");
    expect(p.minimumWageEarner).toBe(true);
    expect(p.yearEnd!.taxable.toFixed(2)).toBe("300000.00");
    expect(p.withholdingTax.toFixed(2)).toBe("1500.00");
    // One who was a minimum wage earner all year owes nothing, and the line still says why.
    const allYear = slip(run({ people: [person("mwe")], minimumWage: "850.00" }), "mwe");
    expect(allYear.withholdingTax.toFixed(2)).toBe("0.00");
    expect(taxDetail(allYear, formatPeso)).toBe("Minimum wage earner: tax exempt");
  });

  it("taxes only what was taxed, so someone with no taxed cutoffs before owes nothing", () => {
    // Like contractual pay saved before v12, which saved no taxable pay.
    const p = slip(run({ people: [person("new-reg")], sofar: {} }), "new-reg");
    expect(p.yearEnd!.taxable.toFixed(2)).toBe("11050.00");
    expect(p.withholdingTax.toFixed(2)).toBe("0.00");
  });

  it("only refunds a non-regular who had tax withheld as a regular, and leaves an ordinary cutoff alone", () => {
    for (const employment_type of ["contractual", "project_based"] as const) {
      const contract = [person("reg", { employment_type })];
      // Never regular this year: no adjustment.
      expect(slip(run({ people: contract, sofar: { reg: { taxablePay: "0", withheld: "0", basicPay: "230000.00" } } }), "reg").yearEnd).toBeNull();
      // This cutoff adds no taxable pay, so ₱260,000 owes ₱1,500: ₱3,000 withheld gives ₱1,500 back.
      const over = slip(run({ people: contract, sofar: { reg: { taxablePay: "260000.00", withheld: "3000.00", basicPay: "230000.00" } } }), "reg");
      expect(over.withholdingTax.toFixed(2)).toBe("-1500.00");
      // ₱100 withheld under it is never charged.
      const under = slip(run({ people: contract, sofar: { reg: { taxablePay: "260000.00", withheld: "100.00", basicPay: "230000.00" } } }), "reg");
      expect([under.yearEnd!.due.toFixed(2), under.withholdingTax.toFixed(2)]).toEqual(["1500.00", "0.00"]);
      expect(taxDetail(under, (v) => v.toFixed(2))).toMatch(/; none taken from (contractual|project-based) pay$/);
    }
    expect(slip(run({ people: [person("reg")], noYearEnd: true }), "reg").yearEnd).toBeNull();
  });

  it("counts a previous employer's taxable pay and tax withheld", () => {
    // 150,000 here + 100,000 before + 11,050 now owes ₱1,657.50, less ₱1,000 + ₱2,000 withheld.
    const p = slip(run({
      people: [person("hired")],
      sofar: { hired: { taxablePay: "150000.00", withheld: "1000.00", basicPay: "0.00" } },
      previous: { hired: { taxablePay: "100000.00", withheld: "2000.00" } },
    }), "hired");
    expect(p.yearEnd).toEqual({ taxable: peso("261050"), due: peso("1657.50"), withheld: peso("3000"), previousWithheld: peso("2000") });
    expect(p.withholdingTax.toFixed(2)).toBe("-1342.50");
  });

  it("waits for every earlier cutoff of the year to be approved", () => {
    const p = slip(run({ people: [person("reg")], waitsFor: "Dec 15, 2026" }), "reg");
    expect(p.blockers).toContain("Approve the cutoff ending Dec 15, 2026 first: the year-end tax adjustment needs it.");
  });

});

describe("final pay (PAY-26)", () => {
  // Juan: ₱1,200 a day, last day of work Wednesday, September 2, 2026.
  const juan = person("juan", { status: "separated", separated_on: "2026-09-02" });
  const sep1 = { start: "2026-09-01", end: "2026-09-15" };
  const worked = ["2026-09-01", "2026-09-02"].map((work_date) => ({ work_date, status: "present" as const, morning_in: "08:00", morning_out: "12:00", afternoon_in: "13:00", afternoon_out: "17:00", excused: false }));
  const annual = [{ effectiveDate: "2023-01-01", rows: [{ from: 0, fixed: 0, percent: 0 }, { from: 250000, fixed: 0, percent: 15 }] }];
  const build = (over: Partial<PayrollSnapshot<PayrollEmployee>> & { final?: boolean; days?: boolean } = {}) =>
    buildCutoffPayroll(
      snapshot({
        period: sep1,
        holidays: [],
        employees: [juan, person("stays")],
        rates: new Map([["juan", [{ dailyRate: "1200.00", effectiveDate: "2020-01-01" }]], ["stays", [{ dailyRate: "850.00", effectiveDate: "2020-01-01" }]]]),
        attendance: { days: new Map(over.days === false ? [] : [["juan", worked]]), bale: new Map(), overtime: new Map() },
        contributions: { half: "first", tables: ["sss", "philhealth", "pagibig"].map(fivePercent), on: "2026-09-01", takenOn: "Sept 16–30" },
        yearEnd: {
          december: false,
          waitsFor: null,
          sofar: new Map([["juan", { taxablePay: "200000.00", withheld: "3000.00", basicPay: "180000.00" }]]),
          previous: new Map(),
          annualTables: annual,
        },
        finalPay: over.final === false ? null : new Set(["juan"]),
        ...over,
      }),
    );
  const slip = (p: ReturnType<typeof buildCutoffPayroll>, id = "juan") => p.rows.find((r) => r.employee.id === id)?.payslip;

  it("puts Juan on his final cutoff even with nothing entered, and not on a later one", () => {
    expect(ids(build({ days: false }))).toEqual(["juan", "stays"]);
    expect(ids(build({ days: false, final: false }))).toEqual(["stays"]);
  });

  it("refunds Juan's year on his final cutoff, and marks the payslip final pay", () => {
    // 2 days = ₱2,400, less SSS 120, PhilHealth 1,565, Pag-IBIG 120: ₱595 taxable, so the year owes ₱0.
    const j = slip(build())!;
    expect(j.yearEnd?.due.toFixed(2)).toBe("0.00");
    expect(j.withholdingTax.toFixed(2)).toBe("-3000.00");
    // ₱3,595 plus the 13th month: (180,000 + 2,400) ÷ 12 = ₱15,200.
    expect(j.net.toFixed(2)).toBe("18795.00");
    expect(j.finalPay).toEqual({ reason: "resigned", separatedOn: "2026-09-02" });
    expect(slip(build(), "stays")!.finalPay).toBeNull();
  });

  it("gives a separated employee's other cutoffs no year-end adjustment", () => {
    const j = slip(build({ final: false }))!;
    expect(j.yearEnd).toBeNull();
    expect(j.finalPay).toBeNull();
  });

  it("works out September's whole contributions on the Sep 1–15 final payslip", () => {
    // SSS and Pag-IBIG on ₱2,400; PhilHealth on ₱1,200 × 313 ÷ 12 = ₱31,300; employer shares too.
    const j = slip(build())!;
    expect(j.contributionHalf).toBe("month_end");
    expect([j.sss, j.philhealth, j.pagibig].map((x) => x.toFixed(2))).toEqual(["120.00", "1565.00", "120.00"]);
    expect([j.employer.sss, j.employer.philhealth, j.employer.pagibig].map((x) => x.toFixed(2))).toEqual(["120.00", "1565.00", "120.00"]);
    // Sep 16–30: his first-cutoff payslip already worked out the month, so he isn't on it.
    const sep2 = build({
      period: { start: "2026-09-16", end: "2026-09-30" },
      days: false,
      final: false,
      contributions: { half: "month_end", tables: ["sss", "philhealth", "pagibig"].map(fivePercent), on: "2026-09-01", first: { label: "Sept 1–15", took: new Map([["juan", { gross: "2400", sss: "120", pagibig: "120", wholeMonth: true }]]) } },
    });
    expect(ids(sep2)).toEqual(["stays"]);
  });

  it("takes no contributions on a final cutoff in a later month", () => {
    const oct = slip(build({ period: { start: "2026-10-01", end: "2026-10-15" }, days: false, contributions: { half: "first", tables: ["sss", "philhealth", "pagibig"].map(fivePercent), on: "2026-10-01", takenOn: null } }))!;
    // Only the 13th month is paid (180,000 ÷ 12), and it takes no contributions.
    expect(oct.gross.toFixed(2)).toBe("15000.00");
    expect([oct.basicPay, oct.sss, oct.philhealth, oct.pagibig, ...Object.values(oct.employer)].map((x) => x.toFixed(2))).toEqual(Array(8).fill("0.00"));
    expect(oct.notes).toEqual(["No contributions: the last day of work was in an earlier month."]);
  });

  it("takes no contributions in a later month even when the final payslip has pay to take them from", () => {
    // Pay on the final cutoff, as a wage differential would give, on either half of October.
    const paid = { days: new Map([["juan", [{ ...worked[0], work_date: "2026-10-01" }]]]), bale: new Map(), overtime: new Map() };
    const tables = ["sss", "philhealth", "pagibig"].map(fivePercent);
    for (const contributions of [
      { half: "first" as const, tables, on: "2026-10-01", takenOn: null },
      { half: "month_end" as const, tables, on: "2026-10-01", first: null },
    ]) {
      const oct = slip(build({ period: { start: "2026-10-01", end: "2026-10-15" }, attendance: paid, contributions }))!;
      expect(oct.basicPay.toFixed(2)).toBe("1200.00");
      expect([oct.sss, oct.philhealth, oct.pagibig, ...Object.values(oct.employer)].map((x) => x.toFixed(2))).toEqual(Array(7).fill("0.00"));
    }
  });

  it("pays a later cutoff's adjustment alone, with its tax", () => {
    const later = build({
      period: { start: "2026-10-01", end: "2026-10-15" },
      days: false,
      final: false,
      withholdingTables: [{ effectiveDate: "2023-01-01", rows: [{ from: 0, fixed: 0, percent: 10 }] }],
      adjustments: [{ employee_id: "juan", amount: "1000", reason: "Missed day", taxable: true }],
    });
    const j = slip(later)!;
    expect([j.gross, j.taxablePay!, j.withholdingTax, j.net].map((x) => x.toFixed(2))).toEqual(["0.00", "1000.00", "100.00", "900.00"]);
    expect(j.yearEnd).toBeNull();
    // Paid on December's second cutoff after final pay: still none, while everyone else gets it.
    const december = build({
      period: { start: "2026-12-16", end: "2026-12-31" },
      days: false,
      final: false,
      adjustments: [{ employee_id: "juan", amount: "1000", reason: "Missed day" }],
      yearEnd: { december: true, waitsFor: null, sofar: new Map(), previous: new Map(), annualTables: annual },
    });
    expect(slip(december)!.yearEnd).toBeNull();
    expect(slip(december, "stays")!.yearEnd).not.toBeNull();
  });

  it("warns when an other benefit is paid after final pay, since no year-end adjustment taxes it (PAY-23)", () => {
    const warning = "Paid after final pay, so no year-end tax adjustment taxes this other benefit. Ask the bookkeeper about its tax.";
    const bonus = [{ employee_id: "juan", amount: "100000", reason: "Christmas bonus 2026", kind: "other_benefit" as const }];
    const later = { period: { start: "2026-10-01", end: "2026-10-15" }, days: false, final: false, adjustments: bonus };
    expect(slip(build(later))!.warnings).toContain(warning);
    // On final pay itself the year-end adjustment counts it, so no warning.
    expect(slip(build({ adjustments: bonus }))!.warnings).not.toContain(warning);
    // Nor for a plain adjustment after final pay, which is taxed on its cutoff.
    expect(slip(build({ ...later, adjustments: [{ employee_id: "juan", amount: "1000", reason: "Missed day" }] }))!.warnings).not.toContain(warning);
  });

  it("pays Juan's 4 unused days at ₱1,200 on his final cutoff, and none on another cutoff", () => {
    const annualLeave = new Map([["juan", { allowed: 5, used: 1 }]]);
    const j = slip(build({ annualLeave }))!;
    expect(j.unusedLeaveDays).toBe(4);
    expect(j.earnings!.unusedLeave.toFixed(2)).toBe("4800.00");
    expect(slip(build({ annualLeave, final: false }))!.unusedLeaveDays).toBe(0);
  });

  it("pays service incentive leave left only, never sick leave, less days cashed at an earlier final pay", () => {
    const balances = [
      { employee_id: "juan", kind: "annual" as const, allowed: 5, used: 1 },
      { employee_id: "juan", kind: "sick" as const, allowed: 5, used: 0 },
      { employee_id: "rosa", kind: "annual" as const, allowed: 5, used: 5 },
      { employee_id: "rosa", kind: "sick" as const, allowed: 5, used: 0 },
    ];
    expect(annualLeaveLeft(balances, () => 0)).toEqual(new Map([["juan", { allowed: 5, used: 1 }], ["rosa", { allowed: 5, used: 5 }]]));
    // Juan was paid 3 days at his first final pay; rehired, he leaves again with 1 day left.
    const rehire = annualLeaveLeft(balances, (id) => (id === "juan" ? 3 : 0));
    expect(slip(build({ annualLeave: rehire }))!.unusedLeaveDays).toBe(1);
    const rosa = { ...juan, id: "rosa" };
    expect(slip(build({ employees: [rosa], finalPay: new Set(["rosa"]), annualLeave: rehire }), "rosa")!.unusedLeaveDays).toBe(0);
  });

  it("counts December's payout against the year's leave, so a final cutoff in January pays none of it again", () => {
    const saved = [
      // December 2026's payout to Juan while active, and Rosa's final pay for her 2026 last day, saved in January.
      { employeeId: "juan", days: 4, separatedOn: null, payMonth: "2026-12-01" },
      { employeeId: "rosa", days: 2, separatedOn: "2026-12-31", payMonth: "2027-01-01" },
      { employeeId: "juan", days: 5, separatedOn: null, payMonth: "2025-12-01" },
    ];
    const cashed = cashedOutDays(saved, 2026);
    expect([cashed("juan"), cashed("rosa")]).toEqual([4, 2]);
    expect(cashedOutDays(saved, 2027)("rosa")).toBe(0);
    const left = annualLeaveLeft([{ employee_id: "juan", kind: "annual", allowed: 5, used: 1 }], cashed);
    expect(slip(build({ annualLeave: left }))!.unusedLeaveDays).toBe(0);
  });

  // Juan's basic pay before September: about 26 days a month at ₱1,200, January to August.
  const yearEnd = (sofar: { taxablePay: string; withheld: string; basicPay: string; thirteenthMonth?: string }) => ({
    yearEnd: { december: false, waitsFor: null, sofar: new Map([["juan", sofar]]), previous: new Map(), annualTables: annual },
  });

  it("pays Juan a 13th month of ₱21,000 on his final cutoff, outside basic and taxable pay", () => {
    const j = slip(build(yearEnd({ taxablePay: "200000.00", withheld: "3000.00", basicPay: "249600.00" })))!;
    expect(j.basicPay.toFixed(2)).toBe("2400.00");
    expect(j.earnings!.thirteenthMonth.toFixed(2)).toBe("21000.00"); // (249,600 + 2,400) ÷ 12
    expect(j.gross.toFixed(2)).toBe("23400.00");
    // Already paid in full at an earlier final pay: no line, and the same taxable pay.
    const paid = slip(build(yearEnd({ taxablePay: "200000.00", withheld: "3000.00", basicPay: "249600.00", thirteenthMonth: "21000.00" })))!;
    expect(paid.earnings!.thirteenthMonth.toFixed(2)).toBe("0.00");
    expect(j.taxablePay!.toFixed(2)).toBe(paid.taxablePay!.toFixed(2));
    expect(slip(build({ ...yearEnd({ taxablePay: "200000.00", withheld: "3000.00", basicPay: "249600.00" }), final: false }))!.earnings!.thirteenthMonth.toFixed(2)).toBe("0.00");
  });

  it("pays a leaver after the 13th-month payment the year's 13th month less the payment, never below ₱0", () => {
    const after = (payment: string) => {
      const y = yearEnd({ taxablePay: "200000.00", withheld: "3000.00", basicPay: "249600.00" });
      return slip(build({ yearEnd: { ...y.yearEnd, payments: new Map([["juan", payment]]) } }))!;
    };
    expect(after("20000.00").earnings!.thirteenthMonth.toFixed(2)).toBe("1000.00"); // 21,000 less 20,000
    expect(after("21500.00").earnings!.thirteenthMonth.toFixed(2)).toBe("0.00");
  });

  it("taxes a leaver's 13th month over ₱90,000 once, at the year-end adjustment", () => {
    // (1,200,000 + 2,400) ÷ 12 = 100,200: ₱10,200 over the ceiling.
    const j = slip(build(yearEnd({ taxablePay: "1000000.00", withheld: "0.00", basicPay: "1200000.00" })))!;
    expect(j.earnings!.thirteenthMonth.toFixed(2)).toBe("100200.00");
    expect(j.yearEnd!.taxable.toFixed(2)).toBe(j.taxablePay!.plus(1000000).plus(10200).toFixed(2));
  });

  it("reminds about separation or retirement pay for Laid off and Retired", () => {
    const notice = (reason: "laid_off" | "retired") => slip(build({ employees: [{ ...juan, separation_reason: reason }] }))!.warnings.find((w) => w.startsWith(reason === "retired" ? "Retired" : "Laid off"));
    expect(notice("laid_off")).toBe("Laid off: separation pay may be due. Enter it as an adjustment.");
    expect(notice("retired")).toBe("Retired: work out retirement pay below.");
    expect(slip(build())!.warnings.some((w) => w.includes("may be due") || w.includes("retirement pay"))).toBe(false);
  });
});

describe("statutory leave (PAY-27)", () => {
  // Mark, ₱700 a day: his wife's delivery was Apr 2, 2026; 7 paternity days from Apr 4.
  const april = { start: "2026-04-01", end: "2026-04-15" };
  const kagitingan = [{ date: "2026-04-09", name: "Araw ng Kagitingan", kind: "regular" as const }];
  const paternity = ["2026-04-04", "2026-04-06", "2026-04-07", "2026-04-08", "2026-04-10", "2026-04-11", "2026-04-13"]
    .map((work_date) => ({ work_date, status: "paternity_leave" as const, morning_in: null, morning_out: null, afternoon_in: null, afternoon_out: null, excused: false }));
  const mark = () =>
    buildCutoffPayroll(snapshot({
      period: april,
      holidays: kagitingan,
      employees: [person("mark")],
      rates: new Map([["mark", [{ dailyRate: "700.00", effectiveDate: "2020-01-01" }]]]),
      attendance: { days: new Map([["mark", paternity]]), bale: new Map(), overtime: new Map() },
    })).rows[0]!.payslip;

  it("pays Mark's 7 paternity days ₱4,900 and the Apr 9 holiday after them", () => {
    const p = mark();
    expect(p.paternityLeaveDays).toBe(7);
    expect(formatPeso(p.earnings!.paidLeave)).toBe("₱4,900.00");
    expect(p.holidays.map((h) => h.date)).toEqual(["2026-04-09"]);
    expect(formatPeso(p.gross)).toBe("₱5,600.00");
    expect(sum(Object.values(p.earnings!)).equals(p.gross)).toBe(true);
  });

  it("counts paternity days as basic pay for the 13th month, and the saved payslip keeps them", () => {
    const p = mark();
    expect(formatPeso(p.basicPay)).toBe("₱4,900.00");
    expect(fromSaved(toSaved(p)).paternityLeaveDays).toBe(7);
  });

  it("pays one solo parent leave day like a day worked, as basic pay", () => {
    const p = buildCutoffPayroll(snapshot({
      period: april,
      employees: [person("lea")],
      rates: new Map([["lea", [{ dailyRate: "700.00", effectiveDate: "2020-01-01" }]]]),
      attendance: { days: new Map([["lea", [{ work_date: "2026-04-06", status: "solo_parent_leave" as const, morning_in: null, morning_out: null, afternoon_in: null, afternoon_out: null, excused: false }]]]), bale: new Map(), overtime: new Map() },
    })).rows[0]!.payslip;
    expect(p.soloParentLeaveDays).toBe(1);
    expect(formatPeso(p.earnings!.paidLeave)).toBe("₱700.00");
    expect(formatPeso(p.basicPay)).toBe("₱700.00");
    expect(fromSaved(toSaved(p)).soloParentLeaveDays).toBe(1);
  });

  it("pays one Confidential leave day like a day worked, as basic pay", () => {
    const p = buildCutoffPayroll(snapshot({
      period: april,
      employees: [person("ana")],
      rates: new Map([["ana", [{ dailyRate: "700.00", effectiveDate: "2020-01-01" }]]]),
      attendance: { days: new Map([["ana", [{ work_date: "2026-04-06", status: "vawc_leave" as const, morning_in: null, morning_out: null, afternoon_in: null, afternoon_out: null, excused: false }]]]), bale: new Map(), overtime: new Map() },
    })).rows[0]!.payslip;
    expect(p.confidentialLeaveDays).toBe(1);
    expect(formatPeso(p.earnings!.paidLeave)).toBe("₱700.00");
    expect(formatPeso(p.basicPay)).toBe("₱700.00");
    expect(fromSaved(toSaved(p)).confidentialLeaveDays).toBe(1);
  });

  it("pays Ana's special leave for women, Mar 2 – Apr 12, and the Apr 9 holiday: 36 days, ₱25,200", () => {
    // Mon–Sat, Sundays off; Apr 9 is a holiday, so not a leave day.
    const days = Array.from({ length: 42 }, (_, i) => new Date(Date.UTC(2026, 2, 2 + i)))
      .filter((d) => d.getUTCDay() !== 0)
      .map((d) => d.toISOString().slice(0, 10))
      .filter((d) => d !== "2026-04-09")
      .map((work_date) => ({ work_date, status: "special_leave_women" as const, morning_in: null, morning_out: null, afternoon_in: null, afternoon_out: null, excused: false }));
    const p = buildCutoffPayroll(snapshot({
      period: { start: "2026-03-01", end: "2026-04-12" },
      holidays: kagitingan,
      employees: [person("ana")],
      rates: new Map([["ana", [{ dailyRate: "700.00", effectiveDate: "2020-01-01" }]]]),
      attendance: { days: new Map([["ana", days]]), bale: new Map(), overtime: new Map() },
    })).rows[0]!.payslip;
    expect(p.specialLeaveDays).toBe(35);
    expect(p.holidays.map((h) => h.date)).toEqual(["2026-04-09"]);
    expect(formatPeso(p.gross)).toBe("₱25,200.00");
    expect(formatPeso(p.basicPay)).toBe("₱24,500.00");
    expect(fromSaved(toSaved(p)).specialLeaveDays).toBe(35);
  });

  it("pays Sam's 7 maternity leave allocation days at the daily rate, and the Apr 9 holiday after them (PAY-27)", () => {
    const days = ["2026-04-01", "2026-04-02", "2026-04-03", "2026-04-04", "2026-04-06", "2026-04-07", "2026-04-08"]
      .map((work_date) => ({ work_date, status: "maternity_leave_allocation" as const, morning_in: null, morning_out: null, afternoon_in: null, afternoon_out: null, excused: false }));
    const p = buildCutoffPayroll(snapshot({
      period: april,
      holidays: kagitingan,
      employees: [person("sam")],
      rates: new Map([["sam", [{ dailyRate: "645.00", effectiveDate: "2020-01-01" }]]]),
      attendance: { days: new Map([["sam", days]]), bale: new Map(), overtime: new Map() },
    })).rows[0]!.payslip;
    expect(p.allocationDays).toBe(7);
    expect(p.paidDays.toString()).toBe("8");
    expect(p.holidays.map((h) => h.date)).toEqual(["2026-04-09"]);
    expect(formatPeso(p.earnings!.paidLeave)).toBe("₱4,515.00");
    expect(formatPeso(p.basicPay)).toBe("₱4,515.00");
    expect(fromSaved(toSaved(p)).allocationDays).toBe(7);
  });

  it("counts the salary differential in basic pay for the 13th month, untaxed, and leaves the advance out (PAY-8, PAY-27)", () => {
    // ₱1,200 a day: full pay ₱108,000, SSS pays ₱70,000, so the differential is ₱38,000.
    const run = (adjustments: PayrollSnapshot<PayrollEmployee>["adjustments"]) =>
      buildCutoffPayroll(snapshot({
        period: april,
        employees: [person("liza")],
        rates: new Map([["liza", [{ dailyRate: "1200.00", effectiveDate: "2020-01-01" }]]]),
        adjustments,
      })).rows[0]!.payslip;
    const none = run([]);
    const paid = run([
      { employee_id: "liza", amount: "70000", reason: "Maternity benefit advance, maternity leave Apr 1 – Jul 14, 2026", maternity_leave_period_id: "period" },
      { employee_id: "liza", amount: "38000", reason: "Salary differential, maternity leave Apr 1 – Jul 14, 2026", maternity_leave_period_id: "period" },
    ]);
    expect(paid.basicPay.minus(none.basicPay).toFixed(2)).toBe("38000.00");
    expect(thirteenthMonth([paid.basicPay]).amount.minus(thirteenthMonth([none.basicPay]).amount).toFixed(2)).toBe("3166.67");
    expect(paid.taxablePay?.toFixed(2)).toBe(none.taxablePay?.toFixed(2));
    expect(fromSaved(toSaved(paid)).basicPay.toFixed(2)).toBe(paid.basicPay.toFixed(2));
  });

  it("takes a maternity month's shares from the adjustments maternity pay added, not from others", () => {
    const month = (maternity_leave_period_id: string | null) =>
      buildCutoffPayroll(snapshot({
        period: april,
        employees: [person("liza")],
        rates: new Map([["liza", [{ dailyRate: "700.00", effectiveDate: "2020-01-01" }]]]),
        contributions: { half: "month_end", tables: ["sss", "philhealth", "pagibig"].map(fivePercent), on: "2026-04-01", first: null },
        adjustments: [{ employee_id: "liza", amount: "50000", reason: "Maternity benefit advance", maternity_leave_period_id }],
        maternity: new Map([["liza", [{ start: "2026-04-01", end: "2026-07-14" }]]]),
      })).rows[0]!.payslip;
    // ₱700 × 313 ÷ 12 = ₱18,258.33, 5% of it for each agency.
    expect(month("period").deductions.toFixed(2)).toBe("2738.76");
    expect(month(null).deductions.toFixed(2)).toBe("0.00");
  });

  it("pays Liza's maternity days ₱0, leaves the holiday inside her period to maternity pay, and pays the one after it", () => {
    // Her period fills every working day from Apr 1 to 14; Apr 15 is a regular holiday after it.
    // Apr 9 is inside it, so her full pay for the period pays it (PAY-27).
    const holidays = [...kagitingan, { date: "2026-04-15", name: "Test holiday", kind: "regular" as const }];
    const days = Array.from({ length: 14 }, (_, i) => new Date(Date.UTC(2026, 3, 1 + i)))
      .filter((d) => d.getUTCDay() !== 0)
      .map((d) => d.toISOString().slice(0, 10))
      .filter((d) => d !== "2026-04-09")
      .map((work_date) => ({ work_date, status: "maternity_leave" as const, morning_in: null, morning_out: null, afternoon_in: null, afternoon_out: null, excused: false }));
    const run = buildCutoffPayroll(snapshot({
      period: april,
      holidays,
      employees: [person("liza")],
      rates: new Map([["liza", [{ dailyRate: "700.00", effectiveDate: "2020-01-01" }]]]),
      attendance: { days: new Map([["liza", days]]), bale: new Map(), overtime: new Map() },
      maternity: new Map([["liza", [{ start: "2026-04-01", end: "2026-04-14" }]]]),
    }));
    const p = run.rows[0]!.payslip;
    expect(p.maternityLeaveDays).toBe(11);
    expect(p.holidays.map((h) => h.date)).toEqual(["2026-04-15"]);
    expect(formatPeso(p.basicPay)).toBe("₱0.00");
    expect(formatPeso(p.gross)).toBe("₱700.00");
    expect(fromSaved(toSaved(p)).maternityLeaveDays).toBe(11);
  });
});

describe("overtime outside the schedule (PAY-11)", () => {
  // The real schedule, 07:30–12:00 and 13:00–17:00 with two unpaid 15-minute
  // breaks: 8 paid hours, so ₱700 a day is ₱87.50 an hour.
  const settings = {
    ...snapshot().settings,
    work_start: "07:30:00",
    morning_break_start: "10:00:00",
    morning_break_end: "10:15:00",
    afternoon_break_start: "15:00:00",
    afternoon_break_end: "15:15:00",
  };
  const day = (time_in: string, time_out: string, over: Record<string, unknown> = {}) => ({
    work_date: "2026-11-17", status: "present" as const, morning_in: time_in, morning_out: "12:00", afternoon_in: "13:00", afternoon_out: time_out, excused: false, ...over,
  });
  const slip = (d: ReturnType<typeof day>) =>
    buildCutoffPayroll(snapshot({
      employees: [person("a")],
      settings,
      rates: new Map([["a", [{ dailyRate: "700.00", effectiveDate: "2020-01-01" }]]]),
      attendance: { days: new Map([["a", [d]]]), bale: new Map(), overtime: new Map() },
    })).rows[0]!.payslip;

  it.each([
    ["B", "05:00", "17:00", 150, "273.44", 60, "10.94"],
    ["C", "04:00", "23:00", 570, "1039.06", 180, "32.81"],
  ])("pays Employee %s from %s to %s", (_, timeIn, timeOut, minutes, pay, night, nightPay) => {
    const p = slip(day(timeIn, timeOut, { overtime_decision: "approved", overtime_minutes: minutes }));
    expect(p.overtimePay.toFixed(2)).toBe(pay);
    expect(p.nightMinutes).toBe(night);
    expect(p.nightDifferential.toFixed(2)).toBe(nightPay);
  });

  it("pays Employee A from 07:30 to 06:30 the next day, priced at the start date's rate", () => {
    const p = slip(day("07:30", "06:30", { ends_next_day: true, overtime_decision: "approved", overtime_minutes: 810 }));
    expect(p.overtimePay.toFixed(2)).toBe("1476.56");
    expect(p.nightMinutes).toBe(480);
    expect(p.nightDifferential.toFixed(2)).toBe("87.50");
    expect(p.undertimeMinutes).toBe(0);
  });

  it("pays early overtime on a day with undertime, and deducts the undertime", () => {
    const p = slip(day("06:30", "16:00", { overtime_decision: "approved", overtime_minutes: 60 }));
    expect(p.approvedOvertimeMinutes).toBe(60);
    expect(p.undertimeMinutes).toBe(60);
  });

  // After midnight takes the calendar day's rate (D15). 420 minutes at 125% and
  // 390 at 260%: ₱87.50 × (525 + 1,014) / 60. Night: 120 at 125% and 360 at 260%.
  const overnight = (date: string, holiday: string, minutes: number) =>
    buildCutoffPayroll(snapshot({
      period: { start: "2026-12-16", end: "2026-12-31" },
      holidays: [{ date: holiday, name: "Holiday", kind: "regular" }],
      employees: [person("a")],
      settings,
      rates: new Map([["a", [{ dailyRate: "700.00", effectiveDate: "2020-01-01" }]]]),
      attendance: { days: new Map([["a", [day("07:30", "06:30", { work_date: date, ends_next_day: true, overtime_decision: "approved", overtime_minutes: minutes })]]]), bale: new Map(), overtime: new Map() },
    })).rows[0]!.payslip;

  it.each([
    ["Dec 24 into Christmas", "2026-12-24", "2026-12-25"],
    ["the cutoff's last day into New Year's Day, outside the cutoff", "2026-12-31", "2027-01-01"],
  ])("pays the 390 minutes after midnight at 260%%: %s", (_, date, holiday) => {
    const p = overnight(date, holiday, 810);
    expect(p.overtimeByRate.map((o) => [o.percent.toString(), o.minutes])).toEqual([["125", 420], ["260", 390]]);
    expect(p.overtimePay.toFixed(2)).toBe("2244.38");
    expect(p.nightMinutes).toBe(480);
    expect(p.nightDifferential.toFixed(2)).toBe("158.38");
  });

  it("fills partly approved overtime from the earliest minute, so the minutes after midnight are left out first", () => {
    const p = overnight("2026-12-24", "2026-12-25", 420);
    expect(p.overtimeByRate.map((o) => [o.percent.toString(), o.minutes])).toEqual([["125", 420]]);
    expect(p.nightMinutes).toBe(120);
    expect(p.nightDifferential.toFixed(2)).toBe("21.88");
  });

  it.each([["rejected"], [null]])("pays nothing for %s overtime", (decision) => {
    const p = slip(day("05:00", "19:00", { overtime_decision: decision }));
    expect(p.overtimePay.toFixed(2)).toBe("0.00");
    expect(p.nightDifferential.toFixed(2)).toBe("0.00");
  });
});

describe("field days (ATT-6, PAY-13)", () => {
  // The real schedule (480 paid minutes) at ₱645 a day: ₱80.625 an hour.
  const settings = {
    ...snapshot().settings,
    work_start: "07:30:00",
    morning_break_start: "10:00:00",
    morning_break_end: "10:15:00",
    afternoon_break_start: "15:00:00",
    afternoon_break_end: "15:15:00",
  };
  const field = (time_in: string, time_out: string, over: Record<string, unknown> = {}) => ({
    work_date: "2026-11-17", status: "present" as const, morning_in: time_in, morning_out: null, afternoon_in: null, afternoon_out: time_out, excused: false, field_day: true, ...over,
  });
  const slip = (...days: ReturnType<typeof field>[]) =>
    buildCutoffPayroll(snapshot({
      employees: [person("a")],
      settings,
      rates: new Map([["a", [{ dailyRate: "645.00", effectiveDate: "2020-01-01" }]]]),
      attendance: { days: new Map([["a", days]]), bale: new Map(), overtime: new Map() },
    })).rows[0]!.payslip;

  it("pays 07:00–15:00 as a whole day with no undertime", () => {
    const p = slip(field("07:00", "15:00"));
    expect([p.lateMinutes, p.undertimeMinutes, p.nightMinutes]).toEqual([0, 0, 0]);
    expect(p.lateUndertime.toFixed(2)).toBe("0.00");
  });

  it("deducts 08:00–14:00's 120 minutes of undertime at the hourly rate", () => {
    const p = slip(field("08:00", "14:00"));
    expect(p.undertimeMinutes).toBe(120);
    // 2 hours at ₱80.63.
    expect(p.lateUndertime.toFixed(2)).toBe("161.26");
  });

  it("counts no late for a 14:00 start", () => {
    const p = slip(field("14:00", "22:00"));
    expect([p.lateMinutes, p.undertimeMinutes]).toEqual([0, 0]);
  });

  it("expects 4 hours on a half day", () => {
    const p = slip(field("08:00", "11:00", { status: "half_day" }));
    expect(p.halfDays).toBe(1);
    expect(p.undertimeMinutes).toBe(60);
    expect(p.lateUndertime.toFixed(2)).toBe("80.63");
  });

  it("follows the saved day's flag, whatever the designation is now", () => {
    // The same times saved as an office day count by its sessions.
    expect(slip(field("08:00", "14:00", { field_day: false })).undertimeMinutes).toBe(165);
    expect(slip(field("08:00", "14:00")).undertimeMinutes).toBe(120);
  });

  it("pays 06:00–17:00 with 180 minutes approved as 3 hours at 125% (PAY-11)", () => {
    const p = slip(field("06:00", "17:00", { overtime_decision: "approved", overtime_minutes: 180 }));
    expect(p.overtimeByRate.map((r) => [r.percent.toString(), r.minutes])).toEqual([["125", 180]]);
    // 3 hours × ₱80.63 × 125%.
    expect(p.overtimePay.toFixed(2)).toBe("302.36");
  });

  it("pays night minutes inside a night trip's approved overtime", () => {
    // 20:00–07:00: overtime is 04:00–07:00 on the next date, 04:00–06:00 of it night.
    const p = slip(field("20:00", "07:00", { ends_next_day: true, overtime_decision: "approved", overtime_minutes: 180 }));
    expect(p.overtimeByRate.map((r) => r.minutes)).toEqual([180]);
    expect(p.nightMinutes).toBe(120);
  });
});

describe("field-day regular hours by calendar date (PAY-11, PAY-17, D11, D12)", () => {
  const settings = { ...snapshot().settings, work_start: "07:30:00", morning_break_start: "10:00:00", morning_break_end: "10:15:00", afternoon_break_start: "15:00:00", afternoon_break_end: "15:15:00" };
  const field = (work_date: string, time_in: string, time_out: string, over: Record<string, unknown> = {}) => ({
    work_date, status: "present" as const, morning_in: time_in, morning_out: null, afternoon_in: null, afternoon_out: time_out, ends_next_day: time_out < time_in, excused: false, field_day: true, ...over,
  });
  const slip = (day: ReturnType<typeof field>, over: Partial<PayrollSnapshot<PayrollEmployee>> = {}) =>
    buildCutoffPayroll(snapshot({
      employees: [person("a")],
      settings,
      rates: new Map([["a", [{ dailyRate: "645.00", effectiveDate: "2020-01-01" }]]]),
      attendance: { days: new Map([["a", [day]]]), bale: new Map(), overtime: new Map() },
      ...over,
    })).rows[0]!.payslip;
  const december = { period: { start: "2026-12-16", end: "2026-12-31" }, holidays: [{ date: "2026-12-25", name: "Christmas Day", kind: "regular" as const }] };
  const addsUp = (p: ReturnType<typeof slip>) => expect(sum(Object.values(p.earnings!)).equals(p.gross)).toBe(true);

  it("pays 18:00–02:00's 240 night minutes at the day's rate", () => {
    const p = slip(field("2026-11-17", "18:00", "02:00"));
    expect(p.regularNightMinutes).toBe(240);
    // 4 h × ₱80.63 × 100% × 10%.
    expect(p.regularNightDifferential.toFixed(2)).toBe("32.25");
    expect(p.nightMinutes).toBe(0);
    // The day, Nov 30's holiday pay and the night differential.
    expect(p.gross.toFixed(2)).toBe("1322.25");
    addsUp(p);
  });

  it("keeps night past the 8th hour inside overtime", () => {
    const p = slip(field("2026-11-17", "20:00", "07:00", { overtime_decision: "approved", overtime_minutes: 180 }));
    expect(p.regularNightMinutes).toBe(360);
    expect(p.nightMinutes).toBe(120);
  });

  it("pays Dec 24 22:00 to Dec 25 06:00's 360 holiday minutes the holiday's premium and night rate", () => {
    const p = slip(field("2026-12-24", "22:00", "06:00"), december);
    // 360 / 480 × ₱645 × 100%.
    expect(p.earnings!.premium.toFixed(2)).toBe("483.75");
    // ₱80.63 × (2 h × 100% + 6 h × 200%) × 10%.
    expect(p.regularNightDifferential.toFixed(2)).toBe("112.88");
    addsUp(p);
  });

  it("prices the last day's minutes on a holiday the day after the period", () => {
    const p = slip(field("2026-12-24", "22:00", "06:00"), { ...december, period: { start: "2026-12-16", end: "2026-12-24" } });
    expect(p.earnings!.premium.toFixed(2)).toBe("483.75");
    expect(p.regularNightDifferential.toFixed(2)).toBe("112.88");
  });

  it("gives a rest day's premium only to the minutes on it", () => {
    // Sunday Nov 22 18:00 to Monday 02:00: 360 minutes on the rest day, 30% premium.
    const p = slip(field("2026-11-22", "18:00", "02:00"));
    expect(p.earnings!.premium.toFixed(2)).toBe("145.13");
    expect(p.premiumDays).toBe(1);
    // ₱80.63 × (2 h × 130% + 2 h × 100%) × 10%.
    expect(p.regularNightDifferential.toFixed(2)).toBe("37.09");
  });

  it("reads a payslip saved at v15 with the new line at ₱0", () => {
    const { regularNightMinutes, regularNightDifferential, earnings, ...v15 } = toSaved(slip(field("2026-11-17", "18:00", "02:00")));
    const { regularNightDifferential: part, ...oldEarnings } = earnings!;
    void [regularNightMinutes, regularNightDifferential, part];
    const old = fromSaved({ ...v15, v: 15, earnings: oldEarnings } as never);
    expect(old.regularNightMinutes).toBe(0);
    expect(old.regularNightDifferential.toFixed(2)).toBe("0.00");
    expect(old.earnings!.regularNightDifferential.toFixed(2)).toBe("0.00");
  });
});

describe("the 13th-month shortfall on January's first cutoff (PAY-8)", () => {
  const jan = { start: "2028-01-01", end: "2028-01-15" };
  const reason = "13th month 2027: what was earned after December 24";
  const run = (trueUp: PayrollSnapshot<PayrollEmployee>["thirteenthMonthTrueUp"]) =>
    buildCutoffPayroll(snapshot({
      period: jan,
      holidays: [],
      employees: [person("ana")],
      attendance: { days: new Map([["ana", present()]]), bale: new Map(), overtime: new Map() },
      thirteenthMonthTrueUp: trueUp,
    })).rows[0]!.payslip;
  // Ana earned ₱120,000 basic pay in 2027: a ₱10,000 13th month.
  const paid = (amount: string) => ({ year: 2027, waitsFor: null, byEmployee: new Map([["ana", { basicPay: "120000.00", paid: amount }]]) });
  const none = run(null);

  it("adds what was earned less what was paid, untaxed and out of contributions", () => {
    const p = run(paid("9400.00"));
    expect(p.adjustments).toMatchObject([{ amount: peso("600"), reason, kind: "thirteenth_month_shortfall", taxable: false }]);
    expect(p.net.minus(none.net).toFixed(2)).toBe("600.00");
    expect(p.taxablePay!.toFixed(2)).toBe(none.taxablePay!.toFixed(2));
    expect(p.sss.toFixed(2)).toBe(none.sss.toFixed(2));
    expect(p.basicPay.toFixed(2)).toBe(none.basicPay.toFixed(2));
    // It counts toward this year's ₱90,000 with the other benefits.
    expect(p.otherBenefits.toFixed(2)).toBe("600.00");
  });

  it("adds nothing for an overpayment, which is kept", () => {
    expect(run(paid("10500.00")).adjustments).toEqual([]);
    expect(run(paid("10000.00")).adjustments).toEqual([]);
  });

  it("adds nothing with no saved 13th-month payment", () => {
    expect(none.adjustments).toEqual([]);
    expect(run({ year: 2027, waitsFor: null, byEmployee: new Map() }).adjustments).toEqual([]);
  });

  it("waits for last year's December second cutoff to be approved", () => {
    expect(run({ ...paid("9400.00"), waitsFor: "Dec 31, 2027" }).blockers).toContain("Approve the cutoff ending Dec 31, 2027 first: the 13th-month shortfall needs it.");
  });
});

describe("government loans (PAY-4)", () => {
  const loan = (id: string, over: Record<string, unknown> = {}) => ({
    id, employee_id: "lito", kind: "sss_salary" as const, monthly_amount: "1200", first_month: "2026-01-01", last_month: "2026-12-01", archived_at: null, ...over,
  });
  const lito = { employees: [person("lito")], attendance: { days: new Map([["lito", present()]]), bale: new Map(), overtime: new Map() } };
  const loansOf = (s: Partial<PayrollSnapshot<PayrollEmployee>>) =>
    buildCutoffPayroll(snapshot(s)).rows[0]!.payslip.governmentLoans.map((l) => [l.id, l.amount.toFixed(2)]);

  it("deducts only the loans active in the cutoff's month and not archived", () => {
    expect(loansOf({
      ...lito,
      governmentLoans: [loan("now"), loan("archived", { archived_at: "2026-10-01T00:00:00Z" }), loan("next", { first_month: "2026-12-01" }), loan("ended", { last_month: "2026-10-01" }), loan("ana's", { employee_id: "ana" })],
    })).toEqual([["now", "600.00"]]);
  });

  it("takes the rest of the month at month end, from what the first cutoff took", () => {
    const took = new Map([["lito", { gross: "8500", sss: 0, pagibig: 0, loans: { now: { kind: "sss_salary" as const, amount: "425" } } }]]);
    expect(loansOf({
      ...lito,
      contributions: { half: "month_end", tables: ["sss", "philhealth", "pagibig"].map(zeroTable), on: "2026-11-01", first: { label: "Nov 1–15", took } },
      governmentLoans: [loan("now")],
    })).toEqual([["now", "775.00"]]);
  });

  it("counts each loan's months left after the pay month on final pay", () => {
    // November's first cutoff; the loan runs to December.
    const p = buildCutoffPayroll(snapshot({
      ...lito,
      employees: [person("lito", { status: "separated", separated_on: "2026-11-10", separation_reason: "resigned" })],
      finalPay: new Set(["lito"]),
      governmentLoans: [loan("now"), loan("pagibig", { kind: "pagibig_multi_purpose" })],
    })).rows[0]!.payslip;
    // The SSS loan takes November and its 1 month left (open question A6); the Pag-IBIG loan takes November only.
    expect(p.governmentLoans.map((l) => [l.id, l.amount.toFixed(2)])).toEqual([["now", "2400.00"], ["pagibig", "1200.00"]]);
    expect(p.notes).toContain("The agency bills the rest of each government loan to them: Pag-IBIG multi-purpose loan, 1 month left.");
  });

  it("takes none from a leaver paid after their final pay: the agency bills them", () => {
    expect(loansOf({
      employees: [person("lito", { status: "separated" })],
      adjustments: [{ employee_id: "lito", amount: "500", reason: "Refund" }],
      governmentLoans: [loan("now")],
    })).toEqual([]);
  });
});
