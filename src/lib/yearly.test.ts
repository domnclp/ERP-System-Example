import { describe, expect, it } from "vitest";
import { basicPayByMonth, certificateFigures, statutoryMinimumWages, thirteenthMonth, thirteenthMonthOwed, yearTaxablePay } from "./yearly";

describe("statutoryMinimumWages", () => {
  it("takes the last minimum wage payslip's daily rate, × 313 ÷ 12 for the month", () => {
    const m = statutoryMinimumWages([
      { employeeId: "juan", periodEnd: "2026-11-30", minimumWageEarner: true, dailyRate: "695" },
      { employeeId: "juan", periodEnd: "2026-01-15", minimumWageEarner: true, dailyRate: "645" },
      { employeeId: "maria", periodEnd: "2026-05-31", minimumWageEarner: true, dailyRate: "645" },
      { employeeId: "maria", periodEnd: "2026-06-15", minimumWageEarner: false, dailyRate: "700" },
      { employeeId: "ana", periodEnd: "2026-06-15", minimumWageEarner: false, dailyRate: "900" },
    ]);
    expect(m.get("juan")?.perDay.toFixed(2)).toBe("695.00");
    expect(m.get("juan")?.perMonth.toFixed(2)).toBe("18127.92");
    expect(m.get("maria")?.perMonth.toFixed(2)).toBe("16823.75");
    expect(m.has("ana")).toBe(false);
  });
});

describe("thirteenthMonth", () => {
  it("is a twelfth of the year's basic pay, to the centavo", () => {
    // 24 cutoffs of ₱11,050 basic: ₱265,200 ÷ 12 = ₱22,100.
    expect(thirteenthMonth(Array(24).fill("11050.00")).amount.toFixed(2)).toBe("22100.00");
    // ₱10,000.10 ÷ 12 = 833.341666… → ₱833.34
    expect(thirteenthMonth(["10000.10"]).amount.toFixed(2)).toBe("833.34");
  });

  it("counts Pedro's ₱105 wage differential, saved in basic pay: ₱8.75 more (PAY-8)", () => {
    const year = Array(24).fill("11050.00");
    const withDifferential = thirteenthMonth([...year.slice(1), "11155.00"]).amount;
    expect(withDifferential.minus(thirteenthMonth(year).amount).toFixed(2)).toBe("8.75");
  });

  it("is zero with no approved payslips", () => {
    expect(thirteenthMonth([]).amount.toFixed(2)).toBe("0.00");
  });
});

describe("basicPayByMonth", () => {
  const slips = [
    { payMonth: "2026-03-01", basicPay: "5000.05" },
    { payMonth: "2026-01-01", basicPay: "4000.00" },
    { payMonth: "2026-03-01", basicPay: "5000.00" },
    { payMonth: "2026-01-01", basicPay: "4000.00" },
  ];

  it("adds a month's cutoffs, in any order, and leaves months with none blank", () => {
    const { months } = basicPayByMonth(slips);
    expect(months).toHaveLength(12);
    expect(months[0]!.toFixed(2)).toBe("8000.00");
    expect(months[1]).toBeNull();
    expect(months[2]!.toFixed(2)).toBe("10000.05");
    expect(months.slice(3).every((m) => m === null)).toBe(true);
  });

  it("gives the year's figures thirteenthMonth gives, to the centavo", () => {
    const r = basicPayByMonth(slips);
    const t = thirteenthMonth(slips.map((s) => s.basicPay));
    expect(r.basic.toFixed(2)).toBe("18000.05");
    expect(r.amount.toFixed(2)).toBe(t.amount.toFixed(2));
    // ₱18,000.05 ÷ 12 = 1,500.004166… → ₱1,500.00
    expect(r.amount.toFixed(2)).toBe("1500.00");
  });
});

