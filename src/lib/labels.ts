// What states are called on screen, in one place.

import type { StatusTone } from "@/components/status";
import type { Database } from "@/lib/supabase/database.types";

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

/** A label only: every type pays contributions and withholding tax (REC-5, 2026-11-21). */
export type EmploymentType = "regular" | "contractual" | "project_based";

export const EMPLOYMENT_TYPE_LABEL: Record<EmploymentType, string> = {
  regular: "Regular",
  contractual: "Contractual",
  project_based: "Project-based",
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
