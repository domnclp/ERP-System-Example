import { describe, expect, it } from "vitest";
import { maskGovId, missingGovIdFlag, missingGovIdWarnings, normalizeContactNumber, normalizeGovId } from "./gov-ids";

describe("normalizeContactNumber", () => {
  it.each(["+63 917 123 4567", "639171234567", "+639171234567", "09171234567", "0917-123-4567", "9171234567", "(+63) 917.123.4567"])(
    "accepts %s",
    (typed) => expect(normalizeContactNumber(typed)).toBe("+63 917 123 4567"),
  );

  it.each(["", "0817 123 4567", "0917 123 456", "+1 917 123 4567", "0917 abc 4567", "6309171234567"])("refuses %s", (typed) =>
    expect(normalizeContactNumber(typed)).toBeNull(),
  );
});

describe("normalizeGovId", () => {
  it("formats numbers typed without dashes", () => {
    expect(normalizeGovId("sss", "3412345678")).toEqual({ value: "34-1234567-8" });
    expect(normalizeGovId("philhealth", "123456789012")).toEqual({ value: "12-345678901-2" });
    expect(normalizeGovId("pagibig", "1234 5678 9012")).toEqual({ value: "1234-5678-9012" });
  });

  it("accepts both TIN lengths", () => {
    expect(normalizeGovId("tin", "123456789")).toEqual({ value: "123-456-789" });
    expect(normalizeGovId("tin", "123-456-789-000")).toEqual({ value: "123-456-789-000" });
  });

  it("treats a blank field as no number", () => {
    expect(normalizeGovId("sss", "  ")).toEqual({ value: null });
  });

  it("rejects the wrong length or letters", () => {
    expect(normalizeGovId("sss", "12345")).toEqual({ error: "SSS number should have 10 digits." });
    expect(normalizeGovId("tin", "1234")).toEqual({ error: "TIN should have 9 or 12 digits." });
    expect(normalizeGovId("pagibig", "1234-ABCD-9012")).toEqual({
      error: "Pag-IBIG MID number can only contain digits and dashes.",
    });
  });
});

describe("maskGovId", () => {
  it("shows only the last four digits and keeps the dashes", () => {
    expect(maskGovId("34-1234567-8")).toBe("••-••••567-8");
    expect(maskGovId("123-456-789")).toBe("•••-••6-789");
    // A TIN's branch code isn't one of the four.
    expect(maskGovId("123-456-789-000")).toBe("•••-••6-789-000");
    expect(maskGovId("123")).toBe("123");
  });
});

describe("missingGovIdWarnings (REC-6)", () => {
  it("warns about each missing number, in the form's order", () => {
    expect(missingGovIdWarnings({ sss_no: null, philhealth_no: "12-345678901-2", pagibig_no: null, tin: null })).toEqual([
      "There's no SSS number on record. Ask for it.",
      "There's no Pag-IBIG MID number on record. Ask for it.",
      "There's no TIN on record. Ask for it.",
    ]);
  });

  it("says nothing when all four are filled", () => {
    expect(missingGovIdWarnings({ sss_no: "34-1234567-8", philhealth_no: "12-345678901-2", pagibig_no: "1234-5678-9012", tin: "123-456-789" })).toEqual([]);
  });
});

describe("missingGovIdFlag (REC-6)", () => {
  const all = { sss_no: "34-1234567-8", philhealth_no: "12-345678901-2", pagibig_no: "1234-5678-9012", tin: "123-456-789" };

  it("names the missing numbers in the form's order", () => {
    expect(missingGovIdFlag({ ...all, sss_no: null })).toBe("Missing SSS no.");
    expect(missingGovIdFlag({ ...all, sss_no: null, tin: null })).toBe("Missing SSS no. and TIN");
  });

  it("says all when none are filled, and nothing when all are", () => {
    expect(missingGovIdFlag({ sss_no: null, philhealth_no: null, pagibig_no: null, tin: null })).toBe("Missing all ID numbers");
    expect(missingGovIdFlag(all)).toBeNull();
  });
});
