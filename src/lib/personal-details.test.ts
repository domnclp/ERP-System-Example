import { describe, expect, it } from "vitest";
import { civilStatusChoice, confidentialLeave, paternityLeave, soloParentLeave, soloParentWarning, splitCivilStatus, statutoryKinds } from "./personal-details";

const TODAY = "2026-11-24";

describe("Solo parent in the civil status list (REC-7)", () => {
  it("shows a solo parent as Solo parent, whatever civil status is stored", () => {
    expect(civilStatusChoice({ civil_status: "widowed", solo_parent: true })).toBe("solo_parent");
    expect(civilStatusChoice({ civil_status: "married", solo_parent: false })).toBe("married");
    expect(civilStatusChoice(null)).toBe("");
  });

  it("saves Solo parent as the flag with no civil status", () => {
    expect(splitCivilStatus("solo_parent")).toEqual({ soloParent: true, civilStatus: null });
    expect(splitCivilStatus("single")).toEqual({ soloParent: false, civilStatus: "single" });
    expect(splitCivilStatus("")).toEqual({ soloParent: false, civilStatus: null });
  });
});

describe("soloParentWarning (REC-7)", () => {
  it("says nothing for someone who isn't a solo parent", () => {
    expect(soloParentWarning({ soloParent: false, idNo: null, idExpires: null }, TODAY)).toBeNull();
  });

  it("warns when a solo parent has no ID", () => {
    expect(soloParentWarning({ soloParent: true, idNo: null, idExpires: null }, TODAY)).toMatch(/no solo parent ID/);
  });

  it("warns when the ID expired before today", () => {
    expect(soloParentWarning({ soloParent: true, idNo: "SP-1", idExpires: "2026-11-23" }, TODAY)).toMatch(/expired on Nov 23, 2026/);
  });

  it("accepts an ID that expires today", () => {
    expect(soloParentWarning({ soloParent: true, idNo: "SP-1", idExpires: TODAY }, TODAY)).toBeNull();
  });

  it("accepts an ID with no expiry date", () => {
    expect(soloParentWarning({ soloParent: true, idNo: "SP-1", idExpires: null }, TODAY)).toBeNull();
  });
});

describe("paternityLeave (PAY-27)", () => {
  const MARRIED_MAN = { sex: "male", civilStatus: "married" };

  it("gives 7 days for the latest delivery, counting only days since it", () => {
    expect(paternityLeave(MARRIED_MAN, ["2026-03-01", "2026-10-05"], ["2026-03-02", "2026-10-06", "2026-10-07"], TODAY)).toEqual({ qualifies: true, allowed: 7, used: 2, left: 5 });
  });

  it("ignores a delivery after today", () => {
    expect(paternityLeave(MARRIED_MAN, ["2026-12-01"], [], TODAY)).toEqual({ qualifies: false, allowed: 0, used: 0, left: 0 });
  });

  it("stops at the fifth delivery", () => {
    const five = ["2018-01-01", "2020-01-01", "2022-01-01", "2024-01-01", "2026-01-01"];
    expect(paternityLeave(MARRIED_MAN, five, [], TODAY).qualifies).toBe(false);
    expect(paternityLeave(MARRIED_MAN, five.slice(0, 4), [], TODAY).qualifies).toBe(true);
  });

  it("is only for a married man", () => {
    expect(paternityLeave({ sex: "male", civilStatus: "single" }, ["2026-10-05"], [], TODAY).qualifies).toBe(false);
    expect(paternityLeave({ sex: "female", civilStatus: "married" }, ["2026-10-05"], [], TODAY).qualifies).toBe(false);
    expect(paternityLeave(null, ["2026-10-05"], [], TODAY).qualifies).toBe(false);
  });

  it("still counts days used when he no longer qualifies", () => {
    expect(paternityLeave({ sex: "male", civilStatus: "single" }, ["2026-10-05"], ["2026-10-06"], TODAY)).toEqual({ qualifies: false, allowed: 0, used: 1, left: 0 });
  });
});

describe("soloParentLeave (PAY-27)", () => {
  const SOLO = { soloParent: true };

  it("gives 7 days a year to a solo parent with 6 months since hire", () => {
    expect(soloParentLeave(SOLO, "2026-05-24", ["2026-11-02", "2026-11-03"], TODAY)).toEqual({ qualifies: true, allowed: 7, used: 2, left: 5 });
  });

  it("opens 6 months after the hire date, at the end of a short month", () => {
    expect(soloParentLeave(SOLO, "2026-05-25", [], TODAY).qualifies).toBe(false);
    expect(soloParentLeave(SOLO, "2026-08-31", [], "2027-02-28").qualifies).toBe(true);
    expect(soloParentLeave(SOLO, "2026-08-31", [], "2027-02-27").qualifies).toBe(false);
  });

  it("is only for a solo parent with a hire date", () => {
    expect(soloParentLeave({ soloParent: false }, "2020-01-06", [], TODAY).qualifies).toBe(false);
    expect(soloParentLeave(null, "2020-01-06", [], TODAY).qualifies).toBe(false);
    expect(soloParentLeave(SOLO, null, [], TODAY).qualifies).toBe(false);
  });

  it("still counts days used when they no longer qualify", () => {
    expect(soloParentLeave({ soloParent: false }, "2020-01-06", ["2026-03-02"], TODAY)).toEqual({ qualifies: false, allowed: 0, used: 1, left: 0 });
  });
});

describe("confidentialLeave (PAY-27)", () => {
  it("gives a woman 10 days a year plus the year's extra days", () => {
    expect(confidentialLeave({ sex: "female" }, 0, ["2026-11-02"])).toEqual({ qualifies: true, allowed: 10, used: 1, left: 9 });
    expect(confidentialLeave({ sex: "female" }, 5, [])).toEqual({ qualifies: true, allowed: 15, used: 0, left: 15 });
  });

  it("is only for a woman, and still counts days used", () => {
    expect(confidentialLeave({ sex: "male" }, 0, []).qualifies).toBe(false);
    expect(confidentialLeave(null, 0, ["2026-03-02"])).toEqual({ qualifies: false, allowed: 0, used: 1, left: 0 });
  });
});

describe("statutoryKinds (PAY-27)", () => {
  const kinds = (...args: Parameters<typeof statutoryKinds>) => Object.entries(statutoryKinds(...args)).filter(([, on]) => on).map(([k]) => k);
  it("gives a married man paternity leave and no leave for women", () => {
    expect(kinds({ sex: "male", civilStatus: "married", soloParent: false }, 0)).toEqual(["paternity_leave"]);
  });
  it("gives a single man nothing until a delivery is recorded", () => {
    expect(kinds({ sex: "male", civilStatus: "single", soloParent: false }, 0)).toEqual([]);
    expect(kinds({ sex: "male", civilStatus: "single", soloParent: false }, 1)).toEqual(["maternity_leave_allocation"]);
  });
  it("gives a solo parent woman her kinds and no paternity leave", () => {
    expect(kinds({ sex: "female", civilStatus: null, soloParent: true }, 0)).toEqual(["solo_parent_leave", "special_leave_women", "vawc_leave", "maternity_leave"]);
  });
  it("gives nothing without personal details", () => {
    expect(kinds(null, 0)).toEqual([]);
  });
});
