import { describe, expect, it } from "vitest";
import { fieldWarning, type CheckedField } from "./field-warning";

const warn = (field: Partial<CheckedField>) => fieldWarning({ type: "text", validationMessage: "native", validity: {}, ...field });

describe("fieldWarning", () => {
  it("asks for a missing value by the kind of field", () => {
    expect(warn({ validity: { valueMissing: true } })).toBe("Fill in this field.");
    expect(warn({ type: "select-one", validity: { valueMissing: true } })).toBe("Choose an option.");
    expect(warn({ type: "file", validity: { valueMissing: true } })).toBe("Choose a file.");
    // A number field holding "e" is also empty to the browser.
    expect(warn({ type: "number", validity: { badInput: true, valueMissing: true } })).toBe("Enter a number.");
  });

  it("names the limit", () => {
    expect(warn({ type: "number", max: "30", validity: { rangeOverflow: true } })).toBe("Enter 30 or less.");
    expect(warn({ type: "number", min: "10", validity: { rangeUnderflow: true } })).toBe("Enter 10 or more.");
    expect(warn({ type: "number", step: "5000", validity: { stepMismatch: true } })).toBe("Enter a number in steps of 5000.");
    expect(warn({ type: "date", max: "2026-11-26", validity: { rangeOverflow: true } })).toMatch(/^Choose .*2026 or earlier\.$/);
  });

  it("keeps a message the form set itself", () => {
    expect(warn({ validationMessage: "Enter a reason.", validity: { customError: true } })).toBe("Enter a reason.");
  });
});
