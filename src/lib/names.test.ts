import { describe, expect, it } from "vitest";
import { fullName, lastName } from "./names";

const lucio = { first_name: "Lucio", middle_name: "Reyes", last_name: "San Juan", name_extension: null };

describe("fullName", () => {
  it("is last, first middle", () => {
    expect(fullName(lucio)).toBe("San Juan, Lucio Reyes");
  });

  it("puts the name extension after the last name", () => {
    expect(fullName({ ...lucio, name_extension: "Jr." })).toBe("San Juan Jr., Lucio Reyes");
  });

  it("leaves out a missing middle name", () => {
    expect(fullName({ ...lucio, middle_name: null, name_extension: "III" })).toBe("San Juan III, Lucio");
    expect(fullName({ first_name: "Ana", last_name: "Cruz", name_extension: null })).toBe("Cruz, Ana");
  });
});

describe("lastName", () => {
  it("adds the name extension, for forms with no box for it", () => {
    expect(lastName({ ...lucio, name_extension: "Jr." })).toBe("San Juan Jr.");
    expect(lastName(lucio)).toBe("San Juan");
  });
});
