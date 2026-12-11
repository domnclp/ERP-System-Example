import { describe, expect, it } from "vitest";
import { maskGovId, normalizeGovId } from "./gov-ids";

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
    expect(maskGovId("123-456-789-000")).toBe("•••-•••-••9-000");
    expect(maskGovId("123")).toBe("123");
  });
});
