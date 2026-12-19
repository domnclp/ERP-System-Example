import { describe, expect, it } from "vitest";
import Decimal from "decimal.js";
import type { AttendanceEntry } from "./attendance";
import { cutoffDays, eachDay, type Holiday } from "./cutoffs";
import { remittanceFigures, type Agency, type ContributionTable } from "./contributions";
import { certificateFigures } from "./yearly";
import { certificateLines } from "./pdf/reports";
import { NET_BELOW_ZERO, computePayslip, contributionLine, tookOf, overtimeWorking, taxDetail, cutoffTotals, deductionParts, fromSaved, toSaved, type Payslip, type PayslipInput } from "./payslip";
import { formatPeso, peso } from "./money";
import type { WithholdingTable } from "./withholding";

const work = { start: "08:00", morningEnd: "12:00", afternoonStart: "13:00", end: "17:00", breaks: [], graceMinutes: 15 };
const holidays2026: Holiday[] = [
  { date: "2026-11-01", name: "All Saints' Day", kind: "special_non_working" },
  { date: "2026-11-02", name: "All Souls' Day", kind: "special_non_working" },
  { date: "2026-11-30", name: "Bonifacio Day", kind: "regular" },
];

// One open-ended row per agency, a flat percent of the month's pay for both
// shares, so the amounts are easy to follow. contributions.test.ts covers brackets.
const flat = (agency: Agency, percent: number): ContributionTable => ({
  agency,
  effectiveDate: "2026-01-01",
  rows: [{ from: 0, to: null, employee: { kind: "percent", value: percent }, employer: { kind: "percent", value: percent * 2 }, ec: agency === "sss" ? 10 : 0 }],
});
const tables = [flat("sss", 5), flat("philhealth", 5), flat("pagibig", 0)];

// A second cutoff: with no first cutoff, or one that paid `firstGross` and took nothing.
const monthEndOf = (t: ContributionTable[], firstGross?: string): PayslipInput["contributions"] => ({
  half: "month_end",
  tables: t,
  on: "2026-10-01",
  first: firstGross === undefined ? null : { label: "Oct 1–15", took: { gross: firstGross, sss: 0, pagibig: 0 } },
});

// Present at regular hours on every working day of a cutoff, except `skip`.
function presentOnWorkDays(start: string, end: string, skip: string[] = []): AttendanceEntry[] {
  return cutoffDays(start, end, [0], holidays2026)
    .days.filter((d) => d.kind === "work" && !skip.includes(d.date))
    .map((d) => ({ date: d.date, status: "present", timeIn: "08:00", timeOut: "17:00", excused: false }));
}

function input(start: string, end: string, over: Partial<PayslipInput> = {}): PayslipInput {
  return {
    periodEnd: end,
    days: cutoffDays(start, end, [0], holidays2026).days,
    entries: presentOnWorkDays(start, end),
    rates: [{ dailyRate: "850.00", effectiveDate: "2026-01-01" }],
    contributions: monthEndOf(tables),
    baleDays: 0,
    withholdingTables: [BIR],
    employmentType: "regular",
    overtime: [],
    work,
    separatedOn: null,
    holidaysBefore: "9999-12-31",
    settings: { nightDifferentialPercent: 10 },
    ...over,
  };
}

