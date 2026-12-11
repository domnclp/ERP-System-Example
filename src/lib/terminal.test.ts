import { describe, expect, it } from "vitest";
import { listed, parseAttlog, punchSlot, terminalId } from "./terminal";

describe("punchSlot", () => {
  it("matches each window, ends included to the minute", () => {
    expect(punchSlot("07:20:00")).toBe("morning_in");
    expect(punchSlot("08:00:59")).toBe("morning_in");
    expect(punchSlot("12:00:00")).toBe("morning_out");
    expect(punchSlot("12:15:30")).toBe("morning_out");
    expect(punchSlot("12:50:00")).toBe("afternoon_in");
    expect(punchSlot("13:30:59")).toBe("afternoon_in");
    expect(punchSlot("17:00:00")).toBe("afternoon_out");
    expect(punchSlot("17:15:59")).toBe("afternoon_out");
  });

  it("leaves punches outside every window unmatched", () => {
    for (const time of ["07:19:59", "08:01:00", "11:59:59", "12:16:00", "12:30:00", "13:31:00", "16:59:59", "17:16:00"]) {
      expect(punchSlot(time)).toBeNull();
    }
  });
});

describe("terminalId", () => {
  it("keeps the employee number's digits", () => {
    expect(terminalId("AEP-2019-001")).toBe("2019001");
  });
});

describe("parseAttlog", () => {
  it("reads PIN and time from each line and skips the rest", () => {
    const body = "2019001\t2026-11-21 07:45:12\t0\t15\t0\t0\r\n2019002\t2026-11-21 12:40:00\t1\t15\n\nbad line\n\t2026-11-21 07:45:00\n";
    expect(parseAttlog(body)).toEqual([
      { pin: "2019001", work_date: "2026-11-21", punch_time: "07:45:12", slot: "morning_in" },
      { pin: "2019002", work_date: "2026-11-21", punch_time: "12:40:00", slot: null },
    ]);
  });
});

describe("listed", () => {
  it("allows only a value in the list, and nothing when the list is empty", () => {
    expect(listed("A1", " A1, B2 ")).toBe(true);
    expect(listed("B2", "A1,B2")).toBe(true);
    expect(listed("C3", "A1,B2")).toBe(false);
    expect(listed("A1", "")).toBe(false);
    expect(listed("A1", undefined)).toBe(false);
    expect(listed(null, "A1")).toBe(false);
    expect(listed("", ",")).toBe(false);
  });
});
