// An audit log entry in words (REC-4): what kind of record, what happened to it,
// and each value before and after. Government ID numbers show their last four
// digits only (REC-3).
import { addDays } from "./cutoffs";
import { formatDate, formatDayMonth, formatStamp } from "./dates";
import { maskGovId } from "./gov-ids";
import { formatPeso } from "./money";

export type AuditEntry = {
  table_name: string;
  action: string;
  subject: string | null;
  old: unknown;
  new: unknown;
};

const RECORDS: Record<string, string> = {
  employees: "Employee",
  employee_private: "Government IDs and address",
  employee_personal_details: "Personal details",
  deliveries: "Delivery",
  maternity_leave_periods: "Maternity leave",
  confidential_leave_extensions: "Confidential leave days",
  employee_rates: "Daily rate",
  leave_entitlements: "Leave entitlement",
  previous_employer_pay: "Previous employer pay",
  government_loans: "Government loan",
  adjustments: "Adjustment",
  cash_advances: "Cash advance",
  thirteenth_month_payments: "13th month payment",
  roles: "Role",
  role_permissions: "Role permission",
  permission_grants: "Extra permission",
  admin_accounts: "Account",
  employer: "Employer",
  cutoffs: "Cutoff",
  minimum_wages: "Minimum wage",
  contribution_tables: "Contribution table",
  withholding_tables: "Tax table",
  holidays: "Holiday",
  payroll_settings: "Payroll settings",
};

const FIELDS: Record<string, string> = {
  sss_no: "SSS number",
  philhealth_no: "PhilHealth number",
  pagibig_no: "Pag-IBIG MID number",
  tin: "TIN",
  zip_code: "ZIP code",
  rdo_code: "RDO code",
  solo_parent_id_no: "Solo parent ID number",
  sss_benefit: "SSS benefit",
};

const MONEY = new Set(["daily_rate", "amount", "monthly_amount", "taxable_pay", "tax_withheld", "sss_benefit", "basic_pay"]);
// Only the employee's numbers are masked; the Employer's own are public on its forms.
const MASKED = new Set(["sss_no", "philhealth_no", "pagibig_no", "tin"]);

const words = (s: string) => {
  const text = s.replace(/_/g, " ");
  return text.charAt(0).toUpperCase() + text.slice(1);
};

export const recordLabel = (table: string) => RECORDS[table] ?? words(table);
const fieldLabel = (key: string) => FIELDS[key] ?? words(key.replace(/_id$/, ""));

function show(table: string, key: string, value: unknown): string {
  if (value === null || value === undefined || value === "") return "—";
  if (typeof value === "boolean") return value ? "Yes" : "No";
  if (typeof value === "number") return MONEY.has(key) ? formatPeso(String(value)) : String(value);
  if (Array.isArray(value) && value.every((v) => typeof v !== "object")) return value.join(", ") || "—";
  // A contribution or tax table's brackets: too long to print.
  if (typeof value === "object") return "(table)";
  const text = String(value);
  if (table === "employee_private" && MASKED.has(key)) return maskGovId(text);
  if (/^\d{4}-\d{2}-\d{2}$/.test(text)) return formatDate(text);
  if (/^\d{4}-\d{2}-\d{2}T/.test(text)) return formatStamp(text);
  return /^[a-z]+(_[a-z]+)+$/.test(text) ? text.replace(/_/g, " ") : text;
}

// Rows named by their own row; the others belong to an employee, role or
// account, so the sentence says whose: "the daily rate for Juan Cruz".
const NAMED_BY_ROW = new Set(["employees", "admin_accounts", "roles", "employer", "cutoffs", "minimum_wages", "contribution_tables", "withholding_tables", "holidays"]);
// A cutoff's status change has its own words (CONTEXT: Open, In review, Approved, Locked).
const CUTOFF_STATUS: Record<string, string> = { open: "Reopened", in_review: "Started the review of", approved: "Approved", locked: "Locked" };

// Changes to an account's sign-in (ACC-2, ACC-9). Supabase Auth holds it, so these have their own actions.
const SIGN_IN: Record<string, string> = {
  two_factor_reset: "Reset the second step for the account",
  security_key_added: "Added a security key to the account",
  security_key_removed: "Removed a security key from the account",
  authenticator_code_added: "Added an authenticator code to the account",
  authenticator_code_removed: "Removed the authenticator code from the account",
  password_set: "Set a password for the account",
  password_changed: "Changed the password for the account",
};

export type AuditPair = { field: string; before?: string; after?: string };

const values = (p: AuditPair) => [p.before, p.after].filter((v) => v !== undefined).join(" → ");

// One sentence per change (REC-4): "Added the daily rate for Juan Cruz: Daily
// rate ₱600.00 → ₱700.00, Effective date Nov 1, 2026". `text` is that sentence,
// `full` the same values one field a line.
export function describeAudit({ table_name: table, action, subject: name, old, new: next }: AuditEntry) {
  const before = (old ?? {}) as Record<string, unknown>;
  const after = (next ?? {}) as Record<string, unknown>;
  const record = recordLabel(table);
  const subject = name && /^\d{4}-\d{2}-\d{2}$/.test(name) ? formatDate(name) : name;
  const noun = `the ${record.charAt(0).toLowerCase()}${record.slice(1)}${subject && !NAMED_BY_ROW.has(table) ? " for" : ""}`;

  let lead: string;
  let pairs: AuditPair[];
  if (action in SIGN_IN) {
    lead = SIGN_IN[action];
    // A key or code carries its name: new when added, old when removed.
    pairs = [
      ...Object.keys(after).map((k) => ({ field: fieldLabel(k), after: show(table, k, after[k]) })),
      ...Object.keys(before).map((k) => ({ field: fieldLabel(k), before: show(table, k, before[k]) })),
    ];
  } else if (action === "update") {
    const status = table === "cutoffs" ? CUTOFF_STATUS[String(after.status)] : undefined;
    const verb = status ?? (!("archived_at" in after) ? "Changed" : after.archived_at ? "Archived" : "Restored");
    lead = `${verb} ${noun}`;
    pairs = Object.keys(after)
      .filter((k) => k !== "archived_at" && !(status && k === "status"))
      .map((k) => ({ field: fieldLabel(k), before: show(table, k, before[k]), after: show(table, k, after[k]) }));
  } else {
    const row = action === "delete" ? before : after;
    lead = `${action === "delete" ? "Deleted" : "Added"} ${noun}`;
    pairs = Object.keys(row)
      // The record's own name is already in the sentence.
      .filter((k) => row[k] !== name)
      .map((k) => {
        const value = show(table, k, row[k]);
        // A new daily rate carries the one before it.
        if (action === "delete") return { field: fieldLabel(k), before: value };
        return k in before ? { field: fieldLabel(k), before: show(table, k, before[k]), after: value } : { field: fieldLabel(k), after: value };
      });
  }

  const text = `${lead}${subject ? ` ${subject}` : ""}${pairs.length ? `: ${pairs.map((p) => `${p.field} ${values(p)}`).join(", ")}` : ""}`;
  const full = pairs.map((p) => `${p.field}: ${values(p)}`).join("\n");
  return { record, lead, subject, pairs, text, full };
}

// The day heading over a day's changes: "Today, Dec 15", "Yesterday, Dec 14",
// "Dec 13", with the year only when it isn't this year's.
export function dayHeading(day: string, today: string) {
  const date = day.slice(0, 4) === today.slice(0, 4) ? formatDayMonth(day) : formatDate(day);
  return day === today ? `Today, ${date}` : day === addDays(today, -1) ? `Yesterday, ${date}` : date;
}