describe("computePayslip", () => {
  it("pays a full second cutoff at the daily rate, less its contributions", () => {
    // 16-31 Oct 2026: 14 working days at ₱850.
    const p = computePayslip(input("2026-10-16", "2026-10-31"));
    expect(p.daysWorked).toBe(14);
    expect(p.gross.toFixed(2)).toBe("11900.00");
    expect(p.sss.toFixed(2)).toBe("595.00");
    // PhilHealth is on the basic salary, ₱850 × 313 ÷ 12 = ₱22,170.83, not the cutoff's pay.
    expect(p.philhealthBase?.toFixed(2)).toBe("22170.83");
    expect(p.philhealth.toFixed(2)).toBe("1108.54");
    expect(p.pagibig.toFixed(2)).toBe("0.00");
    expect(p.net.toFixed(2)).toBe("10196.46");
    expect(p.warnings).toEqual([]);
  });

  it("counts half days at 0.5, service incentive leave as paid days, and deducts bale in days", () => {
    // ₱820: 11 present, 2 service incentive leave, 1 half day = 13.5 paid days; 1 day of bale.
    const entries = presentOnWorkDays("2026-10-16", "2026-10-31").slice(0, 11);
    entries.push(
      { date: "2026-10-29", status: "leave", timeIn: null, timeOut: null, excused: false },
      { date: "2026-10-30", status: "leave", timeIn: null, timeOut: null, excused: false },
      { date: "2026-10-31", status: "half_day", timeIn: null, timeOut: null, excused: false },
    );
    const p = computePayslip(
      input("2026-10-16", "2026-10-31", {
        entries,
        rates: [{ dailyRate: "820", effectiveDate: "2026-01-01" }],
        baleDays: 1,
      }),
    );
    expect(p).toMatchObject({ daysWorked: 11, halfDays: 1, leaveDays: 2 });
    expect(p.paidDays.toString()).toBe("13.5");
    expect(p.gross.toFixed(2)).toBe("11070.00");
    expect(p.bale.toFixed(2)).toBe("820.00");
    expect(p.sss.toFixed(2)).toBe("553.50");
    expect(p.net.toFixed(2)).toBe("8627.08"); // PhilHealth on ₱820 × 313 ÷ 12
  });

  it("pays a regular holiday on a working day without work", () => {
    // 16-30 Nov 2026: Bonifacio Day (Mon 30) is a regular holiday; 12 working days besides.
    const p = computePayslip(input("2026-11-16", "2026-11-30"));
    expect(p.daysWorked).toBe(12);
    expect(p.holidays.map((h) => h.name)).toEqual(["Bonifacio Day"]);
    expect(p.gross.toFixed(2)).toBe("11050.00"); // 13 x 850
    expect(p.basicPay.toFixed(2)).toBe("10200.00"); // 12 x 850: holiday pay isn't basic pay
  });

  it("counts a worked regular holiday twice, DOLE's 200%", () => {
    const entries = [...presentOnWorkDays("2026-11-16", "2026-11-30"), { date: "2026-11-30", status: "present" as const, timeIn: "08:00", timeOut: "17:00", excused: false }];
    const p = computePayslip(input("2026-11-16", "2026-11-30", { entries }));
    expect(p.paidDays.toString()).toBe("14");
  });

  it("pays a regular holiday once it has passed, Sundays included, but no special non-working day without work", () => {
    // 1-15 Nov: All Saints' (Sunday) and All Souls' (Monday) are special: no work, no pay.
    expect(computePayslip(input("2026-11-01", "2026-11-15", { entries: [] })).holidays).toEqual([]);
    // A regular holiday on Sunday, Nov 8, nothing entered: one day.
    const days = cutoffDays("2026-11-01", "2026-11-15", [0], [{ date: "2026-11-08", name: "Test Day", kind: "regular" }]).days;
    const p = computePayslip(input("2026-11-01", "2026-11-15", { days, entries: [] }));
    expect(p.holidays.map((h) => h.date)).toEqual(["2026-11-08"]);
    expect(p.earnings?.holidays.toFixed(2)).toBe("850.00");
  });

  it("waits until a holiday has passed before paying it", () => {
    // Bonifacio Day is Nov 30: not yet on Nov 30, paid from Dec 1.
    expect(computePayslip(input("2026-11-16", "2026-11-30", { holidaysBefore: "2026-11-30" })).holidays).toEqual([]);
    expect(computePayslip(input("2026-11-16", "2026-11-30", { holidaysBefore: "2026-12-01" })).holidays).toHaveLength(1);
  });

  it("pays DOLE's premium for work on a rest day or holiday, and leaves an absent holiday unpaid", () => {
    const at = (date: string, half = false) => ({ date, status: half ? ("half_day" as const) : ("present" as const), timeIn: "08:00", timeOut: "17:00", excused: false });
    const only = { holidaysBefore: "2026-11-01" }; // no unworked holiday pay in the way
    // A special non-working day on a Sunday (All Saints'): 150%, with no holiday pay.
    const sunday = computePayslip(input("2026-11-01", "2026-11-15", { entries: [at("2026-11-01")], ...only }));
    expect(sunday.gross.toFixed(2)).toBe("1275.00");
    expect(sunday.earnings?.premium.toFixed(2)).toBe("425.00");
    expect(sunday.holidays).toEqual([]);
    // A special non-working weekday (All Souls'): 130%.
    expect(computePayslip(input("2026-11-01", "2026-11-15", { entries: [at("2026-11-02")], ...only })).gross.toFixed(2)).toBe("1105.00");
    // An ordinary Sunday: 130%; half of it: 65%.
    expect(computePayslip(input("2026-11-01", "2026-11-15", { entries: [at("2026-11-08")], ...only })).gross.toFixed(2)).toBe("1105.00");
    expect(computePayslip(input("2026-11-01", "2026-11-15", { entries: [at("2026-11-08", true)], ...only })).gross.toFixed(2)).toBe("552.50");
    // A regular holiday on a Sunday: 260%, and the premium stays out of basic pay.
    const rizal = computePayslip(input("2026-11-01", "2026-11-15", { days: cutoffDays("2026-11-01", "2026-11-15", [0], [{ date: "2026-11-08", name: "Test Day", kind: "regular" }]).days, entries: [at("2026-11-08")], ...only }));
    expect(rizal.gross.toFixed(2)).toBe("2210.00");
    expect(rizal.basicPay.toFixed(2)).toBe("850.00");
    expect(rizal.premiumDays).toBe(1);
    const absent = computePayslip(input("2026-11-01", "2026-11-15", { entries: [{ date: "2026-11-02", status: "absent", timeIn: null, timeOut: null, excused: false }] }));
    expect(absent.holidays.map((h) => h.date)).not.toContain("2026-11-02");
  });

  describe("absent before a regular holiday (DOLE)", () => {
    // Bonifacio Day is Mon Nov 30; Sat Nov 28 is the working day before it (Sunday is the rest day).
    const at = (date: string, status: AttendanceEntry["status"]) => ({ date, status, timeIn: status === "present" ? "08:00" : null, timeOut: status === "present" ? "17:00" : null, excused: false });
    const with_ = (...changed: AttendanceEntry[]) =>
      computePayslip(input("2026-11-16", "2026-11-30", { entries: [...presentOnWorkDays("2026-11-16", "2026-11-30").filter((e) => !changed.some((c) => c.date === e.date)), ...changed] })).holidays;

    it("pays no holiday to someone absent on the last working day before it", () => {
      expect(with_(at("2026-11-28", "absent"))).toEqual([]);
    });

    it("still pays it after an absence earlier in the week, paid leave, or nothing entered", () => {
      expect(with_(at("2026-11-27", "absent"))).toHaveLength(1);
      expect(with_(at("2026-11-28", "leave"))).toHaveLength(1);
      expect(with_(at("2026-11-28", "sick_leave"))).toHaveLength(1);
      // A half day came in, so it isn't an absence (attendance-sessions ticket 05).
      expect(with_({ ...at("2026-11-28", "half_day"), sessions: { morningIn: "07:30", morningOut: "12:00", afternoonIn: "", afternoonOut: "" } })).toHaveLength(1);
      const blank = computePayslip(input("2026-11-16", "2026-11-30", { entries: presentOnWorkDays("2026-11-16", "2026-11-30", ["2026-11-28"]) }));
      expect(blank.holidays).toHaveLength(1);
    });

    it("pays someone who works the holiday anyway", () => {
      expect(with_(at("2026-11-28", "absent"), at("2026-11-30", "present"))).toHaveLength(1);
    });

    it("blocks two holidays in a row after an absence, but a worked first holiday pays the second", () => {
      const two = cutoffDays("2026-11-16", "2026-11-30", [0], [
        { date: "2026-11-26", name: "First", kind: "regular" },
        { date: "2026-11-27", name: "Second", kind: "regular" },
      ]).days;
      const run = (entries: AttendanceEntry[]) => computePayslip(input("2026-11-16", "2026-11-30", { days: two, entries })).holidays.map((h) => h.name);
      expect(run([at("2026-11-25", "absent")])).toEqual([]);
      expect(run([at("2026-11-25", "absent"), at("2026-11-26", "present")])).toEqual(["First", "Second"]);
      expect(run([at("2026-11-25", "present")])).toEqual(["First", "Second"]);
    });

    it("looks back into the days before the cutoff", () => {
      // A regular holiday on Mon Nov 16, the cutoff's first day; Sat Nov 14 is before it.
      const days = cutoffDays("2026-11-16", "2026-11-30", [0], [{ date: "2026-11-16", name: "Test Day", kind: "regular" }]).days;
      const daysBefore = cutoffDays("2026-11-02", "2026-11-15", [0], []).days;
      const run = (status: AttendanceEntry["status"]) =>
        computePayslip(input("2026-11-16", "2026-11-30", { days, daysBefore, entries: [at("2026-11-14", status)] })).holidays;
      expect(run("absent")).toEqual([]);
      expect(run("present")).toHaveLength(1);
    });
  });

  it("pays holidays up to the last day of work, and none after it", () => {
    expect(computePayslip(input("2026-11-16", "2026-11-30", { separatedOn: "2026-11-30" })).holidays).toHaveLength(1);
    expect(computePayslip(input("2026-11-16", "2026-11-30", { separatedOn: "2026-11-27" })).holidays).toEqual([]);
  });

  it("pays Rosa 200% for working December 25 when her last day is December 28", () => {
    const days = cutoffDays("2026-12-16", "2026-12-31", [0], [{ date: "2026-12-25", name: "Christmas Day", kind: "regular" }]).days;
    const p = computePayslip(input("2026-12-16", "2026-12-31", { days, separatedOn: "2026-12-28", entries: [{ date: "2026-12-25", status: "present", timeIn: "08:00", timeOut: "17:00", excused: false }] }));
    expect(p.holidays).toHaveLength(1);
    expect(p.gross.dividedBy(p.dailyRate!).toString()).toBe("2");
  });

  it("gives no holiday pay before the hire date", () => {
    // Hired Dec 1: Bonifacio Day on Nov 30 came before they were employed.
    expect(computePayslip(input("2026-11-16", "2026-11-30", { hireDate: "2026-12-01" })).holidays).toEqual([]);
    expect(computePayslip(input("2026-11-16", "2026-11-30", { hireDate: "2026-11-30" })).holidays).toHaveLength(1);
  });

  it("prices each day at that day's rate when the rate changes mid-cutoff", () => {
    // ₱610 until 21 Oct (5 working days), ₱650 from 22 Oct (9 working days).
    const p = computePayslip(
      input("2026-10-16", "2026-10-31", {
        rates: [{ dailyRate: "610", effectiveDate: "2026-01-01" }, { dailyRate: "650", effectiveDate: "2026-10-22" }],
      }),
    );
    expect(p.gross.toFixed(2)).toBe("8900.00");
    expect(p.rateChanged).toBe(true);
    expect(p.dailyRate?.toFixed(2)).toBe("650.00");
  });

  it("rounds each line to the centavo, half up", () => {
    // ₱650.25 x 12.5 days = 8,128.125 → 8,128.13; 5% of that = 406.4065 → 406.41.
    const entries = presentOnWorkDays("2026-10-16", "2026-10-31").slice(0, 12);
    entries.push({ date: "2026-10-31", status: "half_day", timeIn: null, timeOut: null, excused: false });
    const p = computePayslip(
      input("2026-10-16", "2026-10-31", { entries, rates: [{ dailyRate: "650.25", effectiveDate: "2026-01-01" }] }),
    );
    expect(p.gross.toFixed(2)).toBe("8128.13");
    expect(p.sss.toFixed(2)).toBe("406.41");
    expect(p.net.toFixed(2)).toBe(p.gross.minus(p.sss).minus(p.philhealth).toFixed(2));
  });

  it("deducts late and undertime at the hourly rate x minutes / 60, rounded once (PAY-13)", () => {
    const at645 = [{ dailyRate: "645", effectiveDate: "2026-01-01" }];
    const late = presentOnWorkDays("2026-10-16", "2026-10-31");
    late[0] = { ...late[0], timeIn: "08:16" };
    // ₱645 / 8 = ₱80.63 an hour; 16 min = ₱21.50.
    const p = computePayslip(input("2026-10-16", "2026-10-31", { entries: late, rates: at645 }));
    expect(p.lateMinutes).toBe(16);
    expect(p.lateUndertime.toFixed(2)).toBe("21.50");
    const under = presentOnWorkDays("2026-10-16", "2026-10-31");
    under[0] = { ...under[0], timeOut: "16:40" };
    // 20 min = 80.63 × 20 / 60 = 26.877, ₱26.88.
    expect(computePayslip(input("2026-10-16", "2026-10-31", { entries: under, rates: at645 })).lateUndertime.toFixed(2)).toBe("26.88");
    // Excused, or a half day: nothing.
    const excused = [{ ...late[0], excused: true }, ...late.slice(1)];
    expect(computePayslip(input("2026-10-16", "2026-10-31", { entries: excused, rates: at645 })).lateUndertime.toFixed(2)).toBe("0.00");
  });

  it("deducts late on a premium day at that day's rate less its unworked pay (PAY-13)", () => {
    // Bonifacio Day (Mon 30 Nov, regular holiday) and Sun 29 Nov (rest day), an hour late each, at ₱800 (₱100 an hour).
    const at800 = [{ dailyRate: "800", effectiveDate: "2026-01-01" }];
    const holiday = [{ date: "2026-11-30", status: "present" as const, timeIn: "09:00", timeOut: "17:00", excused: false }];
    expect(computePayslip(input("2026-11-16", "2026-11-30", { entries: holiday, rates: at800 })).lateUndertime.toFixed(2)).toBe("100.00");
    const rest = [{ date: "2026-11-29", status: "present" as const, timeIn: "09:00", timeOut: "17:00", excused: false }];
    expect(computePayslip(input("2026-11-16", "2026-11-30", { entries: rest, rates: at800 })).lateUndertime.toFixed(2)).toBe("130.00");
  });

  describe("late and undertime out of basic pay (PAY-8)", () => {
    const at800 = [{ dailyRate: "800", effectiveDate: "2026-01-01" }];
    const day = (date: string, timeIn = "08:00", timeOut = "17:00") => [{ date, status: "present" as const, timeIn, timeOut, excused: false }];
    const slip = (entries: ReturnType<typeof day>) => computePayslip(input("2026-11-16", "2026-11-30", { entries, rates: at800 }));

    it("lowers basic pay by exactly the late on an ordinary day", () => {
      // Tue 17 Nov, an hour late and 30 minutes undertime: ₱150.00 at ₱100 an hour.
      const p = slip(day("2026-11-17", "09:00", "16:30"));
      expect(p.lateUndertime.toFixed(2)).toBe("150.00");
      expect(p.basicPay.toFixed(2)).toBe(slip(day("2026-11-17")).basicPay.minus(150).toFixed(2));
    });

    it("lowers it by the day's 100% share on a rest day, less than the late line", () => {
      // Sun 29 Nov, an hour late: ₱130.00 off net pay, ₱100.00 off basic pay.
      const p = slip(day("2026-11-29", "09:00"));
      expect(p.lateUndertime.toFixed(2)).toBe("130.00");
      expect(p.basicPay.toFixed(2)).toBe(slip(day("2026-11-29")).basicPay.minus(100).toFixed(2));
    });

    it("takes a day of nearly all late and undertime down to what was worked, not below ₱0", () => {
      // Mon 16 Nov, in at 09:00 and out at 09:05.
      const p = slip(day("2026-11-16", "09:00", "09:05"));
      expect(p.basicPay.greaterThanOrEqualTo(0)).toBe(true);
      expect(p.basicPay.toFixed(2)).toBe(slip(day("2026-11-16")).basicPay.minus(p.lateUndertime).toFixed(2));
    });

    it("keeps a payslip saved before v22 at the basic pay it saved (ADR 0006)", () => {
      const saved = { ...toSaved(slip(day("2026-11-17", "09:00"))), v: 21, basicPay: "800.00" };
      expect(fromSaved(saved).basicPay.toFixed(2)).toBe("800.00");
      expect(toSaved(slip(day("2026-11-17"))).v).toBe(24);
    });
  });

  it("blocks approval when there's no rate, or when net pay is below zero (PAY-20)", () => {
    const noRate = computePayslip(input("2026-10-16", "2026-10-31", { rates: [] }));
    expect(noRate.gross.toFixed(2)).toBe("0.00");
    expect(noRate.blockers[0]).toMatch(/No daily rate applies/);

    const tooMuchBale = computePayslip(input("2026-10-16", "2026-10-31", { entries: presentOnWorkDays("2026-10-16", "2026-10-31").slice(0, 2), baleDays: 5 }));
    expect(tooMuchBale.net.isNegative()).toBe(true);
    expect(tooMuchBale.blockers).toContain(NET_BELOW_ZERO);
    expect(tooMuchBale.warnings.join(" ")).not.toMatch(/below zero/);

    // A deduction that takes net pay to exactly ₱0.00 is fine.
    const full = computePayslip(input("2026-10-16", "2026-10-31"));
    const zero = computePayslip(input("2026-10-16", "2026-10-31", { adjustments: [{ amount: full.net.negated().toFixed(2), reason: "Charge" }] }));
    expect(zero.net.toFixed(2)).toBe("0.00");
    expect(zero.blockers).not.toContain(NET_BELOW_ZERO);
  });

  it("lowers taxable pay for a deduction ticked taxable, and not for one left off (PAY-14)", () => {
    const base = computePayslip(input("2026-10-16", "2026-10-31")).taxablePay!;
    const ticked = computePayslip(input("2026-10-16", "2026-10-31", { adjustments: [{ amount: "-1000", reason: "Overpaid pay", taxable: true }] }));
    const off = computePayslip(input("2026-10-16", "2026-10-31", { adjustments: [{ amount: "-1000", reason: "Charge" }] }));
    // ₱1,000 off, less the ₱50 of SSS the lower base saves.
    expect(ticked.taxablePay!.toFixed(2)).toBe(base.minus(950).toFixed(2));
    expect(off.taxablePay!.toFixed(2)).toBe(base.toFixed(2));
  });

  it("pays nothing for a cutoff with no attendance", () => {
    const p = computePayslip(input("2026-10-16", "2026-10-31", { entries: [] }));
    expect(p.net.toFixed(2)).toBe("0.00");
    expect(eachDay("2026-10-16", "2026-10-31")).toHaveLength(16);
  });

  it("adds adjustments to net pay, after deductions", () => {
    const p = computePayslip(
      input("2026-10-16", "2026-10-31", {
        adjustments: [
          { amount: "500", reason: "Underpaid holiday, 16-30 Nov" },
          { amount: "-120.50", reason: "Overpaid half day" },
        ],
      }),
    );
    expect(p.adjustmentTotal.toFixed(2)).toBe("379.50");
    expect(p.gross.toFixed(2)).toBe("11900.00"); // contributions stay on gross
    expect(p.net.toFixed(2)).toBe("10575.96"); // 10,196.46 + 379.50
  });

  it("saves and restores a payslip without losing a centavo", () => {
    const p = computePayslip(input("2026-11-16", "2026-11-30", { baleDays: 1.5, adjustments: [{ amount: "10.05", reason: "x" }] }));
    const back = fromSaved(JSON.parse(JSON.stringify(toSaved(p))));
    expect(back.net.toFixed(2)).toBe(p.net.toFixed(2));
    expect(back.gross.equals(p.gross)).toBe(true);
    expect(back.holidays).toEqual(p.holidays);
    expect(back.employer.sss.equals(p.employer.sss)).toBe(true);
    expect(back.contributionBase?.toFixed(2)).toBe(p.contributionBase?.toFixed(2));
  });

  it("reads a payslip saved before contribution tables with ₱0 employer shares", () => {
    const { employer, contributionBase, contributionsTakenOn, ...v1 } = toSaved(computePayslip(input("2026-10-16", "2026-10-31")));
    void [employer, contributionBase, contributionsTakenOn];
    const back = fromSaved({ ...v1, v: 1, percents: { sss: "5", philhealth: "5", pagibig: "0" } } as never);
    expect(back.employer.sss.toFixed(2)).toBe("0.00");
    expect(back.contributionBase).toBeNull();
    expect(back.sss.toFixed(2)).toBe("595.00");
  });

  it("gives the reports ₱0 employer share, ₱0 tax and basic pay = gross for v1 payslips", () => {
    // v1 had neither employer shares, basic pay nor withholding tax.
    const { employer, contributionBase, contributionsTakenOn, basicPay, taxablePay, withholdingTax, ...v1 } = toSaved(
      computePayslip(input("2026-11-16", "2026-11-30")),
    );
    void [employer, contributionBase, contributionsTakenOn, basicPay, taxablePay, withholdingTax];
    const back = fromSaved({ ...v1, v: 1 } as never);
    const sent = remittanceFigures([back]);
    expect(sent.sss.employer.toFixed(2)).toBe("0.00");
    expect(sent.sss.total.toFixed(2)).toBe(back.sss.toFixed(2));
    const bir = certificateFigures([back]);
    expect(bir.withheld.toFixed(2)).toBe("0.00");
    expect(bir.thirteenth.toFixed(2)).toBe(peso(back.gross.dividedBy(12)).toFixed(2));
  });
});

describe("holiday attendance", () => {
  const holiday = (date: string) => ({ date, status: "holiday" as const, timeIn: null, timeOut: null, excused: false });

  it("pays a regular holiday marked Holiday outside basic pay, and a special one not at all", () => {
    const early = { holidaysBefore: "2026-11-16" }; // before Bonifacio Day has passed
    const p = computePayslip(input("2026-11-16", "2026-11-30", { entries: [holiday("2026-11-30")], ...early }));
    expect(p.holidays).toEqual([{ date: "2026-11-30", name: "Bonifacio Day" }]);
    expect(p.gross.toFixed(2)).toBe("850.00");
    expect(p.earnings?.holidays.toFixed(2)).toBe("850.00");
    expect(p.basicPay.toFixed(2)).toBe("0.00");
    // All Saints' Day, special non-working: no work, no pay, even marked.
    expect(computePayslip(input("2026-11-01", "2026-11-15", { entries: [holiday("2026-11-01")] })).gross.toFixed(2)).toBe("0.00");
  });

  it("pays a regular holiday once, marked or not", () => {
    const marked = computePayslip(input("2026-11-16", "2026-11-30", { entries: [holiday("2026-11-30")] }));
    const unmarked = computePayslip(input("2026-11-16", "2026-11-30", { entries: [] }));
    expect(marked.holidays.length).toBe(1);
    expect(marked.gross.toFixed(2)).toBe(unmarked.gross.toFixed(2));
  });
});

