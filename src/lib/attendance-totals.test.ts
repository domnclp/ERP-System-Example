import { describe, expect, it } from "vitest";
import { attendanceTotals } from "./attendance-totals";

const work = { start: "08:00", morningEnd: "12:00", afternoonStart: "13:00", end: "17:00", breaks: [], graceMinutes: 15 };
const day = (work_date: string, over = {}) => ({
  work_date, status: "present" as const, morning_in: "08:00", morning_out: "12:00", afternoon_in: "13:00", afternoon_out: "19:00", ...over,
});
const none = { days: [], bale: [], overtime: [] };

describe("attendanceTotals", () => {
  it("adds bale days that weren't rejected, as a Decimal", () => {
    const t = attendanceTotals({ ...none, bale: [{ days: 0.5 }, { days: 1, decision: "approved" }, { days: 2, decision: "rejected" }] }, work, true);
    expect(t.baleDays.toString()).toBe("1.5");
  });

  it("adds approved overtime from requests and from per-day decisions", () => {
    const t = attendanceTotals({
      days: [day("2026-11-02", { overtime_decision: "approved", overtime_minutes: 90 }), day("2026-11-03", { overtime_decision: "rejected", overtime_minutes: 120 })],
      bale: [],
      overtime: [{ minutes: 60, status: "approved", work_date: "2026-11-04" }, { minutes: 30, status: "pending", work_date: "2026-11-05" }],
    }, work, false);
    expect(t.approvedOvertimeMinutes).toBe(150);
    expect(t.approvedOvertime).toEqual([{ date: "2026-11-04", minutes: 60 }, { date: "2026-11-02", minutes: 90, night: 0 }]);
  });

  describe("pending overtime days", () => {
    const days = [
      day("2026-11-02"), // 19:00 out: 2 hours past the end, undecided
      day("2026-11-03", { overtime_decision: "approved", overtime_minutes: 60 }),
      day("2026-11-04", { afternoon_out: "17:29" }), // before the 17:30 cut-off
      day("2026-11-05", { morning_out: null }), // a time is missing
      day("2026-11-06", { morning_in: "07:00", afternoon_out: "17:00" }), // an early start, undecided
    ];

    it("counts undecided days with overtime, and none with a time missing", () => {
      expect(attendanceTotals({ ...none, days }, work, true).pendingOvertimeDays).toBe(2);
    });

    it("counts none once the cutoff isn't Open", () => {
      expect(attendanceTotals({ ...none, days }, work, false).pendingOvertimeDays).toBe(0);
    });
  });
});
