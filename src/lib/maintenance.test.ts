import { describe, expect, it } from "vitest";
import {
  addMonths, attention, categories, categoryGroups, dueStatus, equipmentStatuses, isVehicle, mileageStatus,
  nextPmsKm, pmsTasks, type Equipment,
} from "./maintenance";

const today = "2026-11-14";
const unit: Equipment = {
  id: "printer", name: "Printer", category: "Printer", model: null, identifier: null,
  location: null, due: today, photoPath: null, unavailable: true,
  archived: false, needsRepair: true, lastRepair: null, fuel: null, latestKm: null, nextKm: null, lastPmsKm: null,
};

describe("maintenance status", () => {
  it.each([
    [null, "Not scheduled"], ["2026-11-13", "Overdue"], [today, "Due today"],
    ["2026-11-15", "Due soon"], ["2026-12-14", "Due soon"], ["2026-12-15", ""],
  ])("labels a due date of %s", (due, expected) => {
    expect(dueStatus(due, today)).toBe(expected);
  });

  it("keeps repair, due date and availability visible together", () => {
    expect(equipmentStatuses(unit, today)).toEqual(["Needs repair", "Due today", "Out of service"]);
    expect(attention(unit, today)).toBeLessThan(attention({ ...unit, needsRepair: false }, today));
  });
});

describe("categories (MAINT-13)", () => {
  it("groups every category once", () => {
    expect(categoryGroups.flatMap((g) => g.categories)).toEqual([...categories]);
    expect(categoryGroups.map((g) => g.label)).toEqual(["Vehicles", "Office equipment", "Field equipment"]);
  });

  it("knows which categories are vehicles", () => {
    expect(categories.filter(isVehicle)).toEqual(["Passenger car", "Motorcycle", "Utility vehicle"]);
  });
});

describe("mileage (MAINT-15)", () => {
  it.each([
    [null, 20_000, ""], [21_000, null, ""], [21_000, 19_999, ""], [21_000, 20_000, "Due soon"],
    [21_000, 20_999, "Due soon"], [21_000, 21_000, "Overdue"], [21_000, 25_000, "Overdue"],
  ])("next-due %s at reading %s is %s", (next, reading, expected) => {
    expect(mileageStatus(next, reading)).toBe(expected);
  });

  it("shows whichever of date and mileage is more urgent", () => {
    const car: Equipment = { ...unit, category: "Passenger car", needsRepair: false, unavailable: false, due: "2027-03-01", nextKm: 20_000, latestKm: 20_100 };
    expect(equipmentStatuses(car, today)).toEqual(["", "Overdue", "In service"]);
    expect(attention(car, today)).toBe(0);
    const noDate = { ...car, due: null, latestKm: 19_500 };
    expect(equipmentStatuses(noDate, today)[1]).toBe("Due soon");
    expect(equipmentStatuses({ ...noDate, latestKm: null }, today)[1]).toBe("");
    expect(equipmentStatuses({ ...noDate, nextKm: null }, today)[1]).toBe("Not scheduled");
  });
});

describe("PMS schedule (MAINT-16, MAINT-18)", () => {
  const names = (fuel: "Gasoline" | "Diesel", km: number) => pmsTasks(fuel, km).map((t) => `${t.task}: ${t.action}`);

  it("lists the 5,000 km gasoline service", () => {
    expect(names("Gasoline", 5_000)).toEqual([
      "Engine oil: Replace", "Oil filter: Replace", "Air filter: Check", "Cabin (aircon) filter: Check",
      "Battery and terminals: Check", "Coolant: Check", "Lights and signals: Check", "Wipers and washer fluid: Check",
      "Tire pressure and tread: Check",
    ]);
  });

  it("adds the 10,000 km tasks", () => {
    expect(names("Gasoline", 10_000)).toEqual(expect.arrayContaining([
      "Tires: Rotate", "Brake pads and discs: Check", "Suspension and steering: Check",
      "Transmission and power steering fluid: Check", "Brake fluid: Check",
    ]));
    expect(names("Gasoline", 10_000)).toHaveLength(14);
  });

  it("replaces the filters and checks belts and spark plugs at 20,000 km", () => {
    const tasks = names("Gasoline", 20_000);
    expect(tasks).toEqual(expect.arrayContaining(["Air filter: Replace", "Cabin (aircon) filter: Replace", "Belts and hoses: Check", "Spark plugs: Check"]));
    expect(tasks).not.toContain("Air filter: Check");
    expect(tasks).not.toContain("Fuel filter: Replace");
  });

  it("does the full list at 40,000 km and repeats every 40,000 km", () => {
    expect(names("Gasoline", 40_000)).toHaveLength(17);
    expect(names("Gasoline", 40_000)).toEqual(expect.arrayContaining(["Coolant: Replace", "Brake fluid: Replace", "Spark plugs: Replace", "Fuel filter: Replace"]));
    expect(names("Gasoline", 80_000)).toEqual(names("Gasoline", 40_000));
    expect(names("Gasoline", 45_000)).toEqual(names("Gasoline", 5_000));
  });

  it("follows the diesel changes", () => {
    expect(names("Diesel", 5_000)).toContain("Water separator: Drain");
    expect(names("Diesel", 20_000)).toContain("Fuel filter: Replace");
    expect(names("Diesel", 40_000).some((t) => t.startsWith("Spark plugs"))).toBe(false);
    expect(names("Diesel", 40_000)).toHaveLength(17);
  });

  it("has no tasks off the 5,000 km steps", () => {
    expect(pmsTasks("Gasoline", 7_500)).toEqual([]);
    expect(pmsTasks("Gasoline", 0)).toEqual([]);
  });

  it.each([
    [15_000, 23_400, 20_000], [null, 23_400, 25_000], [null, 20_000, 20_000], [null, null, 5_000], [null, 0, 5_000],
  ])("after PMS %s at reading %s suggests %s", (last, reading, expected) => {
    expect(nextPmsKm(last, reading)).toBe(expected);
  });
});

describe("addMonths", () => {
  it.each([["2026-11-20", "2027-05-20"], ["2026-08-31", "2027-02-28"], ["2027-08-31", "2028-02-29"]])("%s + 6 months is %s", (from, to) => {
    expect(addMonths(from, 6)).toBe(to);
  });
});
