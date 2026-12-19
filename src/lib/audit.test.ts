import { describe, expect, it } from "vitest";
import { dayHeading, describeAudit } from "./audit";

const entry = { table_name: "employee_rates", action: "insert", subject: "Juan Cruz", old: null, new: null };

describe("describeAudit (REC-4)", () => {
  it("says whose new daily rate it is, against the one before it, without repeating the name", () => {
    const got = describeAudit({ ...entry, old: { daily_rate: 600 }, new: { daily_rate: 700, employee_id: "Juan Cruz", effective_date: "2026-11-01" } });
    expect(got.text).toBe("Added the daily rate for Juan Cruz: Daily rate ₱600.00 → ₱700.00, Effective date Nov 1, 2026");
    expect(got.full).toBe("Daily rate: ₱600.00 → ₱700.00\nEffective date: Nov 1, 2026");
    expect(got.record).toBe("Daily rate");
  });

  it("masks government IDs (REC-3), one changed field a line in full", () => {
    const got = describeAudit({
      ...entry, table_name: "employee_private", action: "update",
      old: { tin: "123-456-789-000", home_address: null }, new: { tin: "123-456-789-111", home_address: "1 Test Street" },
    });
    expect(got.full).toBe("TIN: •••-••6-789-000 → •••-••6-789-111\nHome address: — → 1 Test Street");
  });

  it("names archiving and restoring a record named by its own row", () => {
    const at = "2026-12-14T07:00:00+00:00";
    expect(describeAudit({ ...entry, table_name: "roles", subject: "Payroll Clerk", action: "update", old: { archived_at: null }, new: { archived_at: at } }).text)
      .toBe("Archived the role Payroll Clerk");
    expect(describeAudit({ ...entry, table_name: "roles", subject: "Payroll Clerk", action: "update", old: { archived_at: at }, new: { archived_at: null } }).text)
      .toBe("Restored the role Payroll Clerk");
  });

  it("lists what a deleted row held as before values", () => {
    const got = describeAudit({ ...entry, table_name: "role_permissions", action: "delete", subject: "Payroll Clerk", old: { module: "payroll", action: "view" } });
    expect(got.text).toBe("Deleted the role permission for Payroll Clerk: Module payroll, Action view");
    expect(got.pairs).toEqual([{ field: "Module", before: "payroll" }, { field: "Action", before: "view" }]);
  });

  it("has its own words for a cutoff's status and a second-step reset", () => {
    expect(describeAudit({ ...entry, table_name: "cutoffs", action: "update", subject: "Dec 1–15, 2026", old: { status: "approved" }, new: { status: "locked" } }).text)
      .toBe("Locked the cutoff Dec 1–15, 2026");
    expect(describeAudit({ ...entry, table_name: "admin_accounts", action: "two_factor_reset", subject: "Ramon Cruz" }).text)
      .toBe("Reset the second step for the account Ramon Cruz");
  });

  it("words a change to an account's sign-in setup, with the key's name", () => {
    const account = { ...entry, table_name: "admin_accounts", subject: "Ramon Cruz", new: null };
    expect(describeAudit({ ...account, action: "security_key_added", new: { name: "Blue key" } }).text)
      .toBe("Added a security key to the account Ramon Cruz: Name Blue key");
    expect(describeAudit({ ...account, action: "security_key_removed", old: { name: "Blue key" } }).text)
      .toBe("Removed a security key from the account Ramon Cruz: Name Blue key");
    expect(describeAudit({ ...account, action: "authenticator_code_added", new: { name: "Phone" } }).text)
      .toBe("Added an authenticator code to the account Ramon Cruz: Name Phone");
    expect(describeAudit({ ...account, action: "authenticator_code_removed", old: { name: "Phone" } }).text)
      .toBe("Removed the authenticator code from the account Ramon Cruz: Name Phone");
    expect(describeAudit({ ...account, action: "password_set" }).text).toBe("Set a password for the account Ramon Cruz");
    expect(describeAudit({ ...account, action: "password_changed" }).text).toBe("Changed the password for the account Ramon Cruz");
  });

  it("writes a date subject as a date, and leaves out a missing one", () => {
    expect(describeAudit({ ...entry, table_name: "minimum_wages", subject: "2026-01-01", new: { daily_rate: 695 } }).text)
      .toBe("Added the minimum wage Jan 1, 2026: Daily rate ₱695.00");
    expect(describeAudit({ ...entry, table_name: "payroll_settings", action: "update", subject: null, old: { night_premium: 10 }, new: { night_premium: 12 } }).text)
      .toBe("Changed the payroll settings: Night premium 10 → 12");
  });
});

describe("dayHeading", () => {
  it("names today and yesterday, and adds the year only for another year", () => {
    expect(dayHeading("2026-12-15", "2026-12-15")).toBe("Today, Dec 15");
    expect(dayHeading("2026-12-14", "2026-12-15")).toBe("Yesterday, Dec 14");
    expect(dayHeading("2026-12-13", "2026-12-15")).toBe("Dec 13");
    expect(dayHeading("2025-12-31", "2026-01-01")).toBe("Yesterday, Dec 31, 2025");
  });
});
