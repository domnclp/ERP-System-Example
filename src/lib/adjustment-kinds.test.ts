import { describe, expect, it } from "vitest";
import { ENTRY_KINDS } from "./adjustment-kinds";

describe("adjustment entry kinds", () => {
  it("suggests the tax treatment settled in the spec (PAY-14)", () => {
    expect(Object.fromEntries(ENTRY_KINDS.map((k) => [k.value, [k.dir, k.taxable]]))).toEqual({
      unpaid_days: ["add", true],
      back_pay: ["add", true],
      allowance: ["add", true],
      other_benefit: ["add", false],
      reimbursement: ["add", false],
      refund: ["add", false],
      other_pay: ["add", null],
      overpaid_days: ["deduct", true],
      overpaid: ["deduct", true],
      charge: ["deduct", false],
      missed_deduction: ["deduct", false],
      other_deduction: ["deduct", null],
    });
  });

  it("saves unpaid and overpaid days as a basic correction, other back pay as other (PAY-8)", () => {
    const saves = (v: string) => ENTRY_KINDS.find((k) => k.value === v)?.saves ?? "other";
    expect([saves("unpaid_days"), saves("overpaid_days"), saves("back_pay"), saves("overpaid")]).toEqual(["basic_correction", "basic_correction", "other", "other"]);
  });

  it("gives every kind a label, a hint and a reason example", () => {
    for (const k of ENTRY_KINDS) expect(k.label && k.hint && k.example).toBeTruthy();
  });
});
