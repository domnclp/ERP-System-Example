import { beforeEach, describe, expect, it, vi } from "vitest";
import { createClient } from "@/lib/supabase/server";
import { loadSavedPayslips } from "./payslips";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/server", () => ({ createClient: vi.fn() }));

const lines = {
  v: 1, dailyRate: null, paidDays: "1", gross: "800", baleDays: "0", bale: "0",
  sss: "0", philhealth: "0", pagibig: "0", deductions: "0", adjustments: [],
  lateUndertime: "0", adjustmentTotal: "0", net: "800",
};
const records = Array.from({ length: 1004 }, (_, i) => ({
  lines,
  cutoffs: { id: String(i), status: i < 1002 ? (i % 2 ? "locked" : "approved") : "in_review" },
  employees: { id: String(i) },
}));
const range = vi.fn();
const query = {
  select: vi.fn().mockReturnThis(), is: vi.fn().mockReturnThis(), in: vi.fn().mockReturnThis(),
  gte: vi.fn().mockReturnThis(), lte: vi.fn().mockReturnThis(), eq: vi.fn().mockReturnThis(), order: vi.fn().mockReturnThis(), range,
};

beforeEach(() => {
  vi.clearAllMocks();
  range.mockImplementation(async (start: number, end: number) => {
    const statuses: string[] = query.in.mock.calls[0]?.[1] ?? [];
    const data = records.filter((record) => statuses.includes(record.cutoffs.status));
    return { data: data.slice(start, end + 1), error: null };
  });
  vi.mocked(createClient).mockResolvedValue({
    from: vi.fn().mockReturnValue(query),
  } as unknown as Awaited<ReturnType<typeof createClient>>);
});

describe("saved payslip reports", () => {
  it("paginates finalized payslips and reads old snapshots", async () => {
    const rows = await loadSavedPayslips("2026-01-01", "2026-12-31");
    expect(query.in).toHaveBeenCalledWith("cutoffs.status", ["approved", "locked"]);
    expect(range.mock.calls).toEqual([[0, 999], [1000, 1999]]);
    expect(rows).toHaveLength(1002);
    expect(rows[0].payslip.basicPay.toFixed(2)).toBe("800.00");
  });

  it("reads one employee's payslips when asked (REC-9)", async () => {
    await loadSavedPayslips("0001-01-01", "9999-12-31", "e1");
    expect(query.eq).toHaveBeenCalledWith("employee_id", "e1");
  });

  it("refuses a partial report when the second page fails", async () => {
    range.mockResolvedValueOnce({ data: records.slice(0, 1000), error: null });
    range.mockResolvedValueOnce({ data: null, error: { message: "Unavailable" } });
    await expect(loadSavedPayslips("2027-01-01", "2027-12-31")).rejects.toThrow("The database read failed.");
    expect(range).toHaveBeenCalledTimes(2);
  });
});