describe("13th month paid at final pay (PAY-8)", () => {
  it("leaves December the year's 13th month less what final pay paid", () => {
    // Juan left in September, paid ₱21,000 at final pay: nothing left for December.
    const juan = basicPayByMonth([{ payMonth: "2026-08-01", basicPay: "249600.00" }, { payMonth: "2026-09-01", basicPay: "2400.00", thirteenthMonth: "21000.00" }]);
    expect(juan.amount.toFixed(2)).toBe("0.00");
    expect(juan.paidAtFinalPay.toFixed(2)).toBe("21000.00");
    // Rehired in October, he earns ₱24,000 more basic pay: December pays the ₱2,000 that adds.
    const rehired = basicPayByMonth([
      { payMonth: "2026-08-01", basicPay: "249600.00" },
      { payMonth: "2026-09-01", basicPay: "2400.00", thirteenthMonth: "21000.00" },
      { payMonth: "2026-11-01", basicPay: "24000.00" },
    ]);
    expect(rehired.amount.toFixed(2)).toBe("2000.00");
    expect(basicPayByMonth([{ payMonth: "2026-08-01", basicPay: "1200.00" }]).paidAtFinalPay.toFixed(2)).toBe("0.00");
  });
});

describe("certificateFigures", () => {
  // A regular taxed each cutoff: 11,050 gross less 1,105 contributions.
  const slip = { gross: "11050.00", basicPay: "11050.00", adjustmentTotal: "0.00", sss: "552.50", philhealth: "552.50", pagibig: "0.00", withholdingTax: "0.00", taxablePay: "9945.00" };

  it("adds up the taxable pay each payslip worked out", () => {
    // 24 × 9,945; the 22,100 13th month is under ₱90,000, so it adds nothing.
    const f = certificateFigures(Array(24).fill(slip));
    expect(f.gross.toFixed(2)).toBe("265200.00");
    expect(f.contributions.toFixed(2)).toBe("26520.00");
    expect(f.thirteenth.toFixed(2)).toBe("22100.00");
    expect(f.taxable.toFixed(2)).toBe("238680.00");
    expect(f.withheld.toFixed(2)).toBe("0.00");
    expect(certificateFigures([{ ...slip, withholdingTax: "94.65" }, { ...slip, withholdingTax: "0.00" }]).withheld.toFixed(2)).toBe("94.65");
    // A year-end refund is a negative withholding tax, so it comes off (PAY-23).
    expect(certificateFigures([{ ...slip, withholdingTax: "500.00" }, { ...slip, withholdingTax: "-120.00" }]).withheld.toFixed(2)).toBe("380.00");
  });

  it("leaves up to 12 days of unused leave paid in December out of taxable compensation (RR 29-2025)", () => {
    const twelve = certificateFigures([{ ...slip, unusedLeaveDays: 12, dailyRate: "850.00" }]);
    expect(twelve.nonTaxableLeave.toFixed(2)).toBe("10200.00");
  });

  it("puts 13th month and other benefits in the non-taxable box up to ₱90,000, the rest in taxable (PAY-21)", () => {
    // Ramon: ₱80,000 13th month plus a ₱60,000 bonus.
    const ramon = { ...slip, gross: "80000.00", basicPay: "80000.00", sss: "0", philhealth: "0", pagibig: "0", taxablePay: "80000.00" };
    const f = certificateFigures([...Array(11).fill(ramon), { ...ramon, adjustmentTotal: "60000.00", otherBenefits: "60000.00" }]);
    expect(f.thirteenth.toFixed(2)).toBe("80000.00");
    expect(f.otherBenefits.toFixed(2)).toBe("60000.00");
    expect(f.nonTaxableThirteenth.toFixed(2)).toBe("90000.00");
    expect(f.taxable.toFixed(2)).toBe("1010000.00"); // 960,000 + 50,000
  });

  it("counts the 13th month paid, not earned, in the 2316's 13th month box (PAY-8, PAY-21)", () => {
    // ₱100,000 earned, ₱95,000 paid by December 24, and a ₱2,000 shortfall from last year as an other benefit.
    const rich = { ...slip, gross: "100000.00", basicPay: "100000.00", sss: "0", philhealth: "0", pagibig: "0", taxablePay: "100000.00" };
    const f = certificateFigures([{ ...rich, adjustmentTotal: "2000.00", otherBenefits: "2000.00" }, ...Array(11).fill(rich)], "95000.00");
    expect(f.thirteenth.toFixed(2)).toBe("95000.00");
    expect(f.nonTaxableThirteenth.toFixed(2)).toBe("90000.00");
    expect(f.taxable.toFixed(2)).toBe("1207000.00"); // 1,200,000 + 97,000 − 90,000
    // With no payment that year, the 13th month earned.
    expect(certificateFigures(Array(12).fill(rich)).thirteenth.toFixed(2)).toBe("100000.00");
  });

  it("leaves 5 days of unused leave paid in December out of taxable compensation", () => {
    const base = certificateFigures(Array(24).fill(slip));
    const paid = certificateFigures([...Array(23).fill(slip), { ...slip, gross: "15300.00", unusedLeaveDays: 5, dailyRate: "850.00" }]);
    expect(paid.gross.minus(base.gross).toFixed(2)).toBe("4250.00");
    expect(paid.thirteenth.toFixed(2)).toBe(base.thirteenth.toFixed(2)); // basic pay is unchanged
    expect(paid.taxable.toFixed(2)).toBe(base.taxable.toFixed(2));
    expect(paid.nonTaxableLeave.toFixed(2)).toBe("4250.00");
  });

  it("counts the 13th month paid at final pay once, as 13th month and not as gross (PAY-8)", () => {
    const base = certificateFigures(Array(24).fill(slip));
    const earnings = { fullDays: "11050.00", halfDays: "0", paidLeave: "0", holidays: "0", premium: "0", overtime: "0", nightDifferential: "0", regularNightDifferential: "0", unusedLeave: "0", thirteenthMonth: "22100.00", fixedDays: "0" };
    const final = certificateFigures([...Array(23).fill(slip), { ...slip, gross: "33150.00", earnings }]);
    expect(final.gross.toFixed(2)).toBe(base.gross.toFixed(2));
    expect(final.thirteenth.toFixed(2)).toBe("22100.00");
    expect(final.taxable.toFixed(2)).toBe(base.taxable.toFixed(2));
  });

  it("adds the 13th month over ₱90,000", () => {
    const rich = { ...slip, gross: "100000.00", basicPay: "100000.00", sss: "0", philhealth: "0", pagibig: "0", taxablePay: "100000.00" };
    const f = certificateFigures(Array(12).fill(rich)); // 13th month = 100,000
    expect(f.nonTaxableThirteenth.toFixed(2)).toBe("90000.00");
    expect(f.taxable.toFixed(2)).toBe("1210000.00"); // 1.2M + (100k - 90k)
  });

  it("counts an adjustment only as far as the payslip taxed it (PAY-14)", () => {
    // An untaxed ₱500 adjustment is compensation, but not taxable.
    const f = certificateFigures([{ ...slip, adjustmentTotal: "500" }]);
    expect(f.adjustments.toFixed(2)).toBe("500.00");
    expect(f.taxable.toFixed(2)).toBe("9945.00");
  });

  it("leaves out a minimum wage earner's exempt pay (PAY-14)", () => {
    const mwe = { ...slip, taxablePay: null };
    expect(certificateFigures([mwe, mwe]).taxable.toFixed(2)).toBe("0.00");
    expect(certificateFigures([mwe, slip]).taxable.toFixed(2)).toBe("9945.00");
  });

  it("splits a minimum wage earner's exempt pay into the 2316's boxes (PAY-21)", () => {
    const earnings = { fullDays: "6450.00", halfDays: "322.50", paidLeave: "645.00", holidays: "645.00", premium: "193.50", overtime: "500.00", nightDifferential: "50.00", regularNightDifferential: "25.00", unusedLeave: "0.00", thirteenthMonth: "0.00", fixedDays: "0.00" };
    const mwe = {
      ...slip,
      gross: "8806.00",
      sss: "300.00",
      philhealth: "200.00",
      pagibig: "100.00",
      taxablePay: "0.00",
      lateUndertime: "100.00",
      minimumWageEarner: true,
      earnings,
      adjustments: [{ amount: "100.00", kind: "wage_differential" as const }, { amount: "40.00", kind: "basic_correction" as const }, { amount: "50.00", kind: "other" as const }],
    };
    // A regular payslip and an MWE payslip saved without parts add nothing.
    const { exempt } = certificateFigures([mwe, { ...slip, earnings, minimumWageEarner: false }, { ...mwe, earnings: null, adjustments: [] }]);
    // 6,450 + 322.50 + 645 + 100 wage differential + 40 unpaid days worked − 600 contributions − 100 late.
    expect(exempt.minimumWage.toFixed(2)).toBe("6857.50");
    // Late/undertime was never paid, so it isn't pay earned.
    expect(certificateFigures([mwe]).gross.toFixed(2)).toBe("8706.00");
    expect(exempt.holiday.toFixed(2)).toBe("838.50");
    expect(exempt.overtime.toFixed(2)).toBe("500.00");
    // Overtime's and regular hours' night differential both.
    expect(exempt.nightDifferential.toFixed(2)).toBe("75.00");
  });

  it("puts a minimum wage earner's fixed days in the minimum wage box (PAY-28)", () => {
    const fixed = { fullDays: "0", halfDays: "0", paidLeave: "0", holidays: "0", premium: "0", overtime: "0", nightDifferential: "0", regularNightDifferential: "0", unusedLeave: "0", thirteenthMonth: "0", fixedDays: "8385.00" };
    const mwe = { ...slip, gross: "8385.00", sss: "300.00", philhealth: "200.00", pagibig: "100.00", taxablePay: "0.00", lateUndertime: "0.00", minimumWageEarner: true, earnings: fixed, adjustments: [] };
    // 13 × ₱645 − 600 contributions.
    expect(certificateFigures([mwe]).exempt.minimumWage.toFixed(2)).toBe("7785.00");
  });
});