describe("contributions", () => {
  // The tables the migration seeds: SSS 2025 (5% of a ₱500-step salary credit),
  // PhilHealth 2024 (2.5%, ₱250 minimum) and Pag-IBIG 2024 (2%, ₱200 from ₱10,000).
  const seeded: ContributionTable[] = [
    {
      agency: "sss",
      effectiveDate: "2025-01-01",
      rows: Array.from({ length: 61 }, (_, i) => 5000 + i * 500).map((msc) => ({
        from: msc === 5000 ? 0 : msc - 250,
        to: msc === 35000 ? null : msc + 249.99,
        employee: { kind: "fixed" as const, value: msc * 0.05 },
        employer: { kind: "fixed" as const, value: msc * 0.1 },
        ec: msc < 15000 ? 10 : 30,
      })),
    },
    {
      agency: "philhealth",
      effectiveDate: "2024-01-01",
      rows: [
        { from: 0, to: 9999.99, employee: { kind: "fixed", value: 250 }, employer: { kind: "fixed", value: 250 }, ec: 0 },
        { from: 10000, to: 99999.99, employee: { kind: "percent", value: 2.5 }, employer: { kind: "percent", value: 2.5 }, ec: 0 },
        { from: 100000, to: null, employee: { kind: "fixed", value: 2500 }, employer: { kind: "fixed", value: 2500 }, ec: 0 },
      ],
    },
    {
      agency: "pagibig",
      effectiveDate: "2024-02-01",
      rows: [
        { from: 0, to: 1500, employee: { kind: "percent", value: 1 }, employer: { kind: "percent", value: 2 }, ec: 0 },
        { from: 1500.01, to: 10000, employee: { kind: "percent", value: 2 }, employer: { kind: "percent", value: 2 }, ec: 0 },
        { from: 10000.01, to: null, employee: { kind: "fixed", value: 200 }, employer: { kind: "fixed", value: 200 }, ec: 0 },
      ],
    },
  ];
  // `n` days worked in a row from `start`, at `rate` a day. The periods are
  // long enough for any count the tests use; only the pay matters here, so no
  // day is a rest day (no premium).
  const worked = (start: string, end: string, n: number, rate = "700") =>
    input(start, end, {
      days: cutoffDays(start, end, [], []).days,
      entries: eachDay(start, end).slice(0, n).map((date) => ({ date, status: "present", timeIn: "08:00", timeOut: "17:00", excused: false })),
      rates: [{ dailyRate: rate, effectiveDate: "2026-01-01" }],
    });
  const first = (n: number, rate?: string) =>
    computePayslip({ ...worked("2026-10-01", "2026-10-16", n, rate), contributions: { half: "first", tables: seeded, on: "2026-10-01", takenOn: "Oct 16–31" } });
  const monthEnd = (n: number, took: Payslip | null, rate?: string, over: Partial<PayslipInput> = {}) =>
    computePayslip({
      ...worked("2026-10-15", "2026-10-31", n, rate),
      contributions: { half: "month_end", tables: seeded, on: "2026-10-01", first: { label: "Oct 1–15", took: took && { gross: took.gross, sss: took.sss, pagibig: took.pagibig } } },
      ...over,
    });
  const taken = (p: Payslip) => [p.sss, p.philhealth, p.pagibig].map((m) => m.toFixed(2));

  describe("taxable adjustments in the SSS and Pag-IBIG base (PAY-4)", () => {
    // Ramon at ₱645: 13 days on each cutoff, ₱16,770 a month, the ₱17,000 SSS bracket.
    const ramonFirst = (adjustments: PayslipInput["adjustments"] = [], days = 13) =>
      computePayslip({ ...worked("2026-10-01", "2026-10-16", days, "645"), adjustments, contributions: { half: "first", tables: seeded, on: "2026-10-01", takenOn: "Oct 16–31" } });
    const ramon = (adjustments: PayslipInput["adjustments"] = [], took = ramonFirst(), days = 13) =>
      computePayslip({ ...worked("2026-10-15", "2026-10-31", days, "645"), adjustments, contributions: { half: "month_end", tables: seeded, on: "2026-10-01", first: { label: "Oct 1–15", took: tookOf(took) } } });
    const trip = { amount: "3000", reason: "Trip allowance, Oct 20", taxable: true };
    const base = (p: Payslip) => [p.contributionBase?.toFixed(2), p.owes?.sss.toFixed(2)];

    it("puts a driver with a taxable trip allowance in the bracket their real pay gives", () => {
      expect(base(ramon())).toEqual(["16770.00", "850.00"]);
      const p = ramon([trip]);
      expect(base(p)).toEqual(["19770.00", "1000.00"]);
      expect(p.employer.sss.toFixed(2)).toBe("2000.00");
      expect(contributionLine(p, "sss", formatPeso).detail).toBe("Month owes ₱1,000.00, first cutoff took ₱212.50");
      // PhilHealth stays on ₱645 × 313 ÷ 12.
      expect(p.philhealthBase?.toFixed(2)).toBe("16823.75");
      expect(p.philhealth.toFixed(2)).toBe(ramon().philhealth.toFixed(2));
    });

    it("lowers the base for a taxable deduction", () => {
      expect(base(ramon([{ amount: "-500", reason: "Holiday paid by mistake", taxable: true }]))).toEqual(["16270.00", "825.00"]);
    });

    it("leaves out unticked adjustments, other benefits and the 13th-month shortfall", () => {
      const out: NonNullable<PayslipInput["adjustments"]> = [
        { amount: "1500", reason: "Fuel receipt", taxable: false },
        { amount: "-500", reason: "Uniform", taxable: false },
        { amount: "3000", reason: "Christmas bonus", kind: "other_benefit", taxable: true },
        { amount: "3000", reason: "13th month 2025", kind: "thirteenth_month_shortfall" },
      ];
      for (const a of out) expect(base(ramon([a]))).toEqual(["16770.00", "850.00"]);
    });

    it("counts a first cutoff's taxable adjustment there and at month end", () => {
      const a = ramonFirst([trip]);
      // ₱11,385 owes SSS ₱575, half of it now.
      expect(a.contributionBase?.toFixed(2)).toBe("11385.00");
      expect(a.sss.toFixed(2)).toBe("287.50");
      expect(base(ramon([], fromSaved(toSaved(a))))).toEqual(["19770.00", "1000.00"]);
    });

    it("never changes PhilHealth", () => {
      // Only an allowance all month: SSS on it, no PhilHealth, wherever it was paid.
      for (const p of [ramon([trip], ramonFirst([], 0), 0), ramon([], ramonFirst([trip], 0), 0)]) {
        expect(base(p)).toEqual(["3000.00", "250.00"]);
        expect(p.owes?.philhealth.toFixed(2)).toBe("0.00");
        expect(p.philhealthBase).toBeNull();
      }
      // A deduction larger than the month's pay: no SSS base left, PhilHealth still owed.
      const wiped = ramon([{ amount: "-20000", reason: "Overpaid pay", taxable: true }]);
      expect(base(wiped)).toEqual(["0.00", "0.00"]);
      expect(wiped.owes?.philhealth.toFixed(2)).toBe(ramon().owes?.philhealth.toFixed(2));
      expect(wiped.warnings.filter((w) => w.includes("table covers"))).toEqual([]);
    });
  });

  describe("contribution bases (PAY-4, payroll dry run ticket 02)", () => {
    // Ramon at ₱645: 13 days on each cutoff, ₱16,770 a month, the ₱17,000 SSS bracket.
    const lateOn = (p: PayslipInput, minutes: number, undertime = false): PayslipInput => ({
      ...p,
      entries: p.entries.map((e, i) => (i ? e : undertime ? { ...e, timeOut: `16:${60 - minutes}` } : { ...e, timeIn: `08:${minutes}` })),
    });
    const ramonFirst = (late = 0) =>
      computePayslip(lateOn({ ...worked("2026-10-01", "2026-10-16", 13, "645"), contributions: { half: "first", tables: seeded, on: "2026-10-01", takenOn: "Oct 16–31" } }, late));
    const ramon = (took: Payslip, late = 0, undertime = false) =>
      computePayslip(lateOn({ ...worked("2026-10-15", "2026-10-31", 13, "645"), contributions: { half: "month_end", tables: seeded, on: "2026-10-01", first: { label: "Oct 1–15", took: tookOf(took) } } }, late, undertime));

    it("takes PhilHealth on the daily rate × 313 ÷ 12", () => {
      const p = ramon(ramonFirst());
      expect(p.philhealthBase?.toFixed(2)).toBe("16823.75");
      expect([p.philhealth, p.employer.philhealth].map((m) => m.toFixed(2))).toEqual(["420.59", "420.59"]);
      expect(contributionLine(p, "philhealth", formatPeso).detail).toBe("On ₱16,823.75 basic salary (₱645.00 × 313 ÷ 12)");
    });

    it("keeps a payslip saved on the daily rate × 26 as it was", () => {
      const saved = { ...toSaved(ramon(ramonFirst())), philhealthBase: "16770.00", philhealth: "419.25" };
      expect(contributionLine(fromSaved(saved), "philhealth", formatPeso).detail).toBe("On ₱16,770.00 basic salary (₱645.00 × 26 days)");
    });

    it("takes late off the SSS and Pag-IBIG base", () => {
      // 30 minutes late at ₱80.63 an hour is ₱40.32: ₱16,729.68 is the ₱16,500 bracket.
      const p = ramon(ramonFirst(), 30);
      expect(p.lateUndertime.toFixed(2)).toBe("40.32");
      expect(p.contributionBase?.toFixed(2)).toBe("16729.68");
      expect([p.owes?.sss, p.employer.sss].map((m) => m?.toFixed(2))).toEqual(["825.00", "1650.00"]);
      expect(p.philhealthBase?.toFixed(2)).toBe("16823.75");
    });

    it("takes late off a first cutoff saved with late still in its base (v19)", () => {
      const a = ramonFirst(30);
      const old = { ...a, contributionBase: peso(8385) };
      expect(new Decimal(tookOf(old, true).gross).toFixed(2)).toBe("8344.68");
      expect(new Decimal(tookOf(a).gross).toFixed(2)).toBe("8344.68");
    });

    it("never calls a ₱0 daily rate's salary × 26", () => {
      const p = { ...ramon(ramonFirst()), dailyRate: peso(0), philhealthBase: peso(0) };
      expect(contributionLine(p, "philhealth", formatPeso).detail).toBe("On ₱0.00 basic salary (₱0.00 × 313 ÷ 12)");
    });

    it("takes undertime off too, and late on the first cutoff counts at month end", () => {
      const a = ramonFirst(30);
      expect(a.contributionBase?.toFixed(2)).toBe("8344.68");
      expect(ramon(fromSaved(toSaved(a))).contributionBase?.toFixed(2)).toBe("16729.68");
      expect(ramon(ramonFirst(), 30, true).contributionBase?.toFixed(2)).toBe("16729.68");
    });
  });

  describe("a month with maternity leave (PAY-4, PAY-27)", () => {
    // Ana at ₱645: her usual monthly salary is ₱645 × 313 ÷ 12 = ₱16,823.75, the ₱17,000 SSS bracket.
    const USUAL = "Contributions are on her usual monthly salary, ₱16,823.75 (₱645.00 × 313 ÷ 12), because of maternity leave.";
    const leave = [{ start: "2026-10-01", end: "2027-01-13" }];
    const advance = [
      { amount: "50000", reason: "Maternity benefit advance", maternityPay: "advance" as const },
      { amount: "10000", reason: "Salary differential", maternityPay: "differential" as const },
    ];
    const anaFirst = (days: number, over: Partial<PayslipInput> = {}) =>
      computePayslip({ ...worked("2026-10-01", "2026-10-16", days, "645"), maternity: leave, contributions: { half: "first", tables: seeded, on: "2026-10-01", takenOn: "Oct 16–31" }, ...over });
    const ana = (days: number, took: Payslip, over: Partial<PayslipInput> = {}) =>
      computePayslip({ ...worked("2026-10-15", "2026-10-31", days, "645"), maternity: leave, contributions: { half: "month_end", tables: seeded, on: "2026-10-01", first: { label: "Oct 1–15", took: tookOf(took) } }, ...over });

    it("takes her shares on her usual monthly salary from her maternity pay when she's on leave all month", () => {
      const p = ana(0, anaFirst(0), { adjustments: advance });
      expect(p.contributionBase?.toFixed(2)).toBe("16823.75");
      expect(taken(p)).toEqual(["850.00", "420.59", "200.00"]);
      expect([p.employer.sss, p.employer.philhealth, p.employer.pagibig, p.employer.ec].map((m) => m.toFixed(2))).toEqual(["1700.00", "420.59", "200.00", "30.00"]);
      expect(p.notTaken).toBeNull();
      expect(p.net.toFixed(2)).toBe("58529.41");
      expect(p.notes).toContain(USUAL);
      expect(fromSaved(toSaved(p)).notes).toContain(USUAL);
    });

    it("takes them from the salary differential alone", () => {
      expect(taken(ana(0, anaFirst(0), { adjustments: [advance[1]!] }))).toEqual(["850.00", "420.59", "200.00"]);
    });

    it("leaves her shares to the employer, never to be taken back, with no maternity pay", () => {
      const p = ana(0, anaFirst(0));
      expect(taken(p)).toEqual(["0.00", "0.00", "0.00"]);
      expect(p.net.toFixed(2)).toBe("0.00");
      expect(p.blockers).toEqual([]);
      expect([p.notTaken?.sss, p.notTaken?.philhealth, p.notTaken?.pagibig].map((m) => m?.toFixed(2))).toEqual(["850.00", "420.59", "200.00"]);
      expect(p.maternityMonth).toBe(true);
      expect(p.warnings).toContain("₱1,470.59 of contributions couldn't be taken without net pay going below ₱0. The company remits it. Don't take it back: it's a maternity leave month.");
    });

    it("uses her usual salary when she worked half the month", () => {
      const first = anaFirst(13);
      // The first cutoff is on its own pay, as in any month.
      expect(first.contributionBase?.toFixed(2)).toBe("8385.00");
      expect(first.notes).toEqual([]);
      const p = ana(0, first, { maternity: [{ start: "2026-10-16", end: "2027-01-28" }] });
      expect(p.contributionBase?.toFixed(2)).toBe("16823.75");
      expect(p.owes?.sss.toFixed(2)).toBe("850.00");
      expect(p.notes).toContain(USUAL);
    });

    it("uses the month's pay when it's more than her usual salary", () => {
      // 26 days (₱16,770) and 20 h of overtime at ₱80.63 × 125% (₱2,015.75).
      const p = ana(13, anaFirst(13), { overtime: [{ date: "2026-10-15", minutes: 1200 }] });
      expect(p.contributionBase?.toFixed(2)).toBe("18785.75");
      expect(p.notes).toEqual([]);
    });

    it("leaves a month with no maternity leave day as it was", () => {
      const p = ana(0, anaFirst(0), { maternity: [{ start: "2026-06-01", end: "2026-09-30" }], adjustments: advance });
      expect(p.contributionBase?.toFixed(2)).toBe("0.00");
      expect(p.maternityMonth).toBe(false);
      expect(taken(p)).toEqual(["0.00", "0.00", "0.00"]);
      expect(p.owes?.philhealth.toFixed(2)).toBe("0.00");
    });
  });

  it("splits a 12-day then 16-day month: Pag-IBIG and half of SSS first, PhilHealth and the rest at month end", () => {
    // ₱8,400, then ₱11,200: a ₱19,600 month owes SSS ₱975 and Pag-IBIG ₱200; PhilHealth is 2.5% of ₱700 × 313 ÷ 12 = ₱456.46.
    const a = first(12);
    expect(taken(a)).toEqual(["212.50", "0.00", "200.00"]);
    expect(contributionLine(a, "sss", formatPeso).detail).toBe("Half of ₱425.00, first cutoff's pay");
    expect(contributionLine(a, "philhealth", formatPeso)).toEqual({ detail: "Deducted on the second cutoff's pay", elsewhere: true });
    expect(a.employer.sss.toFixed(2)).toBe("0.00");
    const b = monthEnd(16, a);
    expect(b.contributionBase?.toFixed(2)).toBe("19600.00");
    expect(taken(b)).toEqual(["762.50", "456.46", "0.00"]);
    expect(contributionLine(b, "philhealth", formatPeso).detail).toBe("On ₱18,258.33 basic salary (₱700.00 × 313 ÷ 12)");
    expect(contributionLine(b, "sss", formatPeso).detail).toBe("Month owes ₱975.00, first cutoff took ₱212.50");
    expect(b.employer.sss.toFixed(2)).toBe("1950.00");
    expect(a.sss.plus(b.sss).plus(b.philhealth).plus(a.pagibig).plus(b.pagibig).toFixed(2)).toBe("1631.46");
  });

  it("never takes too much on the first cutoff: 16 days then 12, no SSS refund", () => {
    const a = first(16);
    expect(taken(a)).toEqual(["275.00", "0.00", "200.00"]);
    expect(taken(monthEnd(12, a))).toEqual(["700.00", "456.46", "0.00"]);
  });

  it("takes everything at month end when the first cutoff paid nothing, with a note on both", () => {
    // ₱0, then 16 days at ₱500: ₱8,000 owes Pag-IBIG ₱160 and SSS ₱400; PhilHealth is 2.5% of ₱500 × 313 ÷ 12 = ₱326.04.
    const a = first(0);
    expect(taken(a)).toEqual(["0.00", "0.00", "0.00"]);
    expect(a.notes).toEqual(["No pay this cutoff. Pag-IBIG and SSS come off the second cutoff (Oct 16–31)."]);
    const b = monthEnd(16, a, "500");
    expect(taken(b)).toEqual(["400.00", "326.04", "160.00"]);
    expect(b.deductions.toFixed(2)).toBe("886.04");
    expect(b.notes).toEqual(["Includes Pag-IBIG and SSS from the first cutoff."]);
  });

  it("gives back the Pag-IBIG a month under ₱10,000 didn't owe", () => {
    // 5 days, then 5: ₱7,000 owes Pag-IBIG ₱140 of the ₱200 taken.
    const b = monthEnd(5, first(5));
    expect(b.pagibig.toFixed(2)).toBe("-60.00");
    expect(contributionLine(b, "pagibig", formatPeso).detail).toBe("Month owes ₱140.00, first cutoff took ₱200.00");
  });

  it("keeps net pay at ₱0 when the month end can't cover what it owes, and reports the rest", () => {
    // ₱20,000 first (SSS ₱500 taken), then one ₱700 day: SSS ₱525 and PhilHealth ₱456.46 (₱700 × 313 ÷ 12) are due.
    const took = { ...first(1), gross: peso(20000), sss: peso(500), pagibig: peso(200) };
    const b = monthEnd(1, took);
    expect(taken(b)).toEqual(["525.00", "175.00", "0.00"]);
    expect(b.net.toFixed(2)).toBe("0.00");
    expect(b.notTaken?.philhealth.toFixed(2)).toBe("281.46");
    expect(b.warnings).toContain("₱281.46 of contributions couldn't be taken without net pay going below ₱0. The company remits it. To recover it, add a deduction adjustment.");
  });

  it("only notes the month end's shortfall while the cutoff is still running", () => {
    const took = { ...first(1), gross: peso(20000), sss: peso(500), pagibig: peso(200) };
    const b = monthEnd(1, took, undefined, { holidaysBefore: "2026-10-20" });
    expect(taken(b)).toEqual(["525.00", "175.00", "0.00"]);
    expect(b.notTaken).toBeNull();
    expect(b.warnings).toEqual([]);
    expect(b.notes).toContain("Pay so far doesn't cover ₱281.46 of contributions yet. It's checked again once the cutoff ends or is sent for review.");
  });

  it("takes everything at month end for a month with no first cutoff", () => {
    const p = computePayslip({ ...worked("2026-10-16", "2026-10-31", 16), contributions: { half: "month_end", tables: seeded, on: "2026-10-01", first: null } });
    expect(taken(p)).toEqual(["550.00", "456.46", "200.00"]);
    expect(p.notes).toEqual([]);
  });

  it("takes nothing on month-end while the first cutoff isn't approved", () => {
    const p = computePayslip(
      input("2026-11-16", "2026-11-30", {
        contributions: { waitsFor: "Nov 1–15" },
        settings: { nightDifferentialPercent: 10 },
        withholdingTables: [BIR],
      }),
    );
    expect([p.sss, p.philhealth, p.pagibig].map((x) => x.toFixed(2))).toEqual(["0.00", "0.00", "0.00"]);
    expect(p.contributionsWaitFor).toBe("Nov 1–15");
    expect(p.warnings[0]).toMatch(/^Contributions and withholding tax wait for Nov 1–15/);
    expect(p.blockers).toEqual([]);
    // Tax is on pay less contributions, so it waits too instead of taxing the whole gross.
    expect([p.withholdingTax.toFixed(2), p.taxablePay]).toEqual(["0.00", null]);
    expect(taxDetail(p, (v) => v.toFixed(2))).toBe("Waits for Nov 1–15");
  });
  it("works out the second cutoff's contributions on the whole month's gross", () => {
    // 11,900 this cutoff + 10,000 on the first = 21,900; 5% = 1,095. PhilHealth: 5% of ₱850 × 313 ÷ 12 = 1,108.54.
    const p = computePayslip(input("2026-10-16", "2026-10-31", { contributions: monthEndOf(tables, "10000") }));
    expect(p.contributionBase?.toFixed(2)).toBe("21900.00");
    expect(p.sss.toFixed(2)).toBe("1095.00");
    expect(p.employer.sss.toFixed(2)).toBe("2190.00");
    expect(p.employer.ec.toFixed(2)).toBe("10.00");
    expect(p.net.toFixed(2)).toBe("9696.46"); // 11,900 − 1,095 − 1,108.54
  });

  it("finds the bracket for the month's pay, not this cutoff's", () => {
    const sss: ContributionTable = {
      agency: "sss",
      effectiveDate: "2025-01-01",
      rows: [
        { from: 0, to: 19999.99, employee: { kind: "fixed", value: 500 }, employer: { kind: "fixed", value: 1000 }, ec: 10 },
        { from: 20000, to: null, employee: { kind: "fixed", value: 1000 }, employer: { kind: "fixed", value: 2000 }, ec: 30 },
      ],
    };
    const low = computePayslip(input("2026-10-16", "2026-10-31", { contributions: monthEndOf([sss]) }));
    const high = computePayslip(input("2026-10-16", "2026-10-31", { contributions: monthEndOf([sss], "8100") }));
    expect([low.sss.toFixed(2), high.sss.toFixed(2), high.employer.ec.toFixed(2)]).toEqual(["500.00", "1000.00", "30.00"]);
  });

  it("takes nothing when the month paid nothing", () => {
    const p = computePayslip(input("2026-10-16", "2026-10-31", { entries: [] }));
    expect(p.sss.toFixed(2)).toBe("0.00");
    expect(p.warnings).toEqual([]);
  });

  it("warns when no table covers the pay", () => {
    const p = computePayslip(input("2026-10-16", "2026-10-31", { contributions: monthEndOf([flat("sss", 5)]) }));
    expect(p.philhealth.toFixed(2)).toBe("0.00");
    expect(p.warnings).toContain("No PhilHealth table covers this pay, so it's ₱0. Add one under Deductions.");
  });

  it("counts a wage differential toward tax and contributions, but not other adjustments", () => {
    const at = (kind?: "wage_differential") =>
      computePayslip(input("2026-10-16", "2026-10-31", { adjustments: [{ amount: "1000", reason: "x", kind }], settings: { nightDifferentialPercent: 10 }, withholdingTables: [BIR] }));
    // ₱11,900 gross; SSS 5% on ₱12,900 with the differential. PhilHealth stays 5% of ₱850 × 313 ÷ 12 = ₱1,108.54.
    expect(at("wage_differential").contributionBase?.toFixed(2)).toBe("12900.00");
    expect(at("wage_differential").sss.toFixed(2)).toBe("645.00");
    expect(at().contributionBase?.toFixed(2)).toBe("11900.00");
    expect(at("wage_differential").taxablePay?.toFixed(2)).toBe("11146.46");
    expect(at().taxablePay?.toFixed(2)).toBe("10196.46");
  });

  it("taxes an adjustment ticked Taxable (PAY-14)", () => {
    const at = (taxable: boolean) =>
      computePayslip(input("2026-10-16", "2026-10-31", { adjustments: [{ amount: "1000", reason: "Back pay", taxable }], settings: { nightDifferentialPercent: 10 }, withholdingTables: [BIR] }));
    // Ticked, the ₱1,000 also raises the SSS base, so SSS is ₱50 more and comes off taxable pay.
    expect(at(true).taxablePay?.toFixed(2)).toBe("11146.46");
    expect(at(false).taxablePay?.toFixed(2)).toBe("10196.46");
    expect(fromSaved(toSaved(at(true))).adjustments[0]!.taxable).toBe(true);
  });

  it("saves and restores the split", () => {
    const b = monthEnd(16, first(12));
    const back = fromSaved(JSON.parse(JSON.stringify(toSaved(b))));
    expect(back.contributionHalf).toBe("month_end");
    expect(back.firstTook?.sss.toFixed(2)).toBe("212.50");
    expect(back.owes?.sss.toFixed(2)).toBe("975.00");
    expect(contributionLine(back, "sss", formatPeso).detail).toBe("Month owes ₱975.00, first cutoff took ₱212.50");
    expect(contributionLine(back, "philhealth", formatPeso).detail).toBe("On ₱18,258.33 basic salary (₱700.00 × 313 ÷ 12)");
    // Saved before v9: PhilHealth was on the month's pay, so no basic salary line.
    expect(fromSaved({ ...toSaved(b), v: 8, philhealthBase: undefined } as never).philhealthBase).toBeNull();
  });

  it("reads a payslip saved before the split (v5) as all taken on the month end", () => {
    const { contributionHalf, owes, firstTook, notTaken, notes, employmentType, ...v5 } = toSaved(computePayslip(input("2026-10-16", "2026-10-31")));
    void [contributionHalf, owes, firstTook, notTaken, notes, employmentType];
    const back = fromSaved({ ...v5, v: 5 } as never);
    expect(back.employmentType).toBe("regular");
    expect(back.contributionHalf).toBeNull();
    expect(back.notes).toEqual([]);
    expect(back.sss.toFixed(2)).toBe("595.00");
    expect(contributionLine(back, "sss", formatPeso)).toEqual({ elsewhere: false });
  });

  it("reads contractual and part-time payslips as not covered, except those saved v12 to v22", () => {
    const saved = toSaved(computePayslip(input("2026-10-16", "2026-10-31")));
    const old = fromSaved({ ...saved, v: 11, employmentType: "part_time" } as never);
    expect(old.employmentType).toBe("project_based");
    expect(old.notCovered).toBe(true);
    expect(contributionLine(old, "sss", formatPeso)).toEqual({ detail: "None for project-based", elsewhere: true });
    expect(fromSaved({ ...saved, v: 11, employmentType: "regular" } as never).notCovered).toBe(false);
    expect(fromSaved({ ...saved, v: 22, employmentType: "contractual" }).notCovered).toBe(false);
    expect(fromSaved({ ...saved, employmentType: "contractual" }).notCovered).toBe(true);
  });

  it("reads maternity leave allocation days saved before v21 as paid ₱0 (PAY-27)", () => {
    const saved = toSaved(computePayslip(input("2026-10-16", "2026-10-31")));
    expect(fromSaved({ ...saved, v: 20 }).unpaidAllocation).toBe(true);
    expect(fromSaved(saved).unpaidAllocation).toBe(false);
  });
});

