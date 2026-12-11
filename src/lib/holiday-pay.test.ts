import { describe, expect, it } from "vitest";
import { cutoffDays, type Holiday } from "./cutoffs";
import { PAY_GUIDE, dayExtras, dayRates, guidePay, holidayStatuses, holidaysPaidBefore, lookbackDays, percentOf, type GuideDay, type GuideWork } from "./holiday-pay";
import { computePayslip } from "./payslip";

// Mon 2026-11-02 is a working day and Sun 2026-11-01 a rest day (Sundays off).
const ON: Record<GuideDay, { date: string; kind?: Holiday["kind"] }> = {
  ordinary: { date: "2026-11-02" },
  rest: { date: "2026-11-01" },
  special: { date: "2026-11-02", kind: "special_non_working" },
  special_rest: { date: "2026-11-01", kind: "special_non_working" },
  special_working: { date: "2026-11-02", kind: "special_working" },
  regular: { date: "2026-11-02", kind: "regular" },
  regular_rest: { date: "2026-11-01", kind: "regular" },
};

// The gross one day pays on a real payslip at ₱1,000 (₱125 an hour).
function payslipPays(day: GuideDay, work: GuideWork, extra: { overtime?: number; timeIn?: string } = {}) {
  const { date, kind } = ON[day];
  const holidays: Holiday[] = kind ? [{ date, name: "Test", kind }] : [];
  return computePayslip({
    periodEnd: date,
    days: cutoffDays(date, date, [0], holidays).days,
    entries: work === "none" ? [] : [{ date, status: work === "half" ? "half_day" : "present", timeIn: extra.timeIn ?? "08:00", timeOut: "17:00", excused: false }],
    rates: [{ dailyRate: "1000.00", effectiveDate: "2026-01-01" }],
    contributions: { half: "first", tables: [], on: "2026-11-01", takenOn: null },
    baleDays: 0,
    withholdingTables: [],
    employmentType: "contractual",
    overtime: extra.overtime ? [{ date, minutes: extra.overtime }] : [],
    work: { start: "08:00", morningEnd: "12:00", afternoonStart: "13:00", end: "17:00", breaks: [], graceMinutes: 15 },
    separatedOn: null,
    holidaysBefore: "9999-12-31",
    settings: { nightDifferentialPercent: 10 },
  });
}

describe("PAY_GUIDE", () => {
  for (const row of PAY_GUIDE) {
    for (const work of ["whole", "half", "none"] as const) {
      it(`${row.label}, ${work}: the guide pays what the payslip pays`, () => {
        expect(guidePay("1000", row.day, work).pay.toFixed(2)).toBe(payslipPays(row.day, work).gross.toFixed(2));
      });
    }
  }

  for (const row of PAY_GUIDE) {
    it(`${row.label}: an overtime hour and a late hour cost what the payslip charges`, () => {
      const { overtime, late } = dayRates(row.day);
      expect(payslipPays(row.day, "whole", { overtime: 60 }).overtimePay.toFixed(2)).toBe(overtime.times(125).toFixed(2));
      expect(payslipPays(row.day, "whole", { timeIn: "09:00" }).lateUndertime.toFixed(2)).toBe(late.times(125).toFixed(2));
    });
  }

  it("reads DOLE's overtime and late rates (PAY-11, PAY-13)", () => {
    const pct = (f: (r: ReturnType<typeof dayRates>) => unknown) => Object.fromEntries(PAY_GUIDE.map((r) => [r.day, percentOf(Number(f(dayRates(r.day))))]));
    expect(pct((r) => r.overtime)).toEqual({ ordinary: "125%", rest: "169%", special: "169%", special_rest: "195%", special_working: "125%", regular: "260%", regular_rest: "338%" });
    expect(pct((r) => r.late)).toEqual({ ordinary: "100%", rest: "130%", special: "130%", special_rest: "150%", special_working: "100%", regular: "100%", regular_rest: "160%" });
  });

  it("reads the DOLE rates", () => {
    const whole = Object.fromEntries(PAY_GUIDE.map((r) => [r.day, percentOf(r.shares.whole)]));
    expect(whole).toEqual({ ordinary: "100%", rest: "130%", special: "130%", special_rest: "150%", special_working: "100%", regular: "200%", regular_rest: "260%" });
    expect(guidePay("1500", "rest", "whole").pay.toFixed(2)).toBe("1950.00");
    expect(percentOf(guidePay("1500", "regular_rest", "half").share)).toBe("180%");
  });
});

describe("dayExtras", () => {
  it("prices the rail's figures at ₱645 (PAY-11, PAY-13)", () => {
    const f = dayExtras("645", "ordinary", { overtimeMinutes: 120, nightMinutes: 60, lateMinutes: 16, undertimeMinutes: 20, nightPercent: 10 });
    expect([f.hourly, f.overtime, f.night, f.late, f.undertime].map((m) => m.toFixed(2))).toEqual(["80.63", "201.58", "10.08", "21.50", "26.88"]);
    // Night hours never pass the overtime hours.
    expect(dayExtras("645", "ordinary", { overtimeMinutes: 30, nightMinutes: 90, lateMinutes: 0, undertimeMinutes: 0, nightPercent: 10 }).nightMinutes).toBe(30);
  });

  for (const row of PAY_GUIDE) {
    it(`${row.label}: matches the payslip's overtime and late`, () => {
      const f = dayExtras("1000", row.day, { overtimeMinutes: 90, nightMinutes: 0, lateMinutes: 45, undertimeMinutes: 0, nightPercent: 10 });
      expect(f.overtime.toFixed(2)).toBe(payslipPays(row.day, "whole", { overtime: 90 }).overtimePay.toFixed(2));
      expect(f.late.toFixed(2)).toBe(payslipPays(row.day, "whole", { timeIn: "08:45" }).lateUndertime.toFixed(2));
    });
  }
});