// The year's 13th month, other benefits and unused leave past 12 days are
// taxed only past ₱90,000 (PAY-23, RR 11-2018).
describe("yearTaxablePay", () => {
  const month = (basicPay: string, otherBenefits?: string) => ({ basicPay, taxablePay: "0.00", otherBenefits });

  it("taxes nothing of Maria's ₱18,000 13th month and ₱20,000 bonus", () => {
    expect(yearTaxablePay([...Array(11).fill(month("18000.00")), month("18000.00", "20000.00")]).toFixed(2)).toBe("0.00");
  });

  it("taxes ₱50,000 of Ramon's ₱80,000 13th month and ₱60,000 bonus", () => {
    expect(yearTaxablePay([...Array(11).fill(month("80000.00")), month("80000.00", "60000.00")]).toFixed(2)).toBe("50000.00");
  });

  it("is unchanged by a year with no other benefits", () => {
    expect(yearTaxablePay(Array(12).fill({ basicPay: "100000.00", taxablePay: "1000.00" })).toFixed(2)).toBe("22000.00");
  });

  it("counts the 13th month paid, not earned, toward the ₱90,000 (PAY-23)", () => {
    // ₱100,000 earned but ₱95,000 paid by December 24: ₱5,000 over, not ₱10,000.
    expect(yearTaxablePay(Array(12).fill(month("100000.00")), "95000.00").toFixed(2)).toBe("5000.00");
    // A 13th month paid at final pay after the payment counts too.
    expect(yearTaxablePay([...Array(11).fill(month("100000.00")), { ...month("100000.00"), thirteenthMonth: "5000.00" }], "95000.00").toFixed(2)).toBe("10000.00");
  });

  it("counts a 13th-month shortfall in the year it's paid, as an other benefit", () => {
    // Paid in January: it's that year's other benefit, with that year's 13th-month payment.
    expect(yearTaxablePay([month("100000.00", "6000.00"), ...Array(11).fill(month("100000.00"))], "88000.00").toFixed(2)).toBe("4000.00");
  });
});

