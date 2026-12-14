import { describe, expect, it } from "vitest";
import { todayInManila } from "./dates";
import { dueDate, dueStatus, urgentMonth } from "./due-dates";

const LAST_DAY = { day: null, decemberDay: null };
const BIR = { day: 10, decemberDay: 15 };

describe("dueDate", () => {
  it("is day N of the next month", () => {
    expect(dueDate("2027-01-01", { day: 15, decemberDay: null })).toBe("2027-02-15");
    expect(dueDate("2027-03-01", BIR)).toBe("2027-04-10");
  });

  it("is the last day of the next month, February and leap years included", () => {
    expect(dueDate("2027-01-01", LAST_DAY)).toBe("2027-02-28");
    expect(dueDate("2028-01-01", LAST_DAY)).toBe("2028-02-29");
    expect(dueDate("2027-03-01", LAST_DAY)).toBe("2027-04-30");
  });

  it("uses December's own day in January", () => {
    expect(dueDate("2026-12-01", BIR)).toBe("2027-01-15");
    expect(dueDate("2026-12-01", { day: 15, decemberDay: null })).toBe("2027-01-15");
    expect(dueDate("2026-12-01", LAST_DAY)).toBe("2027-01-31");
  });

  it("lets a moved month win over its rule, and null set it back", () => {
    expect(dueDate("2027-01-01", BIR, "2027-02-12")).toBe("2027-02-12");
    expect(dueDate("2027-01-01", BIR, null)).toBe("2027-02-10");
  });
});

describe("dueStatus", () => {
  const due = "2027-02-10";
  const at = (today: string, more: Partial<{ approved: boolean; recorded: boolean }> = {}) =>
    dueStatus({ due, today, approved: true, recorded: false, ...more });

  it("shows nothing due before the second cutoff is approved", () => {
    expect(at("2027-02-20", { approved: false })).toBe("none");
  });

  it("is not yet due until 7 days before, then due soon", () => {
    expect(at("2027-02-02")).toBe("upcoming");
    expect(at("2027-02-03")).toBe("soon");
    expect(at("2027-02-10")).toBe("soon");
  });

  it("is late the day after the due date", () => {
    expect(at("2027-02-11")).toBe("late");
  });

  it("is recorded once remitted or filed, even after the due date", () => {
    expect(at("2027-03-01", { recorded: true })).toBe("recorded");
  });

  it("turns late at Manila midnight", () => {
    expect(at(todayInManila(new Date("2027-02-10T15:59:59Z")))).toBe("soon");
    expect(at(todayInManila(new Date("2027-02-10T16:00:00Z")))).toBe("late");
  });
});

describe("urgentMonth", () => {
  const item = (month: string, agency: "sss" | "philhealth" | "pagibig" | "bir", due: string, more: { approved?: boolean; recorded?: boolean } = {}) => ({
    month,
    agency,
    due,
    approved: more.approved ?? true,
    recorded: more.recorded ?? false,
  });

  it("is null when nothing is due within 7 days or late", () => {
    expect(urgentMonth([item("2027-01-01", "sss", "2027-02-28")], "2027-02-20")).toBeNull();
    expect(urgentMonth([item("2027-01-01", "sss", "2027-02-28", { recorded: true })], "2027-03-05")).toBeNull();
    expect(urgentMonth([item("2027-01-01", "sss", "2027-02-28", { approved: false })], "2027-03-05")).toBeNull();
    expect(urgentMonth([], "2027-03-05")).toBeNull();
  });

  it("shows a month due within 7 days", () => {
    expect(urgentMonth([item("2027-01-01", "bir", "2027-02-10"), item("2027-01-01", "sss", "2027-02-28")], "2027-02-03")).toEqual({
      month: "2027-01-01",
      due: "2027-02-10",
      late: false,
      agencies: ["bir"],
    });
  });

  it("picks the month with the earliest due date, late ones included", () => {
    const items = [item("2027-02-01", "bir", "2027-03-10"), item("2027-01-01", "sss", "2027-02-28"), item("2027-01-01", "bir", "2027-02-10", { recorded: true })];
    expect(urgentMonth(items, "2027-03-05")).toEqual({ month: "2027-01-01", due: "2027-02-28", late: true, agencies: ["sss"] });
  });

  it("goes away once the month is recorded", () => {
    const items = [item("2027-01-01", "sss", "2027-02-28", { recorded: true }), item("2027-02-01", "bir", "2027-03-10")];
    expect(urgentMonth(items, "2027-03-05")).toEqual({ month: "2027-02-01", due: "2027-03-10", late: false, agencies: ["bir"] });
  });
});