// Wed 2026-11-04 is a regular holiday; Mon 2026-11-02 and Tue 11-03 are working days;
// the cutoff starts on Mon 11-02 unless a test says otherwise. Sundays are rest days.
describe("holidayStatuses (PAY-17)", () => {
  const holidays: Holiday[] = [{ date: "2026-11-04", name: "Test", kind: "regular" }];
  const status = (
    entries: Record<string, "present" | "half_day" | "absent" | "holiday" | "leave">,
    o: { start?: string; hireDate?: string | null; separatedOn?: string; paidBefore?: string } = {},
  ) => {
    const start = o.start ?? "2026-11-02";
    const map = new Map(Object.entries(entries).map(([date, s]) => [date, { status: s }]));
    return holidayStatuses({
      days: cutoffDays(start, "2026-11-04", [0], holidays).days,
      daysBefore: lookbackDays(start, [0], holidays),
      entries: map,
      hireDate: o.hireDate ?? null,
      separatedOn: o.separatedOn ?? null,
      paidBefore: o.paidBefore ?? "9999-12-31",
    }).get("2026-11-04");
  };

  it("is paid when worked, even with an absence the day before", () => {
    expect(status({ "2026-11-03": "absent", "2026-11-04": "present" })).toBe("paid");
    expect(status({ "2026-11-04": "half_day" })).toBe("paid");
  });
  it("is paid when Holiday is entered by hand", () => {
    expect(status({ "2026-11-04": "holiday" })).toBe("paid");
  });
  it("is automatic when nothing is entered and the date has passed", () => {
    expect(status({}, { paidBefore: "2026-11-05" })).toBe("automatic");
  });
  it("isn't automatic before the paid-before date", () => {
    expect(status({}, { paidBefore: "2026-11-04" })).toBe("not_paid");
  });
  it("is automatic for every holiday once the cutoff is in review", () => {
    expect(status({}, { paidBefore: holidaysPaidBefore("in_review", "2026-11-02") })).toBe("automatic");
    expect(status({}, { paidBefore: holidaysPaidBefore("open", "2026-11-02") })).toBe("not_paid");
  });
  it("is blocked by an absence on the working day before", () => {
    expect(status({ "2026-11-03": "absent" })).toBe("blocked");
    expect(status({ "2026-11-03": "present" })).toBe("automatic");
    expect(status({ "2026-11-03": "absent", "2026-11-04": "holiday" })).toBe("blocked");
  });
  it("looks back past the cutoff start", () => {
    // Cutoff starts on the holiday; Tue 11-03 is in the look-back.
    expect(status({ "2026-11-03": "absent" }, { start: "2026-11-04" })).toBe("blocked");
    // Only the working day right before counts; an earlier absence doesn't.
    expect(status({ "2026-10-31": "absent", "2026-11-03": "leave" }, { start: "2026-11-04" })).toBe("automatic");
    expect(status({ "2026-11-02": "absent" }, { start: "2026-11-04" })).toBe("automatic");
  });
  it("is not paid before the hire date", () => {
    expect(status({ "2026-11-04": "present" }, { hireDate: "2026-11-05" })).toBe("not_paid");
    expect(status({}, { hireDate: "2026-11-05" })).toBe("not_paid");
    expect(status({}, { hireDate: "2026-11-04" })).toBe("automatic");
  });
  it("is not paid when absent or on leave is entered", () => {
    expect(status({ "2026-11-04": "absent" })).toBe("not_paid");
  });
  it("follows the usual rules up to a separated employee's last day of work", () => {
    const leftAfter = { separatedOn: "2026-11-04" };
    expect(status({ "2026-11-04": "present" }, leftAfter)).toBe("paid");
    expect(status({ "2026-11-04": "holiday" }, leftAfter)).toBe("paid");
    expect(status({}, { ...leftAfter, paidBefore: "2026-11-05" })).toBe("automatic");
    expect(status({ "2026-11-03": "absent" }, leftAfter)).toBe("blocked");
  });
  it("pays nothing after a separated employee's last day of work", () => {
    const leftBefore = { separatedOn: "2026-11-03" };
    expect(status({ "2026-11-04": "present" }, leftBefore)).toBe("not_paid");
    expect(status({ "2026-11-04": "holiday" }, leftBefore)).toBe("not_paid");
    expect(status({}, leftBefore)).toBe("not_paid");
  });
  it("leaves out days that aren't a regular holiday", () => {
    const days = cutoffDays("2026-11-02", "2026-11-03", [0], []).days;
    expect(holidayStatuses({ days, entries: new Map(), hireDate: null, separatedOn: null, paidBefore: "9999-12-31" }).size).toBe(0);
  });
});