// The BIR semi-monthly table from 2023, as the migration seeds it.
const BIR: WithholdingTable = {
  effectiveDate: "2023-01-01",
  rows: [
    { from: 0, fixed: 0, percent: 0 },
    { from: 10417, fixed: 0, percent: 15 },
    { from: 16667, fixed: 937.5, percent: 20 },
    { from: 33333, fixed: 4270.7, percent: 25 },
    { from: 83333, fixed: 16770.7, percent: 30 },
    { from: 333333, fixed: 91770.7, percent: 35 },
  ],
};
// The ₱25,000 brackets: SSS ₱1,250, PhilHealth 2.5%, Pag-IBIG ₱200.
const at25k: ContributionTable[] = [
  { agency: "sss", effectiveDate: "2026-01-01", rows: [{ from: 0, to: null, employee: { kind: "fixed", value: 1250 }, employer: { kind: "fixed", value: 2500 }, ec: 30 }] },
  // Fixed here: these tests pay a month as one big day, and PhilHealth is on the daily rate × 313 ÷ 12.
  { agency: "philhealth", effectiveDate: "2026-01-01", rows: [{ from: 0, to: null, employee: { kind: "fixed", value: 625 }, employer: { kind: "fixed", value: 625 }, ec: 0 }] },
  { agency: "pagibig", effectiveDate: "2026-01-01", rows: [{ from: 0, to: null, employee: { kind: "fixed", value: 200 }, employer: { kind: "fixed", value: 200 }, ec: 0 }] },
];

