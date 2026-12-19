// What states are called on screen, in one place.

import type { StatusTone } from "@/components/status";
import type { Database } from "@/lib/supabase/database.types";
import type { AdjustmentKind } from "@/lib/payslip";

export type EmployeeStatus = "active" | "on_leave" | "separated";

// Active people first; on leave and separated at the bottom (REC-5).
export const EMPLOYEE_STATUS_ORDER: Record<EmployeeStatus, number> = { active: 0, on_leave: 1, separated: 2 };

// For tables (src/components/data-table.tsx): active stays plain text.
export const EMPLOYEE_STATUS_PILLS = {
  active: { label: "Active", tone: "plain" },
  on_leave: { label: "On leave", tone: "amber" },
  separated: { label: "Separated", tone: "grey" },
} as const;

// The chart colours, in the order new departments take them (REC-2) and inventory
// categories cycle through them. The keys match the database check and the
// `chart-*` tokens in globals.css.
export const DEPARTMENT_SWATCHES = [
  { key: "indigo", label: "Indigo" },
  { key: "terracotta", label: "Terracotta" },
  { key: "teal", label: "Teal" },
  { key: "saffron", label: "Saffron" },
  { key: "plum", label: "Plum" },
  { key: "coral", label: "Coral" },
  { key: "steel", label: "Steel" },
  { key: "nutmeg", label: "Nutmeg" },
] as const;
export type DepartmentColour = (typeof DEPARTMENT_SWATCHES)[number]["key"];

export const EMPLOYEE_STATUS_LABEL: Record<EmployeeStatus, string> = {
  active: "Active",
  on_leave: "On leave",
  separated: "Separated",
};

/** Why the job ended (REC-5). No pay rule reads it. */
export type SeparationReason = Database["public"]["Enums"]["separation_reason"];

export const SEPARATION_REASON_LABEL: Record<SeparationReason, string> = {
  resigned: "Resigned",
  end_of_contract: "End of contract",
  dismissed: "Dismissed",
  awol: "AWOL",
  laid_off: "Laid off",
  retired: "Retired",
  deceased: "Deceased",
};

/** Only regulars pay contributions and withholding tax and must be at the minimum wage (REC-5, owner 2026-12-16). */
export type EmploymentType = "regular" | "contractual" | "project_based";

export const EMPLOYMENT_TYPE_LABEL: Record<EmploymentType, string> = {
  regular: "Regular",
  contractual: "Contractual",
  project_based: "Project-based",
};

/** The employment type's tag colour in tables, drawn like a department's. */
export const EMPLOYMENT_TYPE_COLOUR: Record<EmploymentType, DepartmentColour> = {
  regular: "teal",
  contractual: "saffron",
  project_based: "plum",
};

export const CUTOFF_STATUS_LABEL = {
  open: "Open",
  in_review: "In review",
  approved: "Approved",
  locked: "Locked",
} as const;

// A cutoff's status as a Status mark (design/components.md › Status); Locked also gets the lock icon.
export const CUTOFF_STATUS_TONE: Record<keyof typeof CUTOFF_STATUS_LABEL, StatusTone> = {
  open: "green",
  in_review: "amber",
  approved: "navy",
  locked: "grey",
};

export const HOLIDAY_KIND_LABEL = {
  regular: "Regular holiday",
  special_non_working: "Special non-working day",
  special_working: "Special working day",
} as const;

/** Personal details that decide statutory leave (REC-7). Seen only with Payroll Approve. */
export type Sex = Database["public"]["Enums"]["sex"];
export const SEX_LABEL: Record<Sex, string> = { female: "Female", male: "Male" };

export type CivilStatus = Database["public"]["Enums"]["civil_status"];
export const CIVIL_STATUS_LABEL: Record<CivilStatus, string> = {
  single: "Single",
  married: "Married",
  widowed: "Widowed",
  legally_separated: "Legally separated",
  annulled: "Annulled",
};

// An inventory category's colour: categories cycle through the chart colours in
// their saved order, so a category keeps its colour on every page.
export const categoryColour = (names: string[], name: string): DepartmentColour =>
  DEPARTMENT_SWATCHES[Math.max(0, names.indexOf(name)) % DEPARTMENT_SWATCHES.length].key;

/** An adjustment's label on the payslip, by kind (PAY-12); other kinds read Paid or Deducted. */
export const ADJUSTMENT_KIND_LABEL: Partial<Record<AdjustmentKind, string>> = {
  other_benefit: "Other benefit",
  thirteenth_month_shortfall: "13th-month shortfall",
  retirement_pay: "Retirement pay",
};

/** A certificate of employment's number, "2026-0013" (REC-8). */
export const certificateNumber = (p: { print_year: number; sequence: number }) => `${p.print_year}-${String(p.sequence).padStart(4, "0")}`;
