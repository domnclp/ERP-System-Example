import { describe, expect, it } from "vitest";
import { finalCutoff, finalPayDue, finalPayLate } from "./final-cutoff";

// Juan's last day of work is Wednesday, September 2, 2026.
const juan = { status: "separated", separated_on: "2026-09-02" };
const cutoff = (id: string, period_start: string, period_end: string, status = "open") => ({ id, period_start, period_end, status });
const aug = cutoff("aug", "2026-08-16", "2026-08-31");
const sep1 = cutoff("sep1", "2026-09-01", "2026-09-15");
const sep2 = cutoff("sep2", "2026-09-16", "2026-09-30");

describe("finalCutoff", () => {
  it("is the cutoff holding the last day of work while it's open", () => {
    expect(finalCutoff(juan, [sep2, aug, sep1], [])?.id).toBe("sep1");
    expect(finalCutoff(juan, [{ ...sep1, status: "in_review" }, sep2], [])?.id).toBe("sep1");
  });

  it("is the next cutoff not yet approved when that one is approved", () => {
    expect(finalCutoff(juan, [{ ...sep1, status: "approved" }, sep2], [])?.id).toBe("sep2");
    expect(finalCutoff(juan, [{ ...sep1, status: "locked" }, sep2], [])?.id).toBe("sep2");
  });

  it("is none once a final payslip for this last day of work is saved", () => {
    expect(finalCutoff(juan, [{ ...sep1, status: "approved" }, sep2], ["2026-09-02"])).toBeNull();
  });

  it("is none before a cutoff reaches the last day of work, or for anyone not separated", () => {
    expect(finalCutoff(juan, [aug], [])).toBeNull();
    expect(finalCutoff({ status: "active", separated_on: null }, [sep1], [])).toBeNull();
  });

  it("comes again for a rehire who leaves again (decision 22)", () => {
    const again = { status: "separated", separated_on: "2026-11-20" };
    expect(finalCutoff(again, [{ ...sep1, status: "locked" }, cutoff("nov2", "2026-11-16", "2026-11-30")], ["2026-09-02"])?.id).toBe("nov2");
  });
});

describe("finalPayDue", () => {
  it("is 30 days after the last day of work", () => {
    expect(finalPayDue("2026-09-02")).toBe("2026-10-02");
  });
});

describe("finalPayLate", () => {
  it("is late only when the pay day is more than 30 days after the last day of work", () => {
    expect(finalPayLate("2026-09-02", "2026-10-02")).toBe(false);
    expect(finalPayLate("2026-09-02", "2026-10-03")).toBe(true);
  });
});