// One day worked at `rate`, so gross is the rate; tax on, and ₱0 contributions unless given.
const noShares = [flat("sss", 0), flat("philhealth", 0), flat("pagibig", 0)];
function taxed(rate: string, over: Partial<PayslipInput> = {}): PayslipInput {
  return input("2026-10-01", "2026-10-15", {
    entries: [{ date: "2026-10-01", status: "present", timeIn: "08:00", timeOut: "17:00", excused: false }],
    rates: [{ dailyRate: rate, effectiveDate: "2026-01-01" }],
    contributions: { half: "first", tables: noShares, on: "2026-10-01", takenOn: "Oct 16–31" },
    withholdingTables: [BIR],
    settings: { nightDifferentialPercent: 10 },
    ...over,
  });
}

describe("unused leave", () => {
  it("is paid at the daily rate as part of gross, but not basic pay, contributions or the cutoff's tax", () => {
    const none = computePayslip(taxed("1000"));
    const twelve = computePayslip(taxed("1000", { unusedLeaveDays: 12 }));
    const fourteen = computePayslip(taxed("1000", { unusedLeaveDays: 14 }));
    expect(twelve.earnings!.unusedLeave.toFixed(2)).toBe("12000.00");
    expect(twelve.gross.minus(none.gross).toFixed(2)).toBe("12000.00");
    expect(twelve.basicPay.toFixed(2)).toBe(none.basicPay.toFixed(2));
    expect(twelve.taxablePay?.toFixed(2)).toBe(none.taxablePay?.toFixed(2));
    expect(twelve.otherBenefits.toFixed(2)).toBe("0.00");
    // Past 12 days (RR 29-2025) it counts toward the year's ₱90,000 instead (PAY-9, PAY-23).
    expect(fourteen.taxablePay?.toFixed(2)).toBe(none.taxablePay?.toFixed(2));
    expect(fourteen.otherBenefits.toFixed(2)).toBe("2000.00");
    expect(twelve.net.minus(none.net).toFixed(2)).toBe("12000.00");
  });

  it("leaves the pay contributions are based on alone", () => {
    const base = input("2026-11-16", "2026-11-30", { contributions: monthEndOf(tables, "0") });
    const p = computePayslip(base);
    const paid = computePayslip({ ...base, unusedLeaveDays: 5 });
    expect([paid.sss, paid.philhealth, paid.pagibig].map((m) => m.toFixed(2))).toEqual([p.sss, p.philhealth, p.pagibig].map((m) => m.toFixed(2)));
    expect(paid.unusedLeaveDays).toBe(5);
  });

  it("saves and restores, and reads a payslip saved before it with none", () => {
    const p = computePayslip(input("2026-11-16", "2026-11-30", { unusedLeaveDays: 2 }));
    const back = fromSaved(toSaved(p));
    expect(back.unusedLeaveDays).toBe(2);
    expect(back.earnings!.unusedLeave.equals(p.earnings!.unusedLeave)).toBe(true);
    const { unusedLeaveDays, earnings, ...rest } = toSaved(computePayslip(input("2026-11-16", "2026-11-30")));
    void unusedLeaveDays;
    const { unusedLeave, ...older } = earnings!;
    void unusedLeave;
    const old = fromSaved({ ...rest, v: 7, earnings: older } as never);
    expect(old.unusedLeaveDays).toBe(0);
    expect(old.earnings!.unusedLeave.toFixed(2)).toBe("0.00");
    // Other benefits are saved from v17; an older payslip read back has none (ADR 0006).
    const fourteen = toSaved(computePayslip(input("2026-11-16", "2026-11-30", { unusedLeaveDays: 14 })));
    expect(fromSaved(fourteen).otherBenefits.toFixed(2)).toBe(peso(fourteen.dailyRate!).times(2).toFixed(2));
    const { otherBenefits, ...v16 } = fourteen;
    void otherBenefits;
    expect(fromSaved({ ...v16, v: 16 } as never).otherBenefits.toFixed(2)).toBe("0.00");
  });
});

describe("13th month at final pay (PAY-8)", () => {
  it("pays the year's basic pay plus this payslip's ÷ 12, less what was paid, in gross but not basic pay, contributions or tax", () => {
    const base = input("2026-11-16", "2026-11-30", { contributions: monthEndOf(tables, "0") });
    const none = computePayslip(base);
    const p = computePayslip({ ...base, thirteenthMonth: { basicPay: "100000.00", paid: "0" } });
    const line = peso(none.basicPay.plus(100000).dividedBy(12));
    expect(p.earnings!.thirteenthMonth.toFixed(2)).toBe(line.toFixed(2));
    expect(p.gross.minus(none.gross).toFixed(2)).toBe(line.toFixed(2));
    expect(p.net.minus(none.net).toFixed(2)).toBe(line.toFixed(2));
    expect(p.basicPay.toFixed(2)).toBe(none.basicPay.toFixed(2));
    expect(p.taxablePay?.toFixed(2)).toBe(none.taxablePay?.toFixed(2));
    expect([p.sss, p.philhealth, p.pagibig].map((m) => m.toFixed(2))).toEqual([none.sss, none.philhealth, none.pagibig].map((m) => m.toFixed(2)));
    // A rehire paid at an earlier final pay gets only the rest, never less than ₱0.
    expect(computePayslip({ ...base, thirteenthMonth: { basicPay: "100000.00", paid: "1000.00" } }).earnings!.thirteenthMonth.toFixed(2)).toBe(line.minus(1000).toFixed(2));
    expect(computePayslip({ ...base, thirteenthMonth: { basicPay: "0", paid: "99999.00" } }).earnings!.thirteenthMonth.toFixed(2)).toBe("0.00");
  });

  it("saves and restores, and reads a payslip saved before it with none", () => {
    const p = computePayslip(input("2026-11-16", "2026-11-30", { thirteenthMonth: { basicPay: "12000.00", paid: "0" } }));
    const saved = toSaved(p);
    expect(saved.v).toBe(24);
    expect(fromSaved(saved).earnings!.thirteenthMonth.equals(p.earnings!.thirteenthMonth)).toBe(true);
    const { thirteenthMonth, ...older } = saved.earnings!;
    void thirteenthMonth;
    expect(fromSaved({ ...saved, v: 14, earnings: older } as never).earnings!.thirteenthMonth.toFixed(2)).toBe("0.00");
  });
});