describe("thirteenthMonthOwed (PAY-8)", () => {
  // December 2027: Thursday the 16th to Friday the 31st, rest day Sunday.
  const december = [
    { date: "2027-12-24", name: "Christmas Eve", kind: "special_non_working" as const },
    { date: "2027-12-25", name: "Christmas Day", kind: "regular" as const },
    { date: "2027-12-30", name: "Rizal Day", kind: "regular" as const },
    { date: "2027-12-31", name: "Last Day of the Year", kind: "special_non_working" as const },
  ];
  const owed = (over: Partial<Parameters<typeof thirteenthMonthOwed>[0]> = {}) =>
    thirteenthMonthOwed({ year: 2027, basicPays: ["120000.00"], restDays: [0], holidays: [], dailyRate: "645.00", ...over });

  it("adds ₱591.25 for 11 days at ₱645 on top of basic pay ÷ 12", () => {
    const r = owed({ holidays: december.slice(1, 3), restDays: [0, 6] });
    // Saturdays 18 and 25 off too: 16 − 2 Sundays − 2 Saturdays − Dec 30 = 11 days.
    expect(r.days).toBe(11);
    expect(r.estimate.toFixed(2)).toBe("7095.00");
    expect(r.amount.toFixed(2)).toBe("10591.25");
    expect(r.basic.toFixed(2)).toBe("120000.00");
  });

  it("doesn't estimate holidays or rest days", () => {
    expect(owed().days).toBe(14);
    expect(owed({ holidays: december }).days).toBe(10);
  });

  it("estimates no days after the last day of work, and takes off a 13th month paid at final pay", () => {
    expect(owed({ separatedOn: "2027-12-20" }).days).toBe(4);
    expect(owed({ separatedOn: "2027-12-10" }).days).toBe(0);
    expect(owed({ separatedOn: "2027-06-30", paidAtFinalPay: "10000.00" }).amount.toFixed(2)).toBe("0.00");
  });

  it("estimates nothing without a daily rate", () => {
    expect(owed({ dailyRate: null }).estimate.toFixed(2)).toBe("0.00");
  });

  describe("on fixed pay (PAY-28)", () => {
    const fixed = (over: Partial<Parameters<typeof thirteenthMonthOwed>[0]> = {}) => owed({ payBasis: "fixed", holidays: december, ...over });

    it("estimates 13 fixed days, holidays and all, so a full year is the daily rate × 26", () => {
      // 23 cutoffs of 13 days at ₱650 approved, December 16–31 estimated: 24 × 13 × ₱650 ÷ 12 = ₱16,900 = ₱650 × 26.
      const r = fixed({ basicPays: Array(23).fill("8450.00"), dailyRate: "650.00" });
      expect(r.days).toBe(13);
      expect(r.estimate.toFixed(2)).toBe("8450.00");
      expect(r.amount.toFixed(2)).toBe("16900.00");
    });

    it("counts 6 days for a leaver on December 22", () => {
      // Thursday 16 to Wednesday 22, less Sunday 19.
      expect(fixed({ separatedOn: "2027-12-22" }).days).toBe(6);
      expect(fixed({ separatedOn: "2027-12-10" }).days).toBe(0);
    });

    it("takes maternity leave days that aren't rest days off the 13", () => {
      // December 20–24: five days off, no Sunday among them.
      expect(fixed({ maternity: [{ start: "2027-12-20", end: "2027-12-24" }] }).days).toBe(8);
      expect(fixed({ maternity: [{ start: "2027-11-01", end: "2028-01-31" }] }).days).toBe(0);
    });

    it("counts from the hire date for a hire on December 20", () => {
      // Monday 20 to Friday 31, less Sunday 26: 11 days.
      expect(fixed({ hireDate: "2027-12-20" }).days).toBe(11);
    });

    it("leaves the daily-pay estimate unchanged", () => {
      expect(owed({ payBasis: "daily", holidays: december }).days).toBe(10);
      expect(owed({ payBasis: "daily", holidays: december, maternity: [{ start: "2027-12-20", end: "2027-12-24" }] }).days).toBe(10);
    });
  });
});
