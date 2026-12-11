import { describe, expect, it } from "vitest";
import type { Holiday } from "./cutoffs";
import { maternityPay } from "./maternity-pay";

// The seeded 2026 holidays inside Mar 2 – Jun 14 (supabase/migrations, pay schedule).
const HOLIDAYS: Holiday[] = [
  { date: "2026-04-02", name: "Maundy Thursday", kind: "regular" },
  { date: "2026-04-03", name: "Good Friday", kind: "regular" },
  { date: "2026-04-04", name: "Black Saturday", kind: "special_non_working" },
  { date: "2026-04-09", name: "Araw ng Kagitingan", kind: "regular" },
  { date: "2026-05-01", name: "Labor Day", kind: "regular" },
  { date: "2026-06-12", name: "Independence Day", kind: "regular" },
];
const LIZA = { startsOn: "2026-03-02", days: 105, restDays: [0], holidays: HOLIDAYS };
const RATE = [{ dailyRate: "700.00", effectiveDate: "2025-01-01" }];

describe("maternityPay (PAY-27)", () => {
  it("Liza: 84 working days and 5 regular holidays at ₱700; the benefit covers it", () => {
    // 15 weeks of Mon–Sat is 90 days; 6 holidays fall on them, 5 of them regular.
    // Black Saturday is a special non-working day, so it isn't paid.
    const pay = maternityPay({ ...LIZA, rates: RATE, benefit: "63000" })!;
    expect(pay.fullPay.toFixed(2)).toBe("62300.00");
    expect(pay.differential.toFixed(2)).toBe("0.00");
  });

  it("pays the differential when the benefit is below full pay", () => {
    const pay = maternityPay({ ...LIZA, rates: RATE, benefit: "60000.50" })!;
    expect(pay.differential.toFixed(2)).toBe("2299.50");
  });

  it("prices each day at its own rate after a raise", () => {
    // From May 1 to Jun 14, 38 days are paid (Mon–Sat; May 1 and Jun 12 as regular holidays).
    const rates = [...RATE, { dailyRate: "800.00", effectiveDate: "2026-05-01" }];
    const pay = maternityPay({ ...LIZA, rates, benefit: "63000" })!;
    expect(pay.fullPay.toFixed(2)).toBe("66100.00"); // 62,300 + 38 days × ₱100
    expect(pay.differential.toFixed(2)).toBe("3100.00");
  });

  it("pays a regular holiday on a rest day too", () => {
    const holidays: Holiday[] = [{ date: "2026-03-08", name: "Test", kind: "regular" }];
    const pay = maternityPay({ startsOn: "2026-03-02", days: 7, restDays: [0], holidays, rates: RATE, benefit: "0" })!;
    expect(pay.fullPay.toFixed(2)).toBe("4900.00"); // Mon–Sat and the Sunday holiday
  });

  it("is null when a day has no rate", () => {
    const rates = [{ dailyRate: "700.00", effectiveDate: "2026-03-03" }];
    expect(maternityPay({ ...LIZA, rates, benefit: "63000" })).toBeNull();
  });
});