describe("withholding tax", () => {
  it("takes tax every cutoff on taxable pay, less that cutoff's own contributions: the ₱25,000 month", () => {
    // First cutoff: ₱12,500 less SSS ₱625 and Pag-IBIG ₱200; 15% of 11,675 − 10,417 = ₱188.70.
    const first = computePayslip(taxed("12500", { contributions: { half: "first", tables: at25k, on: "2026-10-01", takenOn: "Oct 16–31" } }));
    expect(first.taxablePay?.toFixed(2)).toBe("11675.00");
    expect(first.withholdingTax.toFixed(2)).toBe("188.70");
    expect(first.net.toFixed(2)).toBe("11486.30");
    // Month end: SSS ₱625 and PhilHealth ₱625 leave ₱11,250 taxable, so ₱124.95 tax.
    const second = computePayslip(
      taxed("12500", {
        periodEnd: "2026-10-31",
        days: cutoffDays("2026-10-16", "2026-10-31", [0], holidays2026).days,
        entries: [{ date: "2026-10-16", status: "present", timeIn: "08:00", timeOut: "17:00", excused: false }],
        contributions: { half: "month_end", tables: at25k, on: "2026-10-01", first: { label: "Oct 1–15", took: { gross: first.gross, sss: first.sss, pagibig: first.pagibig } } },
      }),
    );
    expect([second.sss, second.philhealth, second.pagibig].map((m) => m.toFixed(2))).toEqual(["625.00", "625.00", "0.00"]);
    expect(second.taxablePay?.toFixed(2)).toBe("11250.00");
    expect(second.withholdingTax.toFixed(2)).toBe("124.95");
    expect(first.withholdingTax.plus(second.withholdingTax).toFixed(2)).toBe("313.65");
    expect(first.net.plus(second.net).toFixed(2)).toBe("22611.35");
  });

  it("uses the bracket the pay reaches, rounded half-up", () => {
    expect(computePayslip(taxed("10417")).withholdingTax.toFixed(2)).toBe("0.00");
    expect(computePayslip(taxed("10417.10")).withholdingTax.toFixed(2)).toBe("0.02"); // 0.015
    expect(computePayslip(taxed("16667")).withholdingTax.toFixed(2)).toBe("937.50");
    expect(computePayslip(taxed("16677")).withholdingTax.toFixed(2)).toBe("939.50");
  });

  it("isn't lowered by bale, but is by late or undertime", () => {
    const bale = computePayslip(taxed("12500", { baleDays: 0.1 }));
    expect(bale.bale.toFixed(2)).toBe("1250.00");
    expect(bale.withholdingTax.toFixed(2)).toBe("312.45");
    // An hour late: 12,500 × 60 ÷ 480 = ₱1,562.50 off, ₱10,937.50 taxable.
    const late = computePayslip(
      taxed("12500", {
        entries: [{ date: "2026-10-01", status: "present", timeIn: "09:00", timeOut: "17:00", excused: false }],
        settings: { nightDifferentialPercent: 10 },
      }),
    );
    expect(late.taxablePay?.toFixed(2)).toBe("10937.50");
    expect(late.withholdingTax.toFixed(2)).toBe("78.08");
    expect(late.deductions.toFixed(2)).toBe("1640.58");
  });

  it("takes no contributions or tax from contractual and project-based pay (owner, 2026-12-16)", () => {
    const of = (employmentType: PayslipInput["employmentType"]) =>
      computePayslip(taxed("12500", { employmentType, baleDays: "0.1", adjustments: [{ amount: "100", reason: "Uniform" }], periodEnd: "2026-10-31", days: cutoffDays("2026-10-16", "2026-10-31", [0], holidays2026).days, entries: [{ date: "2026-10-16", status: "present", timeIn: "08:00", timeOut: "17:00", excused: false }], contributions: { half: "month_end", tables: at25k, on: "2026-10-01", first: { label: "Oct 1–15", took: { gross: "12500", sss: 0, pagibig: 0 } } } }));
    const regular = of("regular");
    expect(regular.sss.isZero()).toBe(false);
    expect(regular.taxablePay).not.toBeNull();
    for (const employmentType of ["contractual", "project_based"] as const) {
      const p = of(employmentType);
      expect([p.sss, p.philhealth, p.pagibig, p.employer.sss, p.employer.ec, p.withholdingTax].map((m) => m.toFixed(2))).toEqual(Array(6).fill("0.00"));
      expect([p.taxablePay, p.contributionsWaitFor, p.notCovered]).toEqual([null, null, true]);
      // Bale and adjustments still apply.
      expect(p.net.toFixed(2)).toBe(p.gross.minus(p.bale).minus(p.lateUndertime).plus(100).toFixed(2));
      const none = `None for ${employmentType === "contractual" ? "contractual" : "project-based"}`;
      expect(contributionLine(p, "sss", formatPeso)).toEqual({ detail: none, elsewhere: true });
      expect(taxDetail(p, formatPeso)).toBe(none);
    }
  });

  it("blocks only a regular's rate below the minimum wage (PAY-24, owner 2026-12-16)", () => {
    const entries = presentOnWorkDays("2026-10-01", "2026-10-15");
    const below = computePayslip(taxed("550", { entries, minimumWage: "645" }));
    expect(below.blockers).toContain("Their ₱550.00 daily rate is below the ₱645.00 minimum wage. Raise it first.");
    const contractual = computePayslip(taxed("550", { entries, employmentType: "contractual", minimumWage: "645" }));
    expect(contractual.blockers).toEqual([]);
    expect(contractual.minimumWageEarner).toBe(false);
  });

  it("adds a minimum wage earner's 2316 boxes up to gross compensation (PAY-21)", () => {
    const entries = presentOnWorkDays("2026-10-16", "2026-10-31");
    entries[0] = { ...entries[0], timeIn: "09:00" }; // an hour late
    const p = computePayslip(
      taxed("645", {
        periodEnd: "2026-10-31",
        days: cutoffDays("2026-10-16", "2026-10-31", [0], holidays2026).days,
        entries,
        overtime: [{ date: entries[1].date, minutes: 120 }],
        minimumWage: "645",
        contributions: { half: "month_end", tables: at25k, on: "2026-10-01", first: { label: "Oct 1–15", took: { gross: "8385", sss: 0, pagibig: 0 } } },
        adjustments: [
          { amount: "500", reason: "Wage differential", kind: "wage_differential" },
          { amount: "200", reason: "Rice", taxable: false },
          { amount: "1000", reason: "Allowance", taxable: true },
        ],
      }),
    );
    expect(p.minimumWageEarner).toBe(true);
    expect(p.lateUndertime.isZero()).toBe(false);
    expect(p.sss.isZero()).toBe(false);
    const f = certificateFigures([p, p]);
    const l = certificateLines({ no: "1", name: "Cruz, Ana", tin: null, address: null, birthDate: null, minimumWageEarner: true, statutoryMinimumWage: null, ...f, previousTaxable: peso(0), previousWithheld: peso(0), taxDue: null });
    expect(f.exempt.overtime.toFixed(2)).toBe(p.overtimePay.times(2).toFixed(2));
    // Every peso is in a named box except the two untaxed ₱200 adjustments.
    expect(l.otherNonTaxable.toFixed(2)).toBe("400.00");
    expect(f.taxable.toFixed(2)).toBe("2000.00");
  });

  it("pays retirement pay untaxed, outside basic pay, contributions and other benefits (PAY-26)", () => {
    const over = { unusedLeaveDays: 14, thirteenthMonth: { basicPay: "100000", paid: "0" } };
    const without = computePayslip(taxed("30000", over));
    const p = computePayslip(taxed("30000", { ...over, adjustments: [{ amount: "204750", reason: "Retirement pay (RA 7641)", kind: "retirement_pay", taxable: false }] }));
    expect(p.net.minus(without.net).toFixed(2)).toBe("204750.00");
    for (const k of ["taxablePay", "basicPay", "contributionBase", "otherBenefits", "withholdingTax"] as const) expect(p[k]?.toFixed(2)).toBe(without[k]?.toFixed(2));
    expect(p.earnings!.thirteenthMonth.toFixed(2)).toBe(without.earnings!.thirteenthMonth.toFixed(2));
    const lines = (s: Payslip) => {
      const f = certificateFigures([s]);
      return certificateLines({ no: "1", name: "Cruz, Ana", tin: null, address: null, birthDate: null, minimumWageEarner: false, statutoryMinimumWage: null, ...f, previousTaxable: peso(0), previousWithheld: peso(0), taxDue: null });
    };
    expect(lines(p).otherNonTaxable.minus(lines(without).otherNonTaxable).toFixed(2)).toBe("204750.00");
  });

  it("takes none from a minimum wage earner, however much overtime, and taxes ₱1 over (PAY-14)", () => {
    // ₱645 × 13 days = ₱8,385, plus 30 overtime hours on ordinary days at ₱80.63 × 125% = ₱3,023.63.
    const entries = presentOnWorkDays("2026-10-01", "2026-10-15");
    const overtime = entries.slice(0, 10).map((e) => ({ date: e.date, minutes: 180 }));
    const mwe = computePayslip(taxed("645", { entries, overtime, minimumWage: "645" }));
    expect(mwe.gross.toFixed(2)).toBe("11408.63");
    expect(mwe.minimumWageEarner).toBe(true);
    expect(mwe.withholdingTax.toFixed(2)).toBe("0.00");
    expect(mwe.taxablePay?.toFixed(2)).toBe("0.00");
    expect(taxDetail(mwe, formatPeso)).toBe("Minimum wage earner: tax exempt");
    // ₱646: 13 days ₱8,398 + 30 h × ₱80.75 × 125% = ₱3,028.13, taxed by the table.
    const over = computePayslip(taxed("646", { entries, overtime, minimumWage: "645" }));
    expect(over.minimumWageEarner).toBe(false);
    expect(over.gross.toFixed(2)).toBe("11426.13");
    // (11,426.13 − 10,417) × 15% = 151.37
    expect(over.withholdingTax.toFixed(2)).toBe("151.37");
  });

  it("taxes only a minimum wage earner's extras, with nothing off them (PAY-14, RR 11-2018)", () => {
    const entries = presentOnWorkDays("2026-10-01", "2026-10-15");
    // An hour late on the first day: it comes out of exempt pay, not the extras.
    entries[0] = { ...entries[0], timeIn: "09:00" };
    const mwe = (adjustments: PayslipInput["adjustments"], unusedLeaveDays = 0) =>
      computePayslip(taxed("645", { entries, minimumWage: "645", adjustments, unusedLeaveDays }));
    const small = mwe([{ amount: "3000", reason: "Driver's allowance", taxable: true }]);
    expect(small.minimumWageEarner).toBe(true);
    expect(small.lateUndertime.isZero()).toBe(false);
    expect(small.taxablePay?.toFixed(2)).toBe("3000.00");
    expect(small.withholdingTax.toFixed(2)).toBe("0.00");
    expect(taxDetail(small, formatPeso)).toBe("Minimum wage earner, on ₱3,000.00 taxable pay");
    // (12,000 − 10,417) × 15% = 237.45
    expect(mwe([{ amount: "12000", reason: "Driver's allowance", taxable: true }]).withholdingTax.toFixed(2)).toBe("237.45");
    expect(mwe([{ amount: "500", reason: "Wage order", kind: "wage_differential" }]).taxablePay?.toFixed(2)).toBe("0.00");
    expect(mwe([{ amount: "3000", reason: "Rice" }]).taxablePay?.toFixed(2)).toBe("0.00");
    // Unused leave days past 12 count toward the year's ₱90,000, not this cutoff's tax.
    expect(mwe([], 14).taxablePay?.toFixed(2)).toBe("0.00");
    // A taxable deduction can't take taxable pay below ₱0.
    expect(mwe([{ amount: "-1000", reason: "Overpaid pay", taxable: true }]).taxablePay?.toFixed(2)).toBe("0.00");
  });

  it("shows a minimum wage earner's year-end working once the year has taxable pay (PAY-23)", () => {
    const mwe = computePayslip(taxed("645", { entries: presentOnWorkDays("2026-10-01", "2026-10-15"), minimumWage: "645" }));
    const yearEnd = (taxable: string) => ({ ...mwe, yearEnd: { taxable: peso(taxable), due: peso(0), withheld: peso(0), previousWithheld: peso(0) } });
    expect(taxDetail(yearEnd("0"), formatPeso)).toBe("Minimum wage earner: tax exempt");
    expect(taxDetail(yearEnd("72000"), formatPeso)).toBe("Tax on ₱72,000.00 for the year: ₱0.00, less ₱0.00 withheld");
  });

  it("warns when no withholding table covers the cutoff", () => {
    const p = computePayslip(taxed("12500", { withholdingTables: [] }));
    expect(p.withholdingTax.toFixed(2)).toBe("0.00");
    expect(p.warnings).toEqual(["No withholding table covers this cutoff, so withholding tax is ₱0. Add one under Deductions."]);
  });

  it("reads a payslip saved before withholding tax as ₱0", () => {
    const { taxablePay, withholdingTax, ...v2 } = toSaved(computePayslip(taxed("12500")));
    void [taxablePay, withholdingTax];
    const back = fromSaved({ ...v2, v: 2 } as never);
    expect(back.withholdingTax.toFixed(2)).toBe("0.00");
    expect(back.taxablePay).toBeNull();
  });
});

describe("cutoffTotals", () => {
  const slip = (gross: string, deductions: string, adjustmentTotal = "0") => {
    const g = peso(gross), d = peso(deductions), a = peso(adjustmentTotal);
    return { gross: g, deductions: d, adjustmentTotal: a, net: peso(g.minus(d).plus(a)) };
  };

  it("adds up the register, so gross − deductions = net", () => {
    const t = cutoffTotals([slip("12500.00", "1187.15"), slip("9333.33", "0.01"), slip("0", "0")]);
    expect([t.gross, t.deductions, t.adjustments, t.net].map(String)).toEqual(["21833.33", "1187.16", "0", "20646.17"]);
    expect(t.gross.minus(t.deductions).equals(t.net)).toBe(true);
  });

  it("adds the adjustments to the sum when there are some", () => {
    const t = cutoffTotals([slip("12500.00", "1187.15", "500"), slip("9333.33", "250.50", "-120.25")]);
    expect(t.adjustments.toString()).toBe("379.75");
    expect(t.gross.minus(t.deductions).plus(t.adjustments).equals(t.net)).toBe(true);
  });
});

describe("deductionParts", () => {
  const slip = (sss: string, philhealth: string, pagibig: string, withholdingTax: string, bale: string, lateUndertime: string, loans: string[] = []) => {
    const parts = { sss: peso(sss), philhealth: peso(philhealth), pagibig: peso(pagibig), withholdingTax: peso(withholdingTax), bale: peso(bale), lateUndertime: peso(lateUndertime) };
    const governmentLoans = loans.map((l) => ({ amount: peso(l) }));
    return { ...parts, governmentLoans, deductions: peso([...Object.values(parts), ...governmentLoans.map((l) => l.amount)].reduce((a, v) => a.plus(v), peso(0))) };
  };

  it("lists every part, ₱0 ones too, adding up to the deductions to the centavo", () => {
    const slips = [slip("400", "250", "164.70", "0", "0", "0"), slip("525", "260.33", "200", "232.07", "1500", "45.18", ["600", "450.01"])];
    const parts = deductionParts(slips);
    expect(parts.map((p) => [p.label, p.amount.toString()])).toEqual([
      ["SSS", "925"],
      ["PhilHealth", "510.33"],
      ["Pag-IBIG", "364.7"],
      ["Withholding tax", "232.07"],
      ["Cash advance", "1500"],
      ["Late / undertime", "45.18"],
      ["Government loans", "1050.01"],
    ]);
    const total = parts.reduce((a, p) => a.plus(p.amount), peso(0));
    expect(total.equals(slips.reduce((a, s) => a.plus(s.deductions), peso(0)))).toBe(true);
    expect(parts.reduce((a, p) => a + p.percent.toNumber() * 10, 0)).toBe(1000);
  });

  it("gives ₱0 parts a 0% share", () => {
    const parts = deductionParts([slip("400", "250", "0", "0", "0", "0")]);
    expect(parts.filter((p) => p.amount.isZero()).every((p) => p.percent.isZero())).toBe(true);
  });

  it("gives a refund a 0% share and splits 100% over what was taken", () => {
    const parts = deductionParts([slip("300", "100", "-50", "-200", "0", "0")]);
    expect(parts.map((p) => p.percent.toString())).toEqual(["75", "25", "0", "0", "0", "0", "0"]);
  });
});

describe("overtime pay", () => {
  const at650 = { rates: [{ dailyRate: "650.00", effectiveDate: "2026-01-01" }] };

  it("pays approved hours at the hourly rate times the overtime percent, in gross but not basic pay", () => {
    const plain = computePayslip(input("2026-11-01", "2026-11-15", at650));
    const p = computePayslip(input("2026-11-01", "2026-11-15", { ...at650, overtime: [{ date: "2026-11-03", minutes: 90 }] }));
    // 650 / 8 = 81.25 an hour; 1.5 h x 81.25 x 125% = 152.34375.
    expect(p.hourlyRate?.toFixed(2)).toBe("81.25");
    expect(p.overtimePay.toFixed(2)).toBe("152.34");
    expect(p.gross.minus(plain.gross).toFixed(2)).toBe("152.34");
    expect(p.basicPay.equals(plain.basicPay)).toBe(true);
    // Net rises by the overtime less what it adds to SSS (5% here); PhilHealth is on basic salary, so it doesn't move.
    expect(p.deductions.minus(plain.deductions).toFixed(2)).toBe("7.62");
    expect(p.net.minus(plain.net).toFixed(2)).toBe("144.72");
  });

  it("divides the daily rate by both sessions less the short breaks (ATT-7)", () => {
    // 07:30-12:00 and 13:00-17:00 less two 15-minute breaks: 8 hours.
    const draft = { start: "07:30", morningEnd: "12:00", afternoonStart: "13:00", end: "17:00", breaks: [{ start: "10:00", end: "10:15" }, { start: "15:00", end: "15:15" }], graceMinutes: 15 };
    expect(computePayslip(input("2026-11-01", "2026-11-15", { ...at650, work: draft })).hourlyRate?.toFixed(2)).toBe("81.25");
    // Without the short breaks the same hours are 8.5: 650 / 8.5.
    expect(computePayslip(input("2026-11-01", "2026-11-15", { ...at650, work: { ...draft, breaks: [] } })).hourlyRate?.toFixed(2)).toBe("76.47");
  });

  it("pays each record at DOLE's rate for the kind of its date (PAY-11)", () => {
    // At ₱800, ₱100 an hour; 1 h each: Mon 16 Nov ordinary, Sun 15 Nov rest day, Mon 30 Nov regular holiday,
    // Sun 1 Nov special day on a rest day, Mon 2 Nov special non-working day.
    const at800 = { rates: [{ dailyRate: "800.00", effectiveDate: "2026-01-01" }], entries: [] };
    const pay = (date: string, start = "2026-11-16", end = "2026-11-30") =>
      computePayslip(input(start, end, { ...at800, overtime: [{ date, minutes: 60 }] })).overtimePay.toFixed(2);
    expect(pay("2026-11-16")).toBe("125.00");
    expect(pay("2026-11-29")).toBe("169.00");
    expect(pay("2026-11-30")).toBe("260.00");
    expect(pay("2026-11-01", "2026-11-01", "2026-11-15")).toBe("195.00");
    expect(pay("2026-11-02", "2026-11-01", "2026-11-15")).toBe("169.00");
    // Two kinds in one cutoff, each at its own rate, shown in the working.
    const both = computePayslip(input("2026-11-16", "2026-11-30", { ...at800, overtime: [{ date: "2026-11-16", minutes: 120 }, { date: "2026-11-30", minutes: 60 }] }));
    expect(both.overtimePay.toFixed(2)).toBe("510.00");
    expect(overtimeWorking(both, formatPeso)).toBe("2 h × ₱100.00 × 125%, 1 h × ₱100.00 × 260%");
  });

  it("pays night differential on the overtime rate, up to the approved overtime (PAY-11)", () => {
    const at800 = { rates: [{ dailyRate: "800.00", effectiveDate: "2026-01-01" }] };
    // Mon 16 Nov, 08:00 to 23:00: 1 night hour; 6 h overtime approved.
    const late = [{ date: "2026-11-16", status: "present" as const, timeIn: "08:00", timeOut: "23:00", excused: false }];
    const p = computePayslip(input("2026-11-16", "2026-11-30", { ...at800, entries: late, overtime: [{ date: "2026-11-16", minutes: 360 }] }));
    // 1 h × ₱100 × 125% × 10% = ₱12.50, in gross and its own earnings part, not basic pay.
    expect(p.nightMinutes).toBe(60);
    expect(p.nightDifferential.toFixed(2)).toBe("12.50");
    expect(p.earnings!.nightDifferential.toFixed(2)).toBe("12.50");
    // ₱800 day + ₱750 overtime + ₱12.50 + Bonifacio Day paid unworked ₱800.
    expect(p.gross.toFixed(2)).toBe("2362.50");
    expect(p.basicPay.toFixed(2)).toBe("800.00");
    // On a regular holiday: 1 h × ₱100 × 260% × 10% = ₱26.00, at a 15% setting ₱39.00.
    const holiday = [{ ...late[0], date: "2026-11-30" }];
    const onHoliday = (percent: number) =>
      computePayslip(input("2026-11-16", "2026-11-30", { ...at800, entries: holiday, overtime: [{ date: "2026-11-30", minutes: 360 }], settings: { nightDifferentialPercent: percent } })).nightDifferential.toFixed(2);
    expect(onHoliday(10)).toBe("26.00");
    expect(onHoliday(15)).toBe("39.00");
    // Only 30 min approved: only 30 night minutes are paid; none approved, none paid.
    expect(computePayslip(input("2026-11-16", "2026-11-30", { ...at800, entries: late, overtime: [{ date: "2026-11-16", minutes: 30 }] })).nightMinutes).toBe(30);
    expect(computePayslip(input("2026-11-16", "2026-11-30", { ...at800, entries: late })).nightDifferential.toFixed(2)).toBe("0.00");
  });

  it("saves a year-end adjustment and reads it back; a v10 payslip has none (PAY-23)", () => {
    const annual = [{ effectiveDate: "2023-01-01", rows: [{ from: 0, fixed: 0, percent: 0 }, { from: 250000, fixed: 0, percent: 15 }] }];
    const p = computePayslip(input("2026-12-16", "2026-12-31", {
      ...at650,
      settings: { nightDifferentialPercent: 10 },
      yearEnd: { taxablePay: "260000.00", withheld: "2000.00", basicPay: "0.00", annualTables: annual, waitsFor: null },
    }));
    expect(p.yearEnd).not.toBeNull();
    const back = fromSaved(toSaved(p));
    expect(back.yearEnd).toEqual(p.yearEnd);
    expect(back.withholdingTax.toFixed(2)).toBe(p.withholdingTax.toFixed(2));
    expect(taxDetail(back, formatPeso)).toMatch(/^Tax on ₱[\d,.]+ for the year: ₱[\d,.]+, less ₱2,000\.00 withheld$/);
    const { yearEnd, ...v10 } = toSaved(p);
    void yearEnd;
    expect(fromSaved({ ...v10, v: 10 } as never).yearEnd).toBeNull();
  });

  it("reads a v9 payslip's overtime at its one saved percent", () => {
    const p = computePayslip(input("2026-11-01", "2026-11-15", { ...at650, overtime: [{ date: "2026-11-03", minutes: 90 }] }));
    const { overtimeByRate, nightMinutes, nightDifferentialPercent, nightDifferential, minimumWageEarner, ...rest } = toSaved(p);
    void [overtimeByRate, nightMinutes, nightDifferentialPercent, nightDifferential, minimumWageEarner];
    const back = fromSaved({ ...rest, v: 9, overtimePercent: "125" } as never);
    expect(back.overtimeByRate.map((o) => [o.percent.toString(), o.minutes])).toEqual([["125", 90]]);
    expect(back.nightDifferential.toFixed(2)).toBe("0.00");
    expect(back.minimumWageEarner).toBe(false);
    expect(back.overtimePay.toFixed(2)).toBe(p.overtimePay.toFixed(2));
  });

  it("reads a payslip saved before overtime pay (v3) as ₱0 overtime", () => {
    const { hourlyRate, overtimePay, ...v3 } = toSaved(computePayslip(input("2026-11-01", "2026-11-15", at650)));
    void [hourlyRate, overtimePay];
    const back = fromSaved({ ...v3, v: 3 } as never);
    expect(back.overtimePay.toFixed(2)).toBe("0.00");
    expect(back.hourlyRate).toBeNull();
  });
});

describe("earnings parts", () => {
  const total = (p: Payslip) => Object.values(p.earnings!).reduce((a, v) => a.plus(v), peso(0));

  it("splits gross into full days, half days, service incentive leave, holidays and overtime", () => {
    // 16-30 Nov 2026 at ₱850: 9 present, 2 service incentive leave, 1 half day, Bonifacio Day, 2 h overtime.
    const entries = presentOnWorkDays("2026-11-16", "2026-11-30").slice(0, 9);
    entries.push(
      { date: "2026-11-26", status: "leave", timeIn: null, timeOut: null, excused: false },
      { date: "2026-11-27", status: "leave", timeIn: null, timeOut: null, excused: false },
      { date: "2026-11-28", status: "half_day", timeIn: null, timeOut: null, excused: false },
    );
    const p = computePayslip(input("2026-11-16", "2026-11-30", { entries, overtime: [{ date: "2026-11-17", minutes: 120 }] }));
    expect(Object.fromEntries(Object.entries(p.earnings!).map(([k, v]) => [k, v.toFixed(2)]))).toEqual({
      fullDays: "7650.00",
      halfDays: "425.00",
      paidLeave: "1700.00",
      holidays: "850.00",
      premium: "0.00",
      overtime: "265.63", // 850 / 8 x 2 h x 125%
      nightDifferential: "0.00",
      regularNightDifferential: "0.00",
      unusedLeave: "0.00",
      thirteenthMonth: "0.00",
      fixedDays: "0.00",
    });
    expect(total(p).equals(p.gross)).toBe(true);
  });

  it("prices each part at its days' rates when the rate changes mid-cutoff", () => {
    const p = computePayslip(
      input("2026-10-16", "2026-10-31", {
        rates: [{ dailyRate: "610", effectiveDate: "2026-01-01" }, { dailyRate: "650", effectiveDate: "2026-10-22" }],
      }),
    );
    expect(p.earnings!.fullDays.toFixed(2)).toBe("8900.00"); // 5 x 610 + 9 x 650
    expect(total(p).equals(p.gross)).toBe(true);
  });

  it("still adds up to gross when a half day rounds", () => {
    // ₱650.25 x 12 = 7,803.00 and x 0.5 = 325.125 → 325.13; gross 8,128.13.
    const entries = presentOnWorkDays("2026-10-16", "2026-10-31").slice(0, 12);
    entries.push({ date: "2026-10-31", status: "half_day", timeIn: null, timeOut: null, excused: false });
    const p = computePayslip(
      input("2026-10-16", "2026-10-31", { entries, rates: [{ dailyRate: "650.25", effectiveDate: "2026-01-01" }] }),
    );
    expect([p.earnings!.fullDays, p.earnings!.halfDays].map((v) => v.toFixed(2))).toEqual(["7803.00", "325.13"]);
    expect(total(p).equals(p.gross)).toBe(true);
  });

  it("gives ₱0 parts when nothing was worked", () => {
    const p = computePayslip(input("2026-10-16", "2026-10-31", { entries: [] }));
    expect(Object.values(p.earnings!).every((v) => v.isZero())).toBe(true);
  });

  it("saves and restores the parts, and reads a payslip saved before them (v4) as not split", () => {
    const p = computePayslip(input("2026-11-16", "2026-11-30"));
    const back = fromSaved(JSON.parse(JSON.stringify(toSaved(p))));
    expect(back.earnings!.holidays.equals(p.earnings!.holidays)).toBe(true);
    const { earnings, ...v4 } = toSaved(p);
    void earnings;
    expect(fromSaved({ ...v4, v: 4 } as never).earnings).toBeNull();
  });

  it("pays sick leave like a day worked, on its own line, in one Paid leave part", () => {
    // 16-30 Nov at ₱850: 10 present, 1 service incentive leave, 1 sick leave, Bonifacio Day.
    const entries = presentOnWorkDays("2026-11-16", "2026-11-30").slice(0, 10);
    entries.push(
      { date: "2026-11-28", status: "leave", timeIn: null, timeOut: null, excused: false },
      { date: "2026-11-27", status: "sick_leave", timeIn: null, timeOut: null, excused: false },
    );
    const p = computePayslip(input("2026-11-16", "2026-11-30", { entries }));
    expect(p).toMatchObject({ leaveDays: 1, sickLeaveDays: 1 });
    expect(p.earnings!.paidLeave.toFixed(2)).toBe("1700.00");
    expect(p.gross.toFixed(2)).toBe("11050.00"); // 13 x 850
    expect(total(p).equals(p.gross)).toBe(true);
  });

  it("pays fixed days alone on fixed pay, and keeps them when saved (PAY-28)", () => {
    // Absent all cutoff, with overtime approved: still 13 × ₱850.
    const p = computePayslip(input("2026-11-16", "2026-11-30", { fixedDays: 13, entries: [], overtime: [{ date: "2026-11-17", minutes: 120 }] }));
    expect(p).toMatchObject({ payBasis: "fixed", fixedDays: 13, holidays: [], approvedOvertimeMinutes: 0 });
    expect([p.earnings!.fixedDays, p.gross, p.basicPay].map((v) => v.toFixed(2))).toEqual(["11050.00", "11050.00", "11050.00"]);
    expect(total(p).equals(p.gross)).toBe(true);
    const saved = JSON.parse(JSON.stringify(toSaved(p)));
    expect(saved.v).toBe(24);
    const back = fromSaved(saved);
    expect(back).toMatchObject({ payBasis: "fixed", fixedDays: 13 });
    expect(back.earnings!.fixedDays.toFixed(2)).toBe("11050.00");
    expect(back.paidDays.toString()).toBe("13");
  });

  it("reads a payslip saved before fixed pay (v23) as daily pay, unchanged (ADR 0006)", () => {
    const p = computePayslip(input("2026-11-16", "2026-11-30"));
    const { payBasis, fixedDays, earnings, ...rest } = toSaved(p);
    void payBasis;
    void fixedDays;
    const { fixedDays: part, ...v23Earnings } = earnings!;
    void part;
    const back = fromSaved({ ...rest, v: 23, earnings: v23Earnings } as never);
    expect(back).toMatchObject({ payBasis: "daily", fixedDays: 0, daysWorked: p.daysWorked });
    expect(back.earnings!.fixedDays.toFixed(2)).toBe("0.00");
    expect(back.gross.toFixed(2)).toBe(p.gross.toFixed(2));
  });

  it("reads a payslip saved before sick leave (v7) with its service incentive leave as Paid leave", () => {
    const p = computePayslip(input("2026-11-16", "2026-11-30", { entries: [{ date: "2026-11-27", status: "leave", timeIn: null, timeOut: null, excused: false }] }));
    const { sickLeaveDays, earnings, ...rest } = toSaved(p);
    void sickLeaveDays;
    const { paidLeave, ...others } = earnings!;
    const back = fromSaved({ ...rest, v: 7, earnings: { ...others, annualLeave: paidLeave } } as never);
    expect(back.sickLeaveDays).toBe(0);
    expect(back.earnings!.paidLeave.toFixed(2)).toBe("850.00");
  });
});

describe("government loans (PAY-4)", () => {
  // Lito at ₱850 with a ₱1,200 SSS salary loan. ₱0 shares and no tax below ₱10,417 keep the room easy to follow.
  const sssLoan = { id: "loan-sss", kind: "sss_salary" as const, monthly: "1200" };
  const pagibigLoan = { id: "loan-pagibig", kind: "pagibig_multi_purpose" as const, monthly: "900" };
  const firstOf = (over: Partial<PayslipInput> = {}) =>
    computePayslip(input("2026-10-01", "2026-10-15", { contributions: { half: "first", tables: noShares, on: "2026-10-01", takenOn: "Oct 16–31" }, governmentLoans: [sssLoan], ...over }));
  const secondOf = (first: Payslip | null, over: Partial<PayslipInput> = {}) =>
    computePayslip(input("2026-10-16", "2026-10-31", { contributions: { half: "month_end", tables: noShares, on: "2026-10-01", first: { label: "Oct 1–15", took: first && tookOf(first) } }, governmentLoans: [sssLoan], ...over }));
  const loans = (p: Payslip) => p.governmentLoans.map((l) => [l.kind, l.amount.toFixed(2), l.notTaken.toFixed(2)]);
  const oneDay = (start: string, end: string) => presentOnWorkDays(start, end).slice(0, 1);
  const addsUp = (p: Payslip) =>
    expect(p.net.equals(p.gross.minus(p.deductions).plus(p.adjustmentTotal))).toBe(true);

  it("takes Lito's ₱1,200 SSS salary loan ₱600 on each cutoff", () => {
    const first = firstOf();
    const second = secondOf(first);
    expect(loans(first)).toEqual([["sss_salary", "600.00", "0.00"]]);
    expect(loans(second)).toEqual([["sss_salary", "600.00", "0.00"]]);
    // The loan is a deduction line next to tax, the only other one here.
    expect(first.deductions.minus(first.withholdingTax).toFixed(2)).toBe("600.00");
    addsUp(first);
    addsUp(second);
  });

  it("puts an odd centavo on the second cutoff", () => {
    const loan = { ...sssLoan, monthly: "1200.01" };
    const first = firstOf({ governmentLoans: [loan] });
    expect(loans(first)[0]![1]).toBe("600.00");
    expect(loans(secondOf(first, { governmentLoans: [loan] }))[0]![1]).toBe("600.01");
  });

  it("takes the whole month on the second cutoff when the first didn't pay them", () => {
    expect(loans(secondOf(null))[0]![1]).toBe("1200.00");
    expect(loans(computePayslip(input("2026-10-16", "2026-10-31", { contributions: monthEndOf(noShares), governmentLoans: [sssLoan] })))[0]![1]).toBe("1200.00");
  });

  it("takes only what net pay covers: the first cutoff's rest moves to month end, the month end's is not taken", () => {
    // One day at ₱850 less half a day of bale leaves ₱425 on each cutoff.
    const first = firstOf({ entries: oneDay("2026-10-01", "2026-10-15"), baleDays: 0.5 });
    expect(loans(first)).toEqual([["sss_salary", "425.00", "0.00"]]);
    expect(first.net.toFixed(2)).toBe("0.00");
    expect(first.notes).toContain("₱175.00 of the SSS salary loan couldn't be taken, so it comes off the second cutoff.");
    const second = secondOf(first, { entries: oneDay("2026-10-16", "2026-10-31"), baleDays: 0.5 });
    expect(loans(second)).toEqual([["sss_salary", "425.00", "350.00"]]);
    expect(second.net.toFixed(2)).toBe("0.00");
    expect(second.blockers).toEqual([]);
    expect(second.warnings).toContain("₱350.00 of government loans couldn't be taken without net pay going below ₱0. It isn't carried to a later cutoff: the agency bills it again.");
    addsUp(second);
    // While the cutoff still runs, the same shortfall is only a note.
    const running = secondOf(first, { entries: oneDay("2026-10-16", "2026-10-31"), baleDays: 0.5, holidaysBefore: "2026-10-31" });
    expect(loans(running)).toEqual([["sss_salary", "425.00", "0.00"]]);
    expect(running.warnings).toEqual([]);
    expect(running.notes).toContain("Pay so far doesn't cover ₱350.00 of government loans yet. It's checked again once the cutoff ends or is sent for review.");
  });

  it("takes two loans at once, in order, until net pay runs out", () => {
    const first = firstOf({ entries: oneDay("2026-10-01", "2026-10-15"), governmentLoans: [sssLoan, pagibigLoan] });
    expect(loans(first)).toEqual([["sss_salary", "600.00", "0.00"], ["pagibig_multi_purpose", "250.00", "0.00"]]);
    // The month end takes the rest of each: ₱600, and ₱900 − ₱250.
    expect(loans(secondOf(first, { governmentLoans: [sssLoan, pagibigLoan] }))).toEqual([["sss_salary", "600.00", "0.00"], ["pagibig_multi_purpose", "650.00", "0.00"]]);
  });

  it("takes a mid-month replacement's amount less what the first cutoff took of the archived loan", () => {
    const first = firstOf();
    // Archived after the first cutoff took ₱600; the new ₱1,500 loan starts this month.
    const renewed = { id: "loan-sss-new", kind: "sss_salary" as const, monthly: "1500" };
    expect(loans(secondOf(first, { governmentLoans: [renewed] }))).toEqual([["sss_salary", "900.00", "0.00"]]);
    // Never below ₱0 when the new amount is under what was taken.
    expect(loans(secondOf(first, { governmentLoans: [{ ...renewed, monthly: "400" }] }))).toEqual([["sss_salary", "0.00", "0.00"]]);
    // Another kind isn't a replacement.
    expect(loans(secondOf(first, { governmentLoans: [pagibigLoan] }))).toEqual([["pagibig_multi_purpose", "900.00", "0.00"]]);
  });

  it("counts an archived loan's first-cutoff take once, with two loans of its kind", () => {
    // Two SSS salary loans; the first cutoff took ₱600 of each. Loan B is archived and replaced by C.
    const a = { id: "loan-a", kind: "sss_salary" as const, monthly: "1200" };
    const b = { id: "loan-b", kind: "sss_salary" as const, monthly: "1200" };
    const first = firstOf({ governmentLoans: [a, b] });
    const c = { id: "loan-c", kind: "sss_salary" as const, monthly: "1500" };
    // A takes its own rest; C takes ₱1,500 less B's ₱600.
    expect(loans(secondOf(first, { governmentLoans: [a, c] }))).toEqual([["sss_salary", "600.00", "0.00"], ["sss_salary", "900.00", "0.00"]]);
    // A second new loan of the kind gets none of B's take: it was counted once already.
    const d = { id: "loan-d", kind: "sss_salary" as const, monthly: "800" };
    expect(loans(secondOf(first, { governmentLoans: [a, c, d] }))).toEqual([["sss_salary", "600.00", "0.00"], ["sss_salary", "900.00", "0.00"], ["sss_salary", "800.00", "0.00"]]);
  });

  describe("at final pay (PAY-26)", () => {
    const finalPay = { reason: "resigned" as const, separatedOn: "2026-10-20" };
    const leftNote = "The agency bills the rest of each government loan to them: SSS salary loan, 2 months left; Pag-IBIG multi-purpose loan, 1 month left.";
    const pagibigNote = "The agency bills the rest of each government loan to them: Pag-IBIG multi-purpose loan, 1 month left.";
    const withLeft = [{ ...sssLoan, monthsLeft: 2 }, { ...pagibigLoan, monthsLeft: 1 }];
    // The builder gives a first-cutoff final pay the month end's contributions with no first cutoff.
    const wholeMonth = (over: Partial<PayslipInput> = {}) =>
      computePayslip(input("2026-10-01", "2026-10-15", { contributions: { half: "month_end", tables: noShares, on: "2026-10-01", first: null }, governmentLoans: withLeft, finalPay, ...over }));

    it("takes the SSS loan's whole balance and the Pag-IBIG loan's month on the second cutoff (open question A6)", () => {
      const first = firstOf({ governmentLoans: withLeft });
      const final = secondOf(first, { governmentLoans: withLeft, finalPay });
      // SSS: the month's other ₱600 and 2 more months of ₱1,200.
      expect(loans(final)).toEqual([["sss_salary", "3000.00", "0.00"], ["pagibig_multi_purpose", "450.00", "0.00"]]);
      expect(final.notes).toContain(pagibigNote);
      expect(first.notes).not.toContain(pagibigNote);
      addsUp(final);
    });

    it("takes the whole month and the SSS balance on the first cutoff, as contributions do", () => {
      const p = wholeMonth();
      expect(loans(p)).toEqual([["sss_salary", "3600.00", "0.00"], ["pagibig_multi_purpose", "900.00", "0.00"]]);
      expect(p.notes).toContain(pagibigNote);
    });

    it("takes ₱10,000 for ₱1,000 a month with 9 months left, on a ₱14,000 final pay", () => {
      const loan = { ...sssLoan, monthly: "1000", monthsLeft: 9 };
      const p = wholeMonth({ governmentLoans: [loan], rates: [{ dailyRate: "1400", effectiveDate: "2026-01-01" }], entries: presentOnWorkDays("2026-10-01", "2026-10-15").slice(0, 10) });
      expect(p.gross.toFixed(2)).toBe("14000.00");
      expect(loans(p)).toEqual([["sss_salary", "10000.00", "0.00"]]);
      expect(p.notes.some((n) => /loan/.test(n))).toBe(false);
      expect(p.warnings.some((n) => /loan/.test(n))).toBe(false);
      addsUp(p);
    });

    it("takes what net pay allows of the SSS balance and lists the rest to report to SSS", () => {
      const loan = { ...sssLoan, monthly: "1000", monthsLeft: 9 };
      const p = wholeMonth({ governmentLoans: [loan], entries: oneDay("2026-10-01", "2026-10-15") });
      expect(loans(p)).toEqual([["sss_salary", "850.00", "9150.00"]]);
      expect(p.net.toFixed(2)).toBe("0.00");
      expect(p.warnings).toContain("Final pay couldn't take ₱9,150.00 of the SSS loan balance. Report the rest to SSS by November 30, 2026.");
      // Not the month end's shortfall: SSS isn't left to bill it again.
      expect(p.warnings.some((w) => w.includes("bills it again"))).toBe(false);
    });

    it("takes only the SSS loan's balance in a later month than the last day of work", () => {
      const p = computePayslip(input("2026-11-01", "2026-11-15", { contributions: { none: "No contributions: the last day of work was in an earlier month." }, governmentLoans: withLeft, finalPay }));
      // November's ₱1,200 and 2 more months; the Pag-IBIG loan is billed to them.
      expect(loans(p)).toEqual([["sss_salary", "3600.00", "0.00"]]);
      expect(p.notes).toContain(pagibigNote);
      expect(p.notes).not.toContain(leftNote);
    });

    it("has no note when no loan has months left", () => {
      const p = secondOf(null, { governmentLoans: [{ ...sssLoan, monthsLeft: 0 }], finalPay });
      expect(loans(p)).toEqual([["sss_salary", "1200.00", "0.00"]]);
      expect(p.notes.some((n) => /loan/.test(n))).toBe(false);
    });
  });

  it("waits with contributions while the first cutoff isn't approved", () => {
    const p = computePayslip(input("2026-10-16", "2026-10-31", { contributions: { waitsFor: "Oct 1–15" }, governmentLoans: [sssLoan] }));
    expect(p.governmentLoans).toEqual([]);
    expect(p.warnings[0]).toMatch(/government loans/);
  });

  it("keeps loan lines and what the first cutoff took when saved, and reads an older payslip with none", () => {
    const first = firstOf({ entries: oneDay("2026-10-01", "2026-10-15"), baleDays: 0.5 });
    expect(tookOf(fromSaved(toSaved(first))).loans).toEqual(tookOf(first).loans);
    const second = secondOf(fromSaved(toSaved(first)), { entries: oneDay("2026-10-16", "2026-10-31"), baleDays: 0.5 });
    expect(loans(fromSaved(toSaved(second)))).toEqual([["sss_salary", "425.00", "350.00"]]);
    const { governmentLoans, ...v18 } = toSaved(second);
    void governmentLoans;
    expect(fromSaved({ ...v18, v: 18 } as never).governmentLoans).toEqual([]);
  });
});
